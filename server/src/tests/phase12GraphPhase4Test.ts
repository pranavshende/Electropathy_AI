import express from 'express';
import http from 'http';
import doctorRoutes from '../routes/doctorRoutes.js';
import adminRoutes from '../routes/adminRoutes.js';
import { clinicalCopilotController } from '../controllers/clinicalCopilotController.js';
import { adminController } from '../controllers/adminController.js';
import { coreGraphSeeder } from '../services/graph/coreGraphSeeder.js';
import {
  graphBuilderService,
  InMemoryGraphWorkspace,
} from '../services/graph/graphBuilderService.js';
import { incrementalGraphService } from '../services/graph/incrementalGraphService.js';
import { leidenCommunityService } from '../services/graph/leidenCommunityService.js';
import { dbCircuitBreaker } from '../db/circuitBreaker.js';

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

function makeMockRes() {
  const out: { statusCode: number; body: any } = { statusCode: 200, body: null };
  const res: any = {
    status(code: number) {
      out.statusCode = code;
      return res;
    },
    json(payload: any) {
      out.body = payload;
      return res;
    },
  };
  return { res, out };
}

async function runPhase4Tests() {
  console.log('\n======================================================');
  console.log('⚙️  PHASE 4 INCREMENTAL UPDATES, PROVENANCE & GRAPH APIs');
  console.log('======================================================\n');

  // Force offline in-memory mode so controller tests are deterministic and never mutate live DB
  (dbCircuitBreaker as any).isOpen = true;
  (dbCircuitBreaker as any).lastFailureTime = Date.now() + 60_000;

  // 1. Incremental Provenance Cleanup & Dirty-Community Tracking
  const workspace = new InMemoryGraphWorkspace(true);
  await graphBuilderService.upsertExtractedChunkGraph(
    {
      entities: [
        {
          name: 'Experimental Botanical Compound K7',
          type: 'REMEDY',
          description: 'Temporary custom dataset remedy K7 for hepatic detoxification',
          code: 'K7',
        },
        {
          name: 'Scrofoloso-1',
          type: 'REMEDY',
          description: 'Lymph cleanser',
          code: 'S1',
        },
      ],
      relations: [
        {
          source: 'Experimental Botanical Compound K7',
          target: 'Scrofoloso-1',
          type: 'INTERACTS_WITH',
          description: 'K7 synergizes with S1 in temporary doc',
          strength: 8,
        },
      ],
      claims: [
        {
          subject: 'Experimental Botanical Compound K7',
          statement: 'K7 is only backed by temporary uploaded dataset doc-temp-upload.',
        },
      ],
    },
    {
      chunkId: 'temp-chunk-1',
      documentId: 'doc-temp-upload',
      evidenceClass: 'Class_II_A_Doctor_Curated',
      reviewStatus: 'verified',
      persistToDb: false,
      allowLlmAdjudication: false,
    },
    workspace
  );

  const hasK7Before = workspace.nodes.some((n) => n.canonicalName.includes('Compound K7'));
  assert(hasK7Before, 'Temporary entity K7 added to workspace before rollback');

  const leidenRes = await leidenCommunityService.buildHierarchicalCommunities({
    graphVersion: 1,
    persistToDb: false,
    workspace,
  });

  const removal = await incrementalGraphService.removeDocumentProvenance('doc-temp-upload', {
    chunkIds: ['temp-chunk-1'],
    persistToDb: false,
    workspace,
    communities: leidenRes.communities,
  });

  const hasK7After = workspace.nodes.some((n) => n.canonicalName.includes('Compound K7'));
  const hasS1After = workspace.nodes.some((n) => n.normalizedKey === 's1');
  const dirtyCount = leidenRes.communities.filter((c) => c.isDirty).length;

  assert(
    !hasK7After && removal.orphanedEntitiesDeleted >= 1,
    `Rollback deleted orphaned entity K7 (orphansRemoved=${removal.orphanedEntitiesDeleted})`
  );
  assert(hasS1After, 'Rollback preserved core canonical entity S1');
  assert(
    removal.relationsDeleted >= 1 && removal.claimsDeleted >= 1 && removal.mentionsDeleted >= 1,
    `Rollback cleaned exclusive relations (${removal.relationsDeleted}), claims (${removal.claimsDeleted}), and mentions (${removal.mentionsDeleted})`
  );
  assert(
    dirtyCount >= 1 && removal.dirtyCommunitiesMarked === dirtyCount,
    `Rollback marked affected communities and ancestor hierarchy dirty (${dirtyCount})`
  );

  // 2. Subgraph Visualization & Entity Detail Helpers
  const subgraph = await incrementalGraphService.getSubgraph({ query: 'renal colic S6', hops: 2 });
  assert(
    subgraph.nodes.length > 0 && subgraph.edges.length > 0 && subgraph.activeGraphVersion >= 1,
    `getSubgraph returned ${subgraph.nodes.length} nodes and ${subgraph.edges.length} edges (v${subgraph.activeGraphVersion})`
  );

  const snap = coreGraphSeeder.getCachedSnapshot();
  const s6Node = snap.nodes.find((n) => n.normalizedKey === 's6' && n.reviewStatus === 'verified')!;
  const pendingSpg = snap.nodes.find((n) => n.reviewStatus === 'pending_review')!;

  const s6Detail = await incrementalGraphService.getEntityDetail(s6Node.id);
  assert(
    Boolean(s6Detail && s6Detail.entity.id === s6Node.id && (s6Detail.outgoingRelations.length + s6Detail.incomingRelations.length) > 0),
    'getEntityDetail returned full relations for verified entity S6'
  );

  const pendingDetail = await incrementalGraphService.getEntityDetail(pendingSpg.id);
  assert(pendingDetail === null, 'getEntityDetail blocks pending_review Class II-B entity (returns null)');

  // 3. Controller Endpoints Verification
  const { res: graphRes, out: graphOut } = makeMockRes();
  await clinicalCopilotController.getRagSubgraph(
    { query: { q: 'Red Electricity RE', hops: '2' } } as any,
    graphRes
  );
  assert(
    graphOut.statusCode === 200 && graphOut.body?.success && graphOut.body?.nodes?.length > 0,
    'Doctor controller getRagSubgraph returns 200 with verified subgraph'
  );

  const { res: entRes, out: entOut } = makeMockRes();
  await clinicalCopilotController.getRagEntityDetail(
    { params: { id: pendingSpg.id } } as any,
    entRes
  );
  assert(entOut.statusCode === 404, 'Doctor controller getRagEntityDetail returns 404 for unverified entity');

  const { res: reindexRes, out: reindexOut } = makeMockRes();
  await adminController.triggerRagReindex(
    { user: { id: 'admin-test' }, body: { mode: 'incremental', async: false } } as any,
    reindexRes
  );
  assert(
    reindexOut.statusCode === 200 && reindexOut.body?.success && reindexOut.body?.jobId,
    `Admin controller triggerRagReindex returns jobId (${reindexOut.body?.jobId})`
  );

  const { res: jobRes, out: jobOut } = makeMockRes();
  await adminController.getRagJobStatus(
    { params: { jobId: reindexOut.body.jobId } } as any,
    jobRes
  );
  assert(
    jobOut.statusCode === 200 && jobOut.body?.job?.status === 'completed',
    'Admin controller getRagJobStatus retrieves completed GraphIndexRun job'
  );

  // 4. Express Route Auth Gate Check (unauthenticated requests must return 401)
  const app = express();
  app.use(express.json());
  app.use('/api/doctor', doctorRoutes);
  app.use('/api/admin', adminRoutes);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;

  try {
    const unauthDoc = await fetch(`${baseUrl}/doctor/rag/graph?q=S1`);
    const unauthAdm = await fetch(`${baseUrl}/admin/rag/reindex`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'incremental' }),
    });
    assert(unauthDoc.status === 401, `Doctor /rag/graph route enforces auth (HTTP ${unauthDoc.status})`);
    assert(unauthAdm.status === 401, `Admin /rag/reindex route enforces auth (HTTP ${unauthAdm.status})`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runPhase4Tests().catch((err) => {
  console.error('Phase 4 GraphRAG test crashed:', err);
  process.exit(1);
});
