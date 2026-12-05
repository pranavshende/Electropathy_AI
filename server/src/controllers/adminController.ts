import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../db/prisma.js';
import { tokenService } from '../services/tokenService.js';
import { userService } from '../services/userService.js';
import { otpService } from '../services/otpService.js';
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

function maskMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, '').slice(-10);
  if (digits.length < 4) return '******';
  return `+91 ******${digits.slice(-4)}`;
}

export class AdminController {
  /**
   * Dedicated Admin Login (Step 1: Password -> BlackSMS 2FA OTP)
   * POST /api/admin/login
   */
  async login(req: Request, res: Response): Promise<void> {
    try {
      const { email, password } = req.body;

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

      const otpResult = await otpService.requestOtp(adminUser.mobileNumber);
      if (!otpResult.success) {
        res.status(otpResult.cooldownSeconds ? 429 : 502).json({
          success: false,
          message: otpResult.message,
          cooldownSeconds: otpResult.cooldownSeconds,
        });
        return;
      }

      const mappedAdmin = await userService.findById(adminUser.id);
      if (!mappedAdmin) {
        res.status(401).json({ success: false, message: 'Administrator lookup failed' });
        return;
      }

      const challengeToken = tokenService.generate2faChallengeToken(mappedAdmin);

      res.status(200).json({
        success: true,
        requires2FA: true,
        message: 'Password verified. Enter the 6-digit 2FA OTP sent to your registered mobile number.',
        challengeToken,
        maskedMobile: maskMobile(adminUser.mobileNumber),
        role: 'admin',
        devOtp: process.env.NODE_ENV !== 'production' ? otpResult.devOtp : undefined,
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
      } = req.body;

      if (!fullName || !email || !mobileNumber || !password) {
        res.status(400).json({
          success: false,
          message: 'fullName, email, mobileNumber, and password are required.',
        });
        return;
      }

      if (String(password).length < 8) {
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
        password,
        registrationNo,
        specialization,
        qualification,
        clinicName,
        verifiedByAdminId: adminId,
        autoVerify: autoVerify !== false,
      });

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(
        adminId,
        'ADMIN_PROVISIONED_DOCTOR',
        createdDoctorUser.id,
        { email, registrationNo },
        ip
      );

      res.status(201).json({
        success: true,
        message: 'Doctor account provisioned successfully.',
        doctor: createdDoctorUser,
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

      if (verificationStatus === 'suspended') {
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

      const result = await auditService.getLogs(page, limit);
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
  async getOutcomeAnalytics(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const stats = await consultationService.getAnonymizedOutcomeStats();
      res.status(200).json({ success: true, ...stats });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to retrieve anonymized outcome analytics' });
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
      const documents = await datasetIngestionService.listDatasets(status);
      res.status(200).json({ success: true, documents });
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Failed to list datasets.' });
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
   * Initiate secure account recovery / temporary password reset for a Doctor (Admin only)
   * POST /api/admin/doctors/:id/reset-password
   */
  async resetDoctorPassword(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const adminId = req.user?.id;
      const doctorId = req.params.id as string;
      const { newPassword } = req.body;
      if (!newPassword || String(newPassword).trim().length < 8) {
        res.status(400).json({ success: false, message: 'Temporary password (min 8 characters) is required.' });
        return;
      }
      const doc = await prisma.doctor.findUnique({ where: { id: doctorId } });
      if (!doc) {
        res.status(404).json({ success: false, message: 'Doctor profile not found.' });
        return;
      }
      const bcryptModule = await import('bcryptjs');
      const passwordHash = await bcryptModule.default.hash(String(newPassword).trim(), 12);
      await prisma.user.update({ where: { id: doc.userId }, data: { passwordHash } });
      await tokenService.revokeUserTokens(doc.userId);
      if (adminId) {
        await auditService.log(adminId, 'ADMIN_RESET_DOCTOR_PASSWORD', doctorId, {}, undefined, {
          actorRole: 'admin',
          maskedSummary: 'Initiated password reset for doctor account',
        });
      }
      res.status(200).json({ success: true, message: 'Doctor password updated and existing sessions revoked.' });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to reset doctor password.' });
    }
  }

  /**
   * Sanitized AI Quality Feedback Reports (Zero patient PII or clinical conversation text)
   * GET /api/admin/ai/feedback
   */
  async getFeedbackReports(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const feedback = await prisma.aIRecommendation.findMany({
        where: { doctorFeedback: { not: null } },
        orderBy: { createdAt: 'desc' },
        take: 40,
        select: {
          id: true,
          recommendationType: true,
          doctorFeedback: true,
          feedbackReason: true,
          createdAt: true,
        },
      });
      res.status(200).json({ success: true, feedback });
    } catch {
      res.status(500).json({ success: false, message: 'Failed to load sanitized AI feedback.' });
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
}

export const adminController = new AdminController();

