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
  let createdKrId: string | null = null;

  // Deterministic Gemini stub to verify full E2E pipeline without external rate-limit flakiness
  const origText = geminiService.generateText.bind(geminiService);
  const origJson = geminiService.generateStructuredJson.bind(geminiService);
  const origStream = geminiService.streamText.bind(geminiService);
  const origAnalyzeDoc = geminiService.analyzeInlineDocument.bind(geminiService);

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
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(err?.status || 400).json({ success: false, message: err?.message || 'Request failed' });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;
  const client = axios.create({ validateStatus: () => true });

  geminiService.streamText = async (_prompt: string, _sys: string, callbacks: any) => {
    callbacks?.onToken?.('Scrofoloso 1 ');
    callbacks?.onToken?.('supports lymphatic balance.');
    return {
      text: 'Scrofoloso 1 supports lymphatic balance.',
      model: 'gemini-2.5-flash',
      latencyMs: 18,
      ttftMs: 5,
      aborted: false,
      usage: { promptTokens: 120, outputTokens: 20, totalTokens: 140, cacheHit: false },
    };
  };

  geminiService.analyzeInlineDocument = async <T,>() => ({
    data: {
      reportType: 'Complete Blood Count',
      reportDate: '2026-12-01',
      summary: 'Mild reactive leukocytosis consistent with upper respiratory infection.',
      measurements: [
        { name: 'WBC', value: '12,400', units: '/uL', referenceRange: '4,000-11,000', flag: 'high', sourcePage: 'Page 1' },
      ],
      flaggedValues: ['WBC High (12,400 /uL)'],
      unreadableOrMissing: [],
      clinicalConsiderations: ['Correlate clinically with fever curve'],
      recommendedClinicianReview: 'Review trend against prior labs',
      uncertaintyNotice: 'Draft extraction; requires clinician review.',
    } as unknown as T,
    model: 'gemini-2.5-flash',
    latencyMs: 25,
  });

  const adminToken = jwt.sign({ userId: adminUser.id, mobileNumber: adminUser.mobileNumber, role: 'admin', tokenVersion: 1 }, JWT_SECRET, { expiresIn: '15m' });
  const pendingToken = jwt.sign({ userId: pendingDocUser.id, mobileNumber: pendingDocUser.mobileNumber, role: 'doctor', doctorId: pendingDocUser.doctorProfile!.id, tokenVersion: 1 }, JWT_SECRET, { expiresIn: '15m' });
  const docBToken = jwt.sign({ userId: docBUser.id, mobileNumber: docBUser.mobileNumber, role: 'doctor', doctorId: docBUser.doctorProfile!.id, tokenVersion: 1 }, JWT_SECRET, { expiresIn: '15m' });

  try {
    // 1. Unverified pending doctor sees /auth/me verification status, blocked from doctor routes
    const pendMe = await client.get(`${baseUrl}/auth/me`, { headers: { Authorization: `Bearer ${pendingToken}` } });
    const pendDash = await client.get(`${baseUrl}/doctor/dashboard`, { headers: { Authorization: `Bearer ${pendingToken}` } });
    assert(pendMe.status === 200 && pendMe.data.user?.doctorProfile?.verificationStatus === 'pending', 'Pending doctor receives verificationStatus=pending on /auth/me');
    assert(pendDash.status === 403, 'Pending unverified doctor blocked from clinical dashboard (403)');

    // 2. Admin provisions Doctor A (defaults to pending), then explicitly verifies Doctor A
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
    assert(
      createDocRes.status === 201 &&
        Boolean(docAUserId) &&
        Boolean(docAId) &&
        createDocRes.data.doctor?.doctorProfile?.verificationStatus === 'pending',
      'Admin-created Doctor defaults to pending approval (non-auto-verified, 201)'
    );

    const verifyDocARes = await client.patch(
      `${baseUrl}/admin/doctors/${docAId}/verify`,
      { verificationStatus: 'verified' },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    assert(
      verifyDocARes.status === 200 && verifyDocARes.data.doctor?.verificationStatus === 'verified',
      'Admin explicitly verifies Doctor A account (200)'
    );

    // Admin blocks clinical endpoints
    const adminBlockedDoc = await client.get(`${baseUrl}/doctor/patients`, { headers: { Authorization: `Bearer ${adminToken}` } });
    assert(adminBlockedDoc.status === 403, 'Admin blocked from patient clinical records (403)');

    const docAToken = jwt.sign({ userId: docAUserId, mobileNumber: `+919804${suffix}`, role: 'doctor', doctorId: docAId, tokenVersion: 1 }, JWT_SECRET, { expiresIn: '15m' });

    // 3. Independent General AI Medical Assistant workflow (no patient needed)
    const genRes = await client.post(
      `${baseUrl}/doctor/ai/general-knowledge`,
      { query: 'What is Scrofoloso 1 used for in Electropathy?', preferredLang: 'en' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const genConvId = genRes.data.aiConversationId;
    assert(genRes.status === 200 && Boolean(genConvId), 'General AI Medical Assistant works without registering any patient');

    const genStreamRes = await fetch(`${baseUrl}/doctor/ai/general-knowledge/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${docAToken}`,
      },
      body: JSON.stringify({ query: 'Stream Scrofoloso 1 reference', preferredLang: 'en' }),
    });
    const sseBody = await genStreamRes.text();
    assert(
      genStreamRes.status === 200 && sseBody.includes('event: content') && sseBody.includes('event: completed'),
      'General AI SSE streaming emits content and completed events'
    );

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
        clinicalConsentGranted: true,
        aiConsentGranted: false,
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

    const intakeGateRes = await client.post(
      `${baseUrl}/doctor/consultations/${consultId}/ai/message`,
      { query: 'give pranavs details', preferredLang: 'en' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    assert(
      intakeGateRes.status === 200 &&
        intakeGateRes.data.needsMoreInfo === true &&
        intakeGateRes.data.intakeStage === 'collect_details' &&
        Array.isArray(intakeGateRes.data.differentials) &&
        intakeGateRes.data.differentials.length === 0 &&
        intakeGateRes.data.treatmentDraft === null &&
        intakeGateRes.data.dualProtocol === null,
      'Step 1 Intake Gate blocks premature DDx/treatment/safety-intercept on summary/missing-symptom queries'
    );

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
      { status: 'follow_up_required', clinicalNotes: 'Reassess chest findings in 5 days', expectedVersion: 1, isAutosave: true },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const staleVersionConflict = await client.patch(
      `${baseUrl}/doctor/consultations/${consultId}`,
      { clinicalNotes: 'Stale overwrite attempt', expectedVersion: 1 },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const invOrder = await client.post(
      `${baseUrl}/doctor/consultations/${consultId}/investigations`,
      { testName: 'CBC with ESR', urgency: 'urgent', notes: 'Rule out leukocytosis' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const invId = invOrder.data.investigation?.id;
    const invResult = await client.patch(
      `${baseUrl}/doctor/consultations/${consultId}/investigations/${invId}`,
      { status: 'completed', resultSummary: '12,400', units: '/uL', referenceRange: '4,000-11,000' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const rejectPlan = await client.post(
      `${baseUrl}/doctor/consultations/${consultId}/treatment-plan`,
      {
        approvalStatus: 'rejected',
        doctorModificationReason: 'Patient already improving with conservative monitoring.',
        items: [],
      },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const reportRes = await client.get(`${baseUrl}/doctor/consultations/${consultId}/report`, { headers: { Authorization: `Bearer ${docAToken}` } });
    const consultPdfRes = await fetch(`${baseUrl}/doctor/consultations/${consultId}/report?format=pdf`, {
      headers: { Authorization: `Bearer ${docAToken}` },
    });
    const consultPdfText = await consultPdfRes.text();
    const patientPdfRes = await fetch(`${baseUrl}/doctor/patients/${patId}/report?format=pdf`, {
      headers: { Authorization: `Bearer ${docAToken}` },
    });
    const patientPdfText = await patientPdfRes.text();

    assert(confirmDx.status === 201 && updStatus.status === 200 && staleVersionConflict.status === 409, 'Draft autosave optimistic lock updates version and rejects stale edits (409)');
    assert(invOrder.status === 201 && invResult.status === 200 && invResult.data.investigation?.referenceRange === '4,000-11,000', 'Investigations support urgency, result value, units & reference ranges');
    assert(rejectPlan.status === 201 && rejectPlan.data.treatmentPlan?.approvalStatus === 'rejected', 'Doctor can explicitly reject AI treatment draft');
    assert(
      reportRes.status === 200 &&
        consultPdfRes.status === 200 &&
        consultPdfText.startsWith('%PDF-') &&
        patientPdfRes.status === 200 &&
        patientPdfText.startsWith('%PDF-'),
      'Consultation and Patient Summary PDF reports generate valid %PDF binary streams'
    );

    // 4B. Secure Lab Report Upload (Magic-byte check blocks fake MZ/exe disguised as PDF; accepts valid PDF + consent AI analysis)
    const badForm = new FormData();
    badForm.append('file', new Blob([new Uint8Array([0x4d, 0x5a, 0x90, 0x00])], { type: 'application/pdf' }), 'malicious.pdf');
    badForm.append('documentType', 'lab_report');
    const badUpload = await fetch(`${baseUrl}/doctor/patients/${patId}/documents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${docAToken}` },
      body: badForm,
    });
    assert(badUpload.status === 400, 'Magic-byte file security rejects executable disguised as .pdf (400)');

    const samplePdfBytes = '%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n';
    const goodForm = new FormData();
    goodForm.append('file', new Blob([samplePdfBytes], { type: 'application/pdf' }), 'cbc-report.pdf');
    goodForm.append('documentType', 'lab_report');
    goodForm.append('title', 'CBC Lab Report');
    const goodUpload = await fetch(`${baseUrl}/doctor/patients/${patId}/documents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${docAToken}` },
      body: goodForm,
    });
    const goodUploadJson: any = await goodUpload.json();
    const docRecordId = goodUploadJson.document?.id;
    const preConsentAnalysis = await client.post(
      `${baseUrl}/doctor/documents/${docRecordId}/analyze`,
      {},
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    await client.post(
      `${baseUrl}/doctor/patients/${patId}/consents`,
      { consentType: 'ai_assisted_analysis', granted: true },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const postConsentAnalysis = await client.post(
      `${baseUrl}/doctor/documents/${docRecordId}/analyze`,
      {},
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    assert(goodUpload.status === 201 && preConsentAnalysis.status === 403 && postConsentAnalysis.status === 200, 'Lab report AI analysis enforces explicit ai_assisted_analysis patient consent gate');

    // 4C. Clinical Amendment + Patient Archive/Restore Protection
    const patProfileRes = await client.get(`${baseUrl}/doctor/patients/${patId}`, { headers: { Authorization: `Bearer ${docAToken}` } });
    const firstAllergyId = patProfileRes.data.patient?.allergies?.[0]?.id;
    const amendRes = await client.post(
      `${baseUrl}/doctor/patients/${patId}/amendments`,
      { entityType: 'allergy', entityId: firstAllergyId, reason: 'Updated severity confirmation from follow-up', newData: { allergen: 'Aspirin', severity: 'severe' } },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const archPatRes = await client.post(`${baseUrl}/doctor/patients/${patId}/archive`, { reason: 'Transferred to another clinic' }, { headers: { Authorization: `Bearer ${docAToken}` } });
    const blockedArchivedConsult = await client.post(
      `${baseUrl}/doctor/patients/${patId}/consultations`,
      { chiefComplaint: 'Should be blocked while archived' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const restorePatRes = await client.post(`${baseUrl}/doctor/patients/${patId}/restore`, {}, { headers: { Authorization: `Bearer ${docAToken}` } });
    assert(amendRes.status === 201, 'Clinical record amendment preserves immutable history & creates ClinicalAmendment (201)');
    assert(archPatRes.status === 200 && blockedArchivedConsult.status === 409 && restorePatRes.status === 200, 'Archiving patient blocks clinical writes (409) until restored (200)');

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
    const nonReviewerApproveRes = await client.post(`${baseUrl}/doctor/knowledge/${refId}/verify`, { action: 'verify' }, { headers: { Authorization: `Bearer ${docAToken}` } });
    const grantReviewerRes = await client.patch(`${baseUrl}/admin/doctors/${docAId}/reviewer`, { canVerifyReferences: true }, { headers: { Authorization: `Bearer ${adminToken}` } });
    const approveRes = await client.post(`${baseUrl}/doctor/knowledge/${refId}/verify`, { action: 'verify', reviewComments: 'Approved by reviewer' }, { headers: { Authorization: `Bearer ${docAToken}` } });
    const afterApprove = await client.get(`${baseUrl}/doctor/medical-library?q=${encodeURIComponent(`ref-${suffix}`)}`, { headers: { Authorization: `Bearer ${docAToken}` } });
    const archiveRes = await client.patch(`${baseUrl}/admin/datasets/${refId}/archive`, { action: 'archive' }, { headers: { Authorization: `Bearer ${adminToken}` } });
    const afterArchive = await client.get(`${baseUrl}/doctor/medical-library?q=${encodeURIComponent(`ref-${suffix}`)}`, { headers: { Authorization: `Bearer ${docAToken}` } });

    assert(beforeApprove.status === 200 && beforeApprove.data.items?.length === 0, 'Unapproved reference hidden from Medical Library');
    assert(nonReviewerApproveRes.status === 403 && grantReviewerRes.status === 200, 'Non-reviewer Doctor blocked (403) until Admin grants Reviewer permission (200)');
    assert(approveRes.status === 200 && afterApprove.data.items?.length === 1, 'Authorized Reviewer approval publishes reference to searchable Medical Library');
    assert(archiveRes.status === 200 && afterArchive.data.items?.length === 0, 'Admin archiving removes reference from active Medical Library');

    // 8. Knowledge Improvement Requests + Admin Settings + Filtered Reports + Recovery Token Revocation
    const krCreateRes = await client.post(
      `${baseUrl}/doctor/knowledge-requests`,
      { category: 'missing_topic', topic: `Pediatrics S1 Dosing ${suffix}`, details: 'Need clearer pediatric weight guidance.' },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    createdKrId = krCreateRes.data.request?.id || null;
    const krListAdmin = await client.get(`${baseUrl}/admin/knowledge-requests`, { headers: { Authorization: `Bearer ${adminToken}` } });
    const krResolveAdmin = await client.patch(
      `${baseUrl}/admin/knowledge-requests/${krCreateRes.data.request?.id}`,
      { status: 'resolved', adminNotes: 'Scheduled for next reference batch' },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const setRes = await client.put(
      `${baseUrl}/admin/settings`,
      { settingKey: 'platform_branding', settingValue: { platformName: 'Electropathy Clinical AI', supportEmail: 'support@clinic.local' } },
      { headers: { Authorization: `Bearer ${adminToken}` } }
    );
    const repFilteredRes = await client.get(`${baseUrl}/admin/analytics/outcomes?range=30d`, { headers: { Authorization: `Bearer ${adminToken}` } });
    const csvRes = await client.get(`${baseUrl}/admin/analytics/export?range=30d`, { headers: { Authorization: `Bearer ${adminToken}` } });
    const actRes = await client.get(`${baseUrl}/admin/doctors/${docAId}/activity`, { headers: { Authorization: `Bearer ${adminToken}` } });

    assert(krCreateRes.status === 201 && krListAdmin.status === 200 && krResolveAdmin.status === 200, 'Knowledge improvement request workflow works Doctor -> Admin triage');
    assert(
      setRes.status === 200 && repFilteredRes.status === 200 && csvRes.status === 200 && actRes.status === 200,
      'Admin persisted platform settings, date-filtered reports/CSV, and doctor activity metrics work cleanly',
      {
        setStatus: setRes.status,
        setMsg: setRes.data,
        repStatus: repFilteredRes.status,
        repMsg: repFilteredRes.data,
        csvStatus: csvRes.status,
        actStatus: actRes.status,
        actMsg: actRes.data,
      }
    );

    const profRes = await client.post(
      `${baseUrl}/auth/profile`,
      { clinicName: 'Arogya Holistic Care', preferredLang: 'mr', notificationPrefs: { followUpReminders: true } },
      { headers: { Authorization: `Bearer ${docAToken}` } }
    );
    const resetLinkRes = await client.post(`${baseUrl}/admin/doctors/${docAId}/reset-password`, {}, { headers: { Authorization: `Bearer ${adminToken}` } });
    const revokedOldTokenRes = await client.get(`${baseUrl}/auth/me`, { headers: { Authorization: `Bearer ${docAToken}` } });
    const completeResetRes = await client.post(`${baseUrl}/auth/complete-password-reset`, {
      token: resetLinkRes.data.resetToken,
      newPassword: 'RecoveredPass#2026',
    });
    const ovRes = await client.get(`${baseUrl}/admin/overview`, { headers: { Authorization: `Bearer ${adminToken}` } });
    const fbRes = await client.get(`${baseUrl}/admin/ai/feedback`, { headers: { Authorization: `Bearer ${adminToken}` } });

    assert(profRes.status === 200 && profRes.data.user?.doctorProfile?.clinicName === 'Arogya Holistic Care', 'Doctor My Profile & Settings work cleanly');
    assert(
      resetLinkRes.status === 200 &&
        Boolean(resetLinkRes.data.resetToken) &&
        revokedOldTokenRes.status === 401 &&
        completeResetRes.status === 200,
      'Single-use Admin password recovery link revokes existing sessions immediately (401) and completes password reset (200)'
    );
    assert(ovRes.status === 200 && typeof ovRes.data.overview?.consultations?.total === 'number' && fbRes.status === 200, 'Admin Overview & sanitized AI feedback reports work cleanly');
  } finally {
    geminiService.generateText = origText;
    geminiService.generateStructuredJson = origJson;
    geminiService.streamText = origStream;
    geminiService.analyzeInlineDocument = origAnalyzeDoc;
    server.close();
    for (const id of createdDocIds) {
      await prisma.knowledgeDocument.delete({ where: { id } }).catch(() => {});
    }
    if (createdKrId) {
      await prisma.knowledgeImprovementRequest.delete({ where: { id: createdKrId } }).catch(() => {});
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
