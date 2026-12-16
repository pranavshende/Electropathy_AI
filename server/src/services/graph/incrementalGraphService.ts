import { prisma } from '../../db/prisma.js';
import { dbCircuitBreaker } from '../../db/circuitBreaker.js';
import { coreGraphSeeder } from './coreGraphSeeder.js';
import { communitySummaryService } from './communitySummaryService.js';
import { globalGraphRetriever } from './globalGraphRetriever.js';
import { InMemoryGraphWorkspace } from './graphBuilderService.js';
import { graphExtractionService } from './graphExtractionService.js';
import { graphTraversalService } from './graphTraversalService.js';
import { HierarchicalCommunityDTO, leidenCommunityService } from './leidenCommunityService.js';

export const GRAPH_ACTIVE_VERSION_KEY = 'graph_rag_active_version';
export const MAX_GRAPH_INDEX_TOKENS = Number(process.env.MAX_GRAPH_INDEX_TOKENS || 500_000);

export interface ProvenanceRemovalResult {
  documentId: string;
  removedChunkCount: number;
  relationsDeleted: number;
  relationsUpdated: number;
  claimsDeleted: number;
  mentionsDeleted: number;
  orphanedEntitiesDeleted: number;
  dirtyCommunitiesMarked: number;
  persistedToDb: boolean;
}

export interface IncrementalReindexResult {
  jobId: string;
  mode: 'incremental' | 'full_leiden';
  status: 'running' | 'completed' | 'failed';
  activeGraphVersion: number;
  previousGraphVersion?: number;
  docsIndexed: number;
  dirtyCommunitiesResummarized: number;
  tokensUsed: number;
  estimatedCostUsd: number;
  errorMessage?: string;
}

export class IncrementalGraphService {
  private inMemoryActiveVersion = 1;
  private inMemoryJobs = new Map<string, IncrementalReindexResult>();

  async getActiveGraphVersion(): Promise<number> {
    if (!dbCircuitBreaker.isDbAvailable()) return this.inMemoryActiveVersion;
    try {
      const setting = await prisma.platformSetting.findUnique({
        where: { key: GRAPH_ACTIVE_VERSION_KEY },
      });
      const ver = Number((setting?.value as any)?.activeVersion);
      if (Number.isFinite(ver) && ver >= 1) {
        this.inMemoryActiveVersion = ver;
        return ver;
      }
    } catch (err) {
      dbCircuitBreaker.recordError(err);
    }
    return this.inMemoryActiveVersion;
  }

  private async setActiveGraphVersion(version: number, adminId?: string): Promise<void> {
    this.inMemoryActiveVersion = version;
    if (!dbCircuitBreaker.isDbAvailable()) return;
    try {
      await prisma.platformSetting.upsert({
        where: { key: GRAPH_ACTIVE_VERSION_KEY },
        update: {
          value: { activeVersion: version, updatedAt: new Date().toISOString() },
          updatedByAdminId: adminId || null,
        },
        create: {
          key: GRAPH_ACTIVE_VERSION_KEY,
          value: { activeVersion: version, updatedAt: new Date().toISOString() },
          updatedByAdminId: adminId || null,
        },
      });
    } catch (err) {
      dbCircuitBreaker.recordError(err);
    }
  }

  /**
   * Detects which verified documents in DB need incremental graph extraction.
   */
  async detectDocumentDeltas(): Promise<{
    unindexedDocIds: string[];
    totalVerifiedDocs: number;
  }> {
    if (!dbCircuitBreaker.isDbAvailable()) {
      return { unindexedDocIds: [], totalVerifiedDocs: 0 };
    }
    const verifiedDocs = await prisma.knowledgeDocument.findMany({
      where: { reviewStatus: 'verified', status: 'approved' },
      select: {
        id: true,
        chunks: {
          where: { isEnabled: true, isApproved: true, reviewStatus: 'verified' },
          select: { id: true, metadata: true },
        },
      },
    });

    const unindexedDocIds: string[] = [];
    for (const doc of verifiedDocs) {
      const hasUnextracted = doc.chunks.some((c) => !(c.metadata as any)?.graphExtractionCache);
      if (hasUnextracted) unindexedDocIds.push(doc.id);
    }
    return { unindexedDocIds, totalVerifiedDocs: verifiedDocs.length };
  }

