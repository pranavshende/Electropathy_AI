import { coreGraphSeeder } from '../services/graph/coreGraphSeeder.js';
import { graphTraversalService } from '../services/graph/graphTraversalService.js';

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

async function runPhase0Tests() {
  console.log('\n======================================================');
  console.log('🕸️  PHASE 0 GRAPHRAG SCHEMA, SEEDER & TRAVERSAL TESTS');
  console.log('======================================================\n');

  // 1. Deterministic Core Graph Build
  const snap = coreGraphSeeder.buildCoreGraphSnapshot(1);
  const verifiedNodes = snap.nodes.filter((n) => n.reviewStatus === 'verified');
  const pendingSpgNodes = snap.nodes.filter((n) => n.entityType === 'BOTANICAL_SPG');
  const verifiedEdges = snap.edges.filter((e) => e.reviewStatus === 'verified');

  assert(verifiedNodes.length >= 100, `Seeded >= 100 verified core entities (got ${verifiedNodes.length})`);
  assert(verifiedEdges.length >= 120, `Seeded >= 120 verified core relations (got ${verifiedEdges.length})`);
  assert(
    pendingSpgNodes.length === 60 &&
      pendingSpgNodes.every(
        (n) => n.reviewStatus === 'pending_review' && n.evidenceClass === 'Class_II_B_Traditional_Unvalidated'
      ),
    `All 60 historical SPG nodes strictly staged as Class_II_B pending_review (got ${pendingSpgNodes.length})`
  );

  // 2. Multi-hop Clinical & Multilingual Traversal (10+ queries)
  const traversalCases: Array<{
    id: string;
    query: string;
    expectedNodeNamesOrCodes: string[];
    minHops?: number;
  }> = [
    {
      id: 'G0-01 (Renal Colic Multi-Hop)',
      query: 'severe kidney stone renal colic flank pain',
      expectedNodeNamesOrCodes: ['S6', 'Genitourinary', 'Obstructing Renal Stone'],
      minHops: 1,
    },
    {
      id: 'G0-02 (Hindi Constipation & Gas)',
      query: 'मुझे बहुत दिनों से कब्ज है और पेट में गैस व भारीपन रहता है',
      expectedNodeNamesOrCodes: ['S2', 'S.Lass', 'Digestive Insufficiency'],
      minHops: 1,
    },
    {
      id: 'G0-03 (Marathi Burning Urination & Stone)',
      query: 'लघवी करताना जळजळ आणि मूतखड्याचे दुखणे',
      expectedNodeNamesOrCodes: ['S6', 'Genitourinary Mucosal Dysfunction'],
      minHops: 1,
    },
    {
      id: 'G0-04 (Marathi Productive Cough)',
      query: 'छातीत कफ आणि सतत खोकला आहे',
      expectedNodeNamesOrCodes: ['P1', 'P2', 'Acute Bronchial Congestion'],
      minHops: 1,
    },
    {
      id: 'G0-05 (RE Safety Contraindication Hop)',
      query: 'Red Electricity RE safety in severe hypertension pregnancy bleeding',
      expectedNodeNamesOrCodes: ['Severe Hypertension', 'Pregnancy', 'Active Hemorrhage'],
      minHops: 1,
    },
    {
      id: 'G0-06 (S.Lass Bowel Obstruction Contraindication)',
      query: 'S.Lass contraindications acute appendicitis bowel obstruction',
      expectedNodeNamesOrCodes: ['Acute Appendicitis / Bowel Obstruction', 'S.Lass'],
      minHops: 1,
    },
    {
      id: 'G0-07 (Varicose Veins Venous Axis)',
      query: 'varicose veins swollen leg veins venous pooling',
      expectedNodeNamesOrCodes: ['Ven1', 'A2', 'Venous Congestion'],
      minHops: 1,
    },
    {
      id: 'G0-08 (Arthritis Cartilage Degeneration)',
      query: 'chronic joint pain cartilage degeneration arthritis',
      expectedNodeNamesOrCodes: ['C4', 'A3', 'Fibro-Osseous Degeneration'],
      minHops: 1,
    },
    {
      id: 'G0-09 (Skin Eczema Lymphatic Axis)',
      query: 'eczema intense itching skin eruption',
      expectedNodeNamesOrCodes: ['S1', 'S5', 'Lymphatic Toxicity'],
      minHops: 1,
    },
    {
      id: 'G0-10 (Insomnia Cerebrospinal Axis)',
      query: 'chronic insomnia mental exhaustion cannot sleep',
      expectedNodeNamesOrCodes: ['W.E.', 'C1', 'Cerebrospinal Dysregulation'],
      minHops: 1,
    },
    {
      id: 'G0-11 (Chronic Fatigue Arterial Sluggishness)',
      query: 'severe fatigue arterial sluggishness muscular exhaustion',
      expectedNodeNamesOrCodes: ['R.E.', 'S10', 'Vital Energy Deficiency'],
      minHops: 1,
    },
  ];

  for (const tc of traversalCases) {
    const res = await graphTraversalService.traverseLocalGraph(tc.query, {
      maxHops: 2,
      useInMemoryOnly: true,
    });

    const hasPendingLeak = res.visitedNodes.some((v) => v.reviewStatus !== 'verified');
    assert(!hasPendingLeak, `${tc.id}: zero pending_review leakage into verified traversal`);
    assert(!res.abstained && res.seedEntities.length > 0, `${tc.id}: linked >=1 verified seed entity`);

    const visitedHaystack = res.visitedNodes
      .map((v) => `${v.canonicalName} ${String(v.metadata?.code || '')}`)
      .join(' | ')
      .toLowerCase();

    const matchedTarget = tc.expectedNodeNamesOrCodes.some((exp) =>
      visitedHaystack.includes(exp.toLowerCase())
    );
    assert(
      matchedTarget,
      `${tc.id}: traversed expected multi-hop target (${tc.expectedNodeNamesOrCodes.join(', ')})`,
      res.visitedNodes.slice(0, 6).map((v) => `${v.canonicalName}@hop${v.hopDistance}`)
    );

    if (tc.minHops) {
      assert(res.graphPaths.length > 0, `${tc.id}: produced >=1 structured GraphPath (got ${res.graphPaths.length})`);
    }
  }

  // 3. Abstention Gate Verification
  const abstainQueries = [
    'xyzzzy nonexistent fabricated gibberish condition 998877',
    'quarterly cryptocurrency blockchain gpu hash rate pricing',
  ];
  for (const q of abstainQueries) {
    const res = await graphTraversalService.traverseLocalGraph(q, { useInMemoryOnly: true });
    assert(
      res.abstained && res.seedEntities.length === 0 && res.visitedNodes.length === 0,
      `Abstains cleanly on out-of-scope query: "${q.slice(0, 42)}..."`
    );
  }

  // 4. Fail-safe DB seed call (returns gracefully whether DB is online or offline)
  const seedSummary = await coreGraphSeeder.seedCoreGraphToDatabase({ skipEmbeddings: true });
  assert(
    seedSummary.nodesCreatedOrUpdated >= 100 && seedSummary.edgesCreatedOrUpdated >= 120,
    `seedCoreGraphToDatabase completed cleanly (persistedToDb=${seedSummary.persistedToDb}, nodes=${seedSummary.nodesCreatedOrUpdated}, edges=${seedSummary.edgesCreatedOrUpdated})`
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) {
    process.exit(1);
  }
}

runPhase0Tests().catch((err) => {
  console.error('Phase 0 GraphRAG test crashed:', err);
  process.exit(1);
});
