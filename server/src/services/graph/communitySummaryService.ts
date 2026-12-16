import { prisma } from '../../db/prisma.js';
import { dbCircuitBreaker } from '../../db/circuitBreaker.js';
import { geminiService } from '../geminiService.js';
import { ragService } from '../ragService.js';
import { coreGraphSeeder } from './coreGraphSeeder.js';
import { InMemoryGraphWorkspace } from './graphBuilderService.js';
import {
  HierarchicalCommunityDTO,
  leidenCommunityService,
} from './leidenCommunityService.js';
import { GraphEdgeDTO, GraphNodeDTO } from './types.js';

export const COMMUNITY_SUMMARY_PROMPT_VERSION = 'comm-summary-v1';

export interface CommunityFinding {
  claim: string;
  evidenceClass: 'Class_I' | 'Class_II_A';
  sourceChunkIds: string[];
}

export interface CommunityReportDTO {
  communityId: string;
  communityKey: string;
  level: 0 | 1 | 2;
  parentCommunityId: string | null;
  evidenceScope: 'Class_I' | 'Class_II_A' | 'mixed_verified';
  title: string;
  summary: string;
  keyEntities: string[];
  keyRelations: string[];
  findings: CommunityFinding[];
  rating: number;
  sourceChunkIds: string[];
  embedding?: number[];
  embeddingModel?: string;
  model: string;
  promptVersion: string;
}

export interface RebuildCommunitiesOptions {
  graphVersion?: number;
  useLlm?: boolean;
  skipEmbeddings?: boolean;
  persistToDb?: boolean;
  workspace?: InMemoryGraphWorkspace;
  existingCommunities?: HierarchicalCommunityDTO[];
  targetCommunityIds?: Set<string>;
}

export interface RebuildCommunitiesResult {
  graphVersion: number;
  communitiesTotal: number;
  reportsGenerated: number;
  countsByLevel: { L0: number; L1: number; L2: number };
  reports: CommunityReportDTO[];
  tokensUsed: number;
  persistedToDb: boolean;
}

