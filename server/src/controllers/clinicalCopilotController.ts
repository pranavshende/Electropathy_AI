import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/authMiddleware.js';
import { clinicalCopilotService } from '../services/clinicalCopilotService.js';
import { datasetIngestionService } from '../services/datasetIngestionService.js';
import { ForbiddenPatientAccessError } from '../services/doctorPatientService.js';

function handleError(res: Response, error: any, fallback: string) {
  if (error instanceof ForbiddenPatientAccessError || error?.statusCode === 403) {
    res.status(403).json({ success: false, message: error.message });
    return;
  }
  console.error('[CLINICAL COPILOT CONTROLLER ERROR]', error);
  res.status(400).json({ success: false, message: error?.message || fallback });
}

export class ClinicalCopilotController {
  async sendConsultationMessage(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const { query, message, preferredLang } = req.body;
      const result = await clinicalCopilotService.processConsultationMessage(
        doctorId,
        consultationId,
        query || message,
        preferredLang || req.user?.preferredLang || 'en'
      );
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      handleError(res, error, 'Failed to process consultation AI query.');
    }
  }

  async getConsultationAiHistory(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const history = await clinicalCopilotService.getConsultationAiHistory(doctorId, consultationId);
      res.status(200).json({ success: true, ...history });
    } catch (error: any) {
      handleError(res, error, 'Failed to load consultation AI history.');
    }
  }

  async reviewExtraction(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const extractionId = req.params.extractionId as string;
      const { action, editedData } = req.body;
      if (action !== 'confirm' && action !== 'reject') {
        res.status(400).json({ success: false, message: 'action must be confirm or reject.' });
        return;
      }
      const result = await clinicalCopilotService.reviewPendingExtraction(
        doctorId,
        consultationId,
        extractionId,
        action,
        editedData
      );
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      handleError(res, error, 'Failed to review pending extraction.');
    }
  }

  async promoteDifferential(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const ddxId = req.params.ddxId as string;
      const confirmed = await clinicalCopilotService.promoteDifferentialToConfirmed(
        doctorId,
        consultationId,
        ddxId,
        req.body.clinicalJustification
      );
      res.status(201).json({ success: true, diagnosis: confirmed });
    } catch (error: any) {
      handleError(res, error, 'Failed to promote differential diagnosis.');
    }
  }

  async sendGeneralKnowledgeQuery(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const { query, message, preferredLang, aiConversationId } = req.body;
      const result = await clinicalCopilotService.processGeneralKnowledgeQuery(
        doctorId,
        query || message,
        preferredLang || req.user?.preferredLang || 'en',
        aiConversationId
      );
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      handleError(res, error, 'Failed to process general knowledge query.');
    }
  }

  async submitFeedback(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const recId = req.params.recId as string;
      const { doctorFeedback, feedbackReason } = req.body;
      const updated = await clinicalCopilotService.submitRecommendationFeedback(
        doctorId,
        recId,
        doctorFeedback,
        feedbackReason
      );
      res.status(200).json({ success: true, recommendation: updated });
    } catch (error: any) {
      handleError(res, error, 'Failed to save recommendation feedback.');
    }
  }

  async listPendingDatasets(_req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const documents = await datasetIngestionService.listDatasets('pending_review');
      res.status(200).json({ success: true, documents });
    } catch (error: any) {
      handleError(res, error, 'Failed to list pending datasets.');
    }
  }

  async verifyDataset(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const docId = req.params.docId as string;
      const action = req.body.action === 'reject' ? 'reject' : 'verify';
      const result = await datasetIngestionService.verifyAndPublishDocument(docId, doctorId, action);
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      handleError(res, error, 'Failed to verify dataset.');
    }
  }
}

export const clinicalCopilotController = new ClinicalCopilotController();
