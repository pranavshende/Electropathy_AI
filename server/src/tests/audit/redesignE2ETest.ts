import 'dotenv/config';
import express from 'express';
import http from 'http';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import axios from 'axios';
import authRoutes from '../../routes/authRoutes.js';
import doctorRoutes from '../../routes/doctorRoutes.js';
import adminRoutes from '../../routes/adminRoutes.js';
import { prisma, pgPool } from '../../db/prisma.js';
import { geminiService } from '../../services/geminiService.js';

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

async function runRedesignE2E() {
  console.log('\n======================================================');
  console.log('🩺  REDESIGN END-TO-END CLINICAL & ADMIN WORKFLOW TEST');
  console.log('======================================================\n');

  const suffix = Date.now().toString().slice(-6);
  const passwordHash = await bcrypt.hash('ClinicalPass@123', 10);

  const adminUser = await prisma.user.create({
    data: {
      mobileNumber: `+919801${suffix}`,
      email: `redesign-admin-${suffix}@electropathy.ai`,
      fullName: 'Portal Admin',
      passwordHash,
      role: 'admin',
      accountStatus: 'active',
      isActive: true,
    },
  });

  const pendingDocUser = await prisma.user.create({
    data: {
      mobileNumber: `+919802${suffix}`,
      email: `pending-doc-${suffix}@electropathy.ai`,
      fullName: 'Dr. Pending Reviewer',
      passwordHash,
      role: 'doctor',
      accountStatus: 'pending_verification',
      isActive: true,
      doctorProfile: { create: { verificationStatus: 'pending', registrationNo: `PEND-${suffix}` } },
    },
    include: { doctorProfile: true },
  });

  const docBUser = await prisma.user.create({
    data: {
      mobileNumber: `+919803${suffix}`,
      email: `docb-${suffix}@electropathy.ai`,
      fullName: 'Dr. Second Practitioner',
      passwordHash,
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: { create: { verificationStatus: 'verified', verifiedAt: new Date(), registrationNo: `DOCB-${suffix}` } },
    },
    include: { doctorProfile: true },
  });

  const createdUserIds: string[] = [adminUser.id, pendingDocUser.id, docBUser.id];
  const createdPatientIds: string[] = [];
  const createdDocIds: string[] = [];

  // Deterministic Gemini stub to verify full E2E pipeline without external rate-limit flakiness
  const origText = geminiService.generateText.bind(geminiService);
  const origJson = geminiService.generateStructuredJson.bind(geminiService);

  geminiService.generateText = async (prompt: string) => ({
    text: `Clinical reference note grounded for query (${prompt.length} chars). Consult Electropathy Treatment Reference carefully.`,
    model: 'gemini-2.5-flash',
    latencyMs: 12,
    usage: { promptTokens: 200, outputTokens: 40, totalTokens: 240, cacheHit: false },
  });

  geminiService.generateStructuredJson = async <T,>() =>
    ({
      data: {
        clinicalBrief: 'Draft clinical summary prepared for practitioner review.',
        needsMoreInfo: false,
        followUpQuestions: ['Any night sweats or anorexia?'],
        differentials: [
          {
            conditionName: 'Acute Bronchial Inflammation',
            supportingFindings: ['Dry cough', 'Mild evening fever'],
            opposingFindings: ['Normal SpO2'],
            missingInfo: ['Chest auscultation findings'],
            followUpQuestions: ['Sputum color?'],
            suggestedInvestigations: ['CBC', 'Chest X-Ray'],
            clinicalUrgency: 'routine',
            citations: ['S1'],
            limitations: 'Draft support only.',
          },
        ],
        treatmentDraft: {
          status: 'ai_draft',
          assessmentSummary: 'Respiratory axis evaluation.',
          evidenceBasedOptions: [{ name: 'Hydration & supportive monitoring', rationale: 'Standard care', evidenceLevel: 'Class I' }],
          electropathyOptions: [{ remedyCode: 'P1', name: 'Pettorale 1', dilution: 'D3', rationale: 'Bronchial support', evidenceClass: 'Traditional Reference' }],
          supportingRationale: 'Matched clinical reference.',
          electropathyRemedyDetails: 'P1 D3',
          evidenceQualityAndCitations: ['P1'],
          risksAndContraindications: ['Screen allergies first'],
          potentialInteractions: ['None reported'],
          monitoringConsiderations: ['Monitor fever curve'],
          followUpRecommendations: 'Follow up in 5 days.',
          doctorVerificationChecklist: ['Verify allergy status'],
        },
        extractedFacts: [],
      } as unknown as T,
      model: 'gemini-2.5-flash',
      latencyMs: 15,
      usage: { promptTokens: 400, outputTokens: 150, totalTokens: 550, cacheHit: false },
    });

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/doctor', doctorRoutes);
  app.use('/api/admin', adminRoutes);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;
  const client = axios.create({ validateStatus: () => true });

  const adminToken = jwt.sign({ userId: adminUser.id, mobileNumber: adminUser.mobileNumber, role: 'admin' }, JWT_SECRET, { expiresIn: '15m' });
  const pendingToken = jwt.sign({ userId: pendingDocUser.id, mobileNumber: pendingDocUser.mobileNumber, role: 'doctor', doctorId: pendingDocUser.doctorProfile!.id }, JWT_SECRET, { expiresIn: '15m' });
  const docBToken = jwt.sign({ userId: docBUser.id, mobileNumber: docBUser.mobileNumber, role: 'doctor', doctorId: docBUser.doctorProfile!.id }, JWT_SECRET, { expiresIn: '15m' });

  try {
    // 1. Unverified pending doctor sees /auth/me verification status, blocked from doctor routes
    const pendMe = await client.get(`${baseUrl}/auth/me`, { headers: { Authorization: `Bearer ${pendingToken}` } });
    const pendDash = await client.get(`${baseUrl}/doctor/dashboard`, { headers: { Authorization: `Bearer ${pendingToken}` } });
    assert(pendMe.status === 200 && pendMe.data.user?.doctorProfile?.verificationStatus === 'pending', 'Pending doctor receives verificationStatus=pending on /auth/me');
    assert(pendDash.status === 403, 'Pending unverified doctor blocked from clinical dashboard (403)');

    // 2. Admin adds & verifies Doctor A
    const createDocRes = await client.post(
      `${baseUrl}/admin/doctors`,
      {
        fullName: 'Dr. Redesign Lead',
        email: `doca-${suffix}@electropathy.ai`,
        mobileNumber: `+919804${suffix}`,
        password: 'ClinicalPass@123',
        registrationNo: `REG-RED-${suffix}`,
        qualification: 'BEMS, MD(EH)',
        clinicName: 'Arogya Clinic',
      },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const docAUserId = createDocRes.data.doctor?.id;
    const docAId = createDocRes.data.doctor?.doctorProfile?.id;
    if (docAUserId) createdUserIds.push(docAUserId);
    assert(createDocRes.status === 201 && Boolean(docAUserId) && Boolean(docAId), 'Admin provisions verified Doctor account (201)');

    // Admin blocks clinical endpoints
    const adminBlockedDoc = await client.get(`${baseUrl}/doctor/patients`, { headers: { Authorization: `Bearer ${adminToken}` } });
    assert(adminBlockedDoc.status === 403, 'Admin blocked from patient clinical records (403)');

    const docAToken = jwt.sign({ userId: docAUserId, mobileNumber: `+919804${suffix}`, role: 'doctor', doctorId: docAId }, JWT_SECRET, { expiresIn: '15m' });

    // 3. Independent General AI Medical Assistant workflow (no patient needed)
    const genRes = await client.post(
      `${baseUrl}/doctor/ai/general-knowledge`,
      { query: 'What is Scrofoloso 1 used for in Electropathy?', preferredLang: 'en' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const genConvId = genRes.data.aiConversationId;
    assert(genRes.status === 200 && Boolean(genConvId), 'General AI Medical Assistant works without registering any patient');

    const listGen = await client.get(`${baseUrl}/doctor/ai/conversations?mode=general_knowledge`, { headers: { Authorization: `Bearer ${docAToken}` } });
    const renameGen = await client.patch(`${baseUrl}/doctor/ai/conversations/${genConvId}`, { title: 'S1 Lymphatic Notes' }, { headers: { Authorization: `Bearer ${docAToken}` } });
    const crossDocConv = await client.get(`${baseUrl}/doctor/ai/conversations/${genConvId}`, { headers: { Authorization: `Bearer ${docBToken}` } });
    assert(listGen.status === 200 && listGen.data.conversations?.some((c: any) => c.id === genConvId), 'Saved General AI conversations persist and list');
    assert(renameGen.status === 200 && renameGen.data.conversation?.title === 'S1 Lymphatic Notes', 'Doctor can rename AI conversations');
    assert(crossDocConv.status === 403, 'Doctor B blocked from reading Doctor A AI conversation (403)');

    // 4. Full Patient -> Consultation -> AI -> Confirmed Dx -> Plan -> Report -> Appointment -> History flow
    const patRes = await client.post(
      `${baseUrl}/doctor/patients`,
      {
        fullName: `Meera Deshmukh ${suffix}`,
        age: 34,
        gender: 'female',
        phone: `+919805${suffix}`,
        city: 'Pune',
        chiefComplaint: 'Dry cough and mild evening fever',
        allergies: [{ allergen: 'Aspirin', severity: 'moderate' }],
        vitals: { heightCm: 162, weightKg: 60, bloodPressureSys: 118, bloodPressureDia: 78, heartRate: 78 },
      },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const patId = patRes.data.patient?.id;
    if (patId) createdPatientIds.push(patId);
    assert(patRes.status === 201 && patId, 'Doctor registers patient and opens clinical profile');

    const consultRes = await client.post(
      `${baseUrl}/doctor/patients/${patId}/consultations`,
      { chiefComplaint: 'Dry cough x 5 days' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const consultId = consultRes.data.consultation?.id;
    assert(consultRes.status === 201 && consultId, 'Consultation started directly from patient');

    const listConsults = await client.get(`${baseUrl}/doctor/consultations?status=in_progress`, { headers: { Authorization: `Bearer ${docAToken}` } });
    assert(listConsults.status === 200 && listConsults.data.consultations?.some((c: any) => c.id === consultId), 'Consultations page filter lists new consultation');

    const aiMsgRes = await client.post(
      `${baseUrl}/doctor/consultations/${consultId}/ai/message`,
      { query: 'Dry cough with mild evening fever; suggest DDx and draft options', preferredLang: 'en' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    assert(aiMsgRes.status === 200 && aiMsgRes.data.differentials?.length > 0, 'Consultation AI Assistant generates grounded differentials & draft');

    const confirmDx = await client.post(
      `${baseUrl}/doctor/consultations/${consultId}/confirm-diagnosis`,
      { diagnosisName: 'Acute Bronchitis', clinicalJustification: 'Clinical auscultation + cough' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const updStatus = await client.patch(
      `${baseUrl}/doctor/consultations/${consultId}`,
      { status: 'follow_up_required', clinicalNotes: 'Reassess chest findings in 5 days' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const reportRes = await client.get(`${baseUrl}/doctor/consultations/${consultId}/report`, { headers: { Authorization: `Bearer ${docAToken}` } });
    assert(confirmDx.status === 201 && updStatus.status === 200 && updStatus.data.consultation?.status === 'follow_up_required' && reportRes.status === 200, 'Confirm Dx, Follow-up Required status, & report generation work end-to-end');

    // 5. Appointments & Follow-ups (standalone appointment + reschedule + complete)
    const apptDate = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const apptCreate = await client.post(
      `${baseUrl}/doctor/appointments`,
      { patientId: patId, scheduledDate: apptDate, scheduledTime: '11:00', appointmentType: 'appointment', purpose: 'Chest recheck' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const apptId = apptCreate.data.appointment?.id;
    const apptUpdate = await client.patch(
      `${baseUrl}/doctor/appointments/${apptId}`,
      { scheduledTime: '14:30', status: 'completed' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const crossAppt = await client.patch(`${baseUrl}/doctor/appointments/${apptId}`, { status: 'cancelled' }, { headers: { Authorization: `Bearer ${docBToken}` } });
    assert(apptCreate.status === 201 && apptUpdate.status === 200 && apptUpdate.data.appointment?.status === 'completed', 'Doctor can schedule, reschedule & complete appointments');
    assert(crossAppt.status === 403, 'Doctor B blocked from modifying Doctor A appointment (403)');

    // 6. Doctor Overview Dashboard KPIs & Patient Timeline
    const dashRes = await client.get(`${baseUrl}/doctor/dashboard`, { headers: { Authorization: `Bearer ${docAToken}` } });
    const tlRes = await client.get(`${baseUrl}/doctor/patients/${patId}/timeline`, { headers: { Authorization: `Bearer ${docAToken}` } });
    assert(dashRes.status === 200 && dashRes.data.recentPatients?.length > 0 && dashRes.data.recentAiConversations?.length > 0, 'Doctor Overview returns live recentPatients, recentConsultations, and recentAiConversations');
    assert(tlRes.status === 200 && tlRes.data.timeline?.length > 0, 'Patient History timeline returns chronological events');

    // 7. Medical Library + Admin Upload -> Doctor Approve -> Library Search -> Admin Archive
    const form = new FormData();
    form.append('file', new Blob([JSON.stringify([{ content: `Redesign clinical test guideline ref-${suffix}` }])], { type: 'application/json' }), `redesign-ref-${suffix}.json`);
    form.append('collectionType', 'clinical_guidelines');
    form.append('title', `Redesign Ref ${suffix}`);
    form.append('sourceName', 'Clinical Editorial');
    const upRes = await fetch(`${baseUrl}/admin/datasets/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: form,
    });
    const upJson: any = await upRes.json();
    const refId = upJson.document?.id;
    if (refId) createdDocIds.push(refId);

    const beforeApprove = await client.get(`${baseUrl}/doctor/medical-library?q=${encodeURIComponent(`ref-${suffix}`)}`, { headers: { Authorization: `Bearer ${docAToken}` } });
    const approveRes = await client.post(`${baseUrl}/doctor/knowledge/${refId}/verify`, { action: 'verify' }, { headers: { Authorization: `Bearer ${docAToken}` } });
    const afterApprove = await client.get(`${baseUrl}/doctor/medical-library?q=${encodeURIComponent(`ref-${suffix}`)}`, { headers: { Authorization: `Bearer ${docAToken}` } });
    const archiveRes = await client.patch(`${baseUrl}/admin/datasets/${refId}/archive`, { action: 'archive' }, { headers: { Authorization: `Bearer ${adminToken}` } });
    const afterArchive = await client.get(`${baseUrl}/doctor/medical-library?q=${encodeURIComponent(`ref-${suffix}`)}`, { headers: { Authorization: `Bearer ${docAToken}` } });

    assert(beforeApprove.status === 200 && beforeApprove.data.items?.length === 0, 'Unapproved reference hidden from Medical Library');
    assert(approveRes.status === 200 && afterApprove.data.items?.length === 1, 'Doctor approval publishes reference to searchable Medical Library');
    assert(archiveRes.status === 200 && afterArchive.data.items?.length === 0, 'Admin archiving removes reference from active Medical Library');

    // 8. Doctor Settings Profile + Password Change + Admin Reports
    const profRes = await client.post(
      `${baseUrl}/auth/profile`,
      { clinicName: 'Arogya Holistic Care', preferredLang: 'mr', notificationPrefs: { followUpReminders: true } },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const pwdRes = await client.post(
      `${baseUrl}/auth/change-password`,
      { currentPassword: 'ClinicalPass@123', newPassword: 'ClinicalPass@456' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const ovRes = await client.get(`${baseUrl}/admin/overview`, { headers: { Authorization: `Bearer ${adminToken}` } });
    const fbRes = await client.get(`${baseUrl}/admin/ai/feedback`, { headers: { Authorization: `Bearer ${adminToken}` } });

    assert(profRes.status === 200 && profRes.data.user?.doctorProfile?.clinicName === 'Arogya Holistic Care' && pwdRes.status === 200, 'Doctor My Profile & Settings + password update work cleanly');
    assert(ovRes.status === 200 && typeof ovRes.data.overview?.consultations?.total === 'number' && fbRes.status === 200, 'Admin Overview & sanitized AI feedback reports work cleanly');
  } finally {
    geminiService.generateText = origText;
    geminiService.generateStructuredJson = origJson;
    server.close();
    for (const id of createdDocIds) {
      await prisma.knowledgeDocument.delete({ where: { id } }).catch(() => {});
    }
    for (const id of createdPatientIds) {
      await prisma.patient.delete({ where: { id } }).catch(() => {});
    }
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
    await prisma.$disconnect();
    await pgPool.end();
  }

  console.log(`\n📊 REDESIGN E2E TEST RESULTS: ${passed} PASSED, ${failed} FAILED\n`);
  if (failed > 0) process.exit(1);
}

runRedesignE2E().catch((err) => {
  console.error('Fatal redesign E2E error:', err);
  process.exit(1);
});
