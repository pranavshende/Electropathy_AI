import { Request, Response } from 'express';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { prisma } from '../db/prisma.js';
import { tokenService } from '../services/tokenService.js';
import { userService } from '../services/userService.js';
import { otpService, isSampleOtpEnabled } from '../services/otpService.js';
import { auditService } from '../services/auditService.js';
import { AuthenticatedRequest } from '../middlewares/authMiddleware.js';
import { adminChatService } from '../services/adminChatService.js';
import { patientContextService } from '../services/patientContextService.js';
import { knowledgeService } from '../services/knowledgeService.js';
import { stage1DualTableService } from '../services/stage1DualTableService.js';
import { stage2MappingMatrixService } from '../services/stage2MappingMatrixService.js';
import { stage3PatientAssessmentService, PatientAssessmentInput } from '../services/stage3PatientAssessmentService.js';
import { stage4DiseaseStateResolverService } from '../services/stage4DiseaseStateResolverService.js';
import { stage5ConvergenceEngine } from '../services/stage5ConvergenceEngine.js';
import { stage6ProtocolOptimizerService } from '../services/stage6ProtocolOptimizerService.js';
import { consultationService } from '../services/consultationService.js';
import { datasetIngestionService } from '../services/datasetIngestionService.js';
import { ragService } from '../services/ragService.js';
import { geminiService } from '../services/geminiService.js';
import { incrementalGraphService } from '../services/graph/incrementalGraphService.js';

function maskMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, '').slice(-10);
  if (digits.length < 4) return '******';
  return `+91 ******${digits.slice(-4)}`;
}

const DEFAULT_PLATFORM_SETTINGS = {
  ai_quality_preferences: {
    citationRequired: true,
    responseTone: 'balanced',
    defaultLanguage: 'en',
    includeSafetyWarnings: true,
    maxReferencesPerReply: 5,
  },
  platform_branding: {
    platformName: 'Electropathy AI',
    organizationName: 'Electropathy Clinical Practice Network',
    supportEmail: 'support@electropathyai.local',
    supportPhone: '',
    maintenanceBanner: '',
  },
  notification_defaults: {
    enableInAppAlerts: true,
    followUpReminderHours: 24,
    requireConsentBeforeAiAnalysis: true,
  },
  graph_rag_mode: {
    mode: 'on' as 'on' | 'shadow' | 'off',
  },
};

export class AdminController {
  /**
   * Dedicated Admin Login (Step 1: Password -> BlackSMS 2FA OTP)
   * POST /api/admin/login
   */
  async login(req: Request, res: Response): Promise<void> {
    try {
      const { email, password, trustedDeviceToken } = req.body;

      if (!email || !password) {
        res.status(400).json({ success: false, message: 'Email and password are required' });
        return;
      }

      const adminUser = await prisma.user.findFirst({
        where: {
          email: email.toLowerCase().trim(),
          role: 'admin',
        },
        include: { doctorProfile: true },
      });

      if (!adminUser || !adminUser.passwordHash) {
        res.status(401).json({ success: false, message: 'Invalid administrative credentials' });
        return;
      }

      if (!adminUser.isActive || adminUser.accountStatus === 'suspended') {
        res.status(403).json({ success: false, message: 'Administrator account has been deactivated' });
        return;
      }

      const isValidPassword = await bcrypt.compare(password, adminUser.passwordHash);
      if (!isValidPassword) {
        res.status(401).json({ success: false, message: 'Invalid administrative credentials' });
        return;
      }

      const mappedAdmin = await userService.findById(adminUser.id);
      if (!mappedAdmin) {
        res.status(401).json({ success: false, message: 'Administrator lookup failed' });
        return;
      }

      if (
        typeof trustedDeviceToken === 'string' &&
        trustedDeviceToken.trim() &&
        tokenService.verifyTrustedDeviceToken(trustedDeviceToken.trim(), adminUser)
      ) {
        const tokens = await tokenService.generateTokens(mappedAdmin);
        const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
        await auditService.log(
          mappedAdmin.id,
          'ADMIN_LOGIN_TRUSTED_DEVICE',
          mappedAdmin.id,
          { role: 'admin', method: 'password+trusted_device' },
          ip
        );
        res.status(200).json({
          success: true,
          requires2FA: false,
          message: 'Signed in on trusted device.',
          tokens,
          user: {
            id: mappedAdmin.id,
            mobileNumber: mappedAdmin.mobileNumber,
            fullName: mappedAdmin.fullName || null,
            email: mappedAdmin.email || null,
            preferredLang: mappedAdmin.preferredLang,
            role: mappedAdmin.role,
            accountStatus: mappedAdmin.accountStatus || 'active',
            profilePhotoUrl: mappedAdmin.profilePhotoUrl || null,
            notificationPrefs: mappedAdmin.notificationPrefs || null,
            doctorProfile: mappedAdmin.doctorProfile || null,
          },
        });
        return;
      }

      const otpResult = await otpService.requestOtp(adminUser.mobileNumber);
      if (!otpResult.success) {
        res.status(otpResult.cooldownSeconds ? 429 : 502).json({
          success: false,
          message: otpResult.message,
          cooldownSeconds: otpResult.cooldownSeconds,
        });
        return;
      }

      const challengeToken = tokenService.generate2faChallengeToken(mappedAdmin);
      const sampleOtpActive = isSampleOtpEnabled();

      res.status(200).json({
        success: true,
        requires2FA: true,
        message: sampleOtpActive
          ? 'Password verified. Enter the sample 6-digit 2FA OTP shown below to continue.'
          : 'Password verified. Enter the 6-digit 2FA OTP sent to your registered mobile number.',
        challengeToken,
        maskedMobile: maskMobile(adminUser.mobileNumber),
        role: 'admin',
        isSampleOtp: sampleOtpActive,
        devOtp: otpResult.devOtp,
      });
    } catch (error: any) {
      console.error('[ADMIN login ERROR]', error);
      res.status(500).json({ success: false, message: 'Internal error during admin login' });
    }
  }

