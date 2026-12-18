import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { prisma } from '../db/prisma.js';
import { otpService, isSampleOtpEnabled } from '../services/otpService.js';
import { userService } from '../services/userService.js';
import { tokenService } from '../services/tokenService.js';
import { auditService } from '../services/auditService.js';
import { AuthenticatedRequest } from '../middlewares/authMiddleware.js';
import { formatDisplayPhone } from '../utils/phone.js';

const DISCONTINUED_ROLES = new Set(['patient', 'student', 'researcher']);

function maskMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, '').slice(-10);
  if (digits.length < 4) return '******';
  return `+91 ******${digits.slice(-4)}`;
}

function sanitizeUserResponse(user: any) {
  return {
    id: user.id,
    mobileNumber: user.mobileNumber,
    displayMobile: formatDisplayPhone(user.mobileNumber),
    fullName: user.fullName || null,
    email: user.email || null,
    preferredLang: user.preferredLang,
    role: user.role === 'practitioner' ? 'doctor' : user.role,
    accountStatus: user.accountStatus || 'active',
    profilePhotoUrl: user.profilePhotoUrl || null,
    notificationPrefs: user.notificationPrefs || null,
    doctorProfile: user.doctorProfile || null,
  };
}

export class AuthController {
  /**
   * Discontinued public patient OTP endpoints -> 410 Gone
   */
  async discontinuedPatientEndpoint(_req: Request, res: Response): Promise<void> {
    res.status(410).json({
      success: false,
      message: 'Public patient registration and patient OTP endpoints have been discontinued. Authorized Doctors and Administrators only.',
    });
  }

  /**
   * Step 1: Clinical Login (Email or Mobile Number + Password) -> Dispatches BlackSMS 2FA OTP
   * POST /api/auth/login
   */
  async loginWithPassword(req: Request, res: Response): Promise<void> {
    try {
      const { identifier, email, mobileNumber, password, portal, trustedDeviceToken } = req.body;
      const loginId = (identifier || email || mobileNumber || '').toString().trim();

      if (!loginId || !password) {
        res.status(400).json({
          success: false,
          message: 'Email or mobile number and password are required.',
        });
        return;
      }

      const userRecord = await userService.findByIdentifier(loginId);

      if (!userRecord) {
        res.status(401).json({
          success: false,
          message: 'Invalid clinical credentials.',
        });
        return;
      }

      if (DISCONTINUED_ROLES.has(userRecord.role) || userRecord.accountStatus === 'decommissioned_patient_account') {
        res.status(403).json({
          success: false,
          message: 'Patient and student access has been discontinued. Authorized clinicians only.',
        });
        return;
      }

      if (!userRecord.isActive || userRecord.accountStatus === 'suspended' || userRecord.doctorProfile?.verificationStatus === 'suspended') {
        res.status(403).json({
          success: false,
          code: 'ACCOUNT_SUSPENDED',
          message: 'Your clinical account has been suspended or deactivated. Please contact an administrator.',
        });
        return;
      }

      const activeRole = tokenService.normalizeActiveRole(userRecord.role);
      if (!activeRole) {
        res.status(403).json({
          success: false,
          message: 'Unauthorized account role.',
        });
        return;
      }

      if (portal === 'admin' && activeRole !== 'admin') {
        res.status(403).json({
          success: false,
          message: 'Administrator privileges required for the Admin Portal.',
        });
        return;
      }

      if (activeRole === 'doctor' && !userRecord.doctorProfile) {
        res.status(403).json({
          success: false,
          message: 'Doctor clinical profile is not provisioned. Please contact an administrator.',
        });
        return;
      }

      if (!userRecord.passwordHash) {
        res.status(401).json({
          success: false,
          message: 'Password credentials are not configured for this account. Contact an administrator.',
        });
        return;
      }

      const isValid = await bcrypt.compare(password, userRecord.passwordHash);
      if (!isValid) {
        res.status(401).json({
          success: false,
          message: 'Invalid clinical credentials.',
        });
        return;
      }

      const mappedUser = await userService.findById(userRecord.id);
      if (!mappedUser) {
        res.status(401).json({ success: false, message: 'Account lookup failed.' });
        return;
      }

      if (
        typeof trustedDeviceToken === 'string' &&
        trustedDeviceToken.trim() &&
        tokenService.verifyTrustedDeviceToken(trustedDeviceToken.trim(), userRecord)
      ) {
        const tokens = await tokenService.generateTokens(mappedUser);
        const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
        await auditService.log(
          mappedUser.id,
          mappedUser.role === 'admin' ? 'ADMIN_LOGIN_TRUSTED_DEVICE' : 'DOCTOR_LOGIN_TRUSTED_DEVICE',
          mappedUser.id,
          { role: mappedUser.role, method: 'password+trusted_device' },
          ip
        );
        res.status(200).json({
          success: true,
          requires2FA: false,
          message: 'Signed in on trusted device.',
          tokens,
          user: sanitizeUserResponse(mappedUser),
        });
        return;
      }

      // Dispatch BlackSMS 2FA OTP to registered mobile number
      const otpResult = await otpService.requestOtp(userRecord.mobileNumber);
      if (!otpResult.success) {
        res.status(otpResult.cooldownSeconds ? 429 : 502).json({
          success: false,
          message: otpResult.message,
          cooldownSeconds: otpResult.cooldownSeconds,
        });
        return;
      }

      const challengeToken = tokenService.generate2faChallengeToken(mappedUser);
      const sampleOtpActive = isSampleOtpEnabled();

      res.status(200).json({
        success: true,
        requires2FA: true,
        message: sampleOtpActive
          ? 'Password verified. Enter the sample 6-digit 2FA OTP shown below to continue.'
          : 'Password verified. Enter the 6-digit 2FA OTP sent to your registered mobile number.',
        challengeToken,
        maskedMobile: maskMobile(userRecord.mobileNumber),
        role: activeRole,
        isSampleOtp: sampleOtpActive,
        devOtp: otpResult.devOtp,
      });
    } catch (error: any) {
      console.error('[AUTH CONTROLLER loginWithPassword ERROR]', error);
      res.status(500).json({
        success: false,
        message: 'Error during clinical authentication.',
      });
    }
  }

