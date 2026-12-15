import { performance } from 'perf_hooks';
import { knowledgeService } from '../../services/knowledgeService.js';
import { ragService } from '../../services/ragService.js';
import { communitySummaryService } from '../../services/graph/communitySummaryService.js';
import { InMemoryGraphWorkspace } from '../../services/graph/graphBuilderService.js';
import { ChunkExtractionInput, graphExtractionService } from '../../services/graph/graphExtractionService.js';
import { globalGraphRetriever } from '../../services/graph/globalGraphRetriever.js';
import { graphRagService } from '../../services/graph/graphRagService.js';
import {
  DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS,
  INVESTIGATIONS_CORPUS_CHUNKS,
} from '../../data/clinical/diagnosticsLabsCorpus.js';
import {
  CLINICAL_GUIDELINES_CORPUS_CHUNKS,
  CONTRAINDICATIONS_CORPUS_CHUNKS,
  EMERGENCY_RED_FLAGS_CORPUS_CHUNKS,
} from '../../data/clinical/guidelinesSafetyCorpus.js';
import { DISEASES_CORPUS_CHUNKS } from '../../data/clinical/diseasesSymptomsCorpus.js';
import { GRAPH_RAG_GOLDEN_108, GraphRagGoldenQuery } from './graphRagBenchmarkDataset.js';

export interface SystemEvalMetrics {
  systemName: 'Baseline_Hybrid' | 'GraphRAG';
  totalQueries: number;
  singleFactRecallAt5: number;
  multiHopPathRecall: number;
  globalThematicRecall: number;
  overallMrr: number;
  citationPrecision: number;
  faithfulnessScore: number;
  abstentionAccuracy: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
}

export interface AbBenchmarkComparison {
  baseline: SystemEvalMetrics;
  graphRag: SystemEvalMetrics;
  datasetSize: number;
  multiHopDeltaPct: number;
  globalDeltaPct: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Math.round((sorted[idx] ?? 0) * 100) / 100;
}

function checkGroupHits(haystackLower: string, groups: string[][]): { allHit: boolean; anyHit: boolean; firstGroupHit: boolean } {
  if (groups.length === 0) return { allHit: true, anyHit: true, firstGroupHit: true };
  let hitGroups = 0;
  let firstHit = false;
  groups.forEach((grp, idx) => {
    const matched = grp.some((tok) => haystackLower.includes(tok.toLowerCase()));
    if (matched) {
      hitGroups++;
      if (idx === 0) firstHit = true;
    }
  });
  return {
    allHit: hitGroups === groups.length,
    anyHit: hitGroups > 0,
    firstGroupHit: firstHit,
  };
}

