import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/authMiddleware.js';
import { clinicalCopilotService } from '../services/clinicalCopilotService.js';
import { datasetIngestionService } from '../services/datasetIngestionService.js';
import { documentAnalysisService } from '../services/documentAnalysisService.js';
import { ragService } from '../services/ragService.js';
import { geminiService } from '../services/geminiService.js';
import { auditService } from '../services/auditService.js';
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

  async getIntakeState(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const state = await clinicalCopilotService.getIntakeState(doctorId, consultationId);
      res.status(200).json({ success: true, ...state });
    } catch (error: any) {
      handleError(res, error, 'Failed to load patient intake state.');
    }
  }

  async startIntakeGreeting(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const { preferredLang } = req.body || {};
      const result = await clinicalCopilotService.startGuidedIntakeGreeting(
        doctorId,
        consultationId,
        preferredLang || req.user?.preferredLang || 'en'
      );
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      handleError(res, error, 'Failed to start guided intake greeting.');
    }
  }

  async confirmAllExtractions(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const result = await clinicalCopilotService.confirmAllPendingExtractions(doctorId, consultationId);
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      handleError(res, error, 'Failed to confirm pending extractions.');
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

  async listConversations(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const conversations = await clinicalCopilotService.listDoctorConversations(doctorId, {
        mode: (req.query.mode as string) || 'all',
        patientId: (req.query.patientId as string) || undefined,
        search: (req.query.search as string) || undefined,
      });
      res.status(200).json({ success: true, conversations });
    } catch (error: any) {
      handleError(res, error, 'Failed to load AI conversations.');
    }
  }

  async getConversationById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const conv = await clinicalCopilotService.getDoctorConversationById(doctorId, req.params.convId as string);
      if (!conv) {
        res.status(404).json({ success: false, message: 'Conversation not found.' });
        return;
      }
      res.status(200).json({ success: true, conversation: conv });
    } catch (error: any) {
      handleError(res, error, 'Failed to load AI conversation.');
    }
  }

  async renameConversation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const { title } = req.body;
      if (!title?.trim()) {
        res.status(400).json({ success: false, message: 'Conversation title is required.' });
        return;
      }
      const updated = await clinicalCopilotService.renameDoctorConversation(
        doctorId,
        req.params.convId as string,
        title
      );
      res.status(200).json({ success: true, conversation: updated });
    } catch (error: any) {
      handleError(res, error, 'Failed to rename conversation.');
    }
  }

  async deleteConversation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      await clinicalCopilotService.deleteDoctorConversation(doctorId, req.params.convId as string);
      res.status(200).json({ success: true, deleted: true });
    } catch (error: any) {
      handleError(res, error, 'Failed to delete conversation.');
    }
  }

  async searchMedicalLibrary(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const result = await clinicalCopilotService.searchMedicalLibrary({
        query: (req.query.q as string) || (req.query.search as string) || undefined,
        category: (req.query.category as string) || 'all',
        page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
        limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 20,
      });
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      handleError(res, error, 'Failed to search medical library.');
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
      const { doctorFeedback, feedbackReason, feedbackCategory } = req.body;
      const updated = await clinicalCopilotService.submitRecommendationFeedback(
        doctorId,
        recId,
        doctorFeedback,
        feedbackReason,
        feedbackCategory
      );
      res.status(200).json({ success: true, recommendation: updated });
    } catch (error: any) {
      handleError(res, error, 'Failed to save recommendation feedback.');
    }
  }

  async submitMessageFeedback(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const { aiConversationId, messageId, recommendationId, category, reason } = req.body;
      if (!aiConversationId || !category) {
        res.status(400).json({ success: false, message: 'aiConversationId and category are required.' });
        return;
      }
      const feedback = await clinicalCopilotService.submitMessageFeedback(doctorId, {
        aiConversationId,
        messageId,
        recommendationId,
        category,
        reason,
      });
      res.status(200).json({ success: true, feedback });
    } catch (error: any) {
      handleError(res, error, 'Failed to submit AI feedback.');
    }
  }

  async streamGeneralKnowledgeQuery(req: AuthenticatedRequest, res: Response): Promise<void> {
    const doctorId = req.user?.doctorProfile?.id;
    if (!doctorId) {
      res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) abortController.abort();
    });

    const heartbeat = setInterval(() => {
      if (!res.writableEnded) res.write(': ping\n\n');
    }, 10_000);

    const emit = (event: string, data: any) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      const { query, message, preferredLang, aiConversationId } = req.body;
      await clinicalCopilotService.streamGeneralKnowledgeQuery(
        doctorId,
        query || message,
        preferredLang || req.user?.preferredLang || 'en',
        aiConversationId,
        { signal: abortController.signal, emit }
      );
    } catch (error: any) {
      emit('error', { message: error?.message || 'Unable to stream AI response.' });
    } finally {
      clearInterval(heartbeat);
      if (!res.writableEnded) res.end();
    }
  }

  async streamConsultationMessage(req: AuthenticatedRequest, res: Response): Promise<void> {
    const doctorId = req.user?.doctorProfile?.id;
    if (!doctorId) {
      res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const abortController = new AbortController();
    req.on('close', () => {
      if (!res.writableEnded) abortController.abort();
    });

    const heartbeat = setInterval(() => {
      if (!res.writableEnded) res.write(': ping\n\n');
    }, 10_000);

    const emit = (event: string, data: any) => {
      if (!res.writableEnded) {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      }
    };

    try {
      const consultationId = req.params.consultationId as string;
      const { query, message, preferredLang, attachedDocumentId } = req.body;
      await clinicalCopilotService.streamConsultationMessage(
        doctorId,
        consultationId,
        query || message || '',
        preferredLang || req.user?.preferredLang || 'en',
        { signal: abortController.signal, emit },
        attachedDocumentId
      );
    } catch (error: any) {
      emit('error', { message: error?.message || 'Unable to stream clinical response.' });
    } finally {
      clearInterval(heartbeat);
      if (!res.writableEnded) res.end();
    }
  }

  async analyzeDocument(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      const userId = req.user?.id;
      if (!doctorId || !userId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const docId = req.params.docId as string;
      const result = await documentAnalysisService.analyzePatientDocument(doctorId, docId, req.body?.question);
      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(userId, 'DOCTOR_ANALYZED_DOCUMENT', docId, undefined, ip, {
        actorRole: 'doctor',
        patientId: result.document.patientId,
        maskedSummary: `Ran structured AI analysis on ${result.document.documentType}`,
      });
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      handleError(res, error, 'Failed to analyze medical document.');
    }
  }

  async listImprovementRequests(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const requests = await clinicalCopilotService.listDoctorImprovementRequests(doctorId);
      res.status(200).json({ success: true, requests });
    } catch (error: any) {
      handleError(res, error, 'Failed to list knowledge improvement requests.');
    }
  }

  async createImprovementRequest(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const request = await clinicalCopilotService.createImprovementRequest(doctorId, req.body);
      res.status(201).json({ success: true, request });
    } catch (error: any) {
      handleError(res, error, 'Failed to submit knowledge improvement request.');
    }
  }

  async listPendingDatasets(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      if (!req.user?.doctorProfile?.canVerifyReferences) {
        res.status(403).json({
          success: false,
          message: 'Forbidden. Only authorized clinical reviewers can inspect pending reference reviews.',
        });
        return;
      }
      const documents = await datasetIngestionService.listDatasets('pending_review');
      res.status(200).json({ success: true, documents });
    } catch (error: any) {
      handleError(res, error, 'Failed to list pending datasets.');
    }
  }

  async verifyDataset(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId || !req.user?.doctorProfile?.canVerifyReferences) {
        res.status(403).json({
          success: false,
          message: 'Forbidden. Medical reference approval is restricted to explicitly authorized reviewers.',
        });
        return;
      }
      const docId = req.params.docId as string;
      const action = req.body.action === 'reject' ? 'reject' : 'verify';
      const comments = typeof req.body.reviewComments === 'string' ? req.body.reviewComments.trim() : undefined;
      const result = await datasetIngestionService.verifyAndPublishDocument(docId, doctorId, action, comments);
      ragService.invalidateCache();
      geminiService.invalidateGeneralCache();
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      handleError(res, error, 'Failed to verify dataset.');
    }
  }
}

export const clinicalCopilotController = new ClinicalCopilotController();
