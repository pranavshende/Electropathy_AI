import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/authMiddleware.js';
import { doctorPatientService, ForbiddenPatientAccessError } from '../services/doctorPatientService.js';
import { documentStorageService } from '../services/documentStorageService.js';
import { auditService } from '../services/auditService.js';
import { prisma } from '../db/prisma.js';

function handleDoctorError(res: Response, error: any, fallbackMessage: string) {
  if (error instanceof ForbiddenPatientAccessError || error?.statusCode === 403) {
    res.status(403).json({ success: false, message: error.message });
    return;
  }
  console.error('[DOCTOR PATIENT CONTROLLER ERROR]', error);
  res.status(400).json({
    success: false,
    message: error?.message || fallbackMessage,
  });
}

export class DoctorPatientController {
  async listPatients(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }

      const search = (req.query.search as string) || '';
      const gender = (req.query.gender as string) || 'all';
      const page = parseInt((req.query.page as string) || '1', 10);
      const limit = parseInt((req.query.limit as string) || '15', 10);

      const result = await doctorPatientService.listPatients(doctorId, { search, gender, page, limit });
      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to list patients.');
    }
  }

  async registerPatient(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      const userId = req.user?.id;
      if (!doctorId || !userId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }

      const patient = await doctorPatientService.registerPatient(doctorId, req.body);

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(
        userId,
        'DOCTOR_REGISTERED_PATIENT',
        patient?.id,
        { patientCode: patient?.patientCode },
        ip,
        { actorRole: 'doctor', patientId: patient?.id, maskedSummary: `Registered ${patient?.patientCode}` }
      );

      res.status(201).json({
        success: true,
        message: 'Patient registered successfully.',
        patient,
      });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to register patient.');
    }
  }

  async getPatientProfile(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }

      const patientId = req.params.patientId as string;
      const patient = await doctorPatientService.getPatientClinicalProfile(doctorId, patientId);
      if (!patient) {
        res.status(404).json({ success: false, message: 'Patient record not found.' });
        return;
      }

      res.status(200).json({ success: true, patient });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to load patient clinical profile.');
    }
  }

  async updatePatient(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      const userId = req.user?.id;
      if (!doctorId || !userId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }

      const patientId = req.params.patientId as string;
      const patient = await doctorPatientService.updatePatientDemographics(doctorId, patientId, req.body);

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(userId, 'DOCTOR_UPDATED_PATIENT', patientId, undefined, ip, {
        actorRole: 'doctor',
        patientId,
        maskedSummary: `Updated demographics for ${patient.patientCode}`,
      });

      res.status(200).json({ success: true, patient });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to update patient demographics.');
    }
  }

  async recordVitals(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const observation = await doctorPatientService.recordClinicalObservations(doctorId, patientId, req.body);
      res.status(201).json({ success: true, observation });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to record clinical observations.');
    }
  }

  async addMedicalHistory(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const record = await doctorPatientService.addMedicalHistory(doctorId, patientId, req.body);
      res.status(201).json({ success: true, record });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to add medical history.');
    }
  }

  async addAllergy(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const record = await doctorPatientService.addAllergy(doctorId, patientId, req.body);
      res.status(201).json({ success: true, record });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to add allergy.');
    }
  }

  async addMedication(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const record = await doctorPatientService.addMedication(doctorId, patientId, req.body);
      res.status(201).json({ success: true, record });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to add medication.');
    }
  }

  async getTimeline(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const timeline = await doctorPatientService.getTimeline(doctorId, patientId);
      res.status(200).json({ success: true, timeline });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to load patient timeline.');
    }
  }

  async uploadDocument(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      const userId = req.user?.id;
      if (!doctorId || !userId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }

      const patientId = req.params.patientId as string;
      await doctorPatientService.verifyDoctorPatientAccess(doctorId, patientId);

      const file = req.file;
      if (!file) {
        res.status(400).json({ success: false, message: 'No medical document file provided.' });
        return;
      }

      const stored = await documentStorageService.saveEncryptedFile(file.buffer, file.originalname);

      const doc = await prisma.$transaction(async (tx: any) => {
        const created = await tx.medicalDocument.create({
          data: {
            patientId,
            consultationId: (req.body.consultationId as string) || null,
            uploadedByDoctorId: doctorId,
            fileName: stored.fileName,
            originalName: file.originalname,
            mimeType: file.mimetype,
            fileSize: stored.fileSize,
            fileKey: stored.fileKey,
            checksum: stored.checksum,
            encryptionIv: stored.encryptionIv,
            documentType: (req.body.documentType as string) || 'lab_report',
            notes: (req.body.notes as string) || null,
            doctorVerified: true,
          },
        });

        await tx.patientProfileHistory.create({
          data: {
            clinicalPatientId: patientId,
            eventType: 'DOCUMENT_UPLOADED',
            title: 'Medical Document Uploaded',
            description: `${created.originalName} (${created.documentType})`,
          },
        });

        return created;
      });

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(userId, 'DOCTOR_UPLOADED_DOCUMENT', doc.id, { documentType: doc.documentType }, ip, {
        actorRole: 'doctor',
        patientId,
        maskedSummary: `Uploaded ${doc.documentType} document`,
      });

      res.status(201).json({ success: true, document: doc });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to upload medical document.');
    }
  }

  async streamDocument(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }

      const docId = req.params.docId as string;
      const doc = await prisma.medicalDocument.findUnique({ where: { id: docId } });
      if (!doc) {
        res.status(404).json({ success: false, message: 'Document not found.' });
        return;
      }

      await doctorPatientService.verifyDoctorPatientAccess(doctorId, doc.patientId);

      const decrypted = await documentStorageService.readDecryptedFile(doc.fileKey, doc.encryptionIv);

      res.setHeader('Content-Type', doc.mimeType);
      res.setHeader('Content-Disposition', `inline; filename="${doc.fileName}"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(decrypted);
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to retrieve medical document.');
    }
  }
}

export const doctorPatientController = new DoctorPatientController();
