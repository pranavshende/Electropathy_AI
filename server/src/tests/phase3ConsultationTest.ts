import express from 'express';
import http from 'http';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import doctorRoutes from '../routes/doctorRoutes.js';
import adminRoutes from '../routes/adminRoutes.js';
import { prisma } from '../db/prisma.js';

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

async function runPhase3Tests() {
  console.log('\n======================================================');
  console.log('📋  PHASE 3 CONSULTATION, IMMUTABILITY & FOLLOW-UP TESTS');
  console.log('======================================================\n');

  const suffix = Date.now().toString().slice(-6);
  const docAUser = await prisma.user.create({
    data: {
      mobileNumber: `+919300${suffix}`,
      email: `p3-doc-a-${suffix}@electropathy.ai`,
      fullName: 'Dr. Phase3 A',
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: { create: { verificationStatus: 'verified', verifiedAt: new Date() } },
    },
    include: { doctorProfile: true },
  });

  const docBUser = await prisma.user.create({
    data: {
      mobileNumber: `+919400${suffix}`,
      email: `p3-doc-b-${suffix}@electropathy.ai`,
      fullName: 'Dr. Phase3 B',
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: { create: { verificationStatus: 'verified', verifiedAt: new Date() } },
    },
    include: { doctorProfile: true },
  });

  const adminUser = await prisma.user.create({
    data: {
      mobileNumber: `+919500${suffix}`,
      email: `p3-admin-${suffix}@electropathy.ai`,
      fullName: 'Phase3 Admin',
      role: 'admin',
      accountStatus: 'active',
      isActive: true,
    },
  });

  let createdPatientId: string | null = null;

  const app = express();
  app.use(express.json());
  app.use('/api/doctor', doctorRoutes);
  app.use('/api/admin', adminRoutes);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;
  const client = axios.create({ validateStatus: () => true });

  try {
    const tokenA = jwt.sign(
      { userId: docAUser.id, mobileNumber: docAUser.mobileNumber, role: 'doctor', doctorId: docAUser.doctorProfile!.id },
      JWT_SECRET,
      { expiresIn: '5m' }
    );
    const tokenB = jwt.sign(
      { userId: docBUser.id, mobileNumber: docBUser.mobileNumber, role: 'doctor', doctorId: docBUser.doctorProfile!.id },
      JWT_SECRET,
      { expiresIn: '5m' }
    );
    const adminToken = jwt.sign(
      { userId: adminUser.id, mobileNumber: adminUser.mobileNumber, role: 'admin' },
      JWT_SECRET,
      { expiresIn: '5m' }
    );

    // Register patient under Doctor A
    const patRes = await client.post(
      `${baseUrl}/doctor/patients`,
      { fullName: `Consult Patient ${suffix}`, age: 42, gender: 'male' },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    createdPatientId = patRes.data.patient.id;

    // 1. Start Visit #1
    const v1Res = await client.post(
      `${baseUrl}/doctor/patients/${createdPatientId}/consultations`,
      { chiefComplaint: 'Cervical lymphadenitis', clinicalNotes: 'Tender submandibular node' },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    assert(v1Res.status === 201, 'Started Visit #1 (201)', v1Res.data);
    const v1Id = v1Res.data.consultation.id;

    // 2. Confirm Diagnosis #1 & Save Treatment Plan
    const dx1Res = await client.post(
      `${baseUrl}/doctor/consultations/${v1Id}/confirm-diagnosis`,
      { diagnosisName: 'Subacute Cervical Lymphadenitis', clinicalJustification: 'Clinical palpation + duration' },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    assert(dx1Res.status === 201, 'Confirmed immutable diagnosis on Visit #1 (201)');

    const tp1Res = await client.post(
      `${baseUrl}/doctor/consultations/${v1Id}/treatment-plan`,
      {
        approvalStatus: 'doctor_approved',
        items: [{ category: 'electropathy_remedy', itemName: 'Scrofoloso 1 (S1)', dilution: 'D3', dosage: '5 drops', frequency: 'TID', duration: '7 days' }],
      },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    assert(tp1Res.status === 201 && tp1Res.data.treatmentPlan?.items?.length === 1, 'Saved Doctor-approved treatment plan (201)');

    // 3. Schedule Follow-Up (creates Notification) & Complete Visit #1
    const nextWeek = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const fuRes = await client.post(
      `${baseUrl}/doctor/consultations/${v1Id}/follow-ups`,
      { scheduledDate: nextWeek, purpose: 'Re-evaluate nodal swelling' },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    assert(fuRes.status === 201, 'Scheduled follow-up with reminder notification (201)');

    await client.patch(
      `${baseUrl}/doctor/consultations/${v1Id}`,
      { status: 'completed', outcomeStatus: 'improved' },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );

    // 4. Start Visit #2 and verify Visit #1 remains immutable
    const v2Res = await client.post(
      `${baseUrl}/doctor/patients/${createdPatientId}/consultations`,
      { chiefComplaint: 'Follow-up check — swelling reduced' },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    const v2Id = v2Res.data.consultation.id;

    const v1After = await client.get(`${baseUrl}/doctor/consultations/${v1Id}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert(
      v1After.data.consultation?.status === 'completed' &&
        v1After.data.consultation?.confirmedDiagnoses?.[0]?.diagnosisName === 'Subacute Cervical Lymphadenitis',
      'Visit #1 historical diagnosis & status remained immutable after Visit #2 creation'
    );

    // 5. Side-by-side comparison
    const compareRes = await client.get(
      `${baseUrl}/doctor/patients/${createdPatientId}/consultations/compare?a=${v1Id}&b=${v2Id}`,
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    assert(compareRes.status === 200 && compareRes.data.visitA?.id === v1Id && compareRes.data.visitB?.id === v2Id, 'Side-by-side visit comparison works (200)');

    // 6. Live Doctor Dashboard KPIs + Report + Doctor B Isolation + Admin Anonymized Outcomes
    const dashRes = await client.get(`${baseUrl}/doctor/dashboard`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert(
      dashRes.status === 200 &&
        dashRes.data.kpis?.totalPatients >= 1 &&
        dashRes.data.kpis?.todaysConsultations >= 2 &&
        dashRes.data.unreadNotifications?.length >= 1,
      'Doctor Dashboard returns live DB KPIs & unread follow-up notification'
    );

    const reportRes = await client.get(`${baseUrl}/doctor/consultations/${v1Id}/report`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert(reportRes.status === 200 && reportRes.data.report?.confirmedDiagnoses?.length === 1, 'Consultation report generated cleanly (200)');

    const docBConsult = await client.get(`${baseUrl}/doctor/consultations/${v1Id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert(docBConsult.status === 403, 'Doctor B blocked from reading Doctor A consultation (403 Forbidden)', docBConsult.status);

    const outcomeRes = await client.get(`${baseUrl}/admin/analytics/outcomes`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(
      outcomeRes.status === 200 &&
        typeof outcomeRes.data.totalConsultations === 'number' &&
        !JSON.stringify(outcomeRes.data).includes(suffix),
      'Admin outcome analytics returns anonymized aggregates with zero PII (200)'
    );

    console.log(`\n📊 PHASE 3 TEST RESULTS: ${passed} PASSED, ${failed} FAILED\n`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    server.close();
    if (createdPatientId) {
      await prisma.patient.delete({ where: { id: createdPatientId } }).catch(() => {});
    }
    await prisma.notification.deleteMany({ where: { userId: docAUser.id } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: { in: [docAUser.id, docBUser.id, adminUser.id] } } }).catch(() => {});
    await prisma.$disconnect();
  }
}

runPhase3Tests().catch((err) => {
  console.error('Phase 3 test fatal error:', err);
  process.exit(1);
});
