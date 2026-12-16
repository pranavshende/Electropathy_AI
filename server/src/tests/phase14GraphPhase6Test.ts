import { dbCircuitBreaker } from '../db/circuitBreaker.js';
import { prisma } from '../db/prisma.js';
import { clinicalCopilotService } from '../services/clinicalCopilotService.js';
import { incrementalGraphService } from '../services/graph/incrementalGraphService.js';
import { coreGraphSeeder } from '../services/graph/coreGraphSeeder.js';
import { adminController } from '../controllers/adminController.js';
import { clinicalCopilotController } from '../controllers/clinicalCopilotController.js';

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
  const res: any = { statusCode: 200, body: null };
  res.status = (code: number) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload: any) => {
    res.body = payload;
    return res;
  };
  return res;
}

async function runPhase6Tests() {
  console.log('\n======================================================');
  console.log('🖥️  PHASE 6 GRAPHRAG API, OVERRIDES & OPS VERIFICATION');
  console.log('======================================================\n');

  // Force offline in-memory mode for deterministic sandbox execution
  (dbCircuitBreaker as any).isOpen = true;
  (dbCircuitBreaker as any).lastFailureTime = Date.now() + 60_000;

  // 1. Subgraph & Entity Detail API contract (Doctor Explorer)
  const subReq: any = { query: { q: 'burning urination', hops: '2' } };
  const subRes = makeMockRes();
  await clinicalCopilotController.getRagSubgraph(subReq, subRes);
  assert(
    subRes.statusCode === 200 &&
      subRes.body?.success === true &&
      Array.isArray(subRes.body?.nodes) &&
      subRes.body.nodes.length > 0 &&
      subRes.body.nodes.every((n: any) => n.reviewStatus !== 'pending_review'),
    `GET /doctor/rag/graph returns verified subgraph (${subRes.body?.nodes?.length ?? 0} nodes, ${subRes.body?.graphPaths?.length ?? 0} paths)`
  );

  const firstEntityId = subRes.body?.nodes?.[0]?.id;
  const detReq: any = { params: { id: firstEntityId } };
  const detRes = makeMockRes();
  await clinicalCopilotController.getRagEntityDetail(detReq, detRes);
  assert(
    detRes.statusCode === 200 && detRes.body?.success === true && detRes.body?.entity?.id === firstEntityId,
    'GET /doctor/rag/entities/:id returns verified entity detail'
  );

  // Confirm pending_review SPG entity is rejected with 404
  const snap = coreGraphSeeder.getCachedSnapshot();
  const pendingNode = snap.nodes.find((n) => n.reviewStatus === 'pending_review');
  if (pendingNode) {
    const pendRes = makeMockRes();
    await clinicalCopilotController.getRagEntityDetail({ params: { id: pendingNode.id } } as any, pendRes);
    assert(pendRes.statusCode === 404, 'GET /doctor/rag/entities/:id blocks pending_review entities (HTTP 404)');
  }

  // 2. Copilot explicit ragMode override propagation (local / global / drift)
  const localRes = await clinicalCopilotService.retrieveClinicalEvidence('renal colic S6', {
    context: 'patient_consultation',
    limit: 5,
    rolloutOverride: 'on',
    ragMode: 'local',
    useLlm: false,
    useInMemoryOnly: true,
  });
  assert(localRes.ragModeUsed === 'local', 'Explicit ragMode=local propagates to retrieveClinicalEvidence');

  const driftRes = await clinicalCopilotService.retrieveClinicalEvidence('renal colic and hypertension', {
    context: 'general_knowledge',
    limit: 5,
    rolloutOverride: 'on',
    ragMode: 'drift',
    useLlm: false,
    useInMemoryOnly: true,
  });
  assert(driftRes.ragModeUsed === 'drift', 'Explicit ragMode=drift propagates to retrieveClinicalEvidence');

  const globalRes = await clinicalCopilotService.retrieveClinicalEvidence('overview of electropathy remedies', {
    context: 'general_knowledge',
    limit: 5,
    rolloutOverride: 'on',
    ragMode: 'global',
    useLlm: false,
    useInMemoryOnly: true,
  });
  assert(globalRes.ragModeUsed === 'global', 'Explicit ragMode=global propagates to retrieveClinicalEvidence');

  // 3. Async Reindex Job initial status & Admin listRagJobs API
  const jobStart = await incrementalGraphService.runReindexJob('incremental', { async: true });
  const initialSnapshot = await incrementalGraphService.getJobStatus(jobStart.jobId);
  assert(
    jobStart.status === 'running' && initialSnapshot !== null,
    `runReindexJob(..., { async: true }) starts in 'running' state (jobId=${jobStart.jobId})`
  );

  // Wait briefly for in-memory async job to finish and check listRagJobs
  await new Promise((r) => setTimeout(r, 150));
  const listRes = makeMockRes();
  await adminController.listRagJobs({} as any, listRes);
  assert(
    listRes.statusCode === 200 &&
      listRes.body?.success === true &&
      Array.isArray(listRes.body?.jobs) &&
      listRes.body.jobs.some((j: any) => j.jobId === jobStart.jobId || j.id === jobStart.jobId),
    'GET /admin/rag/jobs returns recent GraphRAG indexing runs including newly triggered job'
  );

  // 4. Admin platform setting validation & persistence for graph_rag_mode
  const badSettingRes = makeMockRes();
  await adminController.updatePlatformSettings(
    {
      user: { id: 'admin-test' },
      body: { settingKey: 'graph_rag_mode', settingValue: { mode: 'invalid_mode' } },
    } as any,
    badSettingRes
  );
  assert(badSettingRes.statusCode === 400, 'PUT /admin/settings rejects invalid graph_rag_mode values with HTTP 400');

  // Stub prisma.platformSetting.upsert + auditService for offline verification of valid graph_rag_mode
  const origUpsert = prisma.platformSetting.upsert;
  const origAuditCreate = prisma.auditLog.create;
  (prisma.platformSetting as any).upsert = async ({ where, update }: any) => ({
    id: 'setting-graph-mode',
    key: where.key,
    value: update.value,
  });
  (prisma.auditLog as any).create = async () => ({ id: 'audit-mock' });

  try {
    const okSettingRes = makeMockRes();
    await adminController.updatePlatformSettings(
      {
        user: { id: 'admin-test' },
        body: { settingKey: 'graph_rag_mode', settingValue: { mode: 'shadow' } },
      } as any,
      okSettingRes
    );
    assert(
      okSettingRes.statusCode === 200 &&
        okSettingRes.body?.success === true &&
        okSettingRes.body?.settingKey === 'graph_rag_mode' &&
        okSettingRes.body?.settingValue?.mode === 'shadow',
      'PUT /admin/settings persists valid graph_rag_mode (on | shadow | off)'
    );
  } finally {
    (prisma.platformSetting as any).upsert = origUpsert;
    (prisma.auditLog as any).create = origAuditCreate;
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runPhase6Tests().catch((err) => {
  console.error(err);
  process.exit(1);
});
