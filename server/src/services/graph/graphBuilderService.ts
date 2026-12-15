import crypto from 'crypto';
import { prisma } from '../../db/prisma.js';
import { dbCircuitBreaker } from '../../db/circuitBreaker.js';
import { coreGraphSeeder } from './coreGraphSeeder.js';
import { entityResolutionService } from './entityResolutionService.js';
import {
  GraphEdgeDTO,
  GraphEntityType,
  GraphNodeDTO,
  GraphRelationType,
  GraphReviewStatus,
} from './types.js';

export interface ExtractedEntityInput {
  name: string;
  type: GraphEntityType;
  description: string;
  aliases?: string[];
  code?: string;
}

export interface ExtractedRelationInput {
  source: string;
  target: string;
  type: GraphRelationType;
  description: string;
  strength?: number;
}

export interface ExtractedClaimInput {
  subject: string;
  statement: string;
  date?: string;
}

export interface ExtractedGraphPayload {
  entities: ExtractedEntityInput[];
  relations: ExtractedRelationInput[];
  claims: ExtractedClaimInput[];
}

export interface ChunkGraphUpsertContext {
  chunkId: string;
  documentId: string;
  evidenceClass: string;
  reviewStatus: GraphReviewStatus;
  graphVersion?: number;
  persistToDb?: boolean;
  allowLlmAdjudication?: boolean;
}

export interface GraphUpsertStats {
  entitiesCreated: number;
  entitiesMerged: number;
  relationsUpserted: number;
  claimsCreated: number;
  mentionsLinked: number;
  persistedToDb: boolean;
}

export class InMemoryGraphWorkspace {
  public nodes: GraphNodeDTO[] = [];
  public edges: GraphEdgeDTO[] = [];
  public mentions: Array<{ chunkId: string; entityId: string; mentionCount: number }> = [];
  public claims: Array<{
    id: string;
    subjectEntityId: string;
    chunkId: string;
    statement: string;
    claimDate?: string;
    evidenceClass: string;
    reviewStatus: GraphReviewStatus;
  }> = [];

  constructor(seedFromCore = true) {
    if (seedFromCore) {
      const snap = coreGraphSeeder.buildCoreGraphSnapshot(1);
      this.nodes = snap.nodes.map((n) => ({ ...n, aliases: [...n.aliases] }));
      this.edges = snap.edges.map((e) => ({
        ...e,
        sourceChunkIds: [...e.sourceChunkIds],
        sourceDocIds: [...e.sourceDocIds],
      }));
    }
  }
}

