import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../middlewares/authMiddleware.js';
import { requireDoctor } from '../middlewares/doctorMiddleware.js';
import { adminController } from '../controllers/adminController.js';
import { patientProfileController } from '../controllers/patientProfileController.js';
import { doctorPatientController } from '../controllers/doctorPatientController.js';
import { consultationController } from '../controllers/consultationController.js';
import { clinicalCopilotController } from '../controllers/clinicalCopilotController.js';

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
router.get('/patients/search', (req, res) => adminController.searchPatients(req, res));
router.get('/patients/:id/summary', (req, res) => adminController.getPatientFullSummary(req, res));

router.get('/patients', (req, res) => doctorPatientController.listPatients(req, res));
router.post('/patients', (req, res) => doctorPatientController.registerPatient(req, res));
router.get('/patients/:patientId', (req, res) => doctorPatientController.getPatientProfile(req, res));
router.patch('/patients/:patientId', (req, res) => doctorPatientController.updatePatient(req, res));
router.post('/patients/:patientId/vitals', (req, res) => doctorPatientController.recordVitals(req, res));
router.post('/patients/:patientId/medical-history', (req, res) => doctorPatientController.addMedicalHistory(req, res));
router.post('/patients/:patientId/allergies', (req, res) => doctorPatientController.addAllergy(req, res));
router.post('/patients/:patientId/medications', (req, res) => doctorPatientController.addMedication(req, res));
router.get('/patients/:patientId/timeline', (req, res) => doctorPatientController.getTimeline(req, res));
router.post('/patients/:patientId/documents', upload.single('file'), (req, res) =>
  doctorPatientController.uploadDocument(req, res)
);
router.get('/documents/:docId', (req, res) => doctorPatientController.streamDocument(req, res));

// Phase 3: Doctor Dashboard, Consultations, Confirmed Diagnoses, Treatment Plans, Follow-Ups & Notifications
router.get('/dashboard', (req, res) => consultationController.getDashboard(req, res));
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
router.post('/consultations/:consultationId/follow-ups', (req, res) =>
  consultationController.scheduleFollowUp(req, res)
);
router.get('/consultations/:consultationId/report', (req, res) =>
  consultationController.generateReport(req, res)
);

// Phase 4: Dual-Mode AI Clinical Decision Support Copilot & Confirmation-Gated Extraction
router.post('/consultations/:consultationId/ai/message', (req, res) =>
  clinicalCopilotController.sendConsultationMessage(req, res)
);
router.get('/consultations/:consultationId/ai/history', (req, res) =>
  clinicalCopilotController.getConsultationAiHistory(req, res)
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
router.post('/ai/recommendations/:recId/feedback', (req, res) =>
  clinicalCopilotController.submitFeedback(req, res)
);

// Clinical Decision Support Copilot & Knowledge Lookup + Doctor Dataset Verification Gate
router.post('/chat', (req, res) => adminController.chat(req, res));
router.get('/knowledge', (req, res) => adminController.getKnowledge(req, res));
router.get('/knowledge/pending', (req, res) => clinicalCopilotController.listPendingDatasets(req, res));
router.post('/knowledge/:docId/verify', (req, res) => clinicalCopilotController.verifyDataset(req, res));

// v2026 Convergence Engine & 4-Bottle Protocol Evaluation
router.post('/protocol/evaluate', (req, res) => adminController.evaluateProtocol(req, res));
router.get('/protocol/matrix', (req, res) => adminController.getMappingMatrix(req, res));
router.get('/protocol/dual-table-stats', (req, res) => adminController.getDualTableStats(req, res));

// Legacy Patient Profiles (requireDoctor per ADMIN-05)
router.get('/patient-profiles', (req, res) => patientProfileController.listProfiles(req, res));
router.get('/patient-profiles/:id', (req, res) => patientProfileController.getProfileDetails(req, res));
router.patch('/patient-profiles/:id/observations/:obsId/verify', (req, res) =>
  patientProfileController.verifyObservation(req, res)
);
router.patch('/patient-profiles/:id', (req, res) => patientProfileController.updateProfile(req, res));
router.post('/patient-profiles/:id/re-extract', (req, res) => patientProfileController.reExtractProfile(req, res));

export default router;