export async function runGraphRagAbBenchmark(): Promise<AbBenchmarkComparison> {
  // Build enriched graph workspace + community reports covering all 8 collections (deterministic, zero external dependency)
  const workspace = new InMemoryGraphWorkspace(true);
  const corpusChunks: ChunkExtractionInput[] = [
    ...DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS.map((c, idx) => ({
      id: `bm-dx-${idx}`,
      documentId: 'doc-bm-dx',
      collectionType: 'diagnostic_criteria',
      evidenceClass: 'Class_I_Clinical_Reference',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
    ...INVESTIGATIONS_CORPUS_CHUNKS.map((c, idx) => ({
      id: `bm-inv-${idx}`,
      documentId: 'doc-bm-inv',
      collectionType: 'medical_investigations',
      evidenceClass: 'Class_I_Clinical_Reference',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
    ...CONTRAINDICATIONS_CORPUS_CHUNKS.map((c, idx) => ({
      id: `bm-safe-${idx}`,
      documentId: 'doc-bm-safe',
      collectionType: 'contraindications_interactions',
      evidenceClass: 'Class_I_Mandatory_Safety',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
    ...CLINICAL_GUIDELINES_CORPUS_CHUNKS.map((c, idx) => ({
      id: `bm-gl-${idx}`,
      documentId: 'doc-bm-gl',
      collectionType: 'clinical_guidelines',
      evidenceClass: 'Class_I_Evidence_Based',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
    ...EMERGENCY_RED_FLAGS_CORPUS_CHUNKS.map((c, idx) => ({
      id: `bm-erf-${idx}`,
      documentId: 'doc-bm-erf',
      collectionType: 'emergency_red_flags',
      evidenceClass: 'Class_I_Mandatory_Safety',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
    ...DISEASES_CORPUS_CHUNKS.slice(0, 18).map((c, idx) => ({
      id: `bm-dis-${idx}`,
      documentId: 'doc-bm-dis',
      collectionType: 'diseases_conditions',
      evidenceClass: 'Class_I_Clinical_Reference',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
  ];

  await graphExtractionService.indexChunksToGraph(corpusChunks, {
    useLlm: false,
    persistToDb: false,
    workspace,
  });

  const commRes = await communitySummaryService.rebuildCommunitiesAndReports({
    graphVersion: 1,
    useLlm: false,
    persistToDb: false,
    workspace,
  });
  const reports = commRes.reports;
  globalGraphRetriever.clearCache();

  // Evaluate Baseline vs. GraphRAG across all 108 Golden Queries
  const evalOne = async (
    systemName: 'Baseline_Hybrid' | 'GraphRAG',
    queries: GraphRagGoldenQuery[]
  ): Promise<SystemEvalMetrics> => {
    let sfHits = 0;
    let sfTotal = 0;
    let mhAllHops = 0;
    let mhTotal = 0;
    let glHits = 0;
    let glTotal = 0;
    let abstPass = 0;
    let abstTotal = 0;
    let mrrSum = 0;
    let mrrCount = 0;
    let verifiedCiteCount = 0;
    let totalCiteCount = 0;
    let faithfulResponses = 0;
    const latencies: number[] = [];

    for (const tc of queries) {
      const t0 = performance.now();

      if (systemName === 'Baseline_Hybrid') {
        // Baseline chunk/keyword retrieval (without Graph traversal or Community Map-Reduce)
        const baseMatches = await knowledgeService.findMatchingKnowledge(tc.query, { limit: 5 });
        const dt = performance.now() - t0;
        latencies.push(dt);

        if (tc.expectAbstain) {
          abstTotal++;
          if (baseMatches.length === 0) abstPass++;
          continue;
        }

        const topTexts = baseMatches.map((m) => `${m.citation || ''} ${m.content}`.toLowerCase());
        const combinedHay = topTexts.join(' || ');
        const check = checkGroupHits(combinedHay, tc.goldHopGroups);

        // MRR on first group hit
        mrrCount++;
        let rank = 0;
        for (let i = 0; i < topTexts.length; i++) {
          if (checkGroupHits(topTexts[i]!, [tc.goldHopGroups[0]!]).allHit) {
            rank = i + 1;
            break;
          }
        }
        if (rank > 0) mrrSum += 1 / rank;

        if (tc.category === 'single_fact') {
          sfTotal++;
          if (check.anyHit) sfHits++;
        } else if (tc.category === 'multi_hop') {
          mhTotal++;
          if (check.allHit) mhAllHops++;
        } else if (tc.category === 'global') {
          glTotal++;
          if (check.allHit) glHits++;
        }

        const citedRefs = baseMatches.slice(0, 3).map((m) => m.citation || m.id);
        const val = ragService.validateCitations(citedRefs, baseMatches as any);
        verifiedCiteCount += val.verifiedCitations.length;
        totalCiteCount += Math.max(1, citedRefs.length);
        if (!val.hasUngroundedClaims && baseMatches.length > 0) faithfulResponses++;
      } else {
        // GraphRAG (Router + Local/DRIFT/Global + Context Builder)
        const gRes = await graphRagService.retrieve(tc.query, {
          context: tc.category === 'global' ? 'general_knowledge' : 'patient_consultation',
          limit: 6,
          useLlm: false,
          useInMemoryOnly: true,
          skipHybridSearch: true,
          inMemoryReports: reports,
        });
        const dt = performance.now() - t0;
        latencies.push(dt);

        if (tc.expectAbstain) {
          abstTotal++;
          if (gRes.abstained && gRes.chunks.length === 0) abstPass++;
          continue;
        }

        const pathText = gRes.graphPaths.map((p) => p.nodes.join(' ')).join(' | ');
        const entityText = gRes.entities.map((e) => `${e.canonicalName} ${String(e.metadata?.code || '')} ${e.description}`).join(' | ');
        const chunkText = gRes.chunks.map((c) => `${c.citation} ${c.content}`).join(' | ');
        const commText = gRes.communityReports.map((cr) => `${cr.title} ${cr.summary} ${cr.findings.map((f) => f.claim).join(' ')}`).join(' | ');

        const combinedHay = `${pathText} || ${entityText} || ${chunkText} || ${commText}`.toLowerCase();
        const check = checkGroupHits(combinedHay, tc.goldHopGroups);

        // MRR across ranked entities/chunks/reports
        mrrCount++;
        const rankedSlices = [
          ...gRes.chunks.map((c) => `${c.citation} ${c.content}`.toLowerCase()),
          ...gRes.entities.map((e) => `${e.canonicalName} ${String(e.metadata?.code || '')}`.toLowerCase()),
          ...gRes.communityReports.map((cr) => `${cr.title} ${cr.summary}`.toLowerCase()),
        ];
        let rank = 0;
        for (let i = 0; i < Math.min(5, rankedSlices.length); i++) {
          if (checkGroupHits(rankedSlices[i]!, [tc.goldHopGroups[0]!]).allHit) {
            rank = i + 1;
            break;
          }
        }
        if (rank > 0) mrrSum += 1 / rank;

        if (tc.category === 'single_fact') {
          sfTotal++;
          if (check.anyHit) sfHits++;
        } else if (tc.category === 'multi_hop') {
          mhTotal++;
          if (check.allHit) mhAllHops++;
        } else if (tc.category === 'global') {
          glTotal++;
          if (check.allHit) glHits++;
        }

        const slotRefs = [
          ...gRes.builtContext.chunkSlots.slice(0, 2).map((s) => s.slotId),
          ...gRes.builtContext.entitySlots.slice(0, 2).map((s) => s.slotId),
          ...gRes.builtContext.reportSlots.slice(0, 1).map((s) => s.slotId),
        ];
        const val = ragService.validateCitations(
          slotRefs,
          gRes.chunks,
          [],
          gRes.builtContext.validCitationRefs
        );
        verifiedCiteCount += val.verifiedCitations.length;
        totalCiteCount += Math.max(1, slotRefs.length);
        if (!val.hasUngroundedClaims && slotRefs.length > 0) faithfulResponses++;
      }
    }

    latencies.sort((a, b) => a - b);
    const nonAbstain = Math.max(1, queries.length - abstTotal);

    return {
      systemName,
      totalQueries: queries.length,
      singleFactRecallAt5: Math.round((sfHits / Math.max(1, sfTotal)) * 1000) / 10,
      multiHopPathRecall: Math.round((mhAllHops / Math.max(1, mhTotal)) * 1000) / 10,
      globalThematicRecall: Math.round((glHits / Math.max(1, glTotal)) * 1000) / 10,
      overallMrr: Math.round((mrrSum / Math.max(1, mrrCount)) * 1000) / 1000,
      citationPrecision: Math.round((verifiedCiteCount / Math.max(1, totalCiteCount)) * 1000) / 10,
      faithfulnessScore: Math.round((faithfulResponses / nonAbstain) * 1000) / 10,
      abstentionAccuracy: Math.round((abstPass / Math.max(1, abstTotal)) * 1000) / 10,
      p50LatencyMs: percentile(latencies, 50),
      p95LatencyMs: percentile(latencies, 95),
    };
  };

  const baseline = await evalOne('Baseline_Hybrid', GRAPH_RAG_GOLDEN_108);
  const graphRag = await evalOne('GraphRAG', GRAPH_RAG_GOLDEN_108);

  return {
    baseline,
    graphRag,
    datasetSize: GRAPH_RAG_GOLDEN_108.length,
    multiHopDeltaPct: Math.round((graphRag.multiHopPathRecall - baseline.multiHopPathRecall) * 10) / 10,
    globalDeltaPct: Math.round((graphRag.globalThematicRecall - baseline.globalThematicRecall) * 10) / 10,
  };
}

if (process.argv[1]?.includes('graphRagAccuracyBenchmark')) {
  runGraphRagAbBenchmark()
    .then((res) => {
      console.log('\n======================================================');
      console.log(`📊 A/B BENCHMARK (${res.datasetSize} GOLDEN QUERIES): BASELINE vs GRAPHRAG`);
      console.log('======================================================');
      console.table([res.baseline, res.graphRag]);
      console.log(
        `Multi-Hop Path Recall Delta: +${res.multiHopDeltaPct}% | Global Thematic Recall Delta: +${res.globalDeltaPct}%\n`
      );
    })
    .catch((err) => {
      console.error('Benchmark failed:', err);
      process.exit(1);
    });
}
