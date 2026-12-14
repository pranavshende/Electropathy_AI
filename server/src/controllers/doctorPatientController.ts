import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/authMiddleware.js';
import { doctorPatientService, ForbiddenPatientAccessError } from '../services/doctorPatientService.js';
import { documentStorageService } from '../services/documentStorageService.js';
import { validateMedicalFileSignature } from '../services/documentAnalysisService.js';
import { auditService } from '../services/auditService.js';
import { prisma } from '../db/prisma.js';
import { buildClinicalHtml, buildClinicalPdf } from '../utils/pdfGenerator.js';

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
      const archived = (req.query.archived as string) || 'active';
      const page = parseInt((req.query.page as string) || '1', 10);
      const limit = parseInt((req.query.limit as string) || '15', 10);

      const result = await doctorPatientService.listPatients(doctorId, { search, gender, archived, page, limit });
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
      await doctorPatientService.ensurePatientNotArchived(patientId);

      const file = req.file;
      if (!file) {
        res.status(400).json({ success: false, message: 'No medical document file provided.' });
        return;
      }

      validateMedicalFileSignature(file.buffer, file.mimetype, file.originalname);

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

  async archivePatient(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      const userId = req.user?.id;
      if (!doctorId || !userId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const reason = String(req.body.reason || '');
      const result = await doctorPatientService.archivePatient(doctorId, patientId, reason);

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(userId, 'DOCTOR_ARCHIVED_PATIENT', patientId, { reason }, ip, {
        actorRole: 'doctor',
        patientId,
        maskedSummary: `Archived ${result.patient.patientCode}`,
      });

      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to archive patient.');
    }
  }

  async restorePatient(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      const userId = req.user?.id;
      if (!doctorId || !userId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const result = await doctorPatientService.restorePatient(doctorId, patientId);

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(userId, 'DOCTOR_RESTORED_PATIENT', patientId, undefined, ip, {
        actorRole: 'doctor',
        patientId,
        maskedSummary: `Restored ${result.patient.patientCode}`,
      });

      res.status(200).json({ success: true, ...result });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to restore patient.');
    }
  }

  async updateLifestyle(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      if (!doctorId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const record = await doctorPatientService.updateLifestyle(doctorId, patientId, req.body);
      res.status(201).json({ success: true, record });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to save lifestyle record.');
    }
  }

  async recordConsent(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      const userId = req.user?.id;
      if (!doctorId || !userId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const record = await doctorPatientService.recordConsent(doctorId, patientId, req.body);
      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(userId, 'DOCTOR_RECORDED_CONSENT', record.id, { consentType: record.consentType, granted: record.granted }, ip, {
        actorRole: 'doctor',
        patientId,
        maskedSummary: `Recorded ${record.consentType} consent (${record.granted ? 'granted' : 'revoked'})`,
      });
      res.status(201).json({ success: true, consent: record });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to record patient consent.');
    }
  }

  async amendClinicalRecord(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      const userId = req.user?.id;
      if (!doctorId || !userId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const result = await doctorPatientService.amendClinicalRecord(doctorId, patientId, req.body);

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(
        userId,
        'DOCTOR_AMENDED_CLINICAL_RECORD',
        req.body.entityId,
        { entityType: req.body.entityType, reason: req.body.reason, version: result.amendment.version },
        ip,
        { actorRole: 'doctor', patientId, maskedSummary: `Amended ${req.body.entityType} (v${result.amendment.version})` }
      );

      res.status(201).json({ success: true, ...result });
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to amend clinical record.');
    }
  }

  async downloadPatientReport(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const doctorId = req.user?.doctorProfile?.id;
      const userId = req.user?.id;
      if (!doctorId || !userId) {
        res.status(403).json({ success: false, message: 'Verified Doctor profile required.' });
        return;
      }
      const patientId = req.params.patientId as string;
      const format = String(req.query.format || 'pdf').toLowerCase();
      const report = await doctorPatientService.generatePatientSummaryReport(doctorId, patientId);

      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(userId, 'DOCTOR_GENERATED_PATIENT_REPORT', patientId, { format }, ip, {
        actorRole: 'doctor',
        patientId,
        maskedSummary: `Generated patient clinical summary (${format})`,
      });

      if (format === 'json') {
        res.status(200).json({ success: true, report });
        return;
      }

      const reportPayload = {
        title: `Patient Clinical Summary - ${report.patient.fullName} (${report.patient.patientCode})`,
        subtitle: `Age: ${report.patient.age ?? 'N/A'} | Gender: ${report.patient.gender ?? 'N/A'} | City: ${report.patient.city ?? 'N/A'} | Consent: ${report.patient.consentStatus}`,
        clinicLine: `${report.clinic.clinicName} | Treating Physician: ${report.clinic.doctorName} (${report.clinic.registrationNo || 'Reg on file'})`,
        metaLine: `Report Ref: ${report.reportReference} | Generated: ${new Date(report.generatedAt).toLocaleString()}`,
        confidentialityNotice: report.confidentialityNotice,
        sections: [
          {
            heading: 'Known Allergies',
            lines: report.allergies.map((a: any) => `- ${a.allergen} (Severity: ${a.severity || 'moderate'}${a.reaction ? `, Reaction: ${a.reaction}` : ''})`),
          },
          {
            heading: 'Medical History',
            lines: report.medicalHistory.map((h: any) => `- ${h.condition} [${h.status}]${h.description ? ` - ${h.description}` : ''}`),
          },
          {
            heading: 'Current & Historical Medications',
            lines: report.medications.map((m: any) => `- ${m.medicationName} ${m.dosage || ''} ${m.frequency || ''} [${m.medicationStatus}]`),
          },
          {
            heading: 'Lifestyle Information',
            lines: report.lifestyle
              ? [
                  `Diet: ${report.lifestyle.diet || 'Not recorded'}`,
                  `Sleep: ${report.lifestyle.sleep || 'Not recorded'}`,
                  `Physical Activity: ${report.lifestyle.physicalActivity || 'Not recorded'}`,
                  `Stress Factors: ${report.lifestyle.stressFactors || 'Not recorded'}`,
                  `Substance Use: ${report.lifestyle.substanceUse || 'Not recorded'}`,
                ]
              : [],
          },
          {
            heading: 'Latest Clinical Vitals',
            lines: report.latestVitals
              ? [
                  `BP: ${report.latestVitals.bloodPressureSys ?? '-'}/${report.latestVitals.bloodPressureDia ?? '-'} mmHg | HR: ${report.latestVitals.heartRate ?? '-'} bpm | Temp: ${report.latestVitals.temperatureC ?? '-'} C | SpO2: ${report.latestVitals.spo2 ?? '-'}% | BMI: ${report.latestVitals.bmi ?? '-'}`,
                  report.latestVitals.additionalFindings ? `Notes: ${report.latestVitals.additionalFindings}` : '',
                ].filter(Boolean)
              : [],
          },
          {
            heading: 'Investigations & Results',
            lines: report.investigations.map(
              (inv: any) =>
                `- ${inv.testName} [${inv.urgency} | ${inv.status}]${inv.resultSummary ? `: ${inv.resultSummary}${inv.units ? ` ${inv.units}` : ''}${inv.referenceRange ? ` (Ref: ${inv.referenceRange})` : ''}` : ''}`
            ),
          },
          {
            heading: 'Consultation Summaries (Doctor Confirmed vs AI Draft)',
            lines: report.consultations.flatMap((c: any) => [
              `Visit ${new Date(c.visitDate).toLocaleDateString()} [${c.status} / ${c.outcomeStatus}] - Chief Complaint: ${c.chiefComplaint || 'N/A'}`,
              ...c.confirmedDiagnoses.map((dx: any) => `  [DOCTOR CONFIRMED DX] ${dx.diagnosisName}${dx.clinicalJustification ? ` (${dx.clinicalJustification})` : ''}`),
              ...c.doctorApprovedTreatmentPlans.flatMap((tp: any) =>
                tp.items.map((it: any) => `  [DOCTOR APPROVED RX] ${it.itemName} (${it.remedyCode || it.category}) ${it.dilution || ''} ${it.dosage || ''}`.trim())
              ),
              ...c.aiDraftPlans.map((tp: any) => `  [AI DRAFT - REQUIRES CLINICIAN APPROVAL] ${tp.items?.length || 0} draft items`),
            ]),
          },
        ],
      };

      if (format === 'html') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.send(buildClinicalHtml(reportPayload));
        return;
      }

      const pdfBuffer = buildClinicalPdf(reportPayload);

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="patient-summary-${report.patient.patientCode}.pdf"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(pdfBuffer);
    } catch (error: any) {
      handleDoctorError(res, error, 'Failed to generate patient clinical report.');
    }
  }
}

export const doctorPatientController = new DoctorPatientController();