export class CommunitySummaryService {
  /**
   * Full or dirty-subset Hierarchical Leiden + Bottom-Up Evidence-Isolated Community Summarization (L2 -> L1 -> L0).
   */
  async rebuildCommunitiesAndReports(
    options?: RebuildCommunitiesOptions
  ): Promise<RebuildCommunitiesResult> {
    const graphVersion = options?.graphVersion ?? 1;

    const clusterRes = options?.existingCommunities
      ? {
          communities: options.existingCommunities,
          countsByLevel: {
            L0: options.existingCommunities.filter((c) => c.level === 0).length,
            L1: options.existingCommunities.filter((c) => c.level === 1).length,
            L2: options.existingCommunities.filter((c) => c.level === 2).length,
          },
          persistedToDb: Boolean(options?.persistToDb && dbCircuitBreaker.isDbAvailable()),
        }
      : await leidenCommunityService.buildHierarchicalCommunities({
          graphVersion,
          persistToDb: options?.persistToDb,
          workspace: options?.workspace,
        });

    const { nodes, edges, claimsByEntity, chunksByEntity, useDb } =
      await this.loadVerifiedContext(options);

    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const reportsById = new Map<string, CommunityReportDTO>();
    let tokensUsed = 0;

    let runId: string | null = null;
    if (useDb) {
      try {
        const run = await prisma.graphIndexRun.create({
          data: {
            graphVersion,
            triggerType: 'full_leiden',
            status: 'running',
            promptVersion: COMMUNITY_SUMMARY_PROMPT_VERSION,
            embeddingModel: 'gemini-embedding-001',
          },
        });
        runId = run.id;
      } catch (err) {
        dbCircuitBreaker.recordError(err);
      }
    }

    try {
      const levels: Array<2 | 1 | 0> = [2, 1, 0];

      for (const level of levels) {
        const levelComms = clusterRes.communities.filter((c) => c.level === level);
        for (const comm of levelComms) {
          if (options?.targetCommunityIds && !options.targetCommunityIds.has(comm.id)) {
            continue;
          }

          let report: CommunityReportDTO;
          if (level === 2) {
            const res = await this.summarizeLeafCommunity(
              comm,
              nodeById,
              edges,
              claimsByEntity,
              chunksByEntity,
              options?.useLlm
            );
            report = res.report;
            tokensUsed += res.tokensUsed;
          } else {
            const children = clusterRes.communities
              .filter((c) => c.parentCommunityId === comm.id)
              .map((c) => reportsById.get(c.id))
              .filter((r): r is CommunityReportDTO => Boolean(r));

            const res = await this.summarizeParentCommunity(
              comm,
              children,
              nodeById,
              options?.useLlm
            );
            report = res.report;
            tokensUsed += res.tokensUsed;
          }

          reportsById.set(comm.id, report);
        }
      }

      const reports = Array.from(reportsById.values());

      // Generate 768-d embeddings for all Community Reports in batch
      if (!options?.skipEmbeddings && reports.length > 0) {
        const texts = reports.map((r) => `${r.title} (${r.evidenceScope}): ${r.summary}`);
        const embeddings = await ragService.generateEmbeddingsBatch(texts);
        for (let i = 0; i < reports.length; i++) {
          reports[i]!.embedding = embeddings[i]!.vector;
          reports[i]!.embeddingModel = embeddings[i]!.embeddingModel;
        }
      }

      if (useDb && dbCircuitBreaker.isDbAvailable()) {
        for (const r of reports) {
          await prisma.graphCommunityReport.upsert({
            where: { communityId: r.communityId },
            update: {
              title: r.title,
              summary: r.summary,
              findings: r.findings as any,
              rating: r.rating,
              sourceChunkIds: r.sourceChunkIds,
              model: r.model,
              promptVersion: r.promptVersion,
            },
            create: {
              communityId: r.communityId,
              title: r.title,
              summary: r.summary,
              findings: r.findings as any,
              rating: r.rating,
              sourceChunkIds: r.sourceChunkIds,
              model: r.model,
              promptVersion: r.promptVersion,
            },
          });

          if (r.embedding && r.embedding.length === 768) {
            await prisma.$executeRawUnsafe(
              `UPDATE graph_community_reports SET embedding = $1::vector WHERE "communityId" = $2`,
              `[${r.embedding.join(',')}]`,
              r.communityId
            );
          }

          await prisma.graphCommunity.update({
            where: { id: r.communityId },
            data: { isDirty: false },
          }).catch(() => {});
        }
      }

      if (runId) {
        await prisma.graphIndexRun.update({
          where: { id: runId },
          data: {
            status: 'completed',
            tokensUsed,
            stats: {
              communitiesTotal: clusterRes.communities.length,
              reportsGenerated: reports.length,
              countsByLevel: clusterRes.countsByLevel,
            } as any,
            completedAt: new Date(),
          },
        });
      }

      return {
        graphVersion,
        communitiesTotal: clusterRes.communities.length,
        reportsGenerated: reports.length,
        countsByLevel: clusterRes.countsByLevel,
        reports,
        tokensUsed,
        persistedToDb: Boolean(useDb && dbCircuitBreaker.isDbAvailable()),
      };
    } catch (err: any) {
      dbCircuitBreaker.recordError(err);
      if (runId) {
        await prisma.graphIndexRun
          .update({
            where: { id: runId },
            data: { status: 'failed', errorMessage: String(err?.message || err), completedAt: new Date() },
          })
          .catch(() => {});
      }
      throw err;
    }
  }

