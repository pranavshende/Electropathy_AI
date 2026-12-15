import { HybridChunkResult } from '../ragService.js';
import { CommunityReportDTO } from './communitySummaryService.js';
import { globalGraphRetriever } from './globalGraphRetriever.js';
import { localGraphRetriever, LocalRetrievalOptions } from './localGraphRetriever.js';
import { GraphEdgeDTO, GraphNodeDTO, GraphPathDTO } from './types.js';

export interface DriftRetrievalResult {
  primerSummary: string;
  subQueriesExecuted: string[];
  chunks: HybridChunkResult[];
  entities: Array<GraphNodeDTO & { hopDistance: number; relevanceScore: number }>;
  relations: GraphEdgeDTO[];
  graphPaths: GraphPathDTO[];
  communityReports: CommunityReportDTO[];
  abstained: boolean;
  abstentionReason?: string;
}

export class DriftRetriever {
  /**
   * DRIFT-Style Hybrid Retrieval:
   * 1. Pulls L1 community primer via GlobalGraphRetriever
   * 2. Expands into targeted follow-up sub-queries + original query
   * 3. Executes LocalGraphRetriever in parallel across sub-queries & merges deduplicated evidence
   */
  async retrieve(
    query: string,
    subQueries: string[],
    options?: LocalRetrievalOptions & { useLlm?: boolean }
  ): Promise<DriftRetrievalResult> {
    const limit = Math.min(15, Math.max(2, options?.limit ?? 6));

    const primerRes = await globalGraphRetriever.retrieve(query, {
      level: 1,
      maxCommunities: 4,
      useLlm: options?.useLlm,
      inMemoryReports: options?.inMemoryReports,
    });

    const queryList = Array.from(new Set([query, ...subQueries].map((q) => q.trim()).filter(Boolean))).slice(0, 3);

    const localResults = await Promise.all(
      queryList.map((q) =>
        localGraphRetriever.retrieve(q, {
          ...options,
          limit,
        })
      )
    );

    const chunkMap = new Map<string, HybridChunkResult>();
    const entityMap = new Map<string, GraphNodeDTO & { hopDistance: number; relevanceScore: number }>();
    const relationMap = new Map<string, GraphEdgeDTO>();
    const pathMap = new Map<string, GraphPathDTO>();
    const reportMap = new Map<string, CommunityReportDTO>();

    for (const r of primerRes.communityReports) {
      reportMap.set(r.communityId, r);
    }

    for (const lr of localResults) {
      for (const c of lr.chunks) {
        const existing = chunkMap.get(c.id);
        if (!existing || c.score > existing.score) chunkMap.set(c.id, c);
      }
      for (const e of lr.entities) {
        const existing = entityMap.get(e.id);
        if (!existing || e.relevanceScore > existing.relevanceScore) entityMap.set(e.id, e);
      }
      for (const rel of lr.relations) {
        relationMap.set(rel.id, rel);
      }
      for (const p of lr.graphPaths) {
        const key = p.nodes.join('->');
        const existing = pathMap.get(key);
        if (!existing || p.score > existing.score) pathMap.set(key, p);
      }
      for (const cr of lr.communityReports) {
        reportMap.set(cr.communityId, cr);
      }
    }

    const chunks = Array.from(chunkMap.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
    const entities = Array.from(entityMap.values()).sort(
      (a, b) => a.hopDistance - b.hopDistance || b.relevanceScore - a.relevanceScore
    );
    const relations = Array.from(relationMap.values()).sort((a, b) => b.weight - a.weight);
    const graphPaths = Array.from(pathMap.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 15);
    const communityReports = Array.from(reportMap.values())
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 5);

    const abstained = chunks.length === 0 && entities.length === 0 && communityReports.length === 0;

    return {
      primerSummary: primerRes.synthesizedSummary,
      subQueriesExecuted: queryList,
      chunks,
      entities,
      relations,
      graphPaths,
      communityReports,
      abstained,
      abstentionReason: abstained ? 'Insufficient verified graph or community evidence.' : undefined,
    };
  }
}

export const driftRetriever = new DriftRetriever();
