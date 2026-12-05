import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/authMiddleware.js';
import { patientService, PatientCase } from '../services/patientService.js';
import { auditService } from '../services/auditService.js';
import { normalizePhoneNumber } from '../utils/phone.js';

export class PatientController {
  async createCase(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const {
        patientName,
        age,
        gender,
        contactNumber,
        city,
        occupation,
        chiefComplaints,
        presentIllness,
        pastMedical,
        lifestyle,
        electropathyDetails,
        status
      } = req.body;

      if (!patientName || !age || !gender) {
        res.status(400).json({
          success: false,
          message: 'Patient name, age, and gender are required.'
        });
        return;
      }

      const finalContact = contactNumber || user.mobileNumber;
      const norm = normalizePhoneNumber(finalContact);
      const normalizedContact = norm.isValid ? norm.e164 : finalContact;

      const newCase = await patientService.createCase(user.id, {
        patientName,
        age: Number(age),
        gender,
        contactNumber: normalizedContact,
        city: city || '',
        occupation: occupation || '',
        chiefComplaints: chiefComplaints || [],
        presentIllness: presentIllness || { description: '' },
        pastMedical: pastMedical || { chronicConditions: [], allergies: [] },
        lifestyle: lifestyle || { diet: '', sleep: '', appetite: '', stressLevel: '' },
        electropathyDetails: electropathyDetails || {},
        status: status || 'submitted'
      });

      // Record activity
      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(
        user.id,
        'PATIENT_CASE_CREATED',
        newCase.id,
        { patientName, age, gender, city, role: user.role },
        ip
      );

      res.status(201).json({
        success: true,
        message: 'Patient case history recorded successfully.',
        case: newCase
      });
    } catch (error: any) {
      console.error('[PATIENT CONTROLLER createCase ERROR]', error);
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to save patient case history.'
      });
    }
  }

  async getCases(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      // Strict Doctor Ownership Check: only the treating Doctor who owns the case may access
      const cases = await patientService.getCasesByPractitioner(user.id);

      res.status(200).json({
        success: true,
        count: cases.length,
        cases
      });
    } catch (error: any) {
      res.status(500).json({
        success: false,
        message: error.message || 'Failed to retrieve patient cases.'
      });
    }
  }

  async getCaseById(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const id = req.params.id as string;
      const patientCase = await patientService.getCaseById(id);

      if (!patientCase) {
        res.status(404).json({ success: false, message: 'Patient case not found.' });
        return;
      }

      // Strict Ownership Check: only the treating Doctor who created the case
      const isOwnerDoctor = patientCase.practitionerId === user.id;

      if (!isOwnerDoctor) {
        res.status(403).json({
          success: false,
          message: 'Access denied. You do not have permission to view this medical case record.'
        });
        return;
      }

      res.status(200).json({
        success: true,
        case: patientCase
      });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message });
    }
  }

  async updateCase(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const user = req.user;
      if (!user) {
        res.status(401).json({ success: false, message: 'Unauthorized' });
        return;
      }

      const id = req.params.id as string;
      const existing = await patientService.getCaseById(id);
      if (!existing) {
        res.status(404).json({ success: false, message: 'Patient case not found.' });
        return;
      }

      // Strict Ownership Check: only the treating Doctor who created the case
      const isOwnerDoctor = existing.practitionerId === user.id;

      if (!isOwnerDoctor) {
        res.status(403).json({ success: false, message: 'Access denied.' });
        return;
      }

      const updated = await patientService.updateCase(id, req.body);

      // Audit log
      const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress;
      await auditService.log(
        user.id,
        'PATIENT_CASE_UPDATED',
        id,
        { patientName: updated.patientName },
        ip
      );

      res.status(200).json({
        success: true,
        message: 'Patient case updated successfully.',
        case: updated
      });
    } catch (error: any) {
      console.error('[PATIENT CONTROLLER updateCase ERROR]', error);
      res.status(500).json({ success: false, message: error.message || 'Failed to update case.' });
    }
  }
}

export const patientController = new PatientController();
