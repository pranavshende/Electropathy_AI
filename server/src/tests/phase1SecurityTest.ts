import express from 'express';
import http from 'http';
import jwt from 'jsonwebtoken';
import axios from 'axios';
import authRoutes from '../routes/authRoutes.js';
import doctorRoutes from '../routes/doctorRoutes.js';
import adminRoutes from '../routes/adminRoutes.js';
import patientRoutes from '../routes/patientRoutes.js';
import conversationRoutes from '../routes/conversationRoutes.js';
import { userService } from '../services/userService.js';
import { tokenService } from '../services/tokenService.js';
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

async function runPhase1SecurityTests() {
  console.log('\n======================================================');
  console.log('🛡️  PHASE 1 SECURITY, RBAC & DECOMMISSIONING TEST SUITE');
  console.log('======================================================\n');

  // Mock userService lookups so test verifies real JWT, RBAC, and middleware behavior deterministically
  const mockUsers: Record<string, User> = {
    'doc-verified-1': {
      id: 'doc-verified-1',
      mobileNumber: '+919800000001',
      fullName: 'Dr. Ashish Wandhare',
      email: 'doctor@electropathy.ai',
      preferredLang: 'en',
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: {
        id: 'doc-prof-1',
        userId: 'doc-verified-1',
        registrationNo: 'MH-12345',
        verificationStatus: 'verified',
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    'doc-pending-1': {
      id: 'doc-pending-1',
      mobileNumber: '+919800000002',
      fullName: 'Dr. Pending',
      email: 'pending@electropathy.ai',
      preferredLang: 'en',
      role: 'doctor',
      accountStatus: 'pending_verification',
      isActive: true,
      doctorProfile: {
        id: 'doc-prof-2',
        userId: 'doc-pending-1',
        verificationStatus: 'pending',
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    'admin-1': {
      id: 'admin-1',
      mobileNumber: '+919999999999',
      fullName: 'System Admin',
      email: 'admin@electropathy.ai',
      preferredLang: 'en',
      role: 'admin',
      accountStatus: 'active',
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    'legacy-patient-1': {
      id: 'legacy-patient-1',
      mobileNumber: '+918421358609',
      fullName: 'Legacy Patient',
      preferredLang: 'en',
      role: 'patient',
      accountStatus: 'decommissioned_patient_account',
      isActive: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  };

  userService.findById = async (id: string) => mockUsers[id] || null;

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/doctor', doctorRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/patients', patientRoutes);
  app.use('/api/conversations', conversationRoutes);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;

  const client = axios.create({ validateStatus: () => true });

  try {
    // 1. Discontinued patient endpoints return 410 Gone
    const sendOtpRes = await client.post(`${baseUrl}/auth/send-otp`, { mobileNumber: '8421358609' });
    assert(sendOtpRes.status === 410, 'POST /api/auth/send-otp returns 410 Gone', sendOtpRes.status);

    const verifyOtpRes = await client.post(`${baseUrl}/auth/verify-otp`, { mobileNumber: '8421358609', otp: '123456' });
    assert(verifyOtpRes.status === 410, 'POST /api/auth/verify-otp returns 410 Gone', verifyOtpRes.status);

    const resetPwRes = await client.post(`${baseUrl}/auth/reset-password`, {});
    assert(resetPwRes.status === 410, 'POST /api/auth/reset-password returns 410 Gone', resetPwRes.status);

    const convRes = await client.get(`${baseUrl}/conversations`);
    assert(convRes.status === 410, 'GET /api/conversations returns 410 Gone', convRes.status);

    // 2. Unauthenticated requests return 401
    const unauthDoctor = await client.get(`${baseUrl}/doctor/protocol/matrix`);
    assert(unauthDoctor.status === 401, 'Unauthenticated GET /api/doctor/protocol/matrix returns 401', unauthDoctor.status);

    const unauthAdmin = await client.get(`${baseUrl}/admin/overview`);
    assert(unauthAdmin.status === 401, 'Unauthenticated GET /api/admin/overview returns 401', unauthAdmin.status);

    // 3. Legacy patient token rejected with 403
    const legacyPatientToken = jwt.sign(
      { userId: 'legacy-patient-1', mobileNumber: '+918421358609', role: 'patient' },
      JWT_SECRET,
      { expiresIn: '5m' }
    );
    const patientMe = await client.get(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${legacyPatientToken}` },
    });
    assert(patientMe.status === 403, 'Legacy patient token returns 403 on /api/auth/me', patientMe.status);

    const patientDoc = await client.get(`${baseUrl}/doctor/protocol/matrix`, {
      headers: { Authorization: `Bearer ${legacyPatientToken}` },
    });
    assert(patientDoc.status === 403, 'Legacy patient token returns 403 on /api/doctor/*', patientDoc.status);

    // 4. 2FA challenge token cannot be used as access token
    const challengeToken = tokenService.generate2faChallengeToken(mockUsers['doc-verified-1']!);
    const challengeMe = await client.get(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${challengeToken}` },
    });
    assert(challengeMe.status === 401, '2FA challenge token rejected as bearer access token (401)', challengeMe.status);

    // 5. Pending (unverified) Doctor blocked from clinical routes (403)
    const pendingDocToken = jwt.sign(
      { userId: 'doc-pending-1', mobileNumber: '+919800000002', role: 'doctor', doctorId: 'doc-prof-2' },
      JWT_SECRET,
      { expiresIn: '5m' }
    );
    const pendingDocRes = await client.get(`${baseUrl}/doctor/protocol/matrix`, {
      headers: { Authorization: `Bearer ${pendingDocToken}` },
    });
    assert(pendingDocRes.status === 403, 'Unverified pending Doctor blocked from /api/doctor/* (403)', pendingDocRes.status);

    // 6. Operational Admin blocked from Doctor clinical routes & clinical Admin endpoints (403)
    const adminToken = jwt.sign(
      { userId: 'admin-1', mobileNumber: '+919999999999', role: 'admin' },
      JWT_SECRET,
      { expiresIn: '5m' }
    );
    const adminOnDoctor = await client.get(`${baseUrl}/doctor/protocol/matrix`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(adminOnDoctor.status === 403, 'Operational Admin blocked from /api/doctor/* (403)', adminOnDoctor.status);

    const adminClinicalCases = await client.get(`${baseUrl}/admin/patient-cases`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(adminClinicalCases.status === 403, 'Operational Admin blocked from /api/admin/patient-cases (403)', adminClinicalCases.status);

    const adminClinicalConvs = await client.get(`${baseUrl}/admin/conversations`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert(adminClinicalConvs.status === 403, 'Operational Admin blocked from /api/admin/conversations (403)', adminClinicalConvs.status);

    // 7. Verified Doctor allowed on /api/doctor/* and blocked on /api/admin/*
    const verifiedDocToken = jwt.sign(
      { userId: 'doc-verified-1', mobileNumber: '+919800000001', role: 'doctor', doctorId: 'doc-prof-1' },
      JWT_SECRET,
      { expiresIn: '5m' }
    );
    const docOnMatrix = await client.get(`${baseUrl}/doctor/protocol/matrix`, {
      headers: { Authorization: `Bearer ${verifiedDocToken}` },
    });
    assert(docOnMatrix.status === 200 && docOnMatrix.data.success, 'Verified Doctor accesses /api/doctor/protocol/matrix (200)', docOnMatrix.status);

    const docOnAdmin = await client.get(`${baseUrl}/admin/doctors`, {
      headers: { Authorization: `Bearer ${verifiedDocToken}` },
    });
    assert(docOnAdmin.status === 403, 'Verified Doctor blocked from /api/admin/doctors (403)', docOnAdmin.status);

    // 8. Trusted Device Token validation (version & suspension checks)
    const trustedTok = tokenService.generateTrustedDeviceToken({
      id: 'doc-verified-1',
      role: 'doctor',
      tokenVersion: 1,
    });
    assert(
      tokenService.verifyTrustedDeviceToken(trustedTok, {
        id: 'doc-verified-1',
        isActive: true,
        accountStatus: 'active',
        tokenVersion: 1,
        doctorProfile: { verificationStatus: 'verified' },
      }),
      'Trusted device token accepted for active user with matching tokenVersion'
    );
    assert(
      !tokenService.verifyTrustedDeviceToken(trustedTok, {
        id: 'doc-verified-1',
        isActive: true,
        accountStatus: 'active',
        tokenVersion: 2,
        doctorProfile: { verificationStatus: 'verified' },
      }),
      'Trusted device token rejected after tokenVersion increment (password change / revoke)'
    );
    assert(
      !tokenService.verifyTrustedDeviceToken(trustedTok, {
        id: 'doc-verified-1',
        isActive: true,
        accountStatus: 'suspended',
        tokenVersion: 1,
        doctorProfile: { verificationStatus: 'suspended' },
      }),
      'Trusted device token rejected for suspended account'
    );

    // 9. POST /api/auth/profile ignores password field (must use /change-password)
    let capturedProfileUpdates: any = null;
    const origUpdateProfile = userService.updateProfile.bind(userService);
    userService.updateProfile = async (_userId: string, updates: any) => {
      capturedProfileUpdates = updates;
      return mockUsers['doc-verified-1']!;
    };
    const profileRes = await client.post(
      `${baseUrl}/auth/profile`,
      { fullName: 'Dr. Updated', password: 'NewPassword123!' },
      { headers: { Authorization: `Bearer ${verifiedDocToken}` } }
    );
    userService.updateProfile = origUpdateProfile;
    assert(
      profileRes.status === 200 && capturedProfileUpdates && capturedProfileUpdates.passwordHash === undefined,
      'POST /api/auth/profile ignores password field and does not set passwordHash',
      capturedProfileUpdates
    );

    console.log(`\n📊 PHASE 1 TEST RESULTS: ${passed} PASSED, ${failed} FAILED\n`);
    if (failed > 0) process.exitCode = 1;
  } finally {
    server.close();
  }
}

runPhase1SecurityTests().catch((err) => {
  console.error('Phase 1 test fatal error:', err);
  process.exit(1);
});
