import bcrypt from 'bcryptjs';
import { prisma } from '../db/prisma.js';
import { isSampleOtpEnabled, getSampleOtpCode, otpService } from '../services/otpService.js';
import { smsService } from '../services/smsService.js';
import { authController } from '../controllers/authController.js';
import { adminController } from '../controllers/adminController.js';
import { userService } from '../services/userService.js';
import { tokenService } from '../services/tokenService.js';
import { auditService } from '../services/auditService.js';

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

async function runSampleOtpTests() {
  console.log('\n======================================================');
  console.log('🔐 SAMPLE 2FA OTP TESTING-PHASE VERIFICATION');
  console.log('======================================================\n');

  const prevEnv = process.env.NODE_ENV;
  const prevAllowDev = process.env.ALLOW_DEV_OTP;
  const prevBlackSms = process.env.BLACKSMS_AUTH_KEY;

  // Simulate production deployment without BlackSMS key & without ALLOW_DEV_OTP
  process.env.NODE_ENV = 'production';
  delete process.env.ALLOW_DEV_OTP;
  delete process.env.BLACKSMS_AUTH_KEY;

  assert(isSampleOtpEnabled() === true, 'Sample OTP mode enabled by default during testing phase');
  assert(getSampleOtpCode() === '123456', 'Default sample OTP code is 123456');

  const smsRes = await smsService.sendOtp('+919823888801', '123456');
  assert(
    smsRes.success === true && String(smsRes.requestId || '').startsWith('sample_otp_'),
    'smsService.sendOtp bypasses BlackSMS cleanly even in NODE_ENV=production without BLACKSMS_AUTH_KEY'
  );

  // Mock Prisma otpVerification & user lookups in-memory for deterministic offline execution
  const otpRows: any[] = [];
  const origOtpFindFirst = prisma.otpVerification.findFirst.bind(prisma.otpVerification);
  const origOtpUpdateMany = prisma.otpVerification.updateMany.bind(prisma.otpVerification);
  const origOtpFindUnique = prisma.otpVerification.findUnique.bind(prisma.otpVerification);
  const origTransaction = prisma.$transaction.bind(prisma);
  const origUserFindFirst = prisma.user.findFirst.bind(prisma.user);
  const origFindById = userService.findById.bind(userService);
  const origGenTokens = tokenService.generateTokens.bind(tokenService);
  const origAuditLog = auditService.log.bind(auditService);

  const pwHash = await bcrypt.hash('Password@1234', 10);
  const docUserRecord: any = {
    id: 'doc-sample-1',
    mobileNumber: '+919823888801',
    fullName: 'Dr. Sample Tester',
    email: 'doctor@electropathy.ai',
    passwordHash: pwHash,
    preferredLang: 'en',
    role: 'doctor',
    accountStatus: 'active',
    isActive: true,
    tokenVersion: 1,
    doctorProfile: { id: 'prof-1', verificationStatus: 'verified' },
  };
  const adminUserRecord: any = {
    id: 'adm-sample-1',
    mobileNumber: '+919999999999',
    fullName: 'Admin Tester',
    email: 'admin@electropathy.ai',
    passwordHash: pwHash,
    preferredLang: 'en',
    role: 'admin',
    accountStatus: 'active',
    isActive: true,
    tokenVersion: 1,
    doctorProfile: null,
  };

  (prisma as any).$transaction = async (fn: any) =>
    fn({
      otpVerification: {
        updateMany: async ({ where, data }: any) => {
          for (const r of otpRows) {
            if (r.mobileNumber === where.mobileNumber && r.isUsed === where.isUsed) {
              Object.assign(r, data);
            }
          }
          return { count: 1 };
        },
        create: async ({ data }: any) => {
          const row = { id: `otp-${otpRows.length + 1}`, createdAt: new Date(), ...data };
          otpRows.push(row);
          return row;
        },
      },
    });
  (prisma.otpVerification as any).findFirst = async ({ where }: any) => {
    const nums = where.mobileNumber?.in ? where.mobileNumber.in : [where.mobileNumber];
    const filtered = otpRows
      .filter((r) => nums.includes(r.mobileNumber) && (where.isUsed === undefined || r.isUsed === where.isUsed))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return filtered[0] || null;
  };
  (prisma.otpVerification as any).updateMany = async ({ where, data }: any) => {
    let count = 0;
    for (const r of otpRows) {
      if (r.id === where.id && (where.isUsed === undefined || r.isUsed === where.isUsed)) {
        if (where.attempts?.lt !== undefined && r.attempts >= where.attempts.lt) continue;
        if (data.attempts?.increment) r.attempts += data.attempts.increment;
        if (data.isUsed !== undefined) r.isUsed = data.isUsed;
        count++;
      }
    }
    return { count };
  };
  (prisma.otpVerification as any).findUnique = async ({ where }: any) =>
    otpRows.find((r) => r.id === where.id) || null;
  (prisma.user as any).findFirst = async ({ where }: any) => {
    if (where?.role === 'admin') return adminUserRecord;
    return docUserRecord;
  };
  userService.findById = async (id: string) =>
    id === adminUserRecord.id ? adminUserRecord : docUserRecord;
  tokenService.generateTokens = async () => ({
    accessToken: 'mock-access',
    refreshToken: 'mock-refresh',
    expiresIn: '15m',
  });
  auditService.log = async () => {};

  try {
    // 1. Doctor Step 1 Login returns Sample OTP even under NODE_ENV=production
    const { res: docLoginRes, out: docLoginOut } = makeMockRes();
    await authController.loginWithPassword(
      { body: { identifier: '9823888801', password: 'Password@1234', portal: 'doctor' }, headers: {}, socket: {} } as any,
      docLoginRes
    );
    assert(
      docLoginOut.statusCode === 200 &&
        docLoginOut.body?.requires2FA === true &&
        docLoginOut.body?.isSampleOtp === true &&
        docLoginOut.body?.devOtp === '123456',
      'Doctor loginWithPassword returns isSampleOtp=true & devOtp=123456 in NODE_ENV=production'
    );

    // 2. Wrong OTP rejected cleanly
    const { res: badOtpRes, out: badOtpOut } = makeMockRes();
    await authController.verify2fa(
      { body: { challengeToken: docLoginOut.body.challengeToken, otp: '000000' }, headers: {}, socket: {} } as any,
      badOtpRes
    );
    assert(badOtpOut.statusCode === 400, 'Invalid OTP 000000 rejected cleanly (HTTP 400)');

    // 3. Sample OTP 123456 verified cleanly -> issues tokens
    const { res: goodOtpRes, out: goodOtpOut } = makeMockRes();
    await authController.verify2fa(
      { body: { challengeToken: docLoginOut.body.challengeToken, otp: '123456', trustDevice: true }, headers: {}, socket: {} } as any,
      goodOtpRes
    );
    assert(
      goodOtpOut.statusCode === 200 &&
        goodOtpOut.body?.success === true &&
        goodOtpOut.body?.tokens?.accessToken === 'mock-access' &&
        Boolean(goodOtpOut.body?.trustedDeviceToken),
      'Doctor verify2fa accepts sample OTP 123456 and issues tokens + trustedDeviceToken'
    );

    // 4. Resend 2FA returns sample OTP (after resetting lastSentAt beyond 5s cooldown)
    otpRows.forEach((r) => {
      r.lastSentAt = new Date(Date.now() - 10_000);
    });
    const { res: resendRes, out: resendOut } = makeMockRes();
    await authController.resend2fa(
      { body: { challengeToken: docLoginOut.body.challengeToken } } as any,
      resendRes
    );
    assert(
      resendOut.statusCode === 200 && resendOut.body?.isSampleOtp === true && resendOut.body?.devOtp === '123456',
      'Doctor resend2fa returns isSampleOtp=true & devOtp=123456'
    );

    // 5. Admin Login also returns Sample OTP cleanly
    const { res: admRes, out: admOut } = makeMockRes();
    await adminController.login(
      { body: { email: 'admin@electropathy.ai', password: 'Password@1234' }, headers: {}, socket: {} } as any,
      admRes
    );
    assert(
      admOut.statusCode === 200 && admOut.body?.isSampleOtp === true && admOut.body?.devOtp === '123456',
      'Admin login returns isSampleOtp=true & devOtp=123456'
    );

    // 6. Verify single-use protection still works on otpService
    const replayCheck = await otpService.verifyOtp('+919823888801', '123456');
    assert(replayCheck.valid === true, 'Latest sample OTP verifies once');
    const replaySecond = await otpService.verifyOtp('+919823888801', '123456');
    assert(replaySecond.valid === false, 'Replaying already-used sample OTP is rejected');
  } finally {
    (prisma as any).$transaction = origTransaction;
    (prisma.otpVerification as any).findFirst = origOtpFindFirst;
    (prisma.otpVerification as any).updateMany = origOtpUpdateMany;
    (prisma.otpVerification as any).findUnique = origOtpFindUnique;
    (prisma.user as any).findFirst = origUserFindFirst;
    userService.findById = origFindById;
    tokenService.generateTokens = origGenTokens;
    auditService.log = origAuditLog;

    process.env.NODE_ENV = prevEnv;
    if (prevAllowDev !== undefined) process.env.ALLOW_DEV_OTP = prevAllowDev;
    if (prevBlackSms !== undefined) process.env.BLACKSMS_AUTH_KEY = prevBlackSms;
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runSampleOtpTests().catch((err) => {
  console.error('Sample OTP 2FA test crashed:', err);
  process.exit(1);
});