  /**
   * Operational System Overview Analytics (Zero hardcoded fallbacks, zero patient PII)
   * GET /api/admin/overview
   */
  async getOverview(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

      const [
        uTotal,
        uActive,
        uDecommissioned,
        uNew,
        docTotal,
        docVerified,
        docPending,
        patientCount,
        consultationCount,
        kDocs,
        kDocsApproved,
        kDocsPending,
        kDocsArchived,
        kChunks,
        rActivities,
      ] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { isActive: true, role: { in: ['doctor', 'admin'] } } }),
        prisma.user.count({ where: { accountStatus: 'decommissioned_patient_account' } }),
        prisma.user.count({ where: { createdAt: { gte: sevenDaysAgo }, role: { in: ['doctor', 'admin'] } } }),
        prisma.doctor.count(),
        prisma.doctor.count({ where: { verificationStatus: 'verified' } }),
        prisma.doctor.count({ where: { verificationStatus: 'pending' } }),
        prisma.patient.count(),
        prisma.consultation.count(),
        prisma.knowledgeDocument.count(),
        prisma.knowledgeDocument.count({ where: { reviewStatus: 'verified' } }),
        prisma.knowledgeDocument.count({ where: { reviewStatus: 'pending_review' } }),
        prisma.knowledgeDocument.count({ where: { reviewStatus: 'deprecated' } }),
        prisma.knowledgeChunk.count(),
        prisma.auditLog.findMany({
          take: 15,
          orderBy: { createdAt: 'desc' },
          include: {
            admin: {
              select: { id: true, fullName: true, email: true, role: true },
            },
          },
        }),
      ]);

      res.status(200).json({
        success: true,
        overview: {
          users: {
            total: uTotal,
            active: uActive,
            inactive: uTotal - uActive,
            decommissionedPatients: uDecommissioned,
            newLast7Days: uNew,
          },
          doctors: {
            total: docTotal,
            verified: docVerified,
            pending: docPending,
          },
          patients: {
            totalRecords: patientCount,
          },
          consultations: {
            total: consultationCount,
          },
          knowledgeBase: {
            totalDocuments: kDocs,
            approved: kDocsApproved,
            awaitingReview: kDocsPending,
            archived: kDocsArchived,
            totalChunks: kChunks,
          },
          recentActivities: rActivities.map((log: any) => ({
            id: log.id,
            adminId: log.adminId,
            actorRole: log.actorRole || log.admin?.role || 'system',
            action: log.action,
            targetId: log.targetId,
            maskedSummary: log.maskedSummary || null,
            ipAddress: log.ipAddress,
            createdAt: log.createdAt instanceof Date ? log.createdAt.toISOString() : String(log.createdAt),
            admin: log.admin,
          })),
        },
      });
    } catch (error: any) {
      console.error('[ADMIN getOverview ERROR]', error);
      res.status(500).json({ success: false, message: 'Failed to load live system overview from database' });
    }
  }

  /**
   * List Doctors for Admin Verification & Governance
   * GET /api/admin/doctors
   */
  async getDoctors(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const status = (req.query.status as string) || '';
      const where: any = {};
      if (status) where.verificationStatus = status;

      const doctors = await prisma.doctor.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
              mobileNumber: true,
              role: true,
              isActive: true,
              accountStatus: true,
              preferredLang: true,
              createdAt: true,
            },
          },
        },
      });

      res.status(200).json({ success: true, doctors });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve doctors list' });
    }
  }

  /**
   * Admin-controlled Doctor Account Provisioning (ADMIN-02)
   * POST /api/admin/doctors
   */
  async createDoctor(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminId = req.user?.id;
      if (!adminId) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const {
        fullName,
        email,
        mobileNumber,
        password,
        registrationNo,
        specialization,
        qualification,
        clinicName,
        autoVerify,
        canVerifyReferences,
        sendInvite,
      } = req.body;

      if (!fullName || !email || !mobileNumber || (!password && !sendInvite)) {
        res.status(400).json({
          success: false,
          message: 'fullName, email, mobileNumber, and password (or sendInvite) are required.',
        });
        return;
      }

      const initialPassword =
        password && String(password).trim().length >= 8
          ? String(password).trim()
          : !password && sendInvite
          ? crypto.randomBytes(24).toString('hex')
          : null;

      if (!initialPassword) {
        res.status(400).json({
          success: false,
          message: 'Password must be at least 8 characters long.',
        });
        return;
      }

      const createdDoctorUser = await userService.createDoctorByAdmin({
        fullName,
        email,
        mobileNumber,
        password: initialPassword,
        registrationNo,
        specialization,
        qualification,
        clinicName,
        verifiedByAdminId: adminId,
        autoVerify: autoVerify === true,
      });

      if (canVerifyReferences === true && createdDoctorUser.doctorProfile?.id) {
        await userService.setReviewerPermission(createdDoctorUser.doctorProfile.id, true);
        createdDoctorUser.doctorProfile.canVerifyReferences = true;
      }

      let recoveryLink: { resetToken: string; resetUrl: string; expiresAt: string } | null = null;
      if (sendInvite) {
        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
        await prisma.passwordResetToken.create({
          data: {
            userId: createdDoctorUser.id,
            tokenHash,
            expiresAt,
            createdByAdminId: adminId,
          },
        });
        const clientOrigin =
          process.env.CLIENT_URL ||
          (process.env.CORS_ORIGIN ? (process.env.CORS_ORIGIN.split(',')[0] || '').trim() : '') ||
          'http://localhost:5173';
        recoveryLink = {
          resetToken: rawToken,
          resetUrl: `${clientOrigin}/?resetToken=${rawToken}`,
          expiresAt: expiresAt.toISOString(),
        };
      }

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(
        adminId,
        'ADMIN_PROVISIONED_DOCTOR',
        createdDoctorUser.id,
        { email, registrationNo, autoVerify: autoVerify === true, canVerifyReferences: Boolean(canVerifyReferences) },
        ip
      );

      res.status(201).json({
        success: true,
        message: 'Doctor account provisioned successfully.',
        doctor: createdDoctorUser,
        ...(recoveryLink ? { recoveryLink } : {}),
      });
    } catch (error: any) {
      res.status(400).json({
        success: false,
        message: error.message || 'Failed to provision doctor account.',
      });
    }
  }

  /**
   * Verify or Suspend a Doctor Account
   * PATCH /api/admin/doctors/:id/verify
   */
  async verifyDoctor(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminId = req.user?.id;
      if (!adminId) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const doctorId = req.params.id as string;
      const { verificationStatus } = req.body;

      if (!['verified', 'pending', 'suspended'].includes(verificationStatus)) {
        res.status(400).json({
          success: false,
          message: 'verificationStatus must be one of: verified, pending, suspended',
        });
        return;
      }

      const doctor = await userService.verifyDoctorAccount(doctorId, adminId, verificationStatus);

      if (verificationStatus === 'suspended' || verificationStatus === 'pending') {
        await tokenService.revokeUserTokens(doctor.userId);
      }

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(
        adminId,
        'ADMIN_VERIFIED_DOCTOR',
        doctorId,
        { verificationStatus },
        ip
      );

      res.status(200).json({
        success: true,
        message: `Doctor verification status updated to ${verificationStatus}.`,
        doctor,
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to update doctor verification status.',
      });
    }
  }

  /**
   * Grant or revoke explicit Medical Reference Reviewer authority (canVerifyReferences)
   * PATCH /api/admin/doctors/:id/reviewer
   */
  async setReviewerPermission(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminId = req.user?.id;
      if (!adminId) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }
      const doctorId = req.params.id as string;
      const { canVerifyReferences } = req.body;
      if (typeof canVerifyReferences !== 'boolean') {
        res.status(400).json({ success: false, message: 'canVerifyReferences boolean is required.' });
        return;
      }

      const doctor = await userService.setReviewerPermission(doctorId, canVerifyReferences);
      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(adminId, 'ADMIN_UPDATED_REVIEWER_ACCESS', doctorId, { canVerifyReferences }, ip);
      res.status(200).json({
        success: true,
        message: `Medical reference reviewer permission ${canVerifyReferences ? 'granted' : 'revoked'}.`,
        doctor,
      });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message || 'Failed to update reviewer access.' });
    }
  }

  /**
   * Operational Doctor Activity Metrics (ADMIN-03: aggregate counts only, zero patient PII)
   * GET /api/admin/doctors/:id/activity
   */
  async getDoctorActivity(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.params.id as string;
      const doctor = await prisma.doctor.findUnique({
        where: { id: doctorId },
        select: {
          id: true,
          userId: true,
          verificationStatus: true,
          canVerifyReferences: true,
          clinicName: true,
          verifiedAt: true,
          user: { select: { fullName: true, email: true, createdAt: true } },
        },
      });
      if (!doctor) {
        res.status(404).json({ success: false, message: 'Doctor not found.' });
        return;
      }

      const [
        totalPatients,
        archivedPatients,
        totalConsultations,
        draftConsultations,
        completedConsultations,
        aiConversations,
        reviewedKnowledgeDocs,
        recentConsultations,
        recentAuditActions,
      ] = await Promise.all([
        prisma.patient.count({ where: { registeredByDoctorId: doctorId, isArchived: false } }),
        prisma.patient.count({ where: { registeredByDoctorId: doctorId, isArchived: true } }),
        prisma.consultation.count({ where: { doctorId } }),
        prisma.consultation.count({ where: { doctorId, status: { in: ['in_progress', 'draft'] } } }),
        prisma.consultation.count({ where: { doctorId, status: 'completed' } }),
        prisma.aIConversation.count({ where: { doctorId } }),
        prisma.knowledgeDocument.count({ where: { reviewedByDoctorId: doctorId } }),
        prisma.consultation.findFirst({
          where: { doctorId },
          orderBy: { visitDate: 'desc' },
          select: { visitDate: true },
        }),
        prisma.auditLog.findMany({
          where: { adminId: doctor.userId },
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: { id: true, action: true, maskedSummary: true, createdAt: true },
        }),
      ]);

      res.status(200).json({
        success: true,
        activity: {
          doctorId: doctor.id,
          doctorName: doctor.user.fullName,
          verificationStatus: doctor.verificationStatus,
          canVerifyReferences: doctor.canVerifyReferences,
          clinicName: doctor.clinicName,
          activePatients: totalPatients,
          archivedPatients,
          totalConsultations,
          draftConsultations,
          completedConsultations,
          aiConversations,
          reviewedKnowledgeDocs,
          lastConsultationAt: recentConsultations?.visitDate || null,
          recentActions: recentAuditActions,
        },
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to load doctor activity.' });
    }
  }

  /**
   * User Management: List Users
   * GET /api/admin/users
   */
  async getUsers(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const search = (req.query.search as string) || '';
      const status = (req.query.status as string) || '';
      const role = (req.query.role as string) || '';
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;

      const result = await userService.getUsersForAdmin({ search, status, role, page, limit });
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve users' });
    }
  }

  /**
   * Operational Account Details (ADMIN-03: Zero clinical conversations or patient records exposed)
   * GET /api/admin/users/:id
   */
  async getUserDetails(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.params.id as string;
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          mobileNumber: true,
          fullName: true,
          email: true,
          role: true,
          accountStatus: true,
          preferredLang: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
          doctorProfile: {
            select: {
              id: true,
              registrationNo: true,
              specialization: true,
              qualification: true,
              verificationStatus: true,
              clinicName: true,
              verifiedAt: true,
            },
          },
        },
      });

      if (!user) {
        res.status(404).json({ success: false, message: 'User not found' });
        return;
      }

      if (req.user) {
        await auditService.log(req.user.id, 'VIEW_USER_PROFILE', user.id);
      }

      res.status(200).json({ success: true, user });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to fetch user details' });
    }
  }

  /**
   * Update User Status (Activate/Deactivate)
   * PATCH /api/admin/users/:id/status
   */
  async updateUserStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.params.id as string;
      const { isActive } = req.body;

      if (typeof isActive !== 'boolean') {
        res.status(400).json({ success: false, message: 'isActive boolean is required' });
        return;
      }

      // Prevent self-deactivation by admin
      if (req.user?.id === userId && !isActive) {
        res.status(400).json({ success: false, message: 'Administrators cannot deactivate their own account' });
        return;
      }

      const updated = await userService.setUserActiveStatus(userId, isActive);

      // If deactivated, revoke all their active refresh tokens immediately
      if (!isActive) {
        await tokenService.revokeUserTokens(userId);
      }

      if (req.user) {
        await auditService.log(req.user.id, 'UPDATE_USER_STATUS', userId, { isActive });
      }

      res.status(200).json({ success: true, message: `User account ${isActive ? 'activated' : 'deactivated'}`, user: updated });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to update user status' });
    }
  }

  async getConversations(_req: AuthenticatedRequest, res: Response): Promise<void> {
    res.status(403).json({
      success: false,
      message: 'Clinical conversations are restricted to authorized treating Doctors under /api/doctor/* (ADMIN-03).',
    });
  }

  async getConversationDetails(_req: AuthenticatedRequest, res: Response): Promise<void> {
    res.status(403).json({
      success: false,
      message: 'Clinical conversations are restricted to authorized treating Doctors under /api/doctor/* (ADMIN-03).',
    });
  }

  async getPatientCases(_req: AuthenticatedRequest, res: Response): Promise<void> {
    res.status(403).json({
      success: false,
      message: 'Identifiable patient cases are restricted to authorized treating Doctors under /api/doctor/* (ADMIN-03).',
    });
  }

  async getPatientCaseDetails(_req: AuthenticatedRequest, res: Response): Promise<void> {
    res.status(403).json({
      success: false,
      message: 'Identifiable patient cases are restricted to authorized treating Doctors under /api/doctor/* (ADMIN-03).',
    });
  }

  /**
   * Audit Logs
   * GET /api/admin/audit-logs
   */
  async getAuditLogs(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const search = (req.query.search as string) || undefined;
      const actorId = (req.query.actorId as string) || undefined;
      const category = (req.query.category as string) || undefined;
      const dateFrom = (req.query.dateFrom as string) || undefined;
      const dateTo = (req.query.dateTo as string) || undefined;

      const result = await auditService.getLogs(page, limit, { search, actorId, category, dateFrom, dateTo });
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to load audit logs' });
    }
  }

  /**
   * Admin AI Chatbot Query
   * POST /api/admin/chat
   */
  async chat(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminId = req.user?.id;
      if (!adminId) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const { query, patientId } = req.body;
      if (!query || typeof query !== 'string' || !query.trim()) {
        res.status(400).json({ success: false, message: 'A natural language query is required' });
        return;
      }

      const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      const response = await adminChatService.processAdminQuery({
        adminId,
        query: query.trim(),
        patientId,
        ipAddress
      });

      res.status(200).json({ success: true, ...response });
    } catch (error: any) {
      console.error('[ADMIN CHAT CONTROLLER ERROR]', error);
      res.status(500).json({ success: false, message: error.message || 'Internal AI service error' });
    }
  }

  /**
   * Search patients for admin selection
   * GET /api/admin/patients/search
   */
  async searchPatients(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const q = (req.query.q as string) || '';
      const limit = parseInt(req.query.limit as string) || 10;
      const result = await patientContextService.searchPatients(q, limit);
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to search patients' });
    }
  }

  /**
   * Full patient case and medical history summary
   * GET /api/admin/patients/:id/summary
   */
  async getPatientFullSummary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const patientId = req.params.id as string;
      const profile = await patientContextService.getPatientFullProfile({ caseId: patientId });

      if (!profile) {
        res.status(404).json({ success: false, message: 'Patient profile not found' });
        return;
      }

      if (req.user) {
        await auditService.log(req.user.id, 'VIEW_PATIENT_SUMMARY', patientId);
      }

      res.status(200).json({ success: true, profile });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve patient summary' });
    }
  }

  /**
   * Approved doctor medicine dataset knowledge chunks
   * GET /api/admin/knowledge
   */
  async getKnowledge(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 50;
      const result = await knowledgeService.getAllApprovedChunks(page, limit);
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve knowledge chunks' });
    }
  }

  /**
   * Stage 3-6 Convergence & 4-Bottle Protocol Evaluation
   * POST /api/admin/protocol/evaluate
   */
  async evaluateProtocol(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { patientInput, freeTextQuery, fullName, age, gender, severity, temperament } = req.body;

      const structuredInput: PatientAssessmentInput = patientInput || {
        fullName: fullName || 'Clinical Case',
        age: age ? parseInt(age) : 40,
        gender: gender || 'other',
        contactNumber: req.body.contactNumber || 'N/A',
        chiefComplaints: [
          {
            complaint: freeTextQuery || 'Clinical evaluation of electropathy state and organ actions',
            severity: severity ? parseFloat(severity) : 6.0
          }
        ],
        presentIllnessDescription: freeTextQuery || '',
        temperament: temperament || 'Lymphatic'
      };

      // Stage 3: Multi-dimensional patient intake, lab extraction & Safety Gate
      const assessment = stage3PatientAssessmentService.assessPatient(structuredInput);

      // Stage 4: Disease-state, pathological mechanism & organ axis resolution
      const resolution = stage4DiseaseStateResolverService.resolveDiseaseStates(assessment);

      // Stage 5: Dual-Table State-Organ Convergence Engine (Categories A, B, C, D)
      const convergence = stage5ConvergenceEngine.evaluateConvergence(resolution);

      // Stage 6: Count Cesare Mattei 4-Bottle Protocol Optimizer (Option A & Option B)
      const protocol = stage6ProtocolOptimizerService.optimizeProtocol(convergence, assessment);

      if (req.user) {
        await auditService.log(req.user.id, 'EVALUATE_ELECTROPATHY_PROTOCOL', assessment.assessmentId, {
          patientName: assessment.demographics.fullName,
          primaryState: resolution.primaryDiseaseState.stateName,
          safetyPassed: assessment.safetyGate.passed
        });
      }

      res.status(200).json({
        success: true,
        assessment,
        resolution,
        convergence,
        protocol
      });
    } catch (error: any) {
      console.error('[PROTOCOL EVALUATION ERROR]', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to evaluate electropathy protocol' });
    }
  }

  /**
   * State-Organ Mapping Matrix & Taxonomies
   * GET /api/admin/protocol/matrix
   */
  async getMappingMatrix(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const stats = stage2MappingMatrixService.getMatrixStats();
      const organs = stage2MappingMatrixService.getOrganTaxonomy();
      const states = stage2MappingMatrixService.getDiseaseStateTaxonomy();

      res.status(200).json({
        success: true,
        stats,
        organCount: organs.length,
        stateCount: states.length,
        organs,
        states
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve mapping matrix' });
    }
  }

  /**
   * Anonymized Clinical Outcome Aggregates (ADMIN-08: zero patient PII)
   * GET /api/admin/analytics/outcomes
   */
  async getOutcomeAnalytics(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const range = (req.query.range as string) || 'all';
      const dateFrom = (req.query.dateFrom as string) || undefined;
      const dateTo = (req.query.dateTo as string) || undefined;
      const stats = await consultationService.getAnonymizedOutcomeStats({ range, dateFrom, dateTo });
      res.status(200).json({ success: true, ...stats });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve anonymized outcome analytics' });
    }
  }

  /**
   * Synchronized CSV export matching backend date range filters
   * GET /api/admin/analytics/export
   */
  async exportOutcomeAnalyticsCsv(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const range = (req.query.range as string) || 'all';
      const dateFrom = (req.query.dateFrom as string) || undefined;
      const dateTo = (req.query.dateTo as string) || undefined;
      const stats = await consultationService.getAnonymizedOutcomeStats({ range, dateFrom, dateTo });

      const rows: string[][] = [
        ['Section', 'Metric', 'Value'],
        ['Filter', 'Range', stats.filter?.range || range],
        ['Filter', 'Date From', stats.filter?.dateFrom || 'All'],
        ['Filter', 'Date To', stats.filter?.dateTo || 'Now'],
        ['Platform', 'Verified Doctors', String(stats.verifiedDoctors || 0)],
        ['Platform', 'Total Consultations', String(stats.totalConsultations || 0)],
      ];
      for (const [k, v] of Object.entries(stats.byOutcome || {})) {
        rows.push(['Clinical Outcomes', k, String(v)]);
      }
      for (const [k, v] of Object.entries(stats.aiAdoption || {})) {
        rows.push(['AI Conversations By Mode', k, String(v)]);
      }
      for (const [k, v] of Object.entries(stats.feedbackSummary || {})) {
        rows.push(['AI Feedback Summary', k, String(v)]);
      }
      for (const [k, v] of Object.entries(stats.knowledgeSummary || {})) {
        rows.push(['Medical Knowledge Status', k, String(v)]);
      }
      for (const d of stats.doctorActivity || []) {
        rows.push([
          'Doctor Activity',
          `${d.doctorName} (${d.verificationStatus})`,
          `Consultations: ${d.consultationsInRange}; AI Chats: ${d.aiChatsInRange}; Patients: ${d.totalPatientsManaged}`,
        ]);
      }

      const escapeCsv = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
      const csv = rows.map((r) => r.map(escapeCsv).join(',')).join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="electropathy-admin-report-${range}.csv"`);
      res.status(200).send(csv);
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to export analytics CSV.' });
    }
  }

  /**
   * Phase 5: Admin Batch Dataset Ingestion (Staged as pending_review until Doctor verifies)
   * POST /api/admin/datasets/upload
   */
  async uploadDataset(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminId = req.user?.id;
      if (!adminId) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const file = req.file;
      if (!file) {
        res.status(400).json({ success: false, message: 'Dataset file (.xlsx, .csv, .json, .txt) is required.' });
        return;
      }

      const result = await datasetIngestionService.stageUploadedDataset({
        buffer: file.buffer,
        originalName: file.originalname,
        mimeType: file.mimetype,
        collectionType: req.body.collectionType || 'electropathy_literature',
        evidenceClass: req.body.evidenceClass || 'Class_II_A_Doctor_Curated',
        title: req.body.title,
        sourceName: req.body.sourceName || 'Admin Uploaded Dataset',
        publicationDate: req.body.publicationDate,
        licenseInfo: req.body.licenseInfo,
        uploadedByAdminId: adminId,
      });

      const validDocTypes = ['reference_book', 'clinical_guideline', 'formulation_compendium', 'research_paper'];
      const cleanDocType = validDocTypes.includes(req.body.documentType) ? req.body.documentType : 'reference_book';
      if (result.document?.id) {
        await prisma.knowledgeDocument.update({
          where: { id: result.document.id },
          data: { documentType: cleanDocType },
        });
        result.document.documentType = cleanDocType;
      }

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(adminId, 'ADMIN_STAGED_DATASET', result.document.id, {
        fileName: result.document.fileName,
        collectionType: result.document.collectionType,
      }, ip);

      res.status(201).json({
        success: true,
        message: 'Dataset staged for clinical Doctor verification (pending_review).',
        ...result,
      });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message || 'Failed to upload dataset.' });
    }
  }

  async listDatasets(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const status = (req.query.reviewStatus as string) || 'all';
      const documentType = (req.query.documentType as string) || '';
      const search = ((req.query.search as string) || '').trim().toLowerCase();
      let documents = await datasetIngestionService.listDatasets(status);
      if (documentType && documentType !== 'all') {
        documents = documents.filter((d: any) => d.documentType === documentType);
      }
      if (search) {
        documents = documents.filter(
          (d: any) =>
            String(d.title || '').toLowerCase().includes(search) ||
            String(d.fileName || '').toLowerCase().includes(search) ||
            String(d.sourceName || '').toLowerCase().includes(search)
        );
      }
      res.status(200).json({ success: true, documents });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to list datasets.' });
    }
  }

  async getDatasetVersions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const docId = req.params.docId as string;
      const doc = await prisma.knowledgeDocument.findUnique({ where: { id: docId } });
      if (!doc) {
        res.status(404).json({ success: false, message: 'Reference document not found.' });
        return;
      }
      const versions = await prisma.knowledgeDocument.findMany({
        where: {
          OR: [
            { id: doc.id },
            ...(doc.previousVersionId ? [{ id: doc.previousVersionId }] : []),
            { fileName: doc.fileName, collectionType: doc.collectionType },
          ],
        },
        orderBy: { version: 'desc' },
        select: {
          id: true,
          title: true,
          fileName: true,
          version: true,
          reviewStatus: true,
          status: true,
          documentType: true,
          publicationDate: true,
          reviewComments: true,
          verifiedAt: true,
          createdAt: true,
        },
      });
      res.status(200).json({ success: true, versions });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to load document version history.' });
    }
  }

  async rollbackDataset(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const docId = req.params.docId as string;
      const result = await datasetIngestionService.rollbackDocument(docId);
      if (req.user) {
        await auditService.log(req.user.id, 'ADMIN_ROLLED_BACK_DATASET', docId, result);
      }
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message || 'Failed to roll back dataset.' });
    }
  }

  /**
   * Archive or Restore a Medical Reference Document (restored docs return to Awaiting Review safely)
   * PATCH /api/admin/datasets/:docId/archive
   */
  async archiveOrRestoreDataset(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const docId = req.params.docId as string;
      const action = req.body.action === 'restore' ? 'restore' : 'archive';
      const existing = await prisma.knowledgeDocument.findUnique({ where: { id: docId } });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Medical reference not found.' });
        return;
      }

      if (action === 'archive') {
        await prisma.$transaction([
          prisma.knowledgeDocument.update({
            where: { id: docId },
            data: { reviewStatus: 'deprecated', status: 'archived' },
          }),
          prisma.knowledgeChunk.updateMany({
            where: { documentId: docId },
            data: { reviewStatus: 'deprecated', isApproved: false, isEnabled: false },
          }),
        ]);
      } else {
        await prisma.$transaction([
          prisma.knowledgeDocument.update({
            where: { id: docId },
            data: { reviewStatus: 'pending_review', status: 'staged' },
          }),
          prisma.knowledgeChunk.updateMany({
            where: { documentId: docId },
            data: { reviewStatus: 'pending_review', isApproved: false, isEnabled: false },
          }),
        ]);
      }

      if (req.user) {
        await auditService.log(req.user.id, `ADMIN_${action.toUpperCase()}_REFERENCE`, docId, { action });
      }
      res.status(200).json({ success: true, action, reviewStatus: action === 'archive' ? 'deprecated' : 'pending_review' });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message || 'Failed to update reference status.' });
    }
  }

  /**
   * Issue a secure 24-hour single-use password recovery link for a Doctor (replaces plaintext temporary password)
   * POST /api/admin/doctors/:id/reset-password
   */
  async resetDoctorPassword(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminId = req.user?.id;
      const doctorId = req.params.id as string;
      const doc = await prisma.doctor.findUnique({
        where: { id: doctorId },
        include: { user: { select: { id: true, fullName: true, email: true } } },
      });
      if (!doc) {
        res.status(404).json({ success: false, message: 'Doctor profile not found.' });
        return;
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

      await prisma.$transaction([
        prisma.passwordResetToken.updateMany({
          where: { userId: doc.userId, usedAt: null },
          data: { usedAt: new Date() },
        }),
        prisma.passwordResetToken.create({
          data: {
            userId: doc.userId,
            tokenHash,
            expiresAt,
            createdByAdminId: adminId || null,
          },
        }),
      ]);

      await tokenService.revokeUserTokens(doc.userId);
      if (adminId) {
        await auditService.log(adminId, 'ADMIN_ISSUED_PASSWORD_RESET_LINK', doctorId, { expiresAt }, undefined, {
          actorRole: 'admin',
          maskedSummary: `Issued 24h single-use password recovery link for Dr. ${doc.user?.fullName || doctorId}`,
        });
      }

      const clientOrigin =
        process.env.CLIENT_URL ||
        (process.env.CORS_ORIGIN ? (process.env.CORS_ORIGIN.split(',')[0] || '').trim() : '') ||
        'http://localhost:5173';
      const resetUrl = `${clientOrigin}/?resetToken=${rawToken}`;

      res.status(200).json({
        success: true,
        message: 'Single-use password recovery link generated (expires in 24 hours). Existing doctor sessions revoked.',
        expiresAt: expiresAt.toISOString(),
        resetToken: rawToken,
        resetUrl,
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to generate password recovery link.' });
    }
  }

  /**
   * Sanitized AI Quality Feedback Reports (Zero patient PII or clinical conversation text)
   * GET /api/admin/ai/feedback
   */
  async getFeedbackReports(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const status = (req.query.status as string) || 'all';
      const category = (req.query.category as string) || 'all';
      const where: any = { doctorFeedback: { not: null } };
      if (status !== 'all') where.resolutionStatus = status;
      if (category !== 'all') where.feedbackCategory = category;

      const [feedback, grouped] = await Promise.all([
        prisma.aIRecommendation.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          take: 60,
          select: {
            id: true,
            recommendationType: true,
            doctorFeedback: true,
            feedbackCategory: true,
            feedbackReason: true,
            resolutionStatus: true,
            resolutionNotes: true,
            createdAt: true,
            updatedAt: true,
          },
        }),
        prisma.aIRecommendation.groupBy({
          by: ['resolutionStatus'],
          where: { doctorFeedback: { not: null } },
          _count: { id: true },
        }),
      ]);

      res.status(200).json({
        success: true,
        feedback,
        summary: grouped.reduce((acc: Record<string, number>, g: any) => {
          acc[g.resolutionStatus || 'open'] = g._count.id;
          return acc;
        }, {}),
      });
    } catch {
      res.status(500).json({ success: false, message: 'Failed to load sanitized AI feedback.' });
    }
  }

  async resolveFeedback(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminId = req.user?.id;
      const id = req.params.id as string;
      const { resolutionStatus, resolutionNotes } = req.body;
      if (!['open', 'reviewed', 'resolved'].includes(resolutionStatus)) {
        res.status(400).json({ success: false, message: 'resolutionStatus must be open, reviewed, or resolved.' });
        return;
      }
      const existing = await prisma.aIRecommendation.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Feedback entry not found.' });
        return;
      }
      const updated = await prisma.aIRecommendation.update({
        where: { id },
        data: {
          resolutionStatus,
          resolutionNotes: resolutionNotes !== undefined ? String(resolutionNotes).trim() || null : existing.resolutionNotes,
          resolvedByAdminId: adminId || null,
        },
        select: {
          id: true,
          recommendationType: true,
          doctorFeedback: true,
          feedbackCategory: true,
          feedbackReason: true,
          resolutionStatus: true,
          resolutionNotes: true,
          updatedAt: true,
        },
      });
      if (adminId) {
        await auditService.log(adminId, 'ADMIN_RESOLVED_AI_FEEDBACK', id, { resolutionStatus });
      }
      res.status(200).json({ success: true, feedback: updated });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message || 'Failed to update feedback.' });
    }
  }

  async listKnowledgeRequests(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const status = (req.query.status as string) || 'all';
      const where: any = {};
      if (status !== 'all') where.status = status;

      const rawRequests = await prisma.knowledgeImprovementRequest.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 60,
      });

      const doctorIds = Array.from(new Set(rawRequests.map((r) => r.doctorId)));
      const docs = doctorIds.length
        ? await prisma.doctor.findMany({
            where: { id: { in: doctorIds } },
            select: { id: true, clinicName: true, user: { select: { fullName: true } } },
          })
        : [];
      const docMap = new Map(docs.map((d) => [d.id, d]));

      const requests = rawRequests.map((r) => ({
        ...r,
        doctor: docMap.get(r.doctorId) || null,
      }));
      res.status(200).json({ success: true, requests });
    } catch {
      res.status(500).json({ success: false, message: 'Failed to load knowledge improvement requests.' });
    }
  }

  async resolveKnowledgeRequest(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminId = req.user?.id;
      const id = req.params.id as string;
      const statusAliasMap: Record<string, string> = {
        pending: 'submitted',
        submitted: 'submitted',
        under_review: 'under_review',
        fulfilled: 'resolved',
        resolved: 'resolved',
        declined: 'rejected',
        rejected: 'rejected',
      };
      const normalizedStatus = statusAliasMap[String(req.body.status || '').toLowerCase()];
      const { adminNotes } = req.body;
      if (!normalizedStatus) {
        res.status(400).json({ success: false, message: 'Invalid knowledge request status.' });
        return;
      }
      const existing = await prisma.knowledgeImprovementRequest.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ success: false, message: 'Knowledge request not found.' });
        return;
      }
      const updated = await prisma.knowledgeImprovementRequest.update({
        where: { id },
        data: {
          status: normalizedStatus,
          adminNotes: adminNotes !== undefined ? String(adminNotes).trim() || null : existing.adminNotes,
          reviewedByAdminId: adminId || null,
        },
      });
      if (adminId) {
        await auditService.log(adminId, 'ADMIN_UPDATED_KNOWLEDGE_REQUEST', id, { status: normalizedStatus });
      }
      res.status(200).json({ success: true, request: updated });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message || 'Failed to update knowledge request.' });
    }
  }

  async getPlatformSettings(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const rows = await prisma.platformSetting.findMany();
      const map: Record<string, any> = {
        ai_quality_preferences: { ...DEFAULT_PLATFORM_SETTINGS.ai_quality_preferences },
        platform_branding: { ...DEFAULT_PLATFORM_SETTINGS.platform_branding },
        notification_defaults: { ...DEFAULT_PLATFORM_SETTINGS.notification_defaults },
        graph_rag_mode: { ...DEFAULT_PLATFORM_SETTINGS.graph_rag_mode },
      };
      for (const row of rows) {
        if (map[row.key] && row.value && typeof row.value === 'object') {
          map[row.key] = { ...map[row.key], ...(row.value as Record<string, any>) };
        } else {
          map[row.key] = row.value;
        }
      }
      res.status(200).json({ success: true, settings: map });
    } catch {
      res.status(500).json({ success: false, message: 'Failed to load platform settings.' });
    }
  }

  async updatePlatformSettings(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminId = req.user?.id;
      const { settingKey, settingValue } = req.body;
      const allowedKeys = ['ai_quality_preferences', 'platform_branding', 'notification_defaults', 'graph_rag_mode'];
      if (!allowedKeys.includes(settingKey) || !settingValue || typeof settingValue !== 'object') {
        res.status(400).json({ success: false, message: 'Valid settingKey and settingValue object are required.' });
        return;
      }
      if (settingKey === 'graph_rag_mode' && !['on', 'shadow', 'off'].includes(String(settingValue.mode || ''))) {
        res.status(400).json({ success: false, message: 'graph_rag_mode.mode must be one of: on, shadow, off.' });
        return;
      }
      const merged = {
        ...(DEFAULT_PLATFORM_SETTINGS as any)[settingKey],
        ...settingValue,
      };
      const saved = await prisma.platformSetting.upsert({
        where: { key: settingKey },
        update: { value: merged, updatedByAdminId: adminId || null },
        create: { key: settingKey, value: merged, updatedByAdminId: adminId || null },
      });
      if (adminId) {
        await auditService.log(adminId, 'ADMIN_UPDATED_PLATFORM_SETTING', saved.id, { settingKey });
      }
      res.status(200).json({ success: true, settingKey: saved.key, settingValue: saved.value });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message || 'Failed to save platform setting.' });
    }
  }

  async seedCollections(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const result = await ragService.seedEightCollections();
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to seed 8 collections.' });
    }
  }

  async getPrompts(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const result = await datasetIngestionService.getPrompts();
      res.status(200).json({ success: true, ...result });
    } catch {
      res.status(500).json({ success: false, message: 'Failed to load prompt configs.' });
    }
  }

  async updatePrompt(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminId = req.user?.id;
      if (!adminId) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }
      const { promptKey, customInstructions } = req.body;
      const config = await datasetIngestionService.updatePromptConfig(promptKey, customInstructions, adminId);
      await auditService.log(adminId, 'ADMIN_UPDATED_PROMPT', config.id, { promptKey, version: config.version });
      res.status(200).json({ success: true, config });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message || 'Failed to update prompt.' });
    }
  }

  async rollbackPrompt(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const { promptKey, version } = req.body;
      const config = await datasetIngestionService.rollbackPromptConfig(promptKey, Number(version));
      res.status(200).json({ success: true, config });
    } catch (error: any) {
      res.status(400).json({ success: false, message: error.message || 'Failed to rollback prompt.' });
    }
  }

  async getSystemHealth(_req: AuthenticatedRequest, res: Response): Promise<void> {
    const start = Date.now();
    let dbHealthy = false;
    let pgvectorEnabled = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbHealthy = true;
      const ext: any[] = await prisma.$queryRawUnsafe(`SELECT extname FROM pg_extension WHERE extname = 'vector'`);
      pgvectorEnabled = ext.length > 0;
    } catch {
      dbHealthy = false;
    }
    res.status(200).json({
      success: true,
      health: {
        database: dbHealthy ? 'connected' : 'unreachable',
        dbLatencyMs: Date.now() - start,
        pgvector: pgvectorEnabled ? 'enabled' : 'disabled',
        geminiConfigured: geminiService.isConfigured(),
        timestamp: new Date().toISOString(),
      },
    });
  }

  /**
   * Dual-Table Core vs SPG Knowledge Statistics
   * GET /api/admin/protocol/dual-table-stats
   */
  async getDualTableStats(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const audit = stage1DualTableService.getAuditSummary();
      res.status(200).json({
        success: true,
        ...audit
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve dual-table statistics' });
    }
  }

  async triggerRagReindex(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminId = req.user?.id;
      const mode = req.body?.mode === 'full_leiden' ? 'full_leiden' : 'incremental';
      const asyncRun = req.body?.async !== false;
      const job = await incrementalGraphService.runReindexJob(mode, { adminId, async: asyncRun });
      if (adminId) {
        await auditService.log(adminId, 'ADMIN_TRIGGERED_GRAPH_REINDEX', job.jobId, { mode, async: asyncRun }).catch(() => {});
      }
      res.status(asyncRun ? 202 : 200).json({ success: true, ...job });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error?.message || 'Failed to trigger GraphRAG reindex.' });
    }
  }

  async getRagJobStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const jobId = req.params.jobId as string;
      const job = await incrementalGraphService.getJobStatus(jobId);
      if (!job) {
        res.status(404).json({ success: false, message: 'GraphRAG indexing job not found.' });
        return;
      }
      res.status(200).json({ success: true, job });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error?.message || 'Failed to fetch GraphRAG job status.' });
    }
  }

  async listRagJobs(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const [jobs, activeGraphVersion] = await Promise.all([
        incrementalGraphService.listIndexJobs(12),
        incrementalGraphService.getActiveGraphVersion(),
      ]);
      res.status(200).json({ success: true, activeGraphVersion, jobs });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error?.message || 'Failed to list GraphRAG indexing jobs.' });
    }
  }
}

export const adminController = new AdminController();

