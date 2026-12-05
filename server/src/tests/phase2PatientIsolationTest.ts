import express from 'express';
import http from 'http';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import crypto from 'crypto';
import doctorRoutes from '../routes/doctorRoutes.js';
import { prisma } from '../db/prisma.js';
import { userService } from '../services/userService.js';
import { documentStorageService } from '../services/documentStorageService.js';
import { User } from '../types/index.js';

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

async function runPhase2Tests() {
  console.log('\n======================================================');
  console.log('🩺  PHASE 2 DOCTOR-MANAGED PATIENT & ISOLATION TESTS');
  console.log('======================================================\n');

  // Use two real Doctor records in DB (create temporary ones if needed and clean up)
  const suffix = Date.now().toString().slice(-6);
  const userA = await prisma.user.create({
    data: {
      mobileNumber: `+919100${suffix}`,
      email: `doc-a-${suffix}@electropathy.ai`,
      fullName: 'Dr. Test A',
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: {
        create: { verificationStatus: 'verified', verifiedAt: new Date() },
      },
    },
    include: { doctorProfile: true },
  });

  const userB = await prisma.user.create({
    data: {
      mobileNumber: `+919200${suffix}`,
      email: `doc-b-${suffix}@electropathy.ai`,
      fullName: 'Dr. Test B',
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: {
        create: { verificationStatus: 'verified', verifiedAt: new Date() },
      },
    },
    include: { doctorProfile: true },
  });

  const realFindById = userService.findById.bind(userService);
  let createdPatientId: string | null = null;
  let storedFileKey: string | null = null;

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
      { userId: userA.id, mobileNumber: userA.mobileNumber, role: 'doctor', doctorId: userA.doctorProfile!.id },
      JWT_SECRET,
      { expiresIn: '5m' }
    );
    const tokenB = jwt.sign(
      { userId: userB.id, mobileNumber: userB.mobileNumber, role: 'doctor', doctorId: userB.doctorProfile!.id },
      JWT_SECRET,
      { expiresIn: '5m' }
    );

    // 1. Doctor A registers a patient with vitals & optional fields
    const regRes = await client.post(
      `${baseUrl}/patients`,
      {
        fullName: `Test Patient ${suffix}`,
        age: 34,
        gender: 'female',
        allergies: [{ allergen: 'Penicillin', severity: 'severe' }],
        medicalHistory: [{ condition: 'Hypothyroidism', status: 'current' }],
        vitals: {
          bloodPressureSys: 118,
          bloodPressureDia: 76,
          heartRate: 74,
          heightCm: 165,
          weightKg: 60,
        },
      },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );

    assert(regRes.status === 201 && regRes.data.success, 'Doctor A registered patient with vitals & allergies (201)', regRes.data);
    createdPatientId = regRes.data.patient?.id;
    assert(/^PAT-\d{4}-\d{4}$/.test(regRes.data.patient?.patientCode || ''), 'Auto-generated PAT-YYYY-XXXX code', regRes.data.patient?.patientCode);
    assert(regRes.data.patient?.clinicalObservations?.[0]?.bmi === 22, 'BMI auto-computed accurately (22.0)', regRes.data.patient?.clinicalObservations?.[0]?.bmi);

    // 2. Doctor A records follow-up vitals
    const vitalsRes = await client.post(
      `${baseUrl}/patients/${createdPatientId}/vitals`,
      { bloodPressureSys: 120, bloodPressureDia: 80, spo2: 99 },
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    assert(vitalsRes.status === 201 && vitalsRes.data.observation?.spo2 === 99, 'Doctor A recorded follow-up vitals (201)');

    // 3. Doctor B is blocked by DoctorPatientAccess (403 Forbidden)
    const docBRead = await client.get(`${baseUrl}/patients/${createdPatientId}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert(docBRead.status === 403, 'Doctor B blocked from reading Doctor A patient (403 Forbidden)', docBRead.status);

    const docBVitals = await client.post(
      `${baseUrl}/patients/${createdPatientId}/vitals`,
      { heartRate: 88 },
      { headers: { Authorization: `Bearer ${tokenB}` } }
    );
    assert(docBVitals.status === 403, 'Doctor B blocked from writing vitals to Doctor A patient (403 Forbidden)', docBVitals.status);

    // 4. Encrypted Document Storage round-trip & authorized streaming
    const samplePdf = Buffer.from('%PDF-1.4\n%Electropathy Test Lab Report\n%%EOF', 'utf-8');
    const savedDoc = await documentStorageService.saveEncryptedFile(samplePdf, 'cbc_report.pdf');
    storedFileKey = savedDoc.fileKey;
    const dbDoc = await prisma.medicalDocument.create({
      data: {
        patientId: createdPatientId!,
        uploadedByDoctorId: userA.doctorProfile!.id,
        fileName: savedDoc.fileName,
        originalName: 'cbc_report.pdf',
        mimeType: 'application/pdf',
        fileSize: savedDoc.fileSize,
        fileKey: savedDoc.fileKey,
        checksum: savedDoc.checksum,
        encryptionIv: savedDoc.encryptionIv,
        documentType: 'lab_report',
      },
    });

    const docAStream = await client.get(`${baseUrl}/documents/${dbDoc.id}`, {
      headers: { Authorization: `Bearer ${tokenA}` },
      responseType: 'arraybuffer',
    });
    const decryptedHash = crypto.createHash('sha256').update(Buffer.from(docAStream.data)).digest('hex');
    assert(docAStream.status === 200 && decryptedHash === savedDoc.checksum, 'Doctor A streams decrypted PDF matching SHA-256 checksum');

    const docBStream = await client.get(`${baseUrl}/documents/${dbDoc.id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert(docBStream.status === 403, 'Doctor B blocked from streaming Doctor A patient document (403 Forbidden)', docBStream.status);

    console.log(`\n📊 PHASE 2 TEST RESULTS: ${passed} PASSED, ${failed} FAILED\n`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    server.close();
    if (createdPatientId) {
      await prisma.patient.delete({ where: { id: createdPatientId } }).catch(() => {});
    }
    await prisma.user.deleteMany({ where: { id: { in: [userA.id, userB.id] } } }).catch(() => {});
    if (storedFileKey) {
      const fs = await import('fs/promises');
      const path = await import('path');
      await fs.unlink(path.resolve(process.cwd(), 'storage', 'encrypted_docs', storedFileKey)).catch(() => {});
    }
    userService.findById = realFindById;
    await prisma.$disconnect();
  }
}

runPhase2Tests().catch((err) => {
  console.error('Phase 2 test fatal error:', err);
  process.exit(1);
});