  /**
   * Step 2: Verify BlackSMS 2FA OTP and issue JWT Access + Refresh tokens
   * POST /api/auth/verify-2fa
   */
  async verify2fa(req: Request, res: Response): Promise<void> {
    try {
      const { challengeToken, otp, trustDevice } = req.body;

      if (!challengeToken || !otp) {
        res.status(400).json({
          success: false,
          message: '2FA challenge token and 6-digit OTP are required.',
        });
        return;
      }

      const cleanOtp = String(otp).trim();
      if (!/^\d{6}$/.test(cleanOtp)) {
        res.status(400).json({
          success: false,
          message: 'OTP must be exactly 6 digits.',
        });
        return;
      }

      let challenge;
      try {
        challenge = tokenService.verify2faChallengeToken(challengeToken);
      } catch {
        res.status(401).json({
          success: false,
          message: '2FA session expired. Please sign in with your password again.',
        });
        return;
      }

      const otpCheck = await otpService.verifyOtp(challenge.mobileNumber, cleanOtp);
      if (!otpCheck.valid) {
        res.status(400).json({
          success: false,
          message: otpCheck.message,
        });
        return;
      }

      const user = await userService.findById(challenge.userId);
      if (!user || !user.isActive || DISCONTINUED_ROLES.has(user.role)) {
        res.status(403).json({
          success: false,
          message: 'Clinical account is inactive or unauthorized.',
        });
        return;
      }

      const tokens = await tokenService.generateTokens(user);
      const trustedDeviceToken = trustDevice === true ? tokenService.generateTrustedDeviceToken(user) : undefined;
      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;

      await auditService.log(
        user.id,
        user.role === 'admin' ? 'ADMIN_LOGIN_2FA' : 'DOCTOR_LOGIN_2FA',
        user.id,
        { role: user.role, method: 'password+blacksms_2fa', trustDevice: trustDevice === true },
        ip
      );

      res.status(200).json({
        success: true,
        message: '2FA verification successful.',
        tokens,
        ...(trustedDeviceToken ? { trustedDeviceToken } : {}),
        user: sanitizeUserResponse(user),
      });
    } catch (error: any) {
      console.error('[AUTH CONTROLLER verify2fa ERROR]', error);
      res.status(500).json({
        success: false,
        message: 'Error verifying 2FA OTP.',
      });
    }
  }