  /**
   * Removes provenance for a rolled-back or deprecated KnowledgeDocument:
   * - Strips chunkIds/docId from GraphRelation.sourceChunkIds[] & sourceDocIds[]
   * - Deletes relations with zero remaining provenance, plus linked mentions & claims
   * - Deletes orphaned non-core entities with zero remaining mentions & relations
   * - Marks affected communities & their ancestors isDirty = true
   */
  async removeDocumentProvenance(
    documentId: string,
    options?: {
      chunkIds?: string[];
      persistToDb?: boolean;
      workspace?: InMemoryGraphWorkspace;
      communities?: HierarchicalCommunityDTO[];
    }
  ): Promise<ProvenanceRemovalResult> {
    const useDb = Boolean(options?.persistToDb !== false && !options?.workspace && dbCircuitBreaker.isDbAvailable());

    if (!useDb && options?.workspace) {
      return this.removeProvenanceInMemory(documentId, options.workspace, options.chunkIds || [], options.communities);
    }

    if (!useDb) {
      return {
        documentId,
        removedChunkCount: 0,
        relationsDeleted: 0,
        relationsUpdated: 0,
        claimsDeleted: 0,
        mentionsDeleted: 0,
        orphanedEntitiesDeleted: 0,
        dirtyCommunitiesMarked: 0,
        persistedToDb: false,
      };
    }

    try {
      const docChunks = options?.chunkIds?.length
        ? options.chunkIds
        : (
            await prisma.knowledgeChunk.findMany({
              where: { documentId },
              select: { id: true },
            })
          ).map((c) => c.id);

      const chunkSet = new Set(docChunks);
      const touchedEntityIds = new Set<string>();
      let relationsDeleted = 0;
      let relationsUpdated = 0;

      // 1. Clean GraphRelation provenance
      const allRels = await prisma.graphRelation.findMany();
      for (const rel of allRels) {
        const srcChunks = Array.isArray(rel.sourceChunkIds) ? (rel.sourceChunkIds as string[]) : [];
        const srcDocs = Array.isArray(rel.sourceDocIds) ? (rel.sourceDocIds as string[]) : [];
        const hadDoc = srcDocs.includes(documentId);
        const hadChunk = srcChunks.some((cid) => chunkSet.has(cid));
        if (!hadDoc && !hadChunk) continue;

        touchedEntityIds.add(rel.sourceEntityId);
        touchedEntityIds.add(rel.targetEntityId);

        const remainingChunks = srcChunks.filter((cid) => !chunkSet.has(cid));
        const remainingDocs = srcDocs.filter((did) => did !== documentId);

        if (remainingChunks.length === 0 && remainingDocs.length === 0) {
          await prisma.graphRelation.delete({ where: { id: rel.id } });
          relationsDeleted++;
        } else {
          await prisma.graphRelation.update({
            where: { id: rel.id },
            data: {
              sourceChunkIds: remainingChunks,
              sourceDocIds: remainingDocs,
              weight: Math.max(0.5, Math.round((rel.weight - 0.8) * 100) / 100),
            },
          });
          relationsUpdated++;
        }
      }

      // 2. Delete GraphChunkMentions & GraphClaims for removed chunks
      let mentionsDeleted = 0;
      let claimsDeleted = 0;
      if (docChunks.length > 0) {
        const mentions = await prisma.graphChunkMention.findMany({
          where: { chunkId: { in: docChunks } },
          select: { entityId: true },
        });
        for (const m of mentions) touchedEntityIds.add(m.entityId);

        const delM = await prisma.graphChunkMention.deleteMany({ where: { chunkId: { in: docChunks } } });
        mentionsDeleted = delM.count;

        const delC = await prisma.graphClaim.deleteMany({ where: { chunkId: { in: docChunks } } });
        claimsDeleted = delC.count;
      }

      // 3. Delete orphaned entities with 0 mentions, 0 relations, and 0 claims
      let orphanedEntitiesDeleted = 0;
      const coreNodeIds = new Set(coreGraphSeeder.getCachedSnapshot().nodes.map((n) => n.id));
      for (const entId of touchedEntityIds) {
        if (coreNodeIds.has(entId)) {
          const deg = await prisma.graphRelation.count({
            where: { reviewStatus: 'verified', OR: [{ sourceEntityId: entId }, { targetEntityId: entId }] },
          });
          await prisma.graphEntity.update({ where: { id: entId }, data: { degree: deg } }).catch(() => {});
          continue;
        }

        const [relCount, mentionCount, claimCount] = await Promise.all([
          prisma.graphRelation.count({ where: { OR: [{ sourceEntityId: entId }, { targetEntityId: entId }] } }),
          prisma.graphChunkMention.count({ where: { entityId: entId } }),
          prisma.graphClaim.count({ where: { subjectEntityId: entId } }),
        ]);

        if (relCount === 0 && mentionCount === 0 && claimCount === 0) {
          await prisma.graphEntity.delete({ where: { id: entId } }).catch(() => {});
          orphanedEntitiesDeleted++;
        } else {
          await prisma.graphEntity.update({ where: { id: entId }, data: { degree: relCount } }).catch(() => {});
        }
      }

      // 4. Mark affected communities & ancestors isDirty = true
      let dirtyCommunitiesMarked = 0;
      if (touchedEntityIds.size > 0) {
        const memberships = await prisma.graphCommunityMember.findMany({
          where: { entityId: { in: Array.from(touchedEntityIds) } },
          select: { communityId: true },
        });
        const dirtyIds = new Set(memberships.map((m) => m.communityId));
        if (dirtyIds.size > 0) {
          // Walk ancestors up to L0
          const allComms = await prisma.graphCommunity.findMany({
            select: { id: true, parentCommunityId: true },
          });
          const parentById = new Map(allComms.map((c) => [c.id, c.parentCommunityId]));
          for (const cid of Array.from(dirtyIds)) {
            let cur = parentById.get(cid);
            while (cur) {
              dirtyIds.add(cur);
              cur = parentById.get(cur);
            }
          }
          const upd = await prisma.graphCommunity.updateMany({
            where: { id: { in: Array.from(dirtyIds) } },
            data: { isDirty: true },
          });
          dirtyCommunitiesMarked = upd.count;
        }
      }

      globalGraphRetriever.clearCache();
      dbCircuitBreaker.recordSuccess();
      return {
        documentId,
        removedChunkCount: docChunks.length,
        relationsDeleted,
        relationsUpdated,
        claimsDeleted,
        mentionsDeleted,
        orphanedEntitiesDeleted,
        dirtyCommunitiesMarked,
        persistedToDb: true,
      };
    } catch (err) {
      dbCircuitBreaker.recordError(err);
      return {
        documentId,
        removedChunkCount: 0,
        relationsDeleted: 0,
        relationsUpdated: 0,
        claimsDeleted: 0,
        mentionsDeleted: 0,
        orphanedEntitiesDeleted: 0,
        dirtyCommunitiesMarked: 0,
        persistedToDb: false,
      };
    }
  }

