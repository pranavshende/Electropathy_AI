import { prisma } from '../db/prisma.js';
import { normalizePhoneNumber } from '../utils/phone.js';

export class ForbiddenPatientAccessError extends Error {
  statusCode = 403;
  constructor(message = 'Forbidden: You do not have authorized access to this patient record.') {
    super(message);
  }
}

function computeBmi(heightCm?: number | null, weightKg?: number | null): number | null {
  if (!heightCm || !weightKg || heightCm <= 0 || weightKg <= 0) return null;
  const heightM = heightCm / 100;
  return Math.round((weightKg / (heightM * heightM)) * 10) / 10;
}

export class DoctorPatientService {
  /**
   * Strictly enforces DoctorPatientAccess on every patient-scoped read/write.
   */
  async verifyDoctorPatientAccess(doctorId: string, patientId: string) {
    const access = await prisma.doctorPatientAccess.findFirst({
      where: {
        doctorId,
        patientId,
        revokedAt: null,
      },
    });
    if (!access) {
      throw new ForbiddenPatientAccessError();
    }
    return access;
  }

  private sequenceInitialized = false;

  private async ensurePatientCodeSequence(): Promise<void> {
    if (this.sequenceInitialized) return;
    await prisma.$executeRawUnsafe(`CREATE SEQUENCE IF NOT EXISTS patient_code_seq START WITH 1000 INCREMENT BY 1`);
    // Advance sequence past any manually seeded PAT-YYYY-XXXX numbers if needed
    await prisma.$executeRawUnsafe(`
      DO $$
      DECLARE
        max_suffix INTEGER;
      BEGIN
        SELECT COALESCE(MAX(NULLIF(regexp_replace("patientCode", '^PAT-[0-9]+-', ''), '')::INTEGER), 0)
        INTO max_suffix
        FROM patients
        WHERE "patientCode" ~ '^PAT-[0-9]+-[0-9]+$';

        IF max_suffix >= currval('patient_code_seq') THEN
          PERFORM setval('patient_code_seq', max_suffix + 1, false);
        END IF;
      EXCEPTION WHEN object_not_in_prerequisite_state THEN
        IF max_suffix > 0 THEN
          PERFORM setval('patient_code_seq', max_suffix + 1, false);
        END IF;
      END $$;
    `);
    this.sequenceInitialized = true;
  }

  async generateNextPatientCode(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `PAT-${year}-`;
    try {
      await this.ensurePatientCodeSequence();
      const rows = await prisma.$queryRawUnsafe<Array<{ seq: string }>>(
        `SELECT nextval('patient_code_seq')::text AS seq`
      );
      const nextSeq = parseInt(rows[0]?.seq || '1', 10);
      return `${prefix}${String(nextSeq).padStart(4, '0')}`;
    } catch {
      // Fallback for restricted DB roles
      const latest = await prisma.patient.findFirst({
        where: { patientCode: { startsWith: prefix } },
        orderBy: { patientCode: 'desc' },
        select: { patientCode: true },
      });
      let nextSeq = 1;
      if (latest?.patientCode) {
        const parsed = parseInt(latest.patientCode.split('-')[2] || '0', 10);
        if (!Number.isNaN(parsed)) nextSeq = parsed + 1;
      }
      return `${prefix}${String(nextSeq).padStart(4, '0')}`;
    }
  }

  async ensurePatientNotArchived(patientId: string) {
    const pat = await prisma.patient.findUnique({
      where: { id: patientId },
      select: { id: true, isArchived: true, patientCode: true },
    });
    if (!pat) throw new Error('Patient record not found.');
    if (pat.isArchived) {
      const err: any = new Error(`Patient record ${pat.patientCode} is archived. Restore the record before adding new clinical activity.`);
      err.statusCode = 409;
      throw err;
    }
    return pat;
  }