function stableId(seed: string): string {
  const hex = crypto.createHash('sha1').update(seed).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-b${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export class GraphBuilderService {
  /**
   * Resolves extracted entities/relations/claims and upserts them with full chunk/doc provenance.
   * Supports both PostgreSQL persistence and an isolated InMemoryGraphWorkspace.
   */
  async upsertExtractedChunkGraph(
    payload: ExtractedGraphPayload,
    ctx: ChunkGraphUpsertContext,
    workspace?: InMemoryGraphWorkspace
  ): Promise<GraphUpsertStats> {
    const graphVersion = ctx.graphVersion ?? 1;
    const stats: GraphUpsertStats = {
      entitiesCreated: 0,
      entitiesMerged: 0,
      relationsUpserted: 0,
      claimsCreated: 0,
      mentionsLinked: 0,
      persistedToDb: false,
    };

    if (!payload.entities.length && !payload.relations.length && !payload.claims.length) {
      return stats;
    }

    const useDb = Boolean(ctx.persistToDb !== false && !workspace && dbCircuitBreaker.isDbAvailable());
    const pool = useDb ? await this.loadDbEntityPool() : (workspace?.nodes || []);

    const neighborMap = new Map<string, Set<string>>();
    if (!useDb && workspace) {
      for (const e of workspace.edges) {
        const sSet = neighborMap.get(e.sourceEntityId) || new Set<string>();
        sSet.add(e.targetEntityId);
        neighborMap.set(e.sourceEntityId, sSet);
      }
    }

    // Resolve each extracted entity to a concrete Node (existing merged or newly created)
    const resolvedByRawName = new Map<string, GraphNodeDTO>();
    const touchedEntityIds = new Set<string>();

    for (const ent of payload.entities) {
      const decision = await entityResolutionService.resolveEntity(
        {
          name: ent.name,
          entityType: ent.type,
          description: ent.description,
          aliases: ent.aliases,
          code: ent.code,
        },
        pool,
        { allowLlmAdjudication: ctx.allowLlmAdjudication, neighborMap }
      );

      let targetNode: GraphNodeDTO;
      if (decision.matchedExisting) {
        targetNode = decision.matchedExisting;
        targetNode.aliases = decision.mergedAliases;
        targetNode.description = decision.mergedDescription;
        targetNode.isHubSuppressed = decision.isHubSuppressed;
        stats.entitiesMerged++;

        if (useDb) {
          await prisma.graphEntity.update({
            where: { id: targetNode.id },
            data: {
              aliases: targetNode.aliases,
              description: targetNode.description,
              isHubSuppressed: targetNode.isHubSuppressed,
            },
          });
        }
      } else {
        const newNode: GraphNodeDTO = {
          id: stableId(`ent:${ent.type}:${decision.normalizedKey}`),
          canonicalName: decision.canonicalName,
          normalizedKey: decision.normalizedKey,
          entityType: ent.type,
          description: decision.mergedDescription,
          aliases: decision.mergedAliases,
          evidenceClass: ctx.evidenceClass,
          reviewStatus: ctx.reviewStatus,
          degree: 0,
          isHubSuppressed: decision.isHubSuppressed,
          metadata: ent.code ? { code: ent.code } : {},
          graphVersion,
        };

        if (useDb) {
          const dbEnt = await prisma.graphEntity.upsert({
            where: {
              normalizedKey_entityType: {
                normalizedKey: newNode.normalizedKey,
                entityType: newNode.entityType,
              },
            },
            update: {
              aliases: newNode.aliases,
              description: newNode.description,
            },
            create: {
              id: newNode.id,
              canonicalName: newNode.canonicalName,
              normalizedKey: newNode.normalizedKey,
              entityType: newNode.entityType,
              description: newNode.description,
              aliases: newNode.aliases,
              evidenceClass: newNode.evidenceClass,
              reviewStatus: newNode.reviewStatus,
              degree: 0,
              isHubSuppressed: newNode.isHubSuppressed,
              metadata: newNode.metadata || {},
              graphVersion,
            },
          });
          newNode.id = dbEnt.id;
        }

        pool.push(newNode);
        targetNode = newNode;
        stats.entitiesCreated++;
      }

      resolvedByRawName.set(ent.name.trim().toLowerCase(), targetNode);
      if (ent.code) {
        resolvedByRawName.set(ent.code.trim().toLowerCase(), targetNode);
      }
      touchedEntityIds.add(targetNode.id);

      // Link Chunk -> Entity (MENTIONS)
      if (useDb) {
        await prisma.graphChunkMention.upsert({
          where: { chunkId_entityId: { chunkId: ctx.chunkId, entityId: targetNode.id } },
          update: { mentionCount: { increment: 1 } },
          create: { chunkId: ctx.chunkId, entityId: targetNode.id, mentionCount: 1, confidence: 1.0 },
        });
      } else if (workspace) {
        const existingM = workspace.mentions.find(
          (m) => m.chunkId === ctx.chunkId && m.entityId === targetNode.id
        );
        if (existingM) existingM.mentionCount++;
        else workspace.mentions.push({ chunkId: ctx.chunkId, entityId: targetNode.id, mentionCount: 1 });
      }
      stats.mentionsLinked++;
    }

    // Helper to look up a relation/claim endpoint by raw name or already-seeded pool
    const findEndpoint = (rawName: string): GraphNodeDTO | undefined => {
      const lower = rawName.trim().toLowerCase();
      if (resolvedByRawName.has(lower)) return resolvedByRawName.get(lower);
      const normKey = entityResolutionService.canonicalizeKey(rawName);
      return pool.find(
        (n) =>
          n.normalizedKey === normKey ||
          n.canonicalName.toLowerCase() === lower ||
          n.aliases.some((a) => a.toLowerCase() === lower)
      );
    };

    // Upsert Relations with provenance aggregation
    for (const rel of payload.relations) {
      const src = findEndpoint(rel.source);
      const tgt = findEndpoint(rel.target);
      if (!src || !tgt || src.id === tgt.id) continue;

      const addedWeight = Math.min(3.0, Math.max(0.5, (rel.strength ?? 7) / 5));

      if (useDb) {
        const existingRel = await prisma.graphRelation.findUnique({
          where: {
            sourceEntityId_targetEntityId_relationType: {
              sourceEntityId: src.id,
              targetEntityId: tgt.id,
              relationType: rel.type,
            },
          },
        });

        if (existingRel) {
          const prevChunks = Array.isArray(existingRel.sourceChunkIds)
            ? (existingRel.sourceChunkIds as string[])
            : [];
          const prevDocs = Array.isArray(existingRel.sourceDocIds)
            ? (existingRel.sourceDocIds as string[])
            : [];
          const mergedChunks = Array.from(new Set([...prevChunks, ctx.chunkId]));
          const mergedDocs = Array.from(new Set([...prevDocs, ctx.documentId]));
          const mergedDesc =
            rel.description.length > existingRel.description.length &&
            !existingRel.description.toLowerCase().includes(rel.description.slice(0, 35).toLowerCase())
              ? `${existingRel.description}; ${rel.description}`.slice(0, 1000)
              : existingRel.description;

          await prisma.graphRelation.update({
            where: { id: existingRel.id },
            data: {
              weight: Math.round((existingRel.weight + addedWeight) * 100) / 100,
              description: mergedDesc,
              sourceChunkIds: mergedChunks,
              sourceDocIds: mergedDocs,
              reviewStatus:
                existingRel.reviewStatus === 'verified' || ctx.reviewStatus === 'verified'
                  ? 'verified'
                  : ctx.reviewStatus,
            },
          });
        } else {
          await prisma.graphRelation.create({
            data: {
              sourceEntityId: src.id,
              targetEntityId: tgt.id,
              relationType: rel.type,
              description: rel.description,
              weight: addedWeight,
              confidence: 0.9,
              evidenceClass: ctx.evidenceClass,
              reviewStatus: ctx.reviewStatus,
              sourceChunkIds: [ctx.chunkId],
              sourceDocIds: [ctx.documentId],
              graphVersion,
            },
          });
        }
      } else if (workspace) {
        const existingEdge = workspace.edges.find(
          (e) => e.sourceEntityId === src.id && e.targetEntityId === tgt.id && e.relationType === rel.type
        );
        if (existingEdge) {
          existingEdge.weight = Math.round((existingEdge.weight + addedWeight) * 100) / 100;
          if (!existingEdge.sourceChunkIds.includes(ctx.chunkId)) existingEdge.sourceChunkIds.push(ctx.chunkId);
          if (!existingEdge.sourceDocIds.includes(ctx.documentId)) existingEdge.sourceDocIds.push(ctx.documentId);
        } else {
          workspace.edges.push({
            id: stableId(`edge:${src.id}:${tgt.id}:${rel.type}`),
            sourceEntityId: src.id,
            targetEntityId: tgt.id,
            relationType: rel.type,
            description: rel.description,
            weight: addedWeight,
            confidence: 0.9,
            evidenceClass: ctx.evidenceClass,
            reviewStatus: ctx.reviewStatus,
            sourceChunkIds: [ctx.chunkId],
            sourceDocIds: [ctx.documentId],
            graphVersion,
          });
        }
      }

      touchedEntityIds.add(src.id);
      touchedEntityIds.add(tgt.id);
      stats.relationsUpserted++;
    }

    // Create Verifiable Claims
    for (const claim of payload.claims) {
      const subj = findEndpoint(claim.subject);
      if (!subj || !claim.statement?.trim()) continue;

      if (useDb) {
        await prisma.graphClaim.create({
          data: {
            subjectEntityId: subj.id,
            chunkId: ctx.chunkId,
            statement: claim.statement.trim(),
            claimDate: claim.date || null,
            evidenceClass: ctx.evidenceClass,
            reviewStatus: ctx.reviewStatus,
            confidence: 0.9,
          },
        });
      } else if (workspace) {
        workspace.claims.push({
          id: stableId(`claim:${subj.id}:${ctx.chunkId}:${claim.statement.slice(0, 32)}`),
          subjectEntityId: subj.id,
          chunkId: ctx.chunkId,
          statement: claim.statement.trim(),
          claimDate: claim.date,
          evidenceClass: ctx.evidenceClass,
          reviewStatus: ctx.reviewStatus,
        });
      }
      stats.claimsCreated++;
    }

    // Recompute degrees on touched nodes for hub-damping accuracy
    if (useDb) {
      for (const entityId of touchedEntityIds) {
        const deg = await prisma.graphRelation.count({
          where: {
            reviewStatus: 'verified',
            OR: [{ sourceEntityId: entityId }, { targetEntityId: entityId }],
          },
        });
        await prisma.graphEntity.update({ where: { id: entityId }, data: { degree: deg } }).catch(() => {});
      }
      stats.persistedToDb = true;
    } else if (workspace) {
      for (const entityId of touchedEntityIds) {
        const deg = workspace.edges.filter(
          (e) => e.reviewStatus === 'verified' && (e.sourceEntityId === entityId || e.targetEntityId === entityId)
        ).length;
        const node = workspace.nodes.find((n) => n.id === entityId);
        if (node) node.degree = deg;
      }
    }

    return stats;
  }

  private async loadDbEntityPool(): Promise<GraphNodeDTO[]> {
    try {
      const rows = await prisma.graphEntity.findMany();
      dbCircuitBreaker.recordSuccess();
      return rows.map((n) => ({
        id: n.id,
        canonicalName: n.canonicalName,
        normalizedKey: n.normalizedKey,
        entityType: n.entityType as GraphEntityType,
        description: n.description,
        aliases: Array.isArray(n.aliases) ? (n.aliases as string[]) : [],
        evidenceClass: n.evidenceClass,
        reviewStatus: n.reviewStatus as GraphReviewStatus,
        degree: n.degree,
        isHubSuppressed: n.isHubSuppressed,
        metadata: (n.metadata as Record<string, any>) || {},
        embeddingModel: n.embeddingModel || undefined,
        graphVersion: n.graphVersion,
      }));
    } catch (err) {
      dbCircuitBreaker.recordError(err);
      return [];
    }
  }
}

export const graphBuilderService = new GraphBuilderService();
