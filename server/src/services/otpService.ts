import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma } from '../db/prisma.js';
import { smsService } from './smsService.js';
import { normalizePhoneNumber } from '../utils/phone.js';

export function isSampleOtpEnabled(): boolean {
  return process.env.USE_SAMPLE_OTP !== 'false';
}

export function getSampleOtpCode(): string {
  const configured = (process.env.SAMPLE_OTP_CODE || '').trim();
  return /^\d{6}$/.test(configured) ? configured : '123456';
}

function allowDevOtpInResponse(): boolean {
  if (isSampleOtpEnabled()) return true;
  return process.env.NODE_ENV !== 'production' && (process.env.ALLOW_DEV_OTP === 'true' || process.env.NODE_ENV === 'test');
}

class OtpService {
  private readonly OTP_EXPIRY_MS = 15 * 60 * 1000; // 15 minutes
  private readonly RESEND_COOLDOWN_MS = 5 * 1000; // 5 seconds
  private readonly MAX_ATTEMPTS = 10;

  /**
   * Generates and dispatches OTP to recipient mobile (persisted in PostgreSQL otp_verifications)
   */
  async requestOtp(
    mobileNumber: string,
    purpose = 'doctor_2fa',
    userId?: string
  ): Promise<{ success: boolean; message: string; cooldownSeconds?: number; devOtp?: string; isSampleOtp?: boolean; e164?: string }> {
    const norm = normalizePhoneNumber(mobileNumber);
    if (!norm.isValid) {
      throw new Error(norm.error || 'Please provide a valid Indian mobile number.');
    }
    const cleanNumber = norm.e164;
    const now = new Date();

    const existingRecord = await prisma.otpVerification.findFirst({
      where: { mobileNumber: cleanNumber, isUsed: false },
      orderBy: { createdAt: 'desc' },
    });

    // Enforce resend cooldown
    if (existingRecord) {
      const elapsed = now.getTime() - existingRecord.lastSentAt.getTime();
      if (elapsed < this.RESEND_COOLDOWN_MS) {
        const remainingSeconds = Math.ceil((this.RESEND_COOLDOWN_MS - elapsed) / 1000);
        return {
          success: false,
          message: `Please wait ${remainingSeconds} seconds before requesting a new OTP.`,
          cooldownSeconds: remainingSeconds,
        };
      }
    }

    const sampleMode = isSampleOtpEnabled();
    // Use fixed sample OTP during testing phase, or random 6-digit code when live SMS is enabled
    const otp = sampleMode ? getSampleOtpCode() : crypto.randomInt(100000, 1000000).toString();
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(now.getTime() + this.OTP_EXPIRY_MS);

    await prisma.$transaction(async (tx: any) => {
      // Invalidate previous active OTPs for this mobile number and purge stale expired rows
      await tx.otpVerification.updateMany({
        where: { mobileNumber: cleanNumber, isUsed: false },
        data: { isUsed: true },
      });

      await tx.otpVerification.create({
        data: {
          userId: userId || null,
          mobileNumber: cleanNumber,
          purpose,
          otpHash,
          attempts: 0,
          expiresAt,
          lastSentAt: now,
          isUsed: false,
        },
      });
    });

    const smsResult = await smsService.sendOtp(cleanNumber, otp);

    return {
      success: smsResult.success,
      message: sampleMode
        ? 'Sample 2FA OTP ready (testing mode).'
        : smsResult.success
          ? 'OTP sent successfully to your mobile number.'
          : smsResult.message,
      devOtp: allowDevOtpInResponse() ? otp : undefined,
      isSampleOtp: sampleMode,
      e164: cleanNumber,
    };
  }

  /**
   * Verifies submitted OTP against PostgreSQL-persisted hash with atomic replay protection
   */
  async verifyOtp(mobileNumber: string, enteredOtp: string): Promise<{ valid: boolean; message: string; e164?: string }> {
    const norm = normalizePhoneNumber(mobileNumber);
    if (!norm.isValid) {
      return { valid: false, message: norm.error || 'Invalid mobile number.' };
    }

    const record = await prisma.otpVerification.findFirst({
      where: {
        mobileNumber: { in: [norm.e164, norm.national10Digit] },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!record) {
      return { valid: false, message: 'No active OTP request found. Please request a new OTP.' };
    }

    if (record.isUsed) {
      return { valid: false, message: 'This OTP has already been used. Please request a new OTP.' };
    }

    const now = new Date();
    if (now > record.expiresAt) {
      await prisma.otpVerification.updateMany({
        where: { id: record.id, isUsed: false },
        data: { isUsed: true },
      });
      return { valid: false, message: 'OTP has expired. Please request a new one.' };
    }

    if (record.attempts >= this.MAX_ATTEMPTS) {
      await prisma.otpVerification.updateMany({
        where: { id: record.id, isUsed: false },
        data: { isUsed: true },
      });
      return { valid: false, message: 'Maximum verification attempts exceeded. Please request a new OTP.' };
    }

    const isMatch = await bcrypt.compare(enteredOtp.trim(), record.otpHash);

    if (!isMatch) {
      const updated = await prisma.otpVerification.updateMany({
        where: { id: record.id, isUsed: false, attempts: { lt: this.MAX_ATTEMPTS } },
        data: { attempts: { increment: 1 } },
      });

      if (updated.count === 0) {
        await prisma.otpVerification.updateMany({
          where: { id: record.id, isUsed: false },
          data: { isUsed: true },
        });
        return {
          valid: false,
          message: 'Invalid OTP. Maximum attempts reached. Please request a new OTP.',
        };
      }

      const fresh = await prisma.otpVerification.findUnique({
        where: { id: record.id },
        select: { attempts: true },
      });
      const currentAttempts = fresh?.attempts ?? record.attempts + 1;
      if (currentAttempts >= this.MAX_ATTEMPTS) {
        await prisma.otpVerification.updateMany({
          where: { id: record.id, isUsed: false },
          data: { isUsed: true },
        });
      }

      const remaining = Math.max(0, this.MAX_ATTEMPTS - currentAttempts);
      return {
        valid: false,
        message:
          remaining > 0
            ? `Invalid OTP. ${remaining} attempt(s) remaining.`
            : 'Invalid OTP. Maximum attempts reached. Please request a new OTP.',
      };
    }

    // Atomic compare-and-set to block concurrent replay of the exact same OTP
    const consumed = await prisma.otpVerification.updateMany({
      where: { id: record.id, isUsed: false },
      data: { isUsed: true },
    });

    if (consumed.count !== 1) {
      return { valid: false, message: 'This OTP has already been used. Please request a new OTP.' };
    }

    return { valid: true, message: 'OTP verified successfully.', e164: norm.e164 };
  }
}

export const otpService = new OtpService();
