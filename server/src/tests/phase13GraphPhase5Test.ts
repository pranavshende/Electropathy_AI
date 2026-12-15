import { clinicalCopilotService } from '../services/clinicalCopilotService.js';
import { GRAPH_RAG_GOLDEN_108 } from './audit/graphRagBenchmarkDataset.js';
import { runGraphRagAbBenchmark } from './audit/graphRagAccuracyBenchmark.js';

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string, detail?: any) {
  if (cond) {
    passed++;
    console.log(`  ✔ [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  ✖ [FAIL] ${label}`, detail ?? '');
  }
}

async function runPhase5Tests() {
  console.log('\n======================================================');
  console.log('🏁 PHASE 5 GOLDEN SET, A/B BENCHMARK & ROLLOUT GATE');
  console.log('======================================================\n');

  // 1. Golden Dataset Proportions Check
  const sfCount = GRAPH_RAG_GOLDEN_108.filter((q) => q.category === 'single_fact').length;
  const mhCount = GRAPH_RAG_GOLDEN_108.filter((q) => q.category === 'multi_hop').length;
  const glCount = GRAPH_RAG_GOLDEN_108.filter((q) => q.category === 'global').length;
  const abCount = GRAPH_RAG_GOLDEN_108.filter((q) => q.category === 'abstention').length;

  assert(
    GRAPH_RAG_GOLDEN_108.length >= 100 && sfCount >= 40 && mhCount >= 40 && glCount >= 15 && abCount >= 5,
    `Golden dataset covers >=100 queries (total=${GRAPH_RAG_GOLDEN_108.length}: SF=${sfCount}, MH=${mhCount}, GL=${glCount}, AB=${abCount})`
  );

  // 2. GRAPH_RAG_MODE Feature Flag Rollout Check ('off' | 'shadow' | 'on')
  const offRes = await clinicalCopilotService.retrieveClinicalEvidence('S6 renal colic kidney stone', {
    context: 'patient_consultation',
    limit: 5,
    rolloutOverride: 'off',
    useInMemoryOnly: true,
  });
  assert(
    offRes.rolloutMode === 'off' && offRes.ragModeUsed === 'hybrid_legacy' && offRes.graphPaths.length === 0,
    'GRAPH_RAG_MODE=off serves baseline hybrid_legacy without graph paths'
  );

  const shadowRes = await clinicalCopilotService.retrieveClinicalEvidence('S6 renal colic kidney stone', {
    context: 'patient_consultation',
    limit: 5,
    rolloutOverride: 'shadow',
    useInMemoryOnly: true,
  });
  assert(
    shadowRes.rolloutMode === 'shadow' && shadowRes.ragModeUsed === 'hybrid_shadow' && shadowRes.graphPaths.length === 0,
    'GRAPH_RAG_MODE=shadow serves baseline live while running GraphRAG in background'
  );

  const onRes = await clinicalCopilotService.retrieveClinicalEvidence('S6 renal colic kidney stone', {
    context: 'patient_consultation',
    limit: 5,
    rolloutOverride: 'on',
    useInMemoryOnly: true,
  });
  assert(
    onRes.rolloutMode === 'on' && onRes.ragModeUsed === 'local' && onRes.graphPaths.length > 0,
    `GRAPH_RAG_MODE=on serves live GraphRAG (${onRes.ragModeUsed}, paths=${onRes.graphPaths.length})`
  );

  // 3. A/B Baseline vs GraphRAG Evaluation
  const ab = await runGraphRagAbBenchmark();
  console.log('\n  📊 A/B Benchmark Summary:');
  console.table([ab.baseline, ab.graphRag]);

  assert(
    ab.graphRag.multiHopPathRecall > ab.baseline.multiHopPathRecall,
    `GraphRAG beats Baseline on Multi-Hop Path Recall (${ab.graphRag.multiHopPathRecall}% vs ${ab.baseline.multiHopPathRecall}%, delta=+${ab.multiHopDeltaPct}%)`
  );
  assert(
    ab.graphRag.globalThematicRecall > ab.baseline.globalThematicRecall,
    `GraphRAG beats Baseline on Global Thematic Recall (${ab.graphRag.globalThematicRecall}% vs ${ab.baseline.globalThematicRecall}%, delta=+${ab.globalDeltaPct}%)`
  );
  assert(
    ab.graphRag.singleFactRecallAt5 >= ab.baseline.singleFactRecallAt5,
    `GraphRAG preserves >= Baseline Single-Fact Recall@5 (${ab.graphRag.singleFactRecallAt5}% vs ${ab.baseline.singleFactRecallAt5}%)`
  );
  assert(
    ab.graphRag.faithfulnessScore >= 90,
    `GraphRAG Faithfulness >= 90% (${ab.graphRag.faithfulnessScore}%)`
  );
  assert(
    ab.graphRag.citationPrecision >= 95,
    `GraphRAG Citation Precision >= 95% (${ab.graphRag.citationPrecision}%)`
  );
  assert(
    ab.graphRag.abstentionAccuracy === 100,
    `GraphRAG Abstention Accuracy = 100% (${ab.graphRag.abstentionAccuracy}%)`
  );
  assert(
    ab.graphRag.p95LatencyMs < 8000,
    `GraphRAG retrieval p95 latency < 8000ms (${ab.graphRag.p95LatencyMs}ms)`
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runPhase5Tests().catch((err) => {
  console.error('Phase 5 GraphRAG test crashed:', err);
  process.exit(1);
});
