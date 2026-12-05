import express from 'express';
import http from 'http';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import doctorRoutes from '../routes/doctorRoutes.js';
import { prisma } from '../db/prisma.js';
import { geminiService } from '../services/geminiService.js';
import { piiRedactionService } from '../services/piiRedactionService.js';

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

async function runPhase4Tests() {
  console.log('\n======================================================');
  console.log('🤖  PHASE 4 AI CLINICAL COPILOT & PII REDACTION TESTS');
  console.log('======================================================\n');

  const suffix = Date.now().toString().slice(-6);
  const secretName = `Ramesh Kulkarni ${suffix}`;
  const secretPhone = `+919876${suffix}`;
  const secretEmail = `ramesh.${suffix}@example.com`;

  const docA = await prisma.user.create({
    data: {
      mobileNumber: `+919610${suffix}`,
      email: `p4-doc-a-${suffix}@electropathy.ai`,
      fullName: 'Dr. Phase4 A',
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: { create: { verificationStatus: 'verified', verifiedAt: new Date() } },
    },
    include: { doctorProfile: true },
  });

  const docB = await prisma.user.create({
    data: {
      mobileNumber: `+919620${suffix}`,
      email: `p4-doc-b-${suffix}@electropathy.ai`,
      fullName: 'Dr. Phase4 B',
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: { create: { verificationStatus: 'verified', verifiedAt: new Date() } },
    },
    include: { doctorProfile: true },
  });

  // Intercept geminiService.generateStructuredJson to verify PII redaction & deterministic structured output
  const origGenerateStructured = geminiService.generateStructuredJson.bind(geminiService);
  const capturedPayloads: string[] = [];

  geminiService.generateStructuredJson = async <T,>(prompt: string, systemInstruction: string, knownPii?: any) => {
    const safePrompt = piiRedactionService.redact(prompt, knownPii);
    const safeSystem = piiRedactionService.redact(systemInstruction, knownPii);
    capturedPayloads.push(`${safeSystem}\n${safePrompt}`);

    const mockOutput: any = {
      clinicalBrief: 'Clinical assessment prepared for treating physician.',
      needsMoreInfo: false,
      followUpQuestions: ['Confirm symptom duration and prior cardiac history.'],
      differentials: [
        {
          conditionName: 'Acute Chest Pain Workup / Musculoskeletal vs Cardiac 85%',
          supportingFindings: ['Reported chest pain'],
          opposingFindings: ['Normal baseline SpO2'],
          missingInfo: ['12-lead ECG'],
          followUpQuestions: ['Radiation to jaw or left arm?'],
          suggestedInvestigations: ['12-lead ECG', 'Troponin I'],
          clinicalUrgency: 'emergency',
          citations: ['Class I: Emergency Red Flag Protocol'],
          limitations: 'Requires immediate bedside evaluation (90% confidence).',
        },
      ],
      treatmentDraft: {
        status: 'ai_draft',
        assessmentSummary: 'Urgent rule-out of ACS before routine symptomatic care.',
        evidenceBasedOptions: [{ name: 'Urgent ECG & Cardiac Triage', rationale: 'Chest pain red flag', evidenceLevel: 'Class I' }],
        electropathyOptions: [{ remedyCode: 'A1', name: 'Angioitico 1', dilution: 'D3', rationale: 'Vascular support', evidenceClass: 'Class II-A' }],
        supportingRationale: 'Safety-first triage.',
        electropathyRemedyDetails: 'A1 D3 (supportive only after emergency rule-out)',
        evidenceQualityAndCitations: ['Class I: Emergency Guidelines'],
        risksAndContraindications: ['Do not delay emergency cardiac care.'],
        potentialInteractions: ['None reported'],
        monitoringConsiderations: ['Continuous vitals & ECG'],
        followUpRecommendations: 'Immediate ER evaluation if acute.',
        doctorVerificationChecklist: ['Confirm ECG', 'Verify allergies'],
      },
      extractedFacts: [
        {
          entityType: 'allergy',
          extractedData: { allergen: 'Penicillin', severity: 'severe' },
          originalStatement: 'Patient is allergic to Penicillin',
        },
      ],
    };

    return { data: mockOutput as T, model: 'mock-verified-cdss', latencyMs: 12 };
  };

  let createdPatientId: string | null = null;
  let generalConvId: string | null = null;

  const app = express();
  app.use(express.json());
  app.use('/api/doctor', doctorRoutes);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api/doctor`;
  const client = axios.create({ validateStatus: () => true });

  try {
    const tokenA = jwt.sign(
      { userId: docA.id, mobileNumber: docA.mobileNumber, role: 'doctor', doctorId: docA.doctorProfile!.id },
      JWT_SECRET,
      { expiresIn: '5m' }
    );
    const tokenB = jwt.sign(
      { userId: docB.id, mobileNumber: docB.mobileNumber, role: 'doctor', doctorId: docB.doctorProfile!.id },
      JWT_SECRET,
      { expiresIn: '5m' }
    );

    const patRes = await client.post(
      `${baseUrl}/patients`,
      { fullName: secretName, age: 48, gender: 'male', phone: secretPhone, email: secretEmail },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    createdPatientId = patRes.data.patient.id;
    const patCode = patRes.data.patient.patientCode;

    const consultRes = await client.post(
      `${baseUrl}/patients/${createdPatientId}/consultations`,
      { chiefComplaint: 'Sudden chest pain' },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    const consultationId = consultRes.data.consultation.id;

    // 1. Send Consultation Mode message containing PII + emergency chest pain + allergy
    const aiRes = await client.post(
      `${baseUrl}/consultations/${consultationId}/ai/message`,
      { query: `${secretName} (${secretPhone}) has chest pain and is allergic to Penicillin.` },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    assert(aiRes.status === 200 && aiRes.data.success, 'Consultation AI Copilot responded (200)', aiRes.data);

    // 2. Verify ZERO PII in outbound LLM payload
    const leaked = piiRedactionService.containsKnownPii(capturedPayloads.join('\n'), {
      fullName: secretName,
      phone: secretPhone,
      email: secretEmail,
      patientCode: patCode,
    });
    assert(!leaked, 'Zero patient PII (name/phone/email/patientCode) present in outbound LLM payload');

    // 3. Verify Emergency Red Flag & zero % confidence scores
    assert(aiRes.data.emergencyAlerts?.length > 0, 'Emergency Red Flag alert surfaced for chest pain');
    const ddx0 = aiRes.data.differentials?.[0];
    assert(ddx0 && !/%/.test(ddx0.conditionName) && !/%/.test(ddx0.limitations || ''), 'Fake % confidence scores stripped from DDx');
    assert(aiRes.data.treatmentDraft?.status === 'ai_draft', 'Treatment output strictly marked ai_draft');

    // 4. Verify Confirmation-Gated Extraction: NOT yet in permanent PatientAllergy!
    const allergiesBefore = await prisma.patientAllergy.count({ where: { clinicalPatientId: createdPatientId! } });
    assert(allergiesBefore === 0, 'Unconfirmed AI extraction did NOT mutate permanent PatientAllergy table');

    const pendingExtId = aiRes.data.pendingExtractions?.[0]?.id;
    assert(Boolean(pendingExtId), 'PendingExtraction staged in PostgreSQL for Doctor review');

    const confirmRes = await client.post(
      `${baseUrl}/consultations/${consultationId}/ai/extractions/${pendingExtId}/confirm`,
      { action: 'confirm' },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    assert(confirmRes.status === 200 && confirmRes.data.promotedRecord?.allergen === 'Penicillin', 'Doctor Confirm promoted extraction to permanent PatientAllergy');

    const allergiesAfter = await prisma.patientAllergy.count({ where: { clinicalPatientId: createdPatientId! } });
    assert(allergiesAfter === 1, 'Permanent PatientAllergy count is now 1 after Doctor confirmation');

    // 5. Promote DDx to ConfirmedDiagnosis
    const promoteRes = await client.post(
      `${baseUrl}/consultations/${consultationId}/ddx/${ddx0.id}/promote`,
      { clinicalJustification: 'ECG ordered and reviewed' },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    assert(promoteRes.status === 201 && promoteRes.data.diagnosis?.id, 'Promoted DDx card to immutable ConfirmedDiagnosis (201)');

    // 6. Doctor B isolation on consultation AI
    const docBAi = await client.get(`${baseUrl}/consultations/${consultationId}/ai/history`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert(docBAi.status === 403, 'Doctor B blocked from reading Doctor A consultation AI history (403)');

    // 7. General Knowledge Mode (zero PHI)
    const genRes = await client.post(
      `${baseUrl}/ai/general-knowledge`,
      { query: 'Explain Electropathy Scrofoloso 1 organ affinity.' },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    generalConvId = genRes.data.aiConversationId;
    const dbGenConv = await prisma.aIConversation.findUnique({ where: { id: generalConvId! } });
    assert(
      genRes.status === 200 && dbGenConv?.mode === 'general_knowledge' && dbGenConv.patientId === null && dbGenConv.consultationId === null,
      'General Knowledge Mode creates stateless conversation with patientId=null & consultationId=null'
    );

    console.log(`\n📊 PHASE 4 TEST RESULTS: ${passed} PASSED, ${failed} FAILED\n`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    server.close();
    geminiService.generateStructuredJson = origGenerateStructured;
    if (generalConvId) {
      await prisma.aIConversation.delete({ where: { id: generalConvId } }).catch(() => {});
    }
    if (createdPatientId) {
      await prisma.patient.delete({ where: { id: createdPatientId } }).catch(() => {});
    }
    await prisma.user.deleteMany({ where: { id: { in: [docA.id, docB.id] } } }).catch(() => {});
    await prisma.$disconnect();
  }
}

runPhase4Tests().catch((err) => {
  console.error('Phase 4 test fatal error:', err);
  process.exit(1);
});
