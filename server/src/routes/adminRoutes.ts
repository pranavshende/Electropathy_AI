import { Router } from 'express';
import multer from 'multer';
import { adminController } from '../controllers/adminController.js';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireAdmin } from '../middlewares/adminMiddleware.js';
import { loginLimiter } from '../middlewares/rateLimiter.js';

const datasetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const router = Router();

// Public Admin Login (Step 1: Password -> BlackSMS 2FA OTP)
router.post('/login', loginLimiter, (req, res) => adminController.login(req, res));

// Protected Operational Admin Routes (Non-Clinical Governance Only per ADMIN-03)
router.use(authenticate, requireAdmin);

router.get('/overview', (req, res) => adminController.getOverview(req, res));

// Doctor Onboarding & Verification (ADMIN-02)
router.get('/doctors', (req, res) => adminController.getDoctors(req, res));
router.post('/doctors', (req, res) => adminController.createDoctor(req, res));
router.patch('/doctors/:id/verify', (req, res) => adminController.verifyDoctor(req, res));
router.patch('/doctors/:id/reviewer', (req, res) => adminController.setReviewerPermission(req, res));
router.get('/doctors/:id/activity', (req, res) => adminController.getDoctorActivity(req, res));
router.post('/doctors/:id/reset-password', (req, res) => adminController.resetDoctorPassword(req, res));

// User Account Status & Operational Audit Logs
router.get('/users', (req, res) => adminController.getUsers(req, res));
router.get('/users/:id', (req, res) => adminController.getUserDetails(req, res));
router.patch('/users/:id/status', (req, res) => adminController.updateUserStatus(req, res));
router.get('/audit-logs', (req, res) => adminController.getAuditLogs(req, res));

// Knowledge Base, Multi-Format Dataset Ingestion, Prompts, Health & Anonymized Outcome Governance
router.get('/health', (req, res) => adminController.getSystemHealth(req, res));
router.get('/analytics/outcomes', (req, res) => adminController.getOutcomeAnalytics(req, res));
router.get('/analytics/export', (req, res) => adminController.exportOutcomeAnalyticsCsv(req, res));
router.get('/datasets', (req, res) => adminController.listDatasets(req, res));
router.get('/datasets/:docId/versions', (req, res) => adminController.getDatasetVersions(req, res));
router.post('/datasets/upload', datasetUpload.single('file'), (req, res) => adminController.uploadDataset(req, res));
router.post('/datasets/:docId/rollback', (req, res) => adminController.rollbackDataset(req, res));
router.patch('/datasets/:docId/archive', (req, res) => adminController.archiveOrRestoreDataset(req, res));
router.get('/ai/feedback', (req, res) => adminController.getFeedbackReports(req, res));
router.patch('/ai/feedback/:id', (req, res) => adminController.resolveFeedback(req, res));
router.get('/knowledge-requests', (req, res) => adminController.listKnowledgeRequests(req, res));
router.patch('/knowledge-requests/:id', (req, res) => adminController.resolveKnowledgeRequest(req, res));
router.get('/settings', (req, res) => adminController.getPlatformSettings(req, res));
router.put('/settings', (req, res) => adminController.updatePlatformSettings(req, res));
router.post('/datasets/seed-collections', (req, res) => adminController.seedCollections(req, res));
router.post('/rag/reindex', (req, res) => adminController.triggerRagReindex(req, res));
router.get('/rag/jobs', (req, res) => adminController.listRagJobs(req, res));
router.get('/rag/jobs/:jobId', (req, res) => adminController.getRagJobStatus(req, res));
router.get('/prompts', (req, res) => adminController.getPrompts(req, res));
router.put('/prompts', (req, res) => adminController.updatePrompt(req, res));
router.post('/prompts/rollback', (req, res) => adminController.rollbackPrompt(req, res));
router.get('/knowledge', (req, res) => adminController.getKnowledge(req, res));
router.get('/protocol/matrix', (req, res) => adminController.getMappingMatrix(req, res));
router.get('/protocol/dual-table-stats', (req, res) => adminController.getDualTableStats(req, res));

// Explicitly block clinical endpoints on /api/admin/* (moved to /api/doctor/*)
router.get('/conversations', (req, res) => adminController.getConversations(req, res));
router.get('/conversations/:id', (req, res) => adminController.getConversationDetails(req, res));
router.get('/patient-cases', (req, res) => adminController.getPatientCases(req, res));
router.get('/patient-cases/:id', (req, res) => adminController.getPatientCaseDetails(req, res));

export default router;
