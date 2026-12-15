import { prisma } from '../../db/prisma.js';
import { dbCircuitBreaker } from '../../db/circuitBreaker.js';
import { HybridChunkResult, ragService } from '../ragService.js';
import { CommunityReportDTO } from './communitySummaryService.js';
import { graphTraversalService, LocalTraversalOptions } from './graphTraversalService.js';
import { GraphEdgeDTO, GraphNodeDTO, GraphPathDTO } from './types.js';

export interface LocalRetrievalOptions extends LocalTraversalOptions {
  limit?: number;
  collectionTypes?: string[];
  skipHybridSearch?: boolean;
  inMemoryReports?: CommunityReportDTO[];
}

export interface LocalRetrievalResult {
  chunks: HybridChunkResult[];
  entities: Array<GraphNodeDTO & { hopDistance: number; relevanceScore: number }>;
  relations: GraphEdgeDTO[];
  graphPaths: GraphPathDTO[];
  communityReports: CommunityReportDTO[];
  abstained: boolean;
  abstentionReason?: string;
  timingMs: { traversal: number; hybrid: number; rerank: number };
}

function tokenSet(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\u0900-\u097f]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3)
  );
}

function jaccardSim(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const t of a) {
    if (b.has(t)) inter++;
  }
  return inter / (a.size + b.size - inter);
}

export class LocalGraphRetriever {
  /**
   * Local Graph + Hybrid Retrieval:
   * 1. Parallel bounded 1-2 hop graph traversal + pgvector/FTS hybridSearch
   * 2. RRF fusion of graph-linked chunks and hybrid chunks
   * 3. Seed-entity L2/L1 community report attachment
   * 4. MMR diversity + clinical priority reranking
   */
  async retrieve(query: string, options?: LocalRetrievalOptions): Promise<LocalRetrievalResult> {
    const limit = Math.min(15, Math.max(1, options?.limit ?? 6));
    const t0 = Date.now();

    const traversalPromise = graphTraversalService.traverseLocalGraph(query, {
      maxHops: options?.maxHops ?? 2,
      seedLimit: options?.seedLimit ?? 8,
      maxVisitedNodes: options?.maxVisitedNodes ?? 40,
      minEdgeWeight: options?.minEdgeWeight ?? 0.5,
      useInMemoryOnly: options?.useInMemoryOnly,
    });

    const hybridPromise =
      options?.skipHybridSearch || !dbCircuitBreaker.isDbAvailable()
        ? Promise.resolve({ chunks: [] as HybridChunkResult[], abstained: true, abstentionReason: undefined })
        : ragService
            .hybridSearch(query, {
              limit: Math.max(limit * 2, 10),
              collectionTypes: options?.collectionTypes,
            })
            .catch(() => ({ chunks: [] as HybridChunkResult[], abstained: true, abstentionReason: undefined }));

    const [graphRes, hybridRes] = await Promise.all([traversalPromise, hybridPromise]);
    const tAfterParallel = Date.now();

    // Fuse graph-linked chunks and hybrid vector/FTS chunks via Reciprocal Rank Fusion (RRF)
    const fusedById = new Map<
      string,
      { chunk: HybridChunkResult; rrfScore: number; tokens: Set<string> }
    >();

    hybridRes.chunks.forEach((c, idx) => {
      fusedById.set(c.id, {
        chunk: { ...c },
        rrfScore: 1.15 / (60 + idx + 1),
        tokens: tokenSet(c.content),
      });
    });

    graphRes.linkedChunks.forEach((gc, idx) => {
      const existing = fusedById.get(gc.chunkId);
      const graphBoost = 1.05 / (60 + idx + 1);
      if (existing) {
        existing.rrfScore += graphBoost;
      } else {
        fusedById.set(gc.chunkId, {
          chunk: {
            id: gc.chunkId,
            documentId: 'graph-linked',
            collectionType: gc.collectionType,
            evidenceClass: gc.evidenceClass,
            reviewStatus: 'verified',
            category: gc.collectionType,
            content: gc.content,
            citation: gc.citation,
            score: graphBoost,
            metadata: { linkedEntityIds: gc.linkedEntityIds },
          },
          rrfScore: graphBoost,
          tokens: tokenSet(gc.content),
        });
      }
    });

    // Apply clinical safety & evidence priority boosts + MMR diversity selection
    const candidates = Array.from(fusedById.values()).map((entry) => {
      let mult = 1.0;
      if (entry.chunk.collectionType === 'emergency_red_flags') mult *= 1.1;
      else if (entry.chunk.collectionType === 'contraindications_interactions') mult *= 1.06;
      if (entry.chunk.evidenceClass?.startsWith('Class_I')) mult *= 1.04;
      const finalRelevance = entry.rrfScore * mult;
      return { ...entry, finalRelevance };
    });

    const selectedChunks = this.applyMmrSelection(candidates, limit, 0.72);
    const seedIds = graphRes.seedEntities.map((s) => s.entity.id);
    const communityReports = await this.loadSeedCommunityReports(seedIds, options?.inMemoryReports);

    const abstained =
      selectedChunks.length === 0 &&
      graphRes.abstained &&
      communityReports.length === 0;

    return {
      chunks: selectedChunks,
      entities: graphRes.visitedNodes,
      relations: graphRes.traversedEdges,
      graphPaths: graphRes.graphPaths,
      communityReports,
      abstained,
      abstentionReason: abstained
        ? graphRes.abstentionReason || hybridRes.abstentionReason || 'Insufficient verified evidence.'
        : undefined,
      timingMs: {
        traversal: tAfterParallel - t0,
        hybrid: tAfterParallel - t0,
        rerank: Date.now() - tAfterParallel,
      },
    };
  }