  private removeProvenanceInMemory(
    documentId: string,
    workspace: InMemoryGraphWorkspace,
    explicitChunkIds: string[],
    communities?: HierarchicalCommunityDTO[]
  ): ProvenanceRemovalResult {
    const chunkSet = new Set(explicitChunkIds);
    const touchedEntityIds = new Set<string>();
    let relationsDeleted = 0;
    let relationsUpdated = 0;

    const keptEdges = [];
    for (const rel of workspace.edges) {
      const hadDoc = rel.sourceDocIds.includes(documentId);
      const hadChunk = rel.sourceChunkIds.some((cid) => chunkSet.has(cid));
      if (!hadDoc && !hadChunk) {
        keptEdges.push(rel);
        continue;
      }

      touchedEntityIds.add(rel.sourceEntityId);
      touchedEntityIds.add(rel.targetEntityId);
      const remChunks = rel.sourceChunkIds.filter((cid) => !chunkSet.has(cid));
      const remDocs = rel.sourceDocIds.filter((did) => did !== documentId);

      if (remChunks.length === 0 && remDocs.length === 0) {
        relationsDeleted++;
      } else {
        rel.sourceChunkIds = remChunks;
        rel.sourceDocIds = remDocs;
        rel.weight = Math.max(0.5, Math.round((rel.weight - 0.8) * 100) / 100);
        keptEdges.push(rel);
        relationsUpdated++;
      }
    }
    workspace.edges = keptEdges;

    const mentionsBefore = workspace.mentions.length;
    workspace.mentions = workspace.mentions.filter((m) => {
      if (chunkSet.has(m.chunkId)) {
        touchedEntityIds.add(m.entityId);
        return false;
      }
      return true;
    });
    const mentionsDeleted = mentionsBefore - workspace.mentions.length;

    const claimsBefore = workspace.claims.length;
    workspace.claims = workspace.claims.filter((c) => !chunkSet.has(c.chunkId));
    const claimsDeleted = claimsBefore - workspace.claims.length;

    // Delete orphaned non-core entities
    const coreIds = new Set(coreGraphSeeder.getCachedSnapshot().nodes.map((n) => n.id));
    let orphanedEntitiesDeleted = 0;
    workspace.nodes = workspace.nodes.filter((n) => {
      if (!touchedEntityIds.has(n.id)) return true;
      const relCount = workspace.edges.filter(
        (e) => e.sourceEntityId === n.id || e.targetEntityId === n.id
      ).length;
      n.degree = relCount;
      if (coreIds.has(n.id)) return true;

      const mentionCount = workspace.mentions.filter((m) => m.entityId === n.id).length;
      const claimCount = workspace.claims.filter((c) => c.subjectEntityId === n.id).length;
      if (relCount === 0 && mentionCount === 0 && claimCount === 0) {
        orphanedEntitiesDeleted++;
        return false;
      }
      return true;
    });

    // Mark dirty communities & ancestors
    let dirtyCommunitiesMarked = 0;
    if (communities && touchedEntityIds.size > 0) {
      const dirtyIds = new Set<string>();
      for (const c of communities) {
        if (c.memberEntityIds.some((eid) => touchedEntityIds.has(eid))) {
          dirtyIds.add(c.id);
        }
      }
      const parentById = new Map(communities.map((c) => [c.id, c.parentCommunityId]));
      for (const cid of Array.from(dirtyIds)) {
        let cur = parentById.get(cid);
        while (cur) {
          dirtyIds.add(cur);
          cur = parentById.get(cur);
        }
      }
      for (const c of communities) {
        if (dirtyIds.has(c.id)) {
          c.isDirty = true;
          dirtyCommunitiesMarked++;
        }
      }
    }

    globalGraphRetriever.clearCache();
    return {
      documentId,
      removedChunkCount: chunkSet.size,
      relationsDeleted,
      relationsUpdated,
      claimsDeleted,
      mentionsDeleted,
      orphanedEntitiesDeleted,
      dirtyCommunitiesMarked,
      persistedToDb: false,
    };
  }

