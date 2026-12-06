import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma } from '../db/prisma.js';
import { User, JwtPayload, TwoFactorChallengePayload, UserRole } from '../types/index.js';

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function resolveJwtSecret(envKey: 'JWT_SECRET' | 'JWT_REFRESH_SECRET', devFallback: string): string {
  const val = (process.env[envKey] || '').trim();
  if (IS_PRODUCTION && (!val || val.includes('supersecret_') || val.includes('default'))) {
    throw new Error(`${envKey} must be set to a strong production secret.`);
  }
  return val || devFallback;
}

const JWT_SECRET = resolveJwtSecret('JWT_SECRET', 'electropathy_dev_jwt_secret');
const JWT_REFRESH_SECRET = resolveJwtSecret('JWT_REFRESH_SECRET', 'electropathy_dev_refresh_secret');

const DECOMMISSIONED_ROLES = new Set(['patient', 'student', 'researcher']);

export class TokenService {
  normalizeActiveRole(role: string): UserRole | null {
    if (role === 'doctor' || role === 'practitioner') return 'doctor';
    if (role === 'admin') return 'admin';
    return null;
  }

  /**
   * Short-lived (5 minute) signed token representing Step 1 password verification
   * prior to BlackSMS 2FA OTP verification.
   */
  generate2faChallengeToken(user: User): string {
    const activeRole = this.normalizeActiveRole(user.role);
    if (!activeRole) {
      throw new Error('Cannot issue clinical 2FA challenge for decommissioned role.');
    }
    const payload: TwoFactorChallengePayload = {
      type: '2fa_pending',
      userId: user.id,
      mobileNumber: user.mobileNumber,
      role: activeRole,
    };
    return jwt.sign(payload, JWT_SECRET, { expiresIn: '5m' });
  }

  verify2faChallengeToken(token: string): TwoFactorChallengePayload {
    const decoded = jwt.verify(token, JWT_SECRET) as TwoFactorChallengePayload;
    if (!decoded || decoded.type !== '2fa_pending' || !decoded.userId) {
      throw new Error('Invalid or expired 2FA challenge token.');
    }
    return decoded;
  }

  async generateTokens(user: User): Promise<{ accessToken: string; refreshToken: string }> {
    const activeRole = this.normalizeActiveRole(user.role);
    if (!activeRole) {
      throw new Error('Patient and student access has been discontinued.');
    }

    const payload: JwtPayload = {
      userId: user.id,
      mobileNumber: user.mobileNumber,
      role: activeRole,
      doctorId: user.doctorProfile?.id,
      tokenVersion: user.tokenVersion ?? 1,
    };

    // 15-minute Access Token
    const accessToken = jwt.sign(payload, JWT_SECRET, { expiresIn: '15m' });

    // 7-day Refresh Token
    const rawToken = crypto.randomBytes(40).toString('hex');
    const tokenHash = await bcrypt.hash(rawToken, 10);
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
        isRevoked: false,
      },
    });

    const refreshToken = jwt.sign({ userId: user.id, token: rawToken }, JWT_REFRESH_SECRET, { expiresIn: '7d' });

    return { accessToken, refreshToken };
  }

  verifyAccessToken(token: string): JwtPayload {
    const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload & { type?: string };
    if (decoded?.type === '2fa_pending') {
      throw new Error('2FA challenge token cannot be used as an access token.');
    }
    return decoded;
  }

  async revokeUserTokens(userId: string): Promise<void> {
    await prisma.$transaction([
      prisma.refreshToken.updateMany({
        where: { userId, isRevoked: false },
        data: { isRevoked: true },
      }),
      prisma.user.update({
        where: { id: userId },
        data: { tokenVersion: { increment: 1 } },
      }),
    ]);
  }

  async verifyAndRotateRefreshToken(
    refreshTokenString: string
  ): Promise<{ accessToken: string; refreshToken: string; user: User } | null> {
    try {
      const decoded = jwt.verify(refreshTokenString, JWT_REFRESH_SECRET) as { userId: string; token: string };
      if (!decoded?.userId || !decoded?.token) return null;

      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        include: { doctorProfile: true },
      });

      if (!user || !user.isActive) return null;
      if (DECOMMISSIONED_ROLES.has(user.role) || user.accountStatus === 'decommissioned_patient_account') {
        return null;
      }
      if (!this.normalizeActiveRole(user.role)) return null;

      const dbTokens = await prisma.refreshToken.findMany({
        where: {
          userId: user.id,
          isRevoked: false,
          expiresAt: { gt: new Date() },
        },
      });

      let matchedTokenRecord: any = null;
      for (const t of dbTokens) {
        const isMatch = await bcrypt.compare(decoded.token, t.tokenHash);
        if (isMatch) {
          matchedTokenRecord = t;
          break;
        }
      }

      if (!matchedTokenRecord) return null;

      // Rotate: revoke old token
      await prisma.refreshToken.update({
        where: { id: matchedTokenRecord.id },
        data: { isRevoked: true },
      });

      const formattedUser: User = {
        id: user.id,
        mobileNumber: user.mobileNumber,
        fullName: user.fullName || undefined,
        email: user.email || undefined,
        userType: user.userType || undefined,
        preferredLang: (user.preferredLang || 'en') as any,
        role: this.normalizeActiveRole(user.role)!,
        accountStatus: (user.accountStatus || 'active') as any,
        isActive: user.isActive,
        tokenVersion: user.tokenVersion ?? 1,
        doctorProfile: user.doctorProfile
          ? {
              id: user.doctorProfile.id,
              userId: user.doctorProfile.userId,
              registrationNo: user.doctorProfile.registrationNo || undefined,
              specialization: user.doctorProfile.specialization || undefined,
              qualification: user.doctorProfile.qualification || undefined,
              verificationStatus: user.doctorProfile.verificationStatus as any,
              clinicName: user.doctorProfile.clinicName || undefined,
              signatureUrl: user.doctorProfile.signatureUrl || undefined,
              verifiedAt: user.doctorProfile.verifiedAt || undefined,
              canVerifyReferences: Boolean(user.doctorProfile.canVerifyReferences),
            }
          : undefined,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      };

      const newTokens = await this.generateTokens(formattedUser);
      return {
        ...newTokens,
        user: formattedUser,
      };
    } catch {
      return null;
    }
  }
}

export const tokenService = new TokenService();
