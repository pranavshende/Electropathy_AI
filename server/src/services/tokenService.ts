import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma } from '../db/prisma.js';
import { User, JwtPayload, TwoFactorChallengePayload, UserRole } from '../types/index.js';

const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days sliding
const ROTATION_GRACE_MS = 30 * 1000; // 30s grace window for multi-tab/concurrent refresh

interface RotationGraceEntry {
  accessToken: string;
  refreshToken: string;
  user: User;
  userId: string;
  expiresAt: number;
}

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
  private rotationGraceCache = new Map<string, RotationGraceEntry>();

  private hashTokenKey(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  private pruneGraceCache(): void {
    const now = Date.now();
    for (const [key, entry] of this.rotationGraceCache.entries()) {
      if (entry.expiresAt <= now) {
        this.rotationGraceCache.delete(key);
      }
    }
  }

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

    // 30-day sliding Refresh Token
    const rawToken = crypto.randomBytes(40).toString('hex');
    const tokenHash = await bcrypt.hash(rawToken, 10);
    const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
        isRevoked: false,
      },
    });

    const refreshToken = jwt.sign({ userId: user.id, token: rawToken }, JWT_REFRESH_SECRET, { expiresIn: '30d' });

    return { accessToken, refreshToken };
  }

  generateTrustedDeviceToken(user: { id: string; role: string; tokenVersion?: number | null }): string {
    const activeRole = this.normalizeActiveRole(user.role);
    if (!activeRole) {
      throw new Error('Cannot issue trusted device token for unauthorized role.');
    }
    return jwt.sign(
      {
        type: 'trusted_device',
        userId: user.id,
        role: activeRole,
        tokenVersion: user.tokenVersion ?? 1,
      },
      JWT_REFRESH_SECRET,
      { expiresIn: '30d' }
    );
  }

  verifyTrustedDeviceToken(
    token: string,
    user: {
      id: string;
      isActive: boolean;
      accountStatus?: string | null;
      tokenVersion?: number | null;
      doctorProfile?: { verificationStatus?: string | null } | null;
    }
  ): boolean {
    try {
      const decoded = jwt.verify(token, JWT_REFRESH_SECRET) as {
        type?: string;
        userId?: string;
        tokenVersion?: number;
      };
      if (!decoded || decoded.type !== 'trusted_device' || decoded.userId !== user.id) {
        return false;
      }
      if (!user.isActive || user.accountStatus === 'suspended' || user.doctorProfile?.verificationStatus === 'suspended') {
        return false;
      }
      if ((decoded.tokenVersion ?? 1) !== (user.tokenVersion ?? 1)) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }

  verifyAccessToken(token: string): JwtPayload {
    const decoded = jwt.verify(token, JWT_SECRET) as JwtPayload & { type?: string };
    if (decoded?.type === '2fa_pending') {
      throw new Error('2FA challenge token cannot be used as an access token.');
    }
    return decoded;
  }

  async revokeUserTokens(userId: string): Promise<void> {
    for (const [key, entry] of this.rotationGraceCache.entries()) {
      if (entry.userId === userId) {
        this.rotationGraceCache.delete(key);
      }
    }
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
      this.pruneGraceCache();
      const decoded = jwt.verify(refreshTokenString, JWT_REFRESH_SECRET) as { userId: string; token: string };
      if (!decoded?.userId || !decoded?.token) return null;

      const user = await prisma.user.findUnique({
        where: { id: decoded.userId },
        include: { doctorProfile: true },
      });

      if (!user || !user.isActive) return null;
      if (
        user.accountStatus === 'suspended' ||
        user.doctorProfile?.verificationStatus === 'suspended'
      ) {
        return null;
      }
      if (DECOMMISSIONED_ROLES.has(user.role) || user.accountStatus === 'decommissioned_patient_account') {
        return null;
      }
      if (!this.normalizeActiveRole(user.role)) return null;

      const graceKey = this.hashTokenKey(refreshTokenString);
      const graceEntry = this.rotationGraceCache.get(graceKey);
      if (
        graceEntry &&
        graceEntry.expiresAt > Date.now() &&
        graceEntry.userId === user.id &&
        (graceEntry.user.tokenVersion ?? 1) === (user.tokenVersion ?? 1)
      ) {
        return {
          accessToken: graceEntry.accessToken,
          refreshToken: graceEntry.refreshToken,
          user: graceEntry.user,
        };
      }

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
      this.rotationGraceCache.set(graceKey, {
        ...newTokens,
        user: formattedUser,
        userId: user.id,
        expiresAt: Date.now() + ROTATION_GRACE_MS,
      });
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