  private async summarizeLeafCommunity(
    comm: HierarchicalCommunityDTO,
    nodeById: Map<string, GraphNodeDTO>,
    allEdges: GraphEdgeDTO[],
    claimsByEntity: Map<string, Array<{ statement: string; chunkId: string; evidenceClass: string }>>,
    chunksByEntity: Map<string, string[]>,
    useLlm?: boolean
  ): Promise<{ report: CommunityReportDTO; tokensUsed: number }> {
    const members = comm.memberEntityIds
      .map((id) => nodeById.get(id))
      .filter((n): n is GraphNodeDTO => Boolean(n && n.reviewStatus === 'verified' && !n.evidenceClass.includes('Class_II_B')));

    const memberSet = new Set(members.map((m) => m.id));
    const internalEdges = allEdges
      .filter(
        (e) =>
          e.reviewStatus === 'verified' &&
          !e.evidenceClass.includes('Class_II_B') &&
          memberSet.has(e.sourceEntityId) &&
          memberSet.has(e.targetEntityId)
      )
      .sort((a, b) => b.weight - a.weight);

    const sourceChunkSet = new Set<string>();
    for (const m of members) {
      for (const cid of chunksByEntity.get(m.id) || []) sourceChunkSet.add(cid);
    }
    for (const e of internalEdges) {
      for (const cid of e.sourceChunkIds) sourceChunkSet.add(cid);
    }

    const classIEntities = members.filter((m) => m.evidenceClass.startsWith('Class_I_'));
    const classIIAEntities = members.filter((m) => m.evidenceClass.startsWith('Class_II_A'));

    const shouldUseLlm = useLlm !== false && geminiService.isConfigured() && process.env.NODE_ENV !== 'test';
    if (shouldUseLlm) {
      try {
        const entityLines = members
          .slice(0, 18)
          .map((m) => `- ${m.canonicalName} [${m.entityType} | ${m.evidenceClass}]: ${m.description.slice(0, 180)}`)
          .join('\n');
        const edgeLines = internalEdges
          .slice(0, 20)
          .map((e) => {
            const s = nodeById.get(e.sourceEntityId)?.canonicalName || e.sourceEntityId;
            const t = nodeById.get(e.targetEntityId)?.canonicalName || e.targetEntityId;
            return `- ${s} --${e.relationType}(w=${e.weight})--> ${t}: ${e.description.slice(0, 140)}`;
          })
          .join('\n');
        const claimLines = members
          .flatMap((m) => (claimsByEntity.get(m.id) || []).map((c) => `- [${c.evidenceClass} | chunk:${c.chunkId}] ${m.canonicalName}: ${c.statement}`))
          .slice(0, 12)
          .join('\n');

        const prompt = `Summarize this verified clinical/Electropathy knowledge community (${comm.communityKey}, scope=${comm.evidenceScope}).
CRITICAL: Keep Class I (standard clinical/safety) strictly separated from Class II-A (Electropathy) in findings[].
ENTITIES:\n${entityLines}\nRELATIONS:\n${edgeLines || 'None'}\nCLAIMS:\n${claimLines || 'None'}
JSON_SCHEMA:{"title":str,"summary":str,"findings":[{"claim":str,"evidenceClass":"Class_I|Class_II_A","sourceChunkIds":[str]}],"rating":number}`;

        const res = await geminiService.generateStructuredJson<{
          title: string;
          summary: string;
          findings: CommunityFinding[];
          rating: number;
        }>(
          prompt,
          'You synthesize verified biomedical & Electropathy graph communities. Never invent entities, percentages, or unverified claims.',
          undefined,
          { model: 'gemini-2.5-flash', maxOutputTokens: 900 }
        );

        const safeFindings = (res.data?.findings || [])
          .filter((f) => f?.claim)
          .slice(0, 8)
          .map((f) => ({
            claim: String(f.claim).slice(0, 320),
            evidenceClass: (f.evidenceClass === 'Class_I' ? 'Class_I' : 'Class_II_A') as 'Class_I' | 'Class_II_A',
            sourceChunkIds: Array.isArray(f.sourceChunkIds) && f.sourceChunkIds.length > 0
              ? f.sourceChunkIds.filter((id) => sourceChunkSet.has(id))
              : Array.from(sourceChunkSet).slice(0, 3),
          }));

        return {
          tokensUsed: res.usage?.totalTokens || 0,
          report: {
            communityId: comm.id,
            communityKey: comm.communityKey,
            level: comm.level,
            parentCommunityId: comm.parentCommunityId,
            evidenceScope: comm.evidenceScope,
            title: String(res.data?.title || this.buildCommunityTitle(members)).slice(0, 120),
            summary: String(res.data?.summary || '').slice(0, 1200),
            keyEntities: members.slice(0, 8).map((m) => m.canonicalName),
            keyRelations: internalEdges.slice(0, 6).map((e) => {
              const s = nodeById.get(e.sourceEntityId)?.canonicalName || '';
              const t = nodeById.get(e.targetEntityId)?.canonicalName || '';
              return `${s} --${e.relationType}--> ${t}`;
            }),
            findings: safeFindings,
            rating: Math.min(10, Math.max(1, Number(res.data?.rating || 6))),
            sourceChunkIds: Array.from(sourceChunkSet),
            model: res.model,
            promptVersion: COMMUNITY_SUMMARY_PROMPT_VERSION,
          },
        };
      } catch {
        // Fall through to deterministic synthesis
      }
    }

    // Deterministic bottom-up leaf synthesis (zero-hallucination, evidence-isolated)
    const title = this.buildCommunityTitle(members);
    const findings: CommunityFinding[] = [];
    const chunkList = Array.from(sourceChunkSet);

    if (classIEntities.length > 0) {
      findings.push({
        claim: `Class I Clinical & Safety Scope (${classIEntities.length} entities): ${classIEntities
          .slice(0, 5)
          .map((e) => e.canonicalName)
          .join(', ')}.`,
        evidenceClass: 'Class_I',
        sourceChunkIds: chunkList.slice(0, 4),
      });
    }

    if (classIIAEntities.length > 0) {
      findings.push({
        claim: `Class II-A Electropathy Scope (${classIIAEntities.length} entities): ${classIIAEntities
          .slice(0, 5)
          .map((e) => e.canonicalName)
          .join(', ')}.`,
        evidenceClass: 'Class_II_A',
        sourceChunkIds: chunkList.slice(0, 4),
      });
    }

    for (const m of members.slice(0, 4)) {
      for (const c of (claimsByEntity.get(m.id) || []).slice(0, 2)) {
        findings.push({
          claim: `${m.canonicalName}: ${c.statement}`,
          evidenceClass: c.evidenceClass.startsWith('Class_I_') ? 'Class_I' : 'Class_II_A',
          sourceChunkIds: c.chunkId ? [c.chunkId] : chunkList.slice(0, 2),
        });
      }
    }

    const topRelSummaries = internalEdges.slice(0, 5).map((e) => {
      const s = nodeById.get(e.sourceEntityId)?.canonicalName || '';
      const t = nodeById.get(e.targetEntityId)?.canonicalName || '';
      return `${s} [${e.relationType}] ${t}`;
    });

    const hasSafetyNodes = members.some(
      (m) => m.entityType === 'RED_FLAG' || m.entityType === 'CONTRAINDICATION'
    );
    const rating = Math.min(10, Math.round((4.5 + (hasSafetyNodes ? 3.2 : 0) + Math.min(2.3, members.length * 0.15)) * 10) / 10);

    const summaryParts = [
      `Domain cluster "${title}" (${members.length} verified entities, ${internalEdges.length} relations; Scope: ${comm.evidenceScope}).`,
      classIEntities.length > 0
        ? `Class I Clinical/Safety: ${classIEntities.slice(0, 4).map((e) => e.canonicalName).join(', ')}.`
        : '',
      classIIAEntities.length > 0
        ? `Class II-A Electropathy: ${classIIAEntities.slice(0, 4).map((e) => e.canonicalName).join(', ')}.`
        : '',
      topRelSummaries.length > 0 ? `Key pathways: ${topRelSummaries.join('; ')}.` : '',
    ].filter(Boolean);

    return {
      tokensUsed: 0,
      report: {
        communityId: comm.id,
        communityKey: comm.communityKey,
        level: comm.level,
        parentCommunityId: comm.parentCommunityId,
        evidenceScope: comm.evidenceScope,
        title,
        summary: summaryParts.join(' '),
        keyEntities: members.slice(0, 8).map((m) => m.canonicalName),
        keyRelations: topRelSummaries,
        findings: findings.slice(0, 8),
        rating,
        sourceChunkIds: chunkList,
        model: 'deterministic-community-synthesizer',
        promptVersion: COMMUNITY_SUMMARY_PROMPT_VERSION,
      },
    };
  }

