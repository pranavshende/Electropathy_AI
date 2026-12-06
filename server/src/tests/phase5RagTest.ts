import express from 'express';
import http from 'http';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import adminRoutes from '../routes/adminRoutes.js';
import doctorRoutes from '../routes/doctorRoutes.js';
import { prisma } from '../db/prisma.js';
import { ragService, KNOWLEDGE_COLLECTIONS } from '../services/ragService.js';

const JWT_SECRET = (process.env.JWT_SECRET || '').trim() || 'electropathy_dev_jwt_secret';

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
  console.log('🔎  PHASE 5 8-COLLECTION HYBRID RAG & CITATION TESTS');
  console.log('======================================================\n');

  const suffix = Date.now().toString().slice(-6);
  const docUser = await prisma.user.create({
    data: {
      mobileNumber: `+919710${suffix}`,
      email: `p5-doc-${suffix}@electropathy.ai`,
      fullName: 'Phase5 Ordinary Doctor',
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: { create: { verificationStatus: 'verified', verifiedAt: new Date(), canVerifyReferences: false } },
    },
    include: { doctorProfile: true },
  });

  const reviewerUser = await prisma.user.create({
    data: {
      mobileNumber: `+919715${suffix}`,
      email: `p5-reviewer-${suffix}@electropathy.ai`,
      fullName: 'Phase5 Authorized Reviewer',
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: { create: { verificationStatus: 'verified', verifiedAt: new Date(), canVerifyReferences: true } },
    },
    include: { doctorProfile: true },
  });

  const adminUser = await prisma.user.create({
    data: {
      mobileNumber: `+919720${suffix}`,
      email: `p5-admin-${suffix}@electropathy.ai`,
      fullName: 'Phase5 Admin',
      role: 'admin',
      accountStatus: 'active',
      isActive: true,
    },
  });

  let stagedDocId: string | null = null;
  let createdPromptId: string | null = null;

  const app = express();
  app.use(express.json());
  app.use('/api/admin', adminRoutes);
  app.use('/api/doctor', doctorRoutes);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;
  const client = axios.create({ validateStatus: () => true });

  try {
    // 1. Seed 8 collections + pgvector embeddings
    const seedRes = await ragService.seedEightCollections();
    console.log('  [Seed Info]', seedRes);

    const verifiedCounts = await prisma.knowledgeDocument.groupBy({
      by: ['collectionType'],
      where: { reviewStatus: 'verified' },
      _count: { id: true },
    });
    assert(verifiedCounts.length === KNOWLEDGE_COLLECTIONS.length, `All 8 knowledge collections have verified documents (${verifiedCounts.length}/8)`, verifiedCounts);

    const spgDoc = await prisma.knowledgeDocument.findFirst({
      where: { fileName: 'seed-electropathy-spg-unvalidated.json' },
    });
    assert(spgDoc?.reviewStatus === 'pending_review' && spgDoc.evidenceClass === 'Class_II_B_Traditional_Unvalidated', 'SPG 60 staged as Class II-B pending_review');

    // 2. Hybrid Search (pgvector + tsvector RRF)
    const emergencyRes = await ragService.hybridSearch('acute substernal chest pain troponin', { limit: 5 });
    assert(!emergencyRes.abstained && emergencyRes.chunks.some((c) => c.collectionType === 'emergency_red_flags'), 'Hybrid RAG retrieves emergency_red_flags via pgvector + tsvector');

    // 3. Knowledge Abstention
    const abstainRes = await ragService.hybridSearch('xyzzyqwerty9999nonexistentcondition', { limit: 5 });
    assert(abstainRes.abstained && abstainRes.chunks.length === 0, 'Hybrid RAG cleanly abstains when no evidence matches');

    // 4. Citation Validator catches fabricated citation
    const citeVal = ragService.validateCitations(
      ['Class I: Emergency Red Flag Protocol [ERF-ACS-01]', 'FABRICATED_JOURNAL_2099'],
      emergencyRes.chunks
    );
    assert(
      citeVal.hasUngroundedClaims &&
        citeVal.verifiedCitations.length === 1 &&
        citeVal.strippedCitations.includes('FABRICATED_JOURNAL_2099'),
      'Citation validator keeps grounded citation and strips fabricated citation'
    );

    // 5. Admin Dataset Upload -> Staged -> Doctor Verifies -> Live -> Rollback
    const adminToken = jwt.sign(
      { userId: adminUser.id, mobileNumber: adminUser.mobileNumber, role: 'admin' },
      JWT_SECRET,
      { expiresIn: '5m' }
    );
    const docToken = jwt.sign(
      { userId: docUser.id, mobileNumber: docUser.mobileNumber, role: 'doctor', doctorId: docUser.doctorProfile!.id },
      JWT_SECRET,
      { expiresIn: '5m' }
    );

    const uniqueToken = `uniquephase5token${suffix}`;
    const jsonDataset = JSON.stringify([
      {
        category: 'Guidelines',
        content: `Clinical guideline verification test ${uniqueToken}: Always check serum creatinine prior to contrast imaging.`,
      },
    ]);

    const form = new FormData();
    form.append('file', new Blob([jsonDataset], { type: 'application/json' }), `test-guideline-${suffix}.json`);
    form.append('collectionType', 'clinical_guidelines');
    form.append('evidenceClass', 'Class_I_Evidence_Based');
    form.append('sourceName', `Phase5 Test Source ${suffix}`);

    const uploadRes = await fetch(`${baseUrl}/admin/datasets/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: form,
    });
    const uploadJson: any = await uploadRes.json();
    stagedDocId = uploadJson.document?.id;
    assert(uploadRes.status === 201 && uploadJson.document?.reviewStatus === 'pending_review', 'Admin upload staged as pending_review (201)', uploadJson);

    // Verify staged dataset is NOT live yet
    const preVerifySearch = await ragService.hybridSearch(uniqueToken, { limit: 5 });
    assert(preVerifySearch.chunks.length === 0, 'Unverified staged dataset is NOT returned in live search');

    // Ordinary Doctor without canVerifyReferences must be blocked (403)
    const ordinaryPendingRes = await client.get(
      `${baseUrl}/doctor/knowledge/pending`,
      { headers: { Authorization: `Bearer ${docToken}` } }
    );
    const ordinaryVerifyRes = await client.post(
      `${baseUrl}/doctor/knowledge/${stagedDocId}/verify`,
      { action: 'verify' },
      { headers: { Authorization: `Bearer ${docToken}` } }
    );
    assert(ordinaryPendingRes.status === 403 && ordinaryVerifyRes.status === 403, 'Ordinary doctor blocked from reviewing/verifying references (403)');

    // Authorized Reviewer (canVerifyReferences=true) verifies & publishes
    const reviewerToken = jwt.sign(
      { userId: reviewerUser.id, mobileNumber: reviewerUser.mobileNumber, role: 'doctor', doctorId: reviewerUser.doctorProfile!.id },
      JWT_SECRET,
      { expiresIn: '15m' }
    );
    const verifyRes = await client.post(
      `${baseUrl}/doctor/knowledge/${stagedDocId}/verify`,
      { action: 'verify', reviewComments: 'Checked against Phase 5 standards' },
      { headers: { Authorization: `Bearer ${reviewerToken}` } }
    );
    assert(verifyRes.status === 200 && verifyRes.data.status === 'verified', 'Authorized reviewer verified and indexed dataset with pgvector (200)');

    const postVerifySearch = await ragService.hybridSearch(uniqueToken, { limit: 5 });
    assert(postVerifySearch.chunks.some((c) => c.content.includes(uniqueToken)), 'Verified dataset immediately searchable via Hybrid RAG');

    // Admin rollback
    const rollbackRes = await client.post(
      `${baseUrl}/admin/datasets/${stagedDocId}/rollback`,
      {},
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(rollbackRes.status === 200 && rollbackRes.data.rolledBackFrom === stagedDocId, 'Admin dataset rollback deprecates published doc (200)');

    // 6. Admin Prompt Governance (locked safety preamble preserved)
    const promptRes = await client.put(
      `${baseUrl}/admin/prompts`,
      { promptKey: 'consultation_copilot', customInstructions: `Phase 5 test prompt instructions ${suffix}` },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    createdPromptId = promptRes.data.config?.id;
    assert(
      promptRes.status === 200 && promptRes.data.config?.safetyPreamble?.includes('LOCKED CLINICAL SAFETY PREAMBLE'),
      'Admin prompt update preserves locked clinical safety preamble'
    );

    console.log(`\n📊 PHASE 5 TEST RESULTS: ${passed} PASSED, ${failed} FAILED\n`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    server.close();
    if (stagedDocId) {
      await prisma.knowledgeDocument.delete({ where: { id: stagedDocId } }).catch(() => {});
    }
    if (createdPromptId) {
      await prisma.systemPromptConfig.delete({ where: { id: createdPromptId } }).catch(() => {});
    }
    await prisma.user.deleteMany({ where: { id: { in: [docUser.id, reviewerUser.id, adminUser.id] } } }).catch(() => {});
    await prisma.$disconnect();
  }
}

runPhase5Tests().catch((err) => {
  console.error('Phase 5 test fatal error:', err);
  process.exit(1);
});