  async listPatients(
    doctorId: string,
    params: { search?: string; gender?: string; archived?: string; page?: number; limit?: number }
  ) {
    const page = Math.max(1, params.page || 1);
    const limit = Math.min(50, Math.max(1, params.limit || 15));
    const skip = (page - 1) * limit;

    const where: any = {
      doctorAccess: {
        some: {
          doctorId,
          revokedAt: null,
        },
      },
    };

    if (params.archived === 'archived') {
      where.isArchived = true;
    } else if (params.archived !== 'all') {
      where.isArchived = false;
    }

    if (params.gender && params.gender !== 'all') {
      where.gender = params.gender;
    }

    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { patientCode: { contains: q, mode: 'insensitive' } },
        { phone: { contains: q } },
        { city: { contains: q, mode: 'insensitive' } },
        {
          symptoms: {
            some: { symptom: { contains: q, mode: 'insensitive' } },
          },
        },
      ];
    }

    const [total, patients] = await Promise.all([
      prisma.patient.count({ where }),
      prisma.patient.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          clinicalObservations: {
            orderBy: { recordedAt: 'desc' },
            take: 1,
          },
          allergies: {
            where: { supersededById: null },
            select: { id: true, allergen: true, severity: true },
          },
          consultations: {
            where: { doctorId },
            orderBy: { visitDate: 'desc' },
            take: 1,
            select: { id: true, visitDate: true, status: true },
          },
          followUps: {
            where: { doctorId, status: 'scheduled' },
            orderBy: { scheduledDate: 'asc' },
            take: 1,
            select: { id: true, scheduledDate: true, scheduledTime: true, purpose: true },
          },
          _count: {
            select: {
              medicalDocuments: true,
              legacyCases: true,
              symptoms: true,
            },
          },
        },
      }),
    ]);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      patients,
    };
  }

  /**
   * Doctor-managed patient registration with optional history, vitals, and consent.
   */
  async registerPatient(
    doctorId: string,
    payload: {
      fullName: string;
      dateOfBirth?: string;
      age?: number;
      gender?: string;
      phone?: string;
      email?: string;
      address?: string;
      city?: string;
      occupation?: string;
      consentGranted?: boolean;
      clinicalConsentGranted?: boolean;
      aiConsentGranted?: boolean;
      consentVersion?: string;
      consentNotes?: string;
      chiefComplaint?: string;
      medicalHistory?: { condition: string; status?: string; description?: string }[];
      allergies?: { allergen: string; reaction?: string; severity?: string }[];
      medications?: { medicationName: string; dosage?: string; frequency?: string; condition?: string }[];
      lifestyle?: { diet?: string; sleep?: string; physicalActivity?: string; substanceUse?: string; stressFactors?: string };
      vitals?: {
        bloodPressureSys?: number;
        bloodPressureDia?: number;
        heartRate?: number;
        temperatureC?: number;
        spo2?: number;
        heightCm?: number;
        weightKg?: number;
        labFindings?: any;
        additionalFindings?: string;
      };
    }
  ) {
    if (!payload.fullName || !payload.fullName.trim()) {
      throw new Error('Patient fullName is required.');
    }

    let derivedAge: number | null = payload.age !== undefined && payload.age !== null ? Number(payload.age) : null;
    if (payload.dateOfBirth) {
      const dob = new Date(payload.dateOfBirth);
      if (Number.isNaN(dob.getTime()) || dob > new Date()) {
        throw new Error('Date of birth must be a valid past date.');
      }
      const now = new Date();
      let calcAge = now.getFullYear() - dob.getFullYear();
      const m = now.getMonth() - dob.getMonth();
      if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) calcAge--;
      if (derivedAge !== null && Math.abs(derivedAge - calcAge) > 2) {
        throw new Error(`Age (${derivedAge}) does not match the provided date of birth (approx. ${calcAge} years).`);
      }
      if (derivedAge === null) derivedAge = calcAge;
    }
    if (derivedAge !== null && (derivedAge < 0 || derivedAge > 130)) {
      throw new Error('Age must be between 0 and 130 years.');
    }

    let normalizedPhone: string | null = null;
    if (payload.phone && payload.phone.trim()) {
      const norm = normalizePhoneNumber(payload.phone.trim());
      normalizedPhone = norm.isValid ? norm.e164 : payload.phone.trim();
    }

    const clinicalConsent =
      payload.clinicalConsentGranted !== undefined
        ? Boolean(payload.clinicalConsentGranted)
        : payload.consentGranted !== false;
    const aiConsent =
      payload.aiConsentGranted !== undefined
        ? Boolean(payload.aiConsentGranted)
        : clinicalConsent;
    const consentVersion = payload.consentVersion || 'v2.0';

    let created: any;
    const MAX_CODE_RETRIES = 5;
    for (let attempt = 1; attempt <= MAX_CODE_RETRIES; attempt++) {
      const patientCode = await this.generateNextPatientCode();
      try {
        created = await prisma.$transaction(async (tx: any) => {
          const patient = await tx.patient.create({
            data: {
              patientCode,
          fullName: payload.fullName.trim(),
          dateOfBirth: payload.dateOfBirth ? new Date(payload.dateOfBirth) : null,
          age: derivedAge,
          gender: payload.gender || null,
          phone: normalizedPhone,
          email: payload.email?.trim() || null,
          address: payload.address?.trim() || null,
          city: payload.city?.trim() || null,
          occupation: payload.occupation?.trim() || null,
          consentStatus: clinicalConsent ? 'consented' : 'pending',
          registeredByDoctorId: doctorId,
        },
      });

      await tx.doctorPatientAccess.create({
        data: {
          doctorId,
          patientId: patient.id,
          accessLevel: 'owner',
        },
      });

      await tx.consentRecord.create({
        data: {
          patientId: patient.id,
          consentType: 'clinical_treatment',
          granted: clinicalConsent,
          consentVersion,
          recordedByDoctorId: doctorId,
          notes: payload.consentNotes || 'Clinical treatment and medical record storage consent',
        },
      });

      await tx.consentRecord.create({
        data: {
          patientId: patient.id,
          consentType: 'ai_assisted_analysis',
          granted: aiConsent,
          consentVersion,
          recordedByDoctorId: doctorId,
          notes: 'Permission for de-identified clinical data processing via external AI assistant',
        },
      });

      if (payload.chiefComplaint?.trim()) {
        await tx.patientSymptom.create({
          data: {
            clinicalPatientId: patient.id,
            symptom: payload.chiefComplaint.trim(),
            currentStatus: 'active',
            sourceType: 'doctor_entered',
            confirmationStatus: 'confirmed',
            confirmedByDoctorId: doctorId,
            verificationStatus: 'practitioner_verified',
            extractionConfidence: 1.0,
          },
        });
      }

      if (Array.isArray(payload.medicalHistory)) {
        for (const h of payload.medicalHistory) {
          if (!h.condition?.trim()) continue;
          await tx.patientMedicalHistory.create({
            data: {
              clinicalPatientId: patient.id,
              condition: h.condition.trim(),
              status: h.status || 'current',
              description: h.description?.trim() || null,
              sourceType: 'doctor_entered',
              confirmationStatus: 'confirmed',
              confirmedByDoctorId: doctorId,
              verificationStatus: 'practitioner_verified',
              extractionConfidence: 1.0,
            },
          });
        }
      }

      if (Array.isArray(payload.allergies)) {
        for (const a of payload.allergies) {
          if (!a.allergen?.trim()) continue;
          await tx.patientAllergy.create({
            data: {
              clinicalPatientId: patient.id,
              allergen: a.allergen.trim(),
              reaction: a.reaction?.trim() || null,
              severity: a.severity || 'moderate',
              sourceType: 'doctor_entered',
              confirmationStatus: 'confirmed',
              confirmedByDoctorId: doctorId,
              verificationStatus: 'practitioner_verified',
            },
          });
        }
      }

      if (Array.isArray(payload.medications)) {
        for (const m of payload.medications) {
          if (!m.medicationName?.trim()) continue;
          await tx.patientMedication.create({
            data: {
              clinicalPatientId: patient.id,
              medicationName: m.medicationName.trim(),
              dosage: m.dosage?.trim() || null,
              frequency: m.frequency?.trim() || null,
              condition: m.condition?.trim() || null,
              medicationStatus: 'current',
              sourceType: 'doctor_entered',
              confirmationStatus: 'confirmed',
              confirmedByDoctorId: doctorId,
              verificationStatus: 'practitioner_verified',
            },
          });
        }
      }

      if (payload.lifestyle && Object.values(payload.lifestyle).some(Boolean)) {
        await tx.patientLifestyle.create({
          data: {
            clinicalPatientId: patient.id,
            diet: payload.lifestyle.diet || null,
            sleep: payload.lifestyle.sleep || null,
            physicalActivity: payload.lifestyle.physicalActivity || null,
            substanceUse: payload.lifestyle.substanceUse || null,
            stressFactors: payload.lifestyle.stressFactors || null,
          },
        });
      }

      const v = payload.vitals;
      if (
        v &&
        (v.bloodPressureSys ||
          v.bloodPressureDia ||
          v.heartRate ||
          v.temperatureC ||
          v.spo2 ||
          v.heightCm ||
          v.weightKg ||
          v.additionalFindings)
      ) {
        const bmi = computeBmi(v.heightCm, v.weightKg);
        await tx.clinicalObservation.create({
          data: {
            patientId: patient.id,
            recordedByDoctorId: doctorId,
            bloodPressureSys: v.bloodPressureSys ? Number(v.bloodPressureSys) : null,
            bloodPressureDia: v.bloodPressureDia ? Number(v.bloodPressureDia) : null,
            heartRate: v.heartRate ? Number(v.heartRate) : null,
            temperatureC: v.temperatureC ? Number(v.temperatureC) : null,
            spo2: v.spo2 ? Number(v.spo2) : null,
            heightCm: v.heightCm ? Number(v.heightCm) : null,
            weightKg: v.weightKg ? Number(v.weightKg) : null,
            bmi,
            labFindings: v.labFindings || null,
            additionalFindings: v.additionalFindings?.trim() || null,
          },
        });
      }

      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: patient.id,
          eventType: 'PROFILE_CREATED',
          title: 'Patient Registered by Doctor',
          description: `Registered ${patient.fullName} (${patient.patientCode})`,
        },
      });

      return patient;
        }, { maxWait: 10000, timeout: 30000 });
        break;
      } catch (err: any) {
        const isCodeCollision =
          err?.code === 'P2002' &&
          (Array.isArray(err?.meta?.target)
            ? err.meta.target.includes('patientCode')
            : String(err?.message || '').includes('patientCode'));
        if (isCodeCollision && attempt < MAX_CODE_RETRIES) {
          this.sequenceInitialized = false;
          continue;
        }
        throw err;
      }
    }

    return this.getPatientClinicalProfile(doctorId, created.id);
  }

  async getPatientClinicalProfile(doctorId: string, patientId: string) {
    await this.verifyDoctorPatientAccess(doctorId, patientId);

    const [patient, clinicalAmendments] = await Promise.all([
      prisma.patient.findUnique({
        where: { id: patientId },
        include: {
          consentRecords: { orderBy: { recordedAt: 'desc' } },
          clinicalObservations: { orderBy: { recordedAt: 'desc' } },
          medicalDocuments: { orderBy: { uploadedAt: 'desc' } },
          symptoms: { where: { supersededById: null }, orderBy: { recordedAt: 'desc' } },
          medicalHistory: { where: { supersededById: null }, orderBy: { recordedAt: 'desc' } },
          medications: { where: { supersededById: null }, orderBy: { recordedAt: 'desc' } },
          allergies: { where: { supersededById: null }, orderBy: { recordedAt: 'desc' } },
          lifestyles: { orderBy: { recordedAt: 'desc' }, take: 3 },
          investigations: { where: { supersededById: null }, orderBy: { orderedAt: 'desc' } },
          timelineEvents: { orderBy: { createdAt: 'desc' } },
          legacyCases: { orderBy: { createdAt: 'desc' } },
          legacyConversations: {
            where: { isDeleted: false },
            orderBy: { updatedAt: 'desc' },
            include: {
              messages: { orderBy: { createdAt: 'asc' }, take: 50 },
            },
          },
        },
      }),
      prisma.clinicalAmendment.findMany({
        where: { patientId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    if (!patient) return null;
    return { ...patient, clinicalAmendments };
  }

  async updatePatientDemographics(
    doctorId: string,
    patientId: string,
    updates: {
      fullName?: string;
      age?: number;
      gender?: string;
      phone?: string;
      email?: string;
      address?: string;
      city?: string;
      occupation?: string;
      consentStatus?: string;
    }
  ) {
    await this.verifyDoctorPatientAccess(doctorId, patientId);
    await this.ensurePatientNotArchived(patientId);

    const existing = await prisma.patient.findUnique({ where: { id: patientId } });
    if (!existing) throw new Error('Patient not found');

    const data: any = {};
    if (updates.fullName !== undefined && updates.fullName.trim()) data.fullName = updates.fullName.trim();
    if (updates.age !== undefined) data.age = updates.age === null ? null : Number(updates.age);
    if (updates.gender !== undefined) data.gender = updates.gender;
    if (updates.phone !== undefined) {
      const norm = normalizePhoneNumber(updates.phone || '');
      data.phone = norm.isValid ? norm.e164 : updates.phone || null;
    }
    if (updates.email !== undefined) data.email = updates.email || null;
    if (updates.address !== undefined) data.address = updates.address || null;
    if (updates.city !== undefined) data.city = updates.city || null;
    if (updates.occupation !== undefined) data.occupation = updates.occupation || null;
    if (updates.consentStatus !== undefined) data.consentStatus = updates.consentStatus;

    const updated = await prisma.$transaction(async (tx: any) => {
      const row = await tx.patient.update({
        where: { id: patientId },
        data,
      });

      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: patientId,
          eventType: 'MANUAL_CORRECTION',
          title: 'Demographics Updated',
          description: 'Doctor updated patient demographics/contact details.',
          previousValue: {
            fullName: existing.fullName,
            age: existing.age,
            phone: existing.phone,
            city: existing.city,
          },
          updatedValue: data,
        },
      });

      return row;
    });

    return updated;
  }

  async recordClinicalObservations(
    doctorId: string,
    patientId: string,
    vitals: {
      consultationId?: string;
      bloodPressureSys?: number;
      bloodPressureDia?: number;
      heartRate?: number;
      temperatureC?: number;
      spo2?: number;
      heightCm?: number;
      weightKg?: number;
      labFindings?: any;
      additionalFindings?: string;
    }
  ) {
    await this.verifyDoctorPatientAccess(doctorId, patientId);
    await this.ensurePatientNotArchived(patientId);

    const heightCm = vitals.heightCm ? Number(vitals.heightCm) : null;
    const weightKg = vitals.weightKg ? Number(vitals.weightKg) : null;
    const bmi = computeBmi(heightCm, weightKg);

    return prisma.$transaction(async (tx: any) => {
      const obs = await tx.clinicalObservation.create({
        data: {
          patientId,
          consultationId: vitals.consultationId || null,
          recordedByDoctorId: doctorId,
          bloodPressureSys: vitals.bloodPressureSys ? Number(vitals.bloodPressureSys) : null,
          bloodPressureDia: vitals.bloodPressureDia ? Number(vitals.bloodPressureDia) : null,
          heartRate: vitals.heartRate ? Number(vitals.heartRate) : null,
          temperatureC: vitals.temperatureC ? Number(vitals.temperatureC) : null,
          spo2: vitals.spo2 ? Number(vitals.spo2) : null,
          heightCm,
          weightKg,
          bmi,
          labFindings: vitals.labFindings || null,
          additionalFindings: vitals.additionalFindings?.trim() || null,
        },
      });

      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: patientId,
          eventType: 'VITALS_RECORDED',
          title: 'Clinical Vitals Recorded',
          description: [
            obs.bloodPressureSys && obs.bloodPressureDia ? `BP ${obs.bloodPressureSys}/${obs.bloodPressureDia}` : null,
            obs.heartRate ? `HR ${obs.heartRate} bpm` : null,
            obs.temperatureC ? `Temp ${obs.temperatureC}°C` : null,
            obs.spo2 ? `SpO2 ${obs.spo2}%` : null,
            obs.bmi ? `BMI ${obs.bmi}` : null,
          ]
            .filter(Boolean)
            .join(' • ') || 'Clinical measurements logged',
          updatedValue: obs,
        },
      });

      return obs;
    });
  }

  async addMedicalHistory(
    doctorId: string,
    patientId: string,
    entry: { condition: string; status?: string; description?: string; onsetDate?: string }
  ) {
    await this.verifyDoctorPatientAccess(doctorId, patientId);
    await this.ensurePatientNotArchived(patientId);
    if (!entry.condition?.trim()) throw new Error('Condition name is required.');

    return prisma.$transaction(async (tx: any) => {
      const record = await tx.patientMedicalHistory.create({
        data: {
          clinicalPatientId: patientId,
          condition: entry.condition.trim(),
          status: entry.status || 'current',
          description: entry.description?.trim() || null,
          onsetDate: entry.onsetDate?.trim() || null,
          sourceType: 'doctor_entered',
          confirmationStatus: 'confirmed',
          confirmedByDoctorId: doctorId,
          verificationStatus: 'practitioner_verified',
          extractionConfidence: 1.0,
        },
      });

      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: patientId,
          eventType: 'HISTORY_DISCLOSED',
          title: 'Medical History Added',
          description: `${record.condition} (${record.status})`,
        },
      });

      return record;
    });
  }

  async addAllergy(
    doctorId: string,
    patientId: string,
    entry: { allergen: string; reaction?: string; severity?: string }
  ) {
    await this.verifyDoctorPatientAccess(doctorId, patientId);
    await this.ensurePatientNotArchived(patientId);
    if (!entry.allergen?.trim()) throw new Error('Allergen is required.');

    return prisma.$transaction(async (tx: any) => {
      const record = await tx.patientAllergy.create({
        data: {
          clinicalPatientId: patientId,
          allergen: entry.allergen.trim(),
          reaction: entry.reaction?.trim() || null,
          severity: entry.severity || 'moderate',
          sourceType: 'doctor_entered',
          confirmationStatus: 'confirmed',
          confirmedByDoctorId: doctorId,
          verificationStatus: 'practitioner_verified',
        },
      });

      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: patientId,
          eventType: 'ALLERGY_ADDED',
          title: 'Allergy Recorded',
          description: `${record.allergen} (${record.severity || 'moderate'})`,
        },
      });

      return record;
    });
  }

  async addMedication(
    doctorId: string,
    patientId: string,
    entry: {
      medicationName: string;
      condition?: string;
      dosage?: string;
      frequency?: string;
      duration?: string;
      medicationStatus?: string;
    }
  ) {
    await this.verifyDoctorPatientAccess(doctorId, patientId);
    await this.ensurePatientNotArchived(patientId);
    if (!entry.medicationName?.trim()) throw new Error('Medication name is required.');

    return prisma.$transaction(async (tx: any) => {
      const record = await tx.patientMedication.create({
        data: {
          clinicalPatientId: patientId,
          medicationName: entry.medicationName.trim(),
          condition: entry.condition?.trim() || null,
          dosage: entry.dosage?.trim() || null,
          frequency: entry.frequency?.trim() || null,
          duration: entry.duration?.trim() || null,
          medicationStatus: entry.medicationStatus || 'current',
          sourceType: 'doctor_entered',
          confirmationStatus: 'confirmed',
          confirmedByDoctorId: doctorId,
          verificationStatus: 'practitioner_verified',
        },
      });

      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: patientId,
          eventType: 'MEDICATION_STARTED',
          title: 'Medication Recorded',
          description: `${record.medicationName} ${record.dosage || ''} (${record.medicationStatus})`.trim(),
        },
      });

      return record;
    });
  }

  async getTimeline(doctorId: string, patientId: string) {
    await this.verifyDoctorPatientAccess(doctorId, patientId);
    return prisma.patientProfileHistory.findMany({
      where: { clinicalPatientId: patientId },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Non-destructive Patient Archive & Restore (FEAT-030)
   */
  async archivePatient(doctorId: string, patientId: string, reason: string) {
    await this.verifyDoctorPatientAccess(doctorId, patientId);
    if (!reason || reason.trim().length < 3) {
      throw new Error('Archive reason (at least 3 characters) is required.');
    }
    const existing = await prisma.patient.findUnique({ where: { id: patientId } });
    if (!existing) throw new Error('Patient record not found.');
    if (existing.isArchived) {
      return { patient: existing, alreadyArchived: true };
    }

    const updated = await prisma.$transaction(async (tx: any) => {
      const pat = await tx.patient.update({
        where: { id: patientId },
        data: {
          isArchived: true,
          archivedAt: new Date(),
          archivedByDoctorId: doctorId,
          archiveReason: reason.trim(),
        },
      });
      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: patientId,
          eventType: 'PROFILE_ARCHIVED',
          title: 'Patient Record Archived',
          description: `Archived by doctor. Reason: ${reason.trim()}`,
        },
      });
      return pat;
    });
    return { patient: updated, alreadyArchived: false };
  }

  async restorePatient(doctorId: string, patientId: string) {
    await this.verifyDoctorPatientAccess(doctorId, patientId);
    const existing = await prisma.patient.findUnique({ where: { id: patientId } });
    if (!existing) throw new Error('Patient record not found.');
    if (!existing.isArchived) {
      return { patient: existing, alreadyRestored: true };
    }

    const updated = await prisma.$transaction(async (tx: any) => {
      const pat = await tx.patient.update({
        where: { id: patientId },
        data: {
          isArchived: false,
          archivedAt: null,
          archivedByDoctorId: null,
          archiveReason: null,
        },
      });
      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: patientId,
          eventType: 'PROFILE_RESTORED',
          title: 'Patient Record Restored',
          description: 'Patient record restored to active clinic directory.',
        },
      });
      return pat;
    });
    return { patient: updated, alreadyRestored: false };
  }

  async updateLifestyle(
    doctorId: string,
    patientId: string,
    lifestyle: { diet?: string; sleep?: string; physicalActivity?: string; substanceUse?: string; stressFactors?: string }
  ) {
    await this.verifyDoctorPatientAccess(doctorId, patientId);
    await this.ensurePatientNotArchived(patientId);

    return prisma.$transaction(async (tx: any) => {
      const rec = await tx.patientLifestyle.create({
        data: {
          clinicalPatientId: patientId,
          diet: lifestyle.diet?.trim() || null,
          sleep: lifestyle.sleep?.trim() || null,
          physicalActivity: lifestyle.physicalActivity?.trim() || null,
          substanceUse: lifestyle.substanceUse?.trim() || null,
          stressFactors: lifestyle.stressFactors?.trim() || null,
        },
      });
      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: patientId,
          eventType: 'LIFESTYLE_UPDATED',
          title: 'Lifestyle Information Updated',
          description: [
            rec.diet ? `Diet: ${rec.diet}` : null,
            rec.sleep ? `Sleep: ${rec.sleep}` : null,
            rec.physicalActivity ? `Activity: ${rec.physicalActivity}` : null,
          ]
            .filter(Boolean)
            .join(' • ') || 'Lifestyle details recorded',
        },
      });
      return rec;
    });
  }

  /**
   * Audited Clinical Record Amendments (FEAT-037):
   * Never silently overwrites finalized records; preserves original & version history.
   */
  async amendClinicalRecord(
    doctorId: string,
    patientId: string,
    payload: {
      entityType:
        | 'demographics'
        | 'symptom'
        | 'medical_history'
        | 'allergy'
        | 'medication'
        | 'vital_observation'
        | 'investigation'
        | 'confirmed_diagnosis'
        | 'treatment_plan'
        | 'clinical_note';
      entityId: string;
      newData: Record<string, any>;
      reason: string;
    }
  ) {
    await this.verifyDoctorPatientAccess(doctorId, patientId);
    await this.ensurePatientNotArchived(patientId);
    if (!payload.reason || payload.reason.trim().length < 3) {
      throw new Error('A clear clinical reason (minimum 3 characters) is required for record amendments.');
    }

    const prevCount = await prisma.clinicalAmendment.count({
      where: { entityType: payload.entityType, entityId: payload.entityId },
    });
    const nextVersion = prevCount + 1;

    return prisma.$transaction(async (tx: any) => {
      let previousData: any = null;
      let supersededRecordId: string | null = payload.entityId;
      let consultationId: string | null = null;
      let amendedRecord: any = null;

      switch (payload.entityType) {
        case 'demographics': {
          const orig = await tx.patient.findUnique({ where: { id: patientId } });
          if (!orig) throw new Error('Patient not found.');
          previousData = {
            fullName: orig.fullName,
            age: orig.age,
            gender: orig.gender,
            phone: orig.phone,
            email: orig.email,
            city: orig.city,
            address: orig.address,
            occupation: orig.occupation,
          };
          const updateData: any = {};
          for (const k of ['fullName', 'age', 'gender', 'phone', 'email', 'city', 'address', 'occupation']) {
            if (payload.newData[k] !== undefined) {
              updateData[k] = k === 'age' && payload.newData[k] !== null ? Number(payload.newData[k]) : payload.newData[k];
            }
          }
          amendedRecord = await tx.patient.update({ where: { id: patientId }, data: updateData });
          break;
        }
        case 'medical_history': {
          const orig = await tx.patientMedicalHistory.findFirst({ where: { id: payload.entityId, clinicalPatientId: patientId } });
          if (!orig) throw new Error('Medical history record not found.');
          previousData = orig;
          consultationId = orig.consultationId;
          amendedRecord = await tx.patientMedicalHistory.create({
            data: {
              clinicalPatientId: patientId,
              consultationId: orig.consultationId,
              condition: String(payload.newData.condition ?? orig.condition).trim(),
              status: payload.newData.status ?? orig.status,
              description: payload.newData.description !== undefined ? payload.newData.description : orig.description,
              onsetDate: payload.newData.onsetDate !== undefined ? payload.newData.onsetDate : orig.onsetDate,
              sourceType: 'doctor_entered',
              confirmationStatus: 'confirmed',
              confirmedByDoctorId: doctorId,
              verificationStatus: 'corrected',
              extractionConfidence: 1.0,
            },
          });
          await tx.patientMedicalHistory.update({ where: { id: orig.id }, data: { supersededById: amendedRecord.id } });
          break;
        }
        case 'allergy': {
          const orig = await tx.patientAllergy.findFirst({ where: { id: payload.entityId, clinicalPatientId: patientId } });
          if (!orig) throw new Error('Allergy record not found.');
          previousData = orig;
          consultationId = orig.consultationId;
          amendedRecord = await tx.patientAllergy.create({
            data: {
              clinicalPatientId: patientId,
              consultationId: orig.consultationId,
              allergen: String(payload.newData.allergen ?? orig.allergen).trim(),
              severity: payload.newData.severity ?? orig.severity,
              reaction: payload.newData.reaction !== undefined ? payload.newData.reaction : orig.reaction,
              sourceType: 'doctor_entered',
              confirmationStatus: 'confirmed',
              confirmedByDoctorId: doctorId,
              verificationStatus: 'corrected',
            },
          });
          await tx.patientAllergy.update({ where: { id: orig.id }, data: { supersededById: amendedRecord.id } });
          break;
        }
        case 'medication': {
          const orig = await tx.patientMedication.findFirst({ where: { id: payload.entityId, clinicalPatientId: patientId } });
          if (!orig) throw new Error('Medication record not found.');
          previousData = orig;
          consultationId = orig.consultationId;
          amendedRecord = await tx.patientMedication.create({
            data: {
              clinicalPatientId: patientId,
              consultationId: orig.consultationId,
              medicationName: String(payload.newData.medicationName ?? orig.medicationName).trim(),
              dosage: payload.newData.dosage !== undefined ? payload.newData.dosage : orig.dosage,
              frequency: payload.newData.frequency !== undefined ? payload.newData.frequency : orig.frequency,
              duration: payload.newData.duration !== undefined ? payload.newData.duration : orig.duration,
              medicationStatus: payload.newData.medicationStatus ?? orig.medicationStatus,
              condition: payload.newData.condition !== undefined ? payload.newData.condition : orig.condition,
              sourceType: 'doctor_entered',
              confirmationStatus: 'confirmed',
              confirmedByDoctorId: doctorId,
              verificationStatus: 'corrected',
            },
          });
          await tx.patientMedication.update({ where: { id: orig.id }, data: { supersededById: amendedRecord.id } });
          break;
        }
        case 'symptom': {
          const orig = await tx.patientSymptom.findFirst({ where: { id: payload.entityId, clinicalPatientId: patientId } });
          if (!orig) throw new Error('Symptom record not found.');
          previousData = orig;
          consultationId = orig.consultationId;
          amendedRecord = await tx.patientSymptom.create({
            data: {
              clinicalPatientId: patientId,
              consultationId: orig.consultationId,
              symptom: String(payload.newData.symptom ?? orig.symptom).trim(),
              severity: payload.newData.severity ?? orig.severity,
              duration: payload.newData.duration ?? orig.duration,
              currentStatus: payload.newData.currentStatus ?? orig.currentStatus,
              description: payload.newData.description ?? orig.description,
              sourceType: 'doctor_entered',
              confirmationStatus: 'confirmed',
              confirmedByDoctorId: doctorId,
              verificationStatus: 'corrected',
            },
          });
          await tx.patientSymptom.update({ where: { id: orig.id }, data: { supersededById: amendedRecord.id } });
          break;
        }
        case 'vital_observation': {
          const orig = await tx.clinicalObservation.findFirst({ where: { id: payload.entityId, patientId } });
          if (!orig) throw new Error('Vital observation not found.');
          previousData = orig;
          consultationId = orig.consultationId;
          const h = payload.newData.heightCm !== undefined ? Number(payload.newData.heightCm) : orig.heightCm;
          const w = payload.newData.weightKg !== undefined ? Number(payload.newData.weightKg) : orig.weightKg;
          amendedRecord = await tx.clinicalObservation.update({
            where: { id: orig.id },
            data: {
              bloodPressureSys: payload.newData.bloodPressureSys !== undefined ? Number(payload.newData.bloodPressureSys) : orig.bloodPressureSys,
              bloodPressureDia: payload.newData.bloodPressureDia !== undefined ? Number(payload.newData.bloodPressureDia) : orig.bloodPressureDia,
              heartRate: payload.newData.heartRate !== undefined ? Number(payload.newData.heartRate) : orig.heartRate,
              temperatureC: payload.newData.temperatureC !== undefined ? Number(payload.newData.temperatureC) : orig.temperatureC,
              spo2: payload.newData.spo2 !== undefined ? Number(payload.newData.spo2) : orig.spo2,
              heightCm: h,
              weightKg: w,
              bmi: computeBmi(h, w),
              additionalFindings: payload.newData.additionalFindings !== undefined ? payload.newData.additionalFindings : orig.additionalFindings,
            },
          });
          break;
        }
        case 'investigation': {
          const orig = await tx.investigation.findFirst({ where: { id: payload.entityId, patientId, doctorId } });
          if (!orig) throw new Error('Investigation record not found.');
          previousData = orig;
          consultationId = orig.consultationId;
          amendedRecord = await tx.investigation.create({
            data: {
              consultationId: orig.consultationId,
              patientId,
              doctorId,
              testName: String(payload.newData.testName ?? orig.testName).trim(),
              rationale: payload.newData.rationale !== undefined ? payload.newData.rationale : orig.rationale,
              urgency: payload.newData.urgency ?? orig.urgency,
              status: payload.newData.status ?? orig.status,
              resultSummary: payload.newData.resultSummary !== undefined ? payload.newData.resultSummary : orig.resultSummary,
              units: payload.newData.units !== undefined ? payload.newData.units : orig.units,
              referenceRange: payload.newData.referenceRange !== undefined ? payload.newData.referenceRange : orig.referenceRange,
              attachmentDocumentId: payload.newData.attachmentDocumentId !== undefined ? payload.newData.attachmentDocumentId : orig.attachmentDocumentId,
              completedAt: (payload.newData.status ?? orig.status) === 'completed' ? new Date() : orig.completedAt,
              amendedAt: new Date(),
            },
          });
          await tx.investigation.update({ where: { id: orig.id }, data: { supersededById: amendedRecord.id } });
          break;
        }
        case 'confirmed_diagnosis': {
          const orig = await tx.confirmedDiagnosis.findFirst({ where: { id: payload.entityId, patientId, doctorId } });
          if (!orig) throw new Error('Confirmed diagnosis not found.');
          previousData = orig;
          consultationId = orig.consultationId;
          amendedRecord = await tx.confirmedDiagnosis.create({
            data: {
              consultationId: orig.consultationId,
              patientId,
              doctorId,
              diagnosisName: String(payload.newData.diagnosisName ?? orig.diagnosisName).trim(),
              icdOrCategoryCode: payload.newData.icdOrCategoryCode !== undefined ? payload.newData.icdOrCategoryCode : orig.icdOrCategoryCode,
              clinicalJustification: String(payload.newData.clinicalJustification ?? orig.clinicalJustification ?? payload.reason).trim(),
              supersedesId: orig.id,
            },
          });
          break;
        }
        case 'clinical_note':
        case 'treatment_plan': {
          if (payload.entityType === 'clinical_note') {
            const orig = await tx.consultation.findFirst({ where: { id: payload.entityId, patientId, doctorId } });
            if (!orig) throw new Error('Consultation not found.');
            previousData = { clinicalNotes: orig.clinicalNotes, provisionalDiagnosis: orig.provisionalDiagnosis };
            consultationId = orig.id;
            amendedRecord = await tx.consultation.update({
              where: { id: orig.id },
              data: {
                clinicalNotes: payload.newData.clinicalNotes !== undefined ? payload.newData.clinicalNotes : orig.clinicalNotes,
                provisionalDiagnosis: payload.newData.provisionalDiagnosis !== undefined ? payload.newData.provisionalDiagnosis : orig.provisionalDiagnosis,
                version: { increment: 1 },
              },
            });
          } else {
            const orig = await tx.treatmentPlan.findFirst({
              where: { id: payload.entityId, patientId, doctorId },
              include: { items: true },
            });
            if (!orig) throw new Error('Treatment plan not found.');
            previousData = orig;
            consultationId = orig.consultationId;
            amendedRecord = await tx.treatmentPlan.update({
              where: { id: orig.id },
              data: {
                approvalStatus: payload.newData.approvalStatus || 'doctor_modified',
                doctorModificationReason: payload.reason.trim(),
                monitoringNotes: payload.newData.monitoringNotes !== undefined ? payload.newData.monitoringNotes : orig.monitoringNotes,
                approvedAt: new Date(),
              },
              include: { items: true },
            });
          }
          break;
        }
        default:
          throw new Error(`Unsupported amendment entityType: ${payload.entityType}`);
      }

      const amendment = await tx.clinicalAmendment.create({
        data: {
          entityType: payload.entityType,
          entityId: payload.entityId,
          patientId,
          consultationId,
          doctorId,
          reason: payload.reason.trim(),
          previousData,
          newData: payload.newData,
          version: nextVersion,
          supersededRecordId,
        },
      });

      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: patientId,
          eventType: 'MANUAL_CORRECTION',
          title: `Amended ${payload.entityType.replace(/_/g, ' ')} (v${nextVersion})`,
          description: `Reason: ${payload.reason.trim()}`,
          fieldName: payload.entityType,
          previousValue: previousData,
          updatedValue: payload.newData,
        },
      });

      return { amendment, amendedRecord };
    });
  }

  /**
   * Generate structured Patient Clinical Summary Report (used for JSON & PDF download).
   */
  async generatePatientSummaryReport(doctorId: string, patientId: string) {
    const profile = await this.getPatientClinicalProfile(doctorId, patientId);
    if (!profile) throw new Error('Patient record not found.');

    const [doctor, consultations] = await Promise.all([
      prisma.doctor.findUnique({
        where: { id: doctorId },
        include: { user: { select: { fullName: true, email: true } } },
      }),
      prisma.consultation.findMany({
        where: { patientId, doctorId },
        orderBy: { visitDate: 'desc' },
        include: {
          confirmedDiagnoses: true,
          treatmentPlans: { include: { items: true }, orderBy: { createdAt: 'desc' } },
          investigations: { where: { supersededById: null }, orderBy: { orderedAt: 'desc' } },
        },
      }),
    ]);

    return {
      generatedAt: new Date().toISOString(),
      reportReference: `SUM-${profile.patientCode}-${Date.now().toString().slice(-6)}`,
      confidentialityNotice:
        'CONFIDENTIAL CLINICAL SUMMARY — Generated exclusively for the authorized treating physician. AI drafts are clearly separated from doctor-confirmed decisions.',
      clinic: {
        clinicName: doctor?.clinicName || 'Electropathy Clinic',
        doctorName: doctor?.user?.fullName || 'Authorized Clinician',
        registrationNo: doctor?.registrationNo || null,
        specialization: doctor?.specialization || 'Electropathy & Integrative Medicine',
      },
      patient: {
        patientCode: profile.patientCode,
        fullName: profile.fullName,
        age: profile.age,
        gender: profile.gender,
        phone: profile.phone,
        city: profile.city,
        consentStatus: profile.consentStatus,
        isArchived: profile.isArchived,
      },
      allergies: profile.allergies,
      medicalHistory: profile.medicalHistory,
      medications: profile.medications,
      lifestyle: profile.lifestyles?.[0] || null,
      latestVitals: profile.clinicalObservations?.[0] || null,
      vitalsHistory: profile.clinicalObservations || [],
      investigations: profile.investigations || [],
      consultations: consultations.map((c: any) => ({
        id: c.id,
        visitDate: c.visitDate,
        status: c.status,
        outcomeStatus: c.outcomeStatus,
        chiefComplaint: c.chiefComplaint,
        provisionalDiagnosis: c.provisionalDiagnosis,
        clinicalNotes: c.clinicalNotes,
        confirmedDiagnoses: c.confirmedDiagnoses,
        doctorApprovedTreatmentPlans: c.treatmentPlans.filter((t: any) => t.approvalStatus !== 'ai_draft'),
        aiDraftPlans: c.treatmentPlans.filter((t: any) => t.approvalStatus === 'ai_draft'),
      })),
      amendmentsCount: profile.clinicalAmendments?.length || 0,
    };
  }

  async recordConsent(
    doctorId: string,
    patientId: string,
    payload: { consentType: string; granted: boolean; notes?: string }
  ) {
    await this.verifyDoctorPatientAccess(doctorId, patientId);
    const consentType = payload.consentType === 'ai_assisted_analysis' ? 'ai_assisted_analysis' : 'clinical_treatment';
    const granted = Boolean(payload.granted);
    const record = await prisma.consentRecord.create({
      data: {
        patientId,
        recordedByDoctorId: doctorId,
        consentType,
        granted,
        consentVersion: 'v2.0',
        notes: payload.notes?.trim() || `${consentType} consent updated by treating clinician`,
        revokedAt: granted ? null : new Date(),
      },
    });
    if (consentType === 'clinical_treatment') {
      await prisma.patient.update({
        where: { id: patientId },
        data: { consentStatus: granted ? 'consented' : 'revoked' },
      });
    }
    return record;
  }
}

export const doctorPatientService = new DoctorPatientService();