  /**
   * Resend BlackSMS 2FA OTP during active challenge
   * POST /api/auth/resend-2fa
   */
  async resend2fa(req: Request, res: Response): Promise<void> {
    try {
      const { challengeToken } = req.body;
      if (!challengeToken) {
        res.status(400).json({ success: false, message: '2FA challenge token is required.' });
        return;
      }

      let challenge;
      try {
        challenge = tokenService.verify2faChallengeToken(challengeToken);
      } catch {
        res.status(401).json({ success: false, message: '2FA session expired. Please sign in again.' });
        return;
      }

      const result = await otpService.requestOtp(challenge.mobileNumber);
      if (!result.success) {
        res.status(result.cooldownSeconds ? 429 : 502).json({
          success: false,
          message: result.message,
          cooldownSeconds: result.cooldownSeconds,
        });
        return;
      }

      const sampleOtpActive = isSampleOtpEnabled();

      res.status(200).json({
        success: true,
        message: sampleOtpActive ? 'Sample 2FA OTP refreshed.' : 'A new 2FA OTP has been dispatched.',
        maskedMobile: maskMobile(challenge.mobileNumber),
        isSampleOtp: sampleOtpActive,
        devOtp: result.devOtp,
      });
    } catch {
      res.status(500).json({ success: false, message: 'Failed to resend 2FA OTP.' });
    }
  }

  /**
   * Update Own Clinician Profile (No role or userType escalation allowed)
   * POST /api/auth/profile
   */
  async updateProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const {
        fullName,
        email,
        preferredLang,
        profilePhotoUrl,
        notificationPrefs,
        clinicName,
        specialization,
      } = req.body;

      if (preferredLang && !['en', 'hi', 'mr'].includes(preferredLang)) {
        res.status(400).json({
          success: false,
          message: 'Invalid preferredLang. Options: en (English), hi (Hindi), mr (Marathi).',
        });
        return;
      }

      if (profilePhotoUrl !== undefined && profilePhotoUrl !== null && String(profilePhotoUrl).length > 500_000) {
        res.status(400).json({
          success: false,
          message: 'Profile photo size exceeds maximum limit.',
        });
        return;
      }

      const isDoctor = req.user?.role === 'doctor' || req.user?.role === 'practitioner';
      const updatedUser = await userService.updateProfile(userId, {
        fullName: fullName?.trim(),
        email: email?.trim(),
        preferredLang,
        profilePhotoUrl: profilePhotoUrl !== undefined ? profilePhotoUrl : undefined,
        notificationPrefs: notificationPrefs !== undefined ? notificationPrefs : undefined,
        clinicName: isDoctor && clinicName !== undefined ? String(clinicName).trim() : undefined,
        specialization: isDoctor && specialization !== undefined ? String(specialization).trim() : undefined,
      });

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(userId, 'USER_PROFILE_UPDATED', userId, { preferredLang }, ip, {
        actorRole: req.user?.role,
        maskedSummary: 'Updated profile & workspace settings',
      });