  /**
   * Triggers either an incremental delta + dirty-community update or a full blue/green Leiden rebuild.
   */
  async runReindexJob(
    mode: 'incremental' | 'full_leiden',
    options?: { adminId?: string; async?: boolean }
  ): Promise<{ jobId: string; status: 'running' | 'completed' | 'failed'; result?: IncrementalReindexResult }> {
    const activeVersion = await this.getActiveGraphVersion();
    const targetVersion = mode === 'full_leiden' ? activeVersion + 1 : activeVersion;

    let jobId = `graph-job-${Date.now()}`;
    if (dbCircuitBreaker.isDbAvailable()) {
      try {
        const run = await prisma.graphIndexRun.create({
          data: {
            graphVersion: targetVersion,
            triggerType: mode,
            status: 'running',
            promptVersion: 'phase4-ops-v1',
            embeddingModel: 'gemini-embedding-001',
          },
        });
        jobId = run.id;
      } catch (err) {
        dbCircuitBreaker.recordError(err);
      }
    }

    const execute = async (): Promise<IncrementalReindexResult> => {
      let totalTokens = 0;
      let docsIndexed = 0;
      let dirtyResummarized = 0;

      try {
        if (mode === 'incremental') {
          const deltas = await this.detectDocumentDeltas();
          for (const docId of deltas.unindexedDocIds) {
            if (totalTokens >= MAX_GRAPH_INDEX_TOKENS) {
              throw new Error(`Graph indexing token budget (${MAX_GRAPH_INDEX_TOKENS}) exceeded.`);
            }
            const res = await graphExtractionService.indexDocumentToGraph(docId);
            totalTokens += res.tokensUsed;
            docsIndexed++;
          }

          if (dbCircuitBreaker.isDbAvailable()) {
            const dirtyRows = await prisma.graphCommunity.findMany({
              where: { isDirty: true, graphVersion: activeVersion },
              select: { id: true },
            });
            if (dirtyRows.length > 0) {
              const allComms = await prisma.graphCommunity.findMany({
                where: { graphVersion: activeVersion },
                include: { members: { select: { entityId: true } } },
              });
              const commDTOs: HierarchicalCommunityDTO[] = allComms.map((c) => ({
                id: c.id,
                communityKey: c.communityKey,
                level: c.level as 0 | 1 | 2,
                parentCommunityId: c.parentCommunityId,
                memberEntityIds: c.members.map((m) => m.entityId),
                size: c.size,
                evidenceScope: c.evidenceScope as any,
                isDirty: c.isDirty,
                graphVersion: c.graphVersion,
              }));
              const dirtySet = new Set(dirtyRows.map((d) => d.id));
              const sumRes = await communitySummaryService.rebuildCommunitiesAndReports({
                graphVersion: activeVersion,
                existingCommunities: commDTOs,
                targetCommunityIds: dirtySet,
                persistToDb: true,
              });
              totalTokens += sumRes.tokensUsed;
              dirtyResummarized = sumRes.reportsGenerated;
            }
          }
        } else {
          // Full Blue/Green Leiden Rebuild under targetVersion -> atomic swap upon completion
          await coreGraphSeeder.seedCoreGraphToDatabase({ graphVersion: targetVersion });
          const rebuilt = await communitySummaryService.rebuildCommunitiesAndReports({
            graphVersion: targetVersion,
            persistToDb: true,
          });
          totalTokens += rebuilt.tokensUsed;
          dirtyResummarized = rebuilt.reportsGenerated;
          await this.setActiveGraphVersion(targetVersion, options?.adminId);
        }

        const estimatedCostUsd = Number(((totalTokens / 1_000_000) * 0.4).toFixed(6));
        const finalResult: IncrementalReindexResult = {
          jobId,
          mode,
          status: 'completed',
          activeGraphVersion: mode === 'full_leiden' ? targetVersion : activeVersion,
          previousGraphVersion: mode === 'full_leiden' ? activeVersion : undefined,
          docsIndexed,
          dirtyCommunitiesResummarized: dirtyResummarized,
          tokensUsed: totalTokens,
          estimatedCostUsd,
        };

        this.inMemoryJobs.set(jobId, finalResult);
        globalGraphRetriever.clearCache();

        if (dbCircuitBreaker.isDbAvailable()) {
          await prisma.graphIndexRun
            .update({
              where: { id: jobId },
              data: {
                status: 'completed',
                tokensUsed: totalTokens,
                estimatedCostUsd,
                stats: finalResult as any,
                completedAt: new Date(),
              },
            })
            .catch(() => {});
        }
        return finalResult;
      } catch (err: any) {
        const failedRes: IncrementalReindexResult = {
          jobId,
          mode,
          status: 'failed',
          activeGraphVersion: activeVersion,
          docsIndexed,
          dirtyCommunitiesResummarized: dirtyResummarized,
          tokensUsed: totalTokens,
          estimatedCostUsd: 0,
          errorMessage: String(err?.message || err),
        };
        this.inMemoryJobs.set(jobId, failedRes);
        if (dbCircuitBreaker.isDbAvailable()) {
          await prisma.graphIndexRun
            .update({
              where: { id: jobId },
              data: {
                status: 'failed',
                tokensUsed: totalTokens,
                errorMessage: failedRes.errorMessage,
                completedAt: new Date(),
              },
            })
            .catch(() => {});
        }
        return failedRes;
      }
    };

    if (options?.async) {
      this.inMemoryJobs.set(jobId, {
        jobId,
        mode,
        status: 'running',
        activeGraphVersion: activeVersion,
        docsIndexed: 0,
        dirtyCommunitiesResummarized: 0,
        tokensUsed: 0,
        estimatedCostUsd: 0,
      });
      void execute();
      return { jobId, status: 'running' };
    }

    const result = await execute();
    return { jobId, status: result.status, result };
  }

