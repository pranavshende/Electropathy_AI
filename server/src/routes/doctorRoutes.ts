import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireDoctor } from '../middlewares/doctorMiddleware.js';
import { adminController } from '../controllers/adminController.js';
import { patientProfileController } from '../controllers/patientProfileController.js';
import { doctorPatientController } from '../controllers/doctorPatientController.js';
import { consultationController } from '../controllers/consultationController.js';
import { clinicalCopilotController } from '../controllers/clinicalCopilotController.js';
import { knowledgeGraphService } from '../services/knowledgeGraphService.js';

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB max
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_DOC_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF, JPG, PNG, and WEBP clinical documents are supported.'));
    }
  },
});

const router = Router();

// All /api/doctor/* clinical endpoints strictly require a verified Doctor account
router.use(authenticate, requireDoctor);

// Phase 2: Doctor-Managed Patient Directory, Registration, Vitals, Longitudinal History & Encrypted Documents
// Note: '/patients/search' must precede '/patients/:patientId'
// DEPRECATED legacy global patient search replaced by DoctorPatientAccess-scoped lookup
router.get('/patients/search', (req, res) => {
  if (req.query.q !== undefined && req.query.search === undefined) {
    req.query.search = req.query.q;
  }
  return doctorPatientController.listPatients(req as any, res);
});
router.get('/patients/:id/summary', (req, res) => {
  (req.params as any).patientId = req.params.id;
  return doctorPatientController.getPatientProfile(req as any, res);
});

router.get('/patients', (req, res) => doctorPatientController.listPatients(req, res));
router.post('/patients', (req, res) => doctorPatientController.registerPatient(req, res));
router.get('/patients/:patientId', (req, res) => doctorPatientController.getPatientProfile(req, res));
router.patch('/patients/:patientId', (req, res) => doctorPatientController.updatePatient(req, res));
router.post('/patients/:patientId/archive', (req, res) => doctorPatientController.archivePatient(req, res));
router.post('/patients/:patientId/restore', (req, res) => doctorPatientController.restorePatient(req, res));
router.post('/patients/:patientId/vitals', (req, res) => doctorPatientController.recordVitals(req, res));
router.post('/patients/:patientId/medical-history', (req, res) => doctorPatientController.addMedicalHistory(req, res));
router.post('/patients/:patientId/allergies', (req, res) => doctorPatientController.addAllergy(req, res));
router.post('/patients/:patientId/medications', (req, res) => doctorPatientController.addMedication(req, res));
router.post('/patients/:patientId/lifestyle', (req, res) => doctorPatientController.updateLifestyle(req, res));
router.post('/patients/:patientId/consents', (req, res) => doctorPatientController.recordConsent(req, res));
router.post('/patients/:patientId/amendments', (req, res) => doctorPatientController.amendClinicalRecord(req, res));
router.get('/patients/:patientId/report', (req, res) => doctorPatientController.downloadPatientReport(req, res));
router.get('/patients/:patientId/timeline', (req, res) => doctorPatientController.getTimeline(req, res));
router.post('/patients/:patientId/documents', upload.single('file'), (req, res) =>
  doctorPatientController.uploadDocument(req, res)
);
router.get('/documents/:docId', (req, res) => doctorPatientController.streamDocument(req, res));

// Phase 3: Doctor Dashboard, Consultations, Confirmed Diagnoses, Treatment Plans, Appointments, Follow-Ups & Notifications
router.get('/dashboard', (req, res) => consultationController.getDashboard(req, res));
router.get('/consultations', (req, res) => consultationController.listConsultations(req, res));
router.get('/appointments', (req, res) => consultationController.listFollowUps(req, res));
router.post('/appointments', (req, res) => consultationController.scheduleAppointment(req, res));
router.patch('/appointments/:id', (req, res) => consultationController.updateAppointment(req, res));
router.get('/follow-ups', (req, res) => consultationController.listFollowUps(req, res));
router.patch('/follow-ups/:followUpId', (req, res) => consultationController.updateFollowUpStatus(req, res));
router.get('/notifications', (req, res) => consultationController.listNotifications(req, res));
router.patch('/notifications/:notificationId/read', (req, res) =>
  consultationController.markNotificationRead(req, res)
);

router.get('/patients/:patientId/consultations', (req, res) =>
  consultationController.listPatientConsultations(req, res)
);
router.get('/patients/:patientId/consultations/compare', (req, res) =>
  consultationController.compareConsultations(req, res)
);
router.post('/patients/:patientId/consultations', (req, res) =>
  consultationController.startConsultation(req, res)
);
router.get('/consultations/:consultationId', (req, res) =>
  consultationController.getConsultation(req, res)
);
router.patch('/consultations/:consultationId', (req, res) =>
  consultationController.updateConsultation(req, res)
);
router.post('/consultations/:consultationId/confirm-diagnosis', (req, res) =>
  consultationController.confirmDiagnosis(req, res)
);
router.post('/consultations/:consultationId/treatment-plan', (req, res) =>
  consultationController.saveTreatmentPlan(req, res)
);
router.post('/consultations/:consultationId/investigations', (req, res) =>
  consultationController.addInvestigation(req, res)
);
router.patch('/consultations/:consultationId/investigations/:invId', (req, res) =>
  consultationController.updateInvestigation(req, res)
);
router.post('/consultations/:consultationId/follow-ups', (req, res) =>
  consultationController.scheduleFollowUp(req, res)
);
router.get('/consultations/:consultationId/report', (req, res) =>
  consultationController.generateReport(req, res)
);