  private async summarizeParentCommunity(
    comm: HierarchicalCommunityDTO,
    children: CommunityReportDTO[],
    nodeById: Map<string, GraphNodeDTO>,
    useLlm?: boolean
  ): Promise<{ report: CommunityReportDTO; tokensUsed: number }> {
    const allChunks = Array.from(new Set(children.flatMap((c) => c.sourceChunkIds)));
    const allKeyEntities = Array.from(new Set(children.flatMap((c) => c.keyEntities))).slice(0, 10);
    const allKeyRels = Array.from(new Set(children.flatMap((c) => c.keyRelations))).slice(0, 8);
    const mergedFindings = children.flatMap((c) => c.findings).slice(0, 10);

    const shouldUseLlm =
      useLlm !== false &&
      children.length > 1 &&
      geminiService.isConfigured() &&
      process.env.NODE_ENV !== 'test';

    if (shouldUseLlm) {
      try {
        const childText = children
          .slice(0, 12)
          .map((c, idx) => `[${idx + 1}] ${c.title} (Rating ${c.rating}, Scope ${c.evidenceScope}): ${c.summary}`)
          .join('\n');

        const res = await geminiService.generateStructuredJson<{
          title: string;
          summary: string;
          rating: number;
        }>(
          `Synthesize a Level-${comm.level} parent community report from these child reports (${comm.communityKey}):\n${childText}\nPreserve Class I vs Class II-A distinction. JSON_SCHEMA:{"title":str,"summary":str,"rating":number}`,
          'You synthesize hierarchical clinical & Electropathy community reports from child summaries.',
          undefined,
          { model: 'gemini-2.5-flash', maxOutputTokens: 700 }
        );

        return {
          tokensUsed: res.usage?.totalTokens || 0,
          report: {
            communityId: comm.id,
            communityKey: comm.communityKey,
            level: comm.level,
            parentCommunityId: comm.parentCommunityId,
            evidenceScope: comm.evidenceScope,
            title: String(res.data?.title || this.buildParentTitle(comm, children, nodeById)).slice(0, 120),
            summary: String(res.data?.summary || '').slice(0, 1400),
            keyEntities: allKeyEntities,
            keyRelations: allKeyRels,
            findings: mergedFindings,
            rating: Math.min(10, Math.max(1, Number(res.data?.rating || 7))),
            sourceChunkIds: allChunks,
            model: res.model,
            promptVersion: COMMUNITY_SUMMARY_PROMPT_VERSION,
          },
        };
      } catch {
        // Deterministic parent aggregation fallback
      }
    }

    const title = this.buildParentTitle(comm, children, nodeById);
    const maxRating = children.reduce((mx, c) => Math.max(mx, c.rating), 5.0);
    const summary =
      children.length === 1
        ? children[0]!.summary
        : `Level-${comm.level} ${title} aggregating ${children.length} sub-communities (${comm.size} entities; Scope: ${comm.evidenceScope}). Sub-themes: ${children
            .slice(0, 5)
            .map((c) => c.title)
            .join('; ')}.`;

    return {
      tokensUsed: 0,
      report: {
        communityId: comm.id,
        communityKey: comm.communityKey,
        level: comm.level,
        parentCommunityId: comm.parentCommunityId,
        evidenceScope: comm.evidenceScope,
        title,
        summary,
        keyEntities: allKeyEntities,
        keyRelations: allKeyRels,
        findings: mergedFindings,
        rating: maxRating,
        sourceChunkIds: allChunks,
        model: 'deterministic-community-synthesizer',
        promptVersion: COMMUNITY_SUMMARY_PROMPT_VERSION,
      },
    };
  }