      res.status(200).json({
        success: true,
        message: 'Profile updated successfully.',
        user: sanitizeUserResponse(updatedUser),
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to update profile.',
      });
    }
  }

  /**
   * Verified Password Change
   * POST /api/auth/change-password
   */
  async changePassword(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }
      const { currentPassword, newPassword } = req.body;
      if (!currentPassword || !newPassword || String(newPassword).trim().length < 8) {
        res.status(400).json({
          success: false,
          message: 'Current password and a new password (min 8 characters) are required.',
        });
        return;
      }

      const dbUser = await prisma.user.findUnique({ where: { id: userId } });
      if (!dbUser?.passwordHash) {
        res.status(400).json({ success: false, message: 'Password authentication is not configured.' });
        return;
      }

      const ok = await bcrypt.compare(String(currentPassword), dbUser.passwordHash);
      if (!ok) {
        res.status(400).json({ success: false, message: 'Current password is incorrect.' });
        return;
      }

      const newHash = await bcrypt.hash(String(newPassword).trim(), 12);
      await prisma.user.update({ where: { id: userId }, data: { passwordHash: newHash } });
      await tokenService.revokeUserTokens(userId);

      const refreshedUser = await userService.findById(userId);
      const tokens = refreshedUser ? await tokenService.generateTokens(refreshedUser) : undefined;

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(userId, 'USER_PASSWORD_CHANGED', userId, {}, ip, {
        actorRole: req.user?.role,
        maskedSummary: 'Account password updated (prior sessions revoked)',
      });

      res.status(200).json({ success: true, message: 'Password updated successfully.', tokens });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to update password.' });
    }
  }

  /**
   * Complete Expiring Single-Use Password Recovery / Activation Token
   * POST /api/auth/complete-password-reset
   */
  async completePasswordReset(req: Request, res: Response): Promise<void> {
    try {
      const { token, newPassword } = req.body;
      if (!token || !newPassword || String(newPassword).trim().length < 8) {
        res.status(400).json({
          success: false,
          message: 'Valid recovery token and a new password (min 8 characters) are required.',
        });
        return;
      }

      const tokenHash = crypto.createHash('sha256').update(String(token).trim()).digest('hex');
      const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });

      if (!record || record.usedAt || record.expiresAt <= new Date()) {
        res.status(400).json({
          success: false,
          message: 'Password recovery link is invalid, already used, or expired.',
        });
        return;
      }

      const newHash = await bcrypt.hash(String(newPassword).trim(), 12);
      await prisma.$transaction([
        prisma.passwordResetToken.update({
          where: { id: record.id },
          data: { usedAt: new Date() },
        }),
        prisma.user.update({
          where: { id: record.userId },
          data: { passwordHash: newHash },
        }),
      ]);

      await tokenService.revokeUserTokens(record.userId);

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(record.userId, 'USER_PASSWORD_RECOVERY_COMPLETED', record.userId, {}, ip, {
        maskedSummary: 'Completed single-use password recovery link',
      });

      res.status(200).json({
        success: true,
        message: 'Password updated successfully. Please sign in with your new password and 2FA OTP.',
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to complete password reset.' });
    }
  }

  /**
   * Get Current Authenticated Clinician Profile
   * GET /api/auth/me
   */
  async getMe(req: AuthenticatedRequest, res: Response): Promise<void> {
    res.status(200).json({
      success: true,
      user: req.user ? sanitizeUserResponse(req.user) : null,
    });
  }

  /**
   * Refresh session tokens (blocks legacy patient/student accounts)
   * POST /api/auth/refresh
   */
  async refresh(req: Request, res: Response): Promise<void> {
    try {
      const { refreshToken } = req.body;
      if (!refreshToken) {
        res.status(400).json({ success: false, message: 'Refresh token is required' });
        return;
      }

      const result = await tokenService.verifyAndRotateRefreshToken(refreshToken);
      if (!result) {
        res.status(401).json({ success: false, message: 'Invalid or expired refresh token' });
        return;
      }

      res.status(200).json({
        success: true,
        tokens: {
          accessToken: result.accessToken,
          refreshToken: result.refreshToken,
        },
        user: sanitizeUserResponse(result.user),
      });
    } catch {
      res.status(500).json({ success: false, message: 'Error refreshing token' });
    }
  }

  /**
   * Logout user and revoke tokens
   * POST /api/auth/logout
   */
  async logout(req: Request, res: Response): Promise<void> {
    try {
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        if (token) {
          try {
            const payload = tokenService.verifyAccessToken(token);
            if (payload?.userId) {
              await tokenService.revokeUserTokens(payload.userId);
            }
          } catch {
            // Ignore invalid/expired token during logout
          }
        }
      }
      res.status(200).json({ success: true, message: 'Logged out successfully' });
    } catch {
      res.status(200).json({ success: true, message: 'Logged out successfully' });
    }
  }

  /**
   * Register native push notification token (FCM / APNs)
   * POST /api/auth/device-token
   */
  async registerDeviceToken(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }
      const { token, platform } = req.body || {};
      if (!token || typeof token !== 'string') {
        res.status(400).json({ success: false, message: 'Device token is required.' });
        return;
      }

      const existing = await prisma.user.findUnique({
        where: { id: userId },
        select: { notificationPrefs: true },
      });
      const prefs =
        existing?.notificationPrefs && typeof existing.notificationPrefs === 'object'
          ? { ...(existing.notificationPrefs as Record<string, any>) }
          : {};
      const devices: Array<{ token: string; platform: string; updatedAt: string }> = Array.isArray(prefs.pushDevices)
        ? prefs.pushDevices.filter((d: any) => d?.token && d.token !== token)
        : [];
      devices.unshift({
        token: token.slice(0, 512),
        platform: String(platform || 'unknown').slice(0, 20),
        updatedAt: new Date().toISOString(),
      });
      prefs.pushDevices = devices.slice(0, 5);

      await prisma.user.update({
        where: { id: userId },
        data: { notificationPrefs: prefs },
      });

      res.status(200).json({ success: true });
    } catch {
      res.status(500).json({ success: false, message: 'Failed to register device token.' });
    }
  }
}

export const authController = new AuthController();