// Phase 4 & 5: Dual-Mode AI Clinical Assistant, SSE Streaming, Feedback, & Confirmation-Gated Extraction
router.post('/consultations/:consultationId/ai/message', (req, res) =>
  clinicalCopilotController.sendConsultationMessage(req, res)
);
router.post('/consultations/:consultationId/ai/message/stream', (req, res) =>
  clinicalCopilotController.streamConsultationMessage(req, res)
);
router.get('/consultations/:consultationId/ai/history', (req, res) =>
  clinicalCopilotController.getConsultationAiHistory(req, res)
);
router.get('/consultations/:consultationId/ai/intake-state', (req, res) =>
  clinicalCopilotController.getIntakeState(req, res)
);
router.post('/consultations/:consultationId/ai/intake-greet', (req, res) =>
  clinicalCopilotController.startIntakeGreeting(req, res)
);
router.post('/consultations/:consultationId/ai/extractions/confirm-all', (req, res) =>
  clinicalCopilotController.confirmAllExtractions(req, res)
);
router.post('/consultations/:consultationId/ai/extractions/:extractionId/confirm', (req, res) =>
  clinicalCopilotController.reviewExtraction(req, res)
);
router.post('/consultations/:consultationId/ddx/:ddxId/promote', (req, res) =>
  clinicalCopilotController.promoteDifferential(req, res)
);
router.post('/ai/general-knowledge', (req, res) =>
  clinicalCopilotController.sendGeneralKnowledgeQuery(req, res)
);
router.post('/ai/general-knowledge/stream', (req, res) =>
  clinicalCopilotController.streamGeneralKnowledgeQuery(req, res)
);
router.get('/ai/conversations', (req, res) => clinicalCopilotController.listConversations(req, res));
router.get('/ai/conversations/:convId', (req, res) => clinicalCopilotController.getConversationById(req, res));
router.patch('/ai/conversations/:convId', (req, res) => clinicalCopilotController.renameConversation(req, res));
router.delete('/ai/conversations/:convId', (req, res) => clinicalCopilotController.deleteConversation(req, res));
router.post('/ai/feedback', (req, res) => clinicalCopilotController.submitMessageFeedback(req, res));
router.post('/ai/recommendations/:recId/feedback', (req, res) =>
  clinicalCopilotController.submitFeedback(req, res)
);
router.post('/documents/:docId/analyze', (req, res) => clinicalCopilotController.analyzeDocument(req, res));
router.get('/knowledge-requests', (req, res) => clinicalCopilotController.listImprovementRequests(req, res));
router.post('/knowledge-requests', (req, res) => clinicalCopilotController.createImprovementRequest(req, res));

// Medical Reference Library Search (Verified Knowledge Only) & Doctor Reference Review Gate
router.get('/medical-library', (req, res) => clinicalCopilotController.searchMedicalLibrary(req, res));

// Clinical Decision Support Copilot & Knowledge Lookup + Doctor Dataset Verification Gate
router.post('/chat', (_req, res) => {
  res.status(410).json({
    success: false,
    message: 'Legacy /api/doctor/chat endpoint is retired. Use /api/doctor/consultations/:consultationId/ai/message or /api/doctor/ai/general-knowledge.',
  });
});
router.get('/knowledge', (req, res) => adminController.getKnowledge(req, res));
router.get('/knowledge/pending', (req, res) => clinicalCopilotController.listPendingDatasets(req, res));
router.post('/knowledge/:docId/verify', (req, res) => clinicalCopilotController.verifyDataset(req, res));

// v2026 Convergence Engine & 4-Bottle Protocol Evaluation
router.post('/protocol/evaluate', (req, res) => adminController.evaluateProtocol(req, res));
router.get('/protocol/matrix', (req, res) => adminController.getMappingMatrix(req, res));
router.get('/protocol/dual-table-stats', (req, res) => adminController.getDualTableStats(req, res));
router.get('/protocol/knowledge-graph-stats', async (_req, res) => {
  try {
    const stats = await knowledgeGraphService.getStats();
    res.json({ success: true, stats });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err?.message || 'Failed to fetch knowledge graph stats.' });
  }
});

// Legacy Patient Profiles (requireDoctor per ADMIN-05)
const retiredPatientProfileHandler = (_req: any, res: any) => {
  res.status(410).json({
    success: false,
    message: 'Legacy /api/doctor/patient-profiles endpoint is retired due to tenant isolation. Use /api/doctor/patients instead.',
  });
};

router.get('/patient-profiles', retiredPatientProfileHandler);
router.get('/patient-profiles/:id', retiredPatientProfileHandler);
router.patch('/patient-profiles/:id/observations/:obsId/verify', retiredPatientProfileHandler);
router.patch('/patient-profiles/:id', retiredPatientProfileHandler);
router.post('/patient-profiles/:id/re-extract', retiredPatientProfileHandler);

export default router;
