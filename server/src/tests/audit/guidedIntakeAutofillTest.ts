import { prisma, pgPool } from '../../db/prisma.js';
import { clinicalCopilotService } from '../../services/clinicalCopilotService.js';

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

async function runGuidedIntakeTest() {
  console.log('\n==============================================================');
  console.log('📝 GUIDED CHATBOT INTAKE & AUTOFILL VERIFICATION TEST');
  console.log('==============================================================\n');

  const suffix = Date.now().toString().slice(-6);
  let docUserId = '';
  let patientId = '';

  try {
    const doc = await prisma.user.create({
      data: {
        mobileNumber: `+919888${suffix}`,
        email: `intake-test-${suffix}@electropathy.ai`,
        fullName: 'Dr. Intake Tester',
        role: 'doctor',
        accountStatus: 'active',
        isActive: true,
        doctorProfile: { create: { verificationStatus: 'verified', verifiedAt: new Date() } },
      },
      include: { doctorProfile: true },
    });
    docUserId = doc.id;
    const doctorId = doc.doctorProfile!.id;

    const patient = await prisma.patient.create({
      data: {
        patientCode: `PAT-INT-${suffix}`,
        fullName: `Intake Test ${suffix}`,
        phone: `+919777${suffix}`,
        consentStatus: 'consented',
        registeredByDoctorId: doctorId,
      },
    });
    patientId = patient.id;
    await prisma.doctorPatientAccess.create({ data: { doctorId, patientId, accessLevel: 'owner' } });

    const consult = await prisma.consultation.create({
      data: { patientId, doctorId, status: 'in_progress' },
    });

    // 1. Auto-greeting on new empty consultation
    const greet1 = await clinicalCopilotService.startGuidedIntakeGreeting(doctorId, consult.id, 'en');
    assert(greet1.created === true, 'Initial guided intake greeting created');
    assert(greet1.intake.completenessPercent === 0, 'Initial empty patient completeness is 0%', greet1.intake.completenessPercent);

    // 2. Idempotency check (calling greet again must NOT duplicate message)
    const greet2 = await clinicalCopilotService.startGuidedIntakeGreeting(doctorId, consult.id, 'en');
    assert(greet2.created === false, 'Second greet call is idempotent (no duplicate message)');

    // 3. Send rich natural-language clinical reply
    const msgRes = await clinicalCopilotService.processConsultationMessage(
      doctorId,
      consult.id,
      '42 male, BP 132/84, HR 78, SpO2 98, weight 74 kg, fever and headache for 3 days moderate, allergic to Penicillin, taking Metformin 500mg BD, diabetes since 4 years, irregular spicy diet and poor sleep',
      'en'
    );
    assert((msgRes.pendingExtractions?.length || 0) >= 4, 'Staged multiple extracted patient facts in PendingExtraction', msgRes.pendingExtractions?.length);

    // 4. Verify permanent tables were NOT silently mutated before Confirm All
    const allergyBefore = await prisma.patientAllergy.count({ where: { clinicalPatientId: patientId } });
    const vitalsBefore = await prisma.clinicalObservation.count({ where: { patientId } });
    assert(allergyBefore === 0 && vitalsBefore === 0, 'Permanent chart tables NOT silently mutated before doctor confirmation');

    // 5. Verify live intake state shows pending_autofill slots
    const stateBeforeConfirm = await clinicalCopilotService.getIntakeState(doctorId, consult.id);
    const pendingSlots = stateBeforeConfirm.slots.filter((s) => s.status === 'pending_autofill');
    assert(pendingSlots.length >= 4, 'Intake state highlights >= 4 pending_autofill slots', pendingSlots.map((s) => s.key));
    assert(stateBeforeConfirm.completenessPercent >= 50, 'Completeness percentage updated live from pending autofill', stateBeforeConfirm.completenessPercent);

    // 6. Execute 1-click Confirm All
    const confirmAll = await clinicalCopilotService.confirmAllPendingExtractions(doctorId, consult.id);
    assert(confirmAll.confirmedCount >= 4, 'Confirm All promoted >= 4 pending extractions', confirmAll.confirmedCount);

    // 7. Verify permanent DB tables now reflect confirmed autofilled info
    const [updatedPatient, allergyAfter, vitalsAfter, lifeAfter, symAfter] = await Promise.all([
      prisma.patient.findUnique({ where: { id: patientId } }),
      prisma.patientAllergy.count({ where: { clinicalPatientId: patientId } }),
      prisma.clinicalObservation.count({ where: { patientId } }),
      prisma.patientLifestyle.count({ where: { clinicalPatientId: patientId } }),
      prisma.patientSymptom.count({ where: { clinicalPatientId: patientId } }),
    ]);
    assert(updatedPatient?.age === 42 && updatedPatient?.gender === 'male', 'Demographics (age=42, gender=male) autofilled into Patient table');
    assert(allergyAfter >= 1, 'Allergy promoted into PatientAllergy table');
    assert(vitalsAfter >= 1, 'Vitals promoted into ClinicalObservation table');
    assert(symAfter >= 1, 'Symptom promoted into PatientSymptom table');
    assert(lifeAfter >= 1, 'Lifestyle promoted into PatientLifestyle table');

    console.log(`\n📊 GUIDED INTAKE TEST RESULTS: ${passed} PASSED, ${failed} FAILED\n`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    if (patientId) await prisma.patient.delete({ where: { id: patientId } }).catch(() => {});
    if (docUserId) await prisma.user.delete({ where: { id: docUserId } }).catch(() => {});
    await prisma.$disconnect();
    await pgPool.end();
  }
}

runGuidedIntakeTest().catch((err) => {
  console.error('Guided intake test fatal error:', err);
  process.exit(1);
});