  private buildCommunityTitle(members: GraphNodeDTO[]): string {
    const priorityOrder = [
      'RED_FLAG',
      'CONTRAINDICATION',
      'PHYSIOLOGICAL_STATE',
      'DISEASE',
      'REMEDY',
      'ELECTRICITY',
      'ORGAN_SYSTEM',
      'SYMPTOM',
    ];
    const sorted = [...members].sort(
      (a, b) =>
        (priorityOrder.indexOf(a.entityType) === -1 ? 99 : priorityOrder.indexOf(a.entityType)) -
          (priorityOrder.indexOf(b.entityType) === -1 ? 99 : priorityOrder.indexOf(b.entityType)) ||
        b.degree - a.degree
    );
    const topNames = sorted.slice(0, 2).map((m) => m.canonicalName.split('(')[0]!.trim());
    return topNames.length > 0 ? topNames.join(' & ') : 'Clinical Domain Cluster';
  }

  private buildParentTitle(
    comm: HierarchicalCommunityDTO,
    children: CommunityReportDTO[],
    nodeById: Map<string, GraphNodeDTO>
  ): string {
    if (children.length > 0) {
      return children
        .slice(0, 2)
        .map((c) => c.title.split('&')[0]!.trim())
        .join(' & ');
    }
    const members = comm.memberEntityIds
      .map((id) => nodeById.get(id))
      .filter((n): n is GraphNodeDTO => Boolean(n));
    return this.buildCommunityTitle(members);
  }