  /**
   * Maximal Marginal Relevance (MMR) balances relevance score against content redundancy.
   */
  private applyMmrSelection(
    candidates: Array<{ chunk: HybridChunkResult; finalRelevance: number; tokens: Set<string> }>,
    limit: number,
    lambda = 0.72
  ): HybridChunkResult[] {
    if (candidates.length <= 1) {
      return candidates.map((c) => ({ ...c.chunk, score: Math.round(c.finalRelevance * 10000) / 10000 }));
    }

    const maxRel = Math.max(...candidates.map((c) => c.finalRelevance), 1e-6);
    const remaining = [...candidates].sort((a, b) => b.finalRelevance - a.finalRelevance);
    const picked: typeof candidates = [];

    while (remaining.length > 0 && picked.length < limit) {
      let bestIdx = 0;
      let bestMmr = -Infinity;

      for (let i = 0; i < remaining.length; i++) {
        const cand = remaining[i]!;
        const normRel = cand.finalRelevance / maxRel;
        const maxSimToPicked =
          picked.length === 0
            ? 0
            : Math.max(...picked.map((p) => jaccardSim(cand.tokens, p.tokens)));
        const mmr = lambda * normRel - (1 - lambda) * maxSimToPicked;
        if (mmr > bestMmr) {
          bestMmr = mmr;
          bestIdx = i;
        }
      }

      const [chosen] = remaining.splice(bestIdx, 1);
      if (chosen) picked.push(chosen);
    }

    return picked.map((p) => ({
      ...p.chunk,
      score: Math.round(p.finalRelevance * 10000) / 10000,
    }));
  }

  private async loadSeedCommunityReports(
    seedEntityIds: string[],
    inMemoryReports?: CommunityReportDTO[]
  ): Promise<CommunityReportDTO[]> {
    if (seedEntityIds.length === 0) return [];

    if (inMemoryReports && inMemoryReports.length > 0) {
      // Match reports whose level is L2/L1 and share key entities or highest rating
      return inMemoryReports
        .filter((r) => r.level >= 1)
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 3);
    }

    if (!dbCircuitBreaker.isDbAvailable()) return [];
    try {
      const memberships = await prisma.graphCommunityMember.findMany({
        where: {
          entityId: { in: seedEntityIds },
          community: { level: { in: [1, 2] }, isDirty: false },
        },
        include: {
          community: {
            include: { report: true },
          },
        },
        take: 8,
      });

      const seen = new Set<string>();
      const out: CommunityReportDTO[] = [];
      for (const m of memberships) {
        const r = m.community.report;
        if (!r || seen.has(r.communityId)) continue;
        seen.add(r.communityId);
        out.push({
          communityId: r.communityId,
          communityKey: m.community.communityKey,
          level: m.community.level as 0 | 1 | 2,
          parentCommunityId: m.community.parentCommunityId,
          evidenceScope: m.community.evidenceScope as any,
          title: r.title,
          summary: r.summary,
          keyEntities: [],
          keyRelations: [],
          findings: Array.isArray(r.findings) ? (r.findings as any) : [],
          rating: r.rating,
          sourceChunkIds: Array.isArray(r.sourceChunkIds) ? (r.sourceChunkIds as string[]) : [],
          model: r.model || 'db',
          promptVersion: r.promptVersion || 'v1',
        });
      }
      return out.sort((a, b) => b.rating - a.rating).slice(0, 3);
    } catch (err) {
      dbCircuitBreaker.recordError(err);
      return [];
    }
  }
}

export const localGraphRetriever = new LocalGraphRetriever();
