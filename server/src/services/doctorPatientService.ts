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

  async listPatients(
    doctorId: string,
    params: { search?: string; gender?: string; page?: number; limit?: number }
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

    let normalizedPhone: string | null = null;
    if (payload.phone && payload.phone.trim()) {
      const norm = normalizePhoneNumber(payload.phone.trim());
      normalizedPhone = norm.isValid ? norm.e164 : payload.phone.trim();
    }

    const consentGranted = payload.consentGranted !== false;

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
          age: payload.age !== undefined && payload.age !== null ? Number(payload.age) : null,
          gender: payload.gender || null,
          phone: normalizedPhone,
          email: payload.email?.trim() || null,
          address: payload.address?.trim() || null,
          city: payload.city?.trim() || null,
          occupation: payload.occupation?.trim() || null,
          consentStatus: consentGranted ? 'consented' : 'pending',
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
          granted: consentGranted,
          recordedByDoctorId: doctorId,
          notes: payload.consentNotes || 'Recorded at Doctor-managed registration',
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
        });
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

    const patient = await prisma.patient.findUnique({
      where: { id: patientId },
      include: {
        consentRecords: { orderBy: { recordedAt: 'desc' } },
        clinicalObservations: { orderBy: { recordedAt: 'desc' } },
        medicalDocuments: { orderBy: { uploadedAt: 'desc' } },
        symptoms: { orderBy: { recordedAt: 'desc' } },
        medicalHistory: { orderBy: { recordedAt: 'desc' } },
        medications: { orderBy: { recordedAt: 'desc' } },
        allergies: { orderBy: { recordedAt: 'desc' } },
        lifestyles: { orderBy: { recordedAt: 'desc' }, take: 1 },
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
    });

    return patient;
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
}

export const doctorPatientService = new DoctorPatientService();