  private async loadVerifiedContext(options?: RebuildCommunitiesOptions): Promise<{
    nodes: GraphNodeDTO[];
    edges: GraphEdgeDTO[];
    claimsByEntity: Map<string, Array<{ statement: string; chunkId: string; evidenceClass: string }>>;
    chunksByEntity: Map<string, string[]>;
    useDb: boolean;
  }> {
    const claimsByEntity = new Map<string, Array<{ statement: string; chunkId: string; evidenceClass: string }>>();
    const chunksByEntity = new Map<string, string[]>();

    if (options?.workspace) {
      for (const c of options.workspace.claims) {
        if (c.reviewStatus !== 'verified') continue;
        const list = claimsByEntity.get(c.subjectEntityId) || [];
        list.push({ statement: c.statement, chunkId: c.chunkId, evidenceClass: c.evidenceClass });
        claimsByEntity.set(c.subjectEntityId, list);
      }
      for (const m of options.workspace.mentions) {
        const list = chunksByEntity.get(m.entityId) || [];
        if (!list.includes(m.chunkId)) list.push(m.chunkId);
        chunksByEntity.set(m.entityId, list);
      }
      return {
        nodes: options.workspace.nodes.filter((n) => n.reviewStatus === 'verified'),
        edges: options.workspace.edges.filter((e) => e.reviewStatus === 'verified'),
        claimsByEntity,
        chunksByEntity,
        useDb: false,
      };
    }

    if (options?.persistToDb !== false && dbCircuitBreaker.isDbAvailable()) {
      try {
        const [dbNodes, dbEdges, dbClaims, dbMentions] = await Promise.all([
          prisma.graphEntity.findMany({ where: { reviewStatus: 'verified' } }),
          prisma.graphRelation.findMany({ where: { reviewStatus: 'verified' } }),
          prisma.graphClaim.findMany({ where: { reviewStatus: 'verified' } }),
          prisma.graphChunkMention.findMany({
            where: { chunk: { reviewStatus: 'verified', isApproved: true, isEnabled: true } },
          }),
        ]);

        if (dbNodes.length > 0) {
          dbCircuitBreaker.recordSuccess();
          for (const c of dbClaims) {
            const list = claimsByEntity.get(c.subjectEntityId) || [];
            list.push({ statement: c.statement, chunkId: c.chunkId || '', evidenceClass: c.evidenceClass });
            claimsByEntity.set(c.subjectEntityId, list);
          }
          for (const m of dbMentions) {
            const list = chunksByEntity.get(m.entityId) || [];
            if (!list.includes(m.chunkId)) list.push(m.chunkId);
            chunksByEntity.set(m.entityId, list);
          }
          return {
            nodes: dbNodes.map((n) => ({
              id: n.id,
              canonicalName: n.canonicalName,
              normalizedKey: n.normalizedKey,
              entityType: n.entityType as any,
              description: n.description,
              aliases: Array.isArray(n.aliases) ? (n.aliases as string[]) : [],
              evidenceClass: n.evidenceClass,
              reviewStatus: n.reviewStatus as any,
              degree: n.degree,
              isHubSuppressed: n.isHubSuppressed,
              metadata: (n.metadata as Record<string, any>) || {},
              graphVersion: n.graphVersion,
            })),
            edges: dbEdges.map((e) => ({
              id: e.id,
              sourceEntityId: e.sourceEntityId,
              targetEntityId: e.targetEntityId,
              relationType: e.relationType as any,
              description: e.description,
              weight: e.weight,
              confidence: e.confidence,
              evidenceClass: e.evidenceClass,
              reviewStatus: e.reviewStatus as any,
              sourceChunkIds: Array.isArray(e.sourceChunkIds) ? (e.sourceChunkIds as string[]) : [],
              sourceDocIds: Array.isArray(e.sourceDocIds) ? (e.sourceDocIds as string[]) : [],
              metadata: (e.metadata as Record<string, any>) || {},
              graphVersion: e.graphVersion,
            })),
            claimsByEntity,
            chunksByEntity,
            useDb: true,
          };
        }
      } catch (err) {
        dbCircuitBreaker.recordError(err);
      }
    }

    const snap = coreGraphSeeder.getCachedSnapshot(options?.graphVersion ?? 1);
    return {
      nodes: snap.nodes.filter((n) => n.reviewStatus === 'verified'),
      edges: snap.edges.filter((e) => e.reviewStatus === 'verified'),
      claimsByEntity,
      chunksByEntity,
      useDb: false,
    };
  }
}

export const communitySummaryService = new CommunitySummaryService();
