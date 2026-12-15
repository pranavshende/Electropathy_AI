import { HybridChunkResult } from '../ragService.js';
import { CommunityReportDTO } from './communitySummaryService.js';
import { BuiltGraphContext, graphContextBuilder } from './contextBuilder.js';
import { driftRetriever } from './driftRetriever.js';
import { globalGraphRetriever } from './globalGraphRetriever.js';
import { localGraphRetriever } from './localGraphRetriever.js';
import { GraphRagMode, GraphRagModeInput, queryRouterService } from './queryRouterService.js';
import { GraphEdgeDTO, GraphNodeDTO, GraphPathDTO } from './types.js';

export interface GraphRagRetrieveOptions {
  mode?: GraphRagModeInput;
  context?: 'patient_consultation' | 'general_knowledge';
  limit?: number;
  maxHops?: number;
  maxContextTokens?: number;
  collectionTypes?: string[];
  useLlm?: boolean;
  useInMemoryOnly?: boolean;
  skipHybridSearch?: boolean;
  inMemoryReports?: CommunityReportDTO[];
}

export interface GraphRagRetrievalResult {
  modeUsed: GraphRagMode;
  routeReason: string;
  rewrittenQuery: string;
  chunks: HybridChunkResult[];
  entities: Array<GraphNodeDTO & { hopDistance?: number; relevanceScore?: number }>;
  relations: GraphEdgeDTO[];
  graphPaths: GraphPathDTO[];
  communityReports: CommunityReportDTO[];
  builtContext: BuiltGraphContext;
  abstained: boolean;
  abstentionReason?: string;
  timingMs: { route: number; retrieve: number; build: number; total: number };
}

export class GraphRagService {
  /**
   * Unified GraphRAG Query Pipeline:
   * Query Router -> (Local | Global Map-Reduce | DRIFT Hybrid) -> Budgeted Context Builder
   */
  async retrieve(query: string, options?: GraphRagRetrieveOptions): Promise<GraphRagRetrievalResult> {
    const tStart = Date.now();

    const routeRes = await queryRouterService.routeQuery({
      query,
      mode: options?.mode ?? 'auto',
      context: options?.context,
      useLlmClassifier: options?.useLlm,
    });
    const tAfterRoute = Date.now();

    let chunks: HybridChunkResult[] = [];
    let entities: Array<GraphNodeDTO & { hopDistance?: number; relevanceScore?: number }> = [];
    let relations: GraphEdgeDTO[] = [];
    let graphPaths: GraphPathDTO[] = [];
    let communityReports: CommunityReportDTO[] = [];
    let abstained = false;
    let abstentionReason: string | undefined;

    if (routeRes.modeUsed === 'global') {
      const globalRes = await globalGraphRetriever.retrieve(query, {
        useLlm: options?.useLlm,
        inMemoryReports: options?.inMemoryReports,
      });
      communityReports = globalRes.communityReports;
      abstained = globalRes.abstained;
      abstentionReason = globalRes.abstentionReason;

      // Also attach any grounded partial summary as synthetic chunk fallback if needed
      if (!abstained && globalRes.synthesizedSummary) {
        chunks = globalRes.partialAnswers.slice(0, options?.limit ?? 6).map((p) => ({
          id: p.communityId,
          documentId: 'graph-community',
          collectionType: 'community_report',
          evidenceClass: p.evidenceScope,
          reviewStatus: 'verified',
          category: 'CommunitySummary',
          content: p.partialAnswer,
          citation: `Community Report: ${p.communityTitle} (${p.evidenceScope})`,
          score: Math.round((p.helpfulnessScore / 100) * 1000) / 1000,
          metadata: { sourceChunkIds: p.sourceChunkIds },
        }));
      }
    } else if (routeRes.modeUsed === 'drift') {
      const driftRes = await driftRetriever.retrieve(query, routeRes.subQueries, {
        limit: options?.limit ?? 6,
        maxHops: options?.maxHops ?? 2,
        collectionTypes: options?.collectionTypes,
        useInMemoryOnly: options?.useInMemoryOnly,
        skipHybridSearch: options?.skipHybridSearch,
        useLlm: options?.useLlm,
        inMemoryReports: options?.inMemoryReports,
      });
      chunks = driftRes.chunks;
      entities = driftRes.entities;
      relations = driftRes.relations;
      graphPaths = driftRes.graphPaths;
      communityReports = driftRes.communityReports;
      abstained = driftRes.abstained;
      abstentionReason = driftRes.abstentionReason;
    } else {
      const localRes = await localGraphRetriever.retrieve(query, {
        limit: options?.limit ?? 6,
        maxHops: options?.maxHops ?? 2,
        collectionTypes: options?.collectionTypes,
        useInMemoryOnly: options?.useInMemoryOnly,
        skipHybridSearch: options?.skipHybridSearch,
        inMemoryReports: options?.inMemoryReports,
      });
      chunks = localRes.chunks;
      entities = localRes.entities;
      relations = localRes.relations;
      graphPaths = localRes.graphPaths;
      communityReports = localRes.communityReports;
      abstained = localRes.abstained;
      abstentionReason = localRes.abstentionReason;
    }

    const tAfterRetrieve = Date.now();

    const builtContext = graphContextBuilder.build({
      chunks,
      entities,
      relations,
      communityReports,
      maxContextTokens: options?.maxContextTokens ?? 2400,
    });

    const tEnd = Date.now();
    return {
      modeUsed: routeRes.modeUsed,
      routeReason: routeRes.reason,
      rewrittenQuery: routeRes.rewrittenQuery,
      chunks,
      entities,
      relations,
      graphPaths,
      communityReports,
      builtContext,
      abstained,
      abstentionReason,
      timingMs: {
        route: tAfterRoute - tStart,
        retrieve: tAfterRetrieve - tAfterRoute,
        build: tEnd - tAfterRetrieve,
        total: tEnd - tStart,
      },
    };
  }
}

export const graphRagService = new GraphRagService();