  async getJobStatus(jobId: string) {
    if (dbCircuitBreaker.isDbAvailable()) {
      try {
        const run = await prisma.graphIndexRun.findUnique({ where: { id: jobId } });
        if (run) return run;
      } catch (err) {
        dbCircuitBreaker.recordError(err);
      }
    }
    return this.inMemoryJobs.get(jobId) || null;
  }

  async listIndexJobs(limit = 12) {
    const safeLimit = Math.min(30, Math.max(1, limit));
    if (dbCircuitBreaker.isDbAvailable()) {
      try {
        const runs = await prisma.graphIndexRun.findMany({
          orderBy: { startedAt: 'desc' },
          take: safeLimit,
        });
        if (runs.length > 0) return runs;
      } catch (err) {
        dbCircuitBreaker.recordError(err);
      }
    }
    return Array.from(this.inMemoryJobs.values()).reverse().slice(0, safeLimit);
  }

  /**
   * Doctor Subgraph Visualization API helper (?q=... or ?entityId=...&hops=2).
   */
  async getSubgraph(params: { query?: string; entityId?: string; hops?: number }) {
    const activeVersion = await this.getActiveGraphVersion();
    const maxHops = Math.min(3, Math.max(1, params.hops ?? 2));

    if (params.entityId) {
      const detail = await this.getEntityDetail(params.entityId);
      if (!detail) {
        return { activeGraphVersion: activeVersion, nodes: [], edges: [], graphPaths: [] };
      }
      const traversal = await graphTraversalService.traverseLocalGraph(detail.entity.canonicalName, {
        maxHops,
        seedLimit: 3,
      });
      return {
        activeGraphVersion: activeVersion,
        source: traversal.source,
        nodes: traversal.visitedNodes,
        edges: traversal.traversedEdges,
        graphPaths: traversal.graphPaths,
      };
    }

    const q = (params.query || '').trim();
    if (!q) {
      const snap = coreGraphSeeder.getCachedSnapshot(activeVersion);
      const topNodes = snap.nodes
        .filter((n) => n.reviewStatus === 'verified')
        .sort((a, b) => b.degree - a.degree)
        .slice(0, 30);
      const topIds = new Set(topNodes.map((n) => n.id));
      const topEdges = snap.edges.filter(
        (e) => e.reviewStatus === 'verified' && topIds.has(e.sourceEntityId) && topIds.has(e.targetEntityId)
      );
      return {
        activeGraphVersion: activeVersion,
        source: 'in_memory' as const,
        nodes: topNodes,
        edges: topEdges,
        graphPaths: [],
      };
    }

    const traversal = await graphTraversalService.traverseLocalGraph(q, { maxHops });
    return {
      activeGraphVersion: activeVersion,
      source: traversal.source,
      nodes: traversal.visitedNodes,
      edges: traversal.traversedEdges,
      graphPaths: traversal.graphPaths,
    };
  }

