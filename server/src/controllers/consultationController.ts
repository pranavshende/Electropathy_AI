import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/authMiddleware.js';
import { consultationService } from '../services/consultationService.js';
import { ForbiddenPatientAccessError } from '../services/doctorPatientService.js';

function handleError(res: Response, error: any, fallback: string) {
  if (error instanceof ForbiddenPatientAccessError || error?.statusCode === 403) {
    res.status(403).json({ success: false, message: error.message });
    return;
  }
  console.error('[CONSULTATION CONTROLLER ERROR]', error);
  res.status(400).json({ success: false, message: error?.message || fallback });
}

export class ConsultationController {
  async getDashboard(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      const userId = req.user?.id;
      if (!doctorId || !userId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const dashboard = await consultationService.getDoctorDashboard(doctorId, userId);
      res.status(200).json({ success: true, ...dashboard });
    } catch (error: any) {
      handleError(res, error, 'Failed to load doctor dashboard.');
    }
  }

  async listConsultations(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const result = await consultationService.listDoctorConsultations(doctorId, {
        patientId: (req.query.patientId as string) || undefined,
        status: (req.query.status as string) || undefined,
        search: (req.query.search as string) || undefined,
        dateFrom: (req.query.dateFrom as string) || undefined,
        dateTo: (req.query.dateTo as string) || undefined,
        page: req.query.page ? parseInt(req.query.page as string, 10) : 1,
        limit: req.query.limit ? parseInt(req.query.limit as string, 10) : 20,
      });
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      handleError(res, error, 'Failed to load consultations.');
    }
  }

  async startConsultation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const consultation = await consultationService.startConsultation(doctorId, patientId, req.body);
      res.status(201).json({ success: true, consultation });
    } catch (error: any) {
      handleError(res, error, 'Failed to start consultation.');
    }
  }

  async getConsultation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const consultation = await consultationService.getConsultation(doctorId, consultationId);
      if (!consultation) {
        res.status(404).json({ success: false, message: 'Consultation not found.' });
        return;
      }
      res.status(200).json({ success: true, consultation });
    } catch (error: any) {
      handleError(res, error, 'Failed to load consultation.');
    }
  }

  async updateConsultation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const consultation = await consultationService.updateConsultation(doctorId, consultationId, req.body);
      res.status(200).json({ success: true, consultation });
    } catch (error: any) {
      handleError(res, error, 'Failed to update consultation.');
    }
  }

  async listPatientConsultations(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const consultations = await consultationService.listPatientConsultations(doctorId, patientId);
      res.status(200).json({ success: true, consultations });
    } catch (error: any) {
      handleError(res, error, 'Failed to list patient consultations.');
    }
  }

  async compareConsultations(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const a = req.query.a as string;
      const b = req.query.b as string;
      if (!a || !b) {
        res.status(400).json({ success: false, message: 'Query parameters a and b are required.' });
        return;
      }
      const comparison = await consultationService.compareConsultations(doctorId, patientId, a, b);
      res.status(200).json({ success: true, ...comparison });
    } catch (error: any) {
      handleError(res, error, 'Failed to compare consultations.');
    }
  }

  async confirmDiagnosis(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const diagnosis = await consultationService.confirmDiagnosis(doctorId, consultationId, req.body);
      res.status(201).json({ success: true, diagnosis });
    } catch (error: any) {
      handleError(res, error, 'Failed to confirm diagnosis.');
    }
  }

  async saveTreatmentPlan(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const treatmentPlan = await consultationService.saveTreatmentPlan(doctorId, consultationId, req.body);
      res.status(201).json({ success: true, treatmentPlan });
    } catch (error: any) {
      handleError(res, error, 'Failed to save treatment plan.');
    }
  }

  async addInvestigation(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const investigation = await consultationService.addInvestigation(doctorId, consultationId, req.body);
      res.status(201).json({ success: true, investigation });
    } catch (error: any) {
      handleError(res, error, 'Failed to add investigation.');
    }
  }

  async scheduleAppointment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      const userId = req.user?.id;
      if (!doctorId || !userId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const appointment = await consultationService.scheduleAppointment(doctorId, userId, req.body);
      res.status(201).json({ success: true, appointment, followUp: appointment });
    } catch (error: any) {
      handleError(res, error, 'Failed to schedule appointment.');
    }
  }

  async updateAppointment(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const id = req.params.id as string;
      const appointment = await consultationService.updateAppointment(doctorId, id, req.body);
      res.status(200).json({ success: true, appointment, followUp: appointment });
    } catch (error: any) {
      handleError(res, error, 'Failed to update appointment.');
    }
  }

  async scheduleFollowUp(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      const userId = req.user?.id;
      if (!doctorId || !userId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const followUp = await consultationService.scheduleFollowUp(doctorId, userId, consultationId, req.body);
      res.status(201).json({ success: true, followUp });
    } catch (error: any) {
      handleError(res, error, 'Failed to schedule follow-up.');
    }
  }

  async listFollowUps(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const status = (req.query.status as string) || 'all';
      const followUps = await consultationService.listFollowUps(doctorId, status);
      res.status(200).json({ success: true, followUps });
    } catch (error: any) {
      handleError(res, error, 'Failed to list follow-ups.');
    }
  }

  async updateFollowUpStatus(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const followUpId = req.params.followUpId as string;
      const followUp = await consultationService.updateFollowUpStatus(doctorId, followUpId, req.body.status);
      res.status(200).json({ success: true, followUp });
    } catch (error: any) {
      handleError(res, error, 'Failed to update follow-up.');
    }
  }

  async listNotifications(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }
      const notifications = await consultationService.listNotifications(userId);
      res.status(200).json({ success: true, notifications });
    } catch (error: any) {
      handleError(res, error, 'Failed to load notifications.');
    }
  }

  async markNotificationRead(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, message: 'Unauthorized.' });
        return;
      }
      const notificationId = req.params.notificationId as string;
      const notification = await consultationService.markNotificationRead(userId, notificationId);
      res.status(200).json({ success: true, notification });
    } catch (error: any) {
      handleError(res, error, 'Failed to mark notification read.');
    }
  }

  async generateReport(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const consultationId = req.params.consultationId as string;
      const report = await consultationService.generateReport(doctorId, consultationId);
      res.status(200).json({ success: true, report });
    } catch (error: any) {
      handleError(res, error, 'Failed to generate consultation report.');
    }
  }
}

export const consultationController = new ConsultationController();