  async getEntityDetail(entityId: string) {
    if (dbCircuitBreaker.isDbAvailable()) {
      try {
        const entity = await prisma.graphEntity.findFirst({
          where: { id: entityId, reviewStatus: 'verified' },
          include: {
            outgoingRelations: {
              where: { reviewStatus: 'verified' },
              include: { targetEntity: { select: { id: true, canonicalName: true, entityType: true } } },
            },
            incomingRelations: {
              where: { reviewStatus: 'verified' },
              include: { sourceEntity: { select: { id: true, canonicalName: true, entityType: true } } },
            },
            claims: { where: { reviewStatus: 'verified' }, take: 15 },
            chunkMentions: {
              include: {
                chunk: { select: { id: true, collectionType: true, evidenceClass: true, content: true, metadata: true } },
              },
              take: 15,
            },
            communityMembers: {
              include: {
                community: { select: { id: true, communityKey: true, level: true, evidenceScope: true } },
              },
            },
          },
        });
        if (entity) {
          dbCircuitBreaker.recordSuccess();
          return {
            source: 'postgres' as const,
            entity: {
              id: entity.id,
              canonicalName: entity.canonicalName,
              normalizedKey: entity.normalizedKey,
              entityType: entity.entityType,
              description: entity.description,
              aliases: entity.aliases,
              evidenceClass: entity.evidenceClass,
              degree: entity.degree,
            },
            outgoingRelations: entity.outgoingRelations,
            incomingRelations: entity.incomingRelations,
            claims: entity.claims,
            linkedChunks: entity.chunkMentions.map((m) => ({
              id: m.chunk.id,
              collectionType: m.chunk.collectionType,
              evidenceClass: m.chunk.evidenceClass,
              citation: (m.chunk.metadata as any)?.citation || m.chunk.id,
              snippet: m.chunk.content.slice(0, 300),
            })),
            communities: entity.communityMembers.map((cm) => cm.community),
          };
        }
      } catch (err) {
        dbCircuitBreaker.recordError(err);
      }
    }

    const snap = coreGraphSeeder.getCachedSnapshot();
    const node = snap.nodes.find((n) => n.id === entityId && n.reviewStatus === 'verified');
    if (!node) return null;

    const nodeById = new Map(snap.nodes.map((n) => [n.id, n]));
    const outgoing = snap.edges
      .filter((e) => e.reviewStatus === 'verified' && e.sourceEntityId === entityId)
      .map((e) => ({ ...e, targetName: nodeById.get(e.targetEntityId)?.canonicalName || e.targetEntityId }));
    const incoming = snap.edges
      .filter((e) => e.reviewStatus === 'verified' && e.targetEntityId === entityId)
      .map((e) => ({ ...e, sourceName: nodeById.get(e.sourceEntityId)?.canonicalName || e.sourceEntityId }));

    return {
      source: 'in_memory' as const,
      entity: node,
      outgoingRelations: outgoing,
      incomingRelations: incoming,
      claims: [],
      linkedChunks: [],
      communities: [],
    };
  }
}

export const incrementalGraphService = new IncrementalGraphService();
