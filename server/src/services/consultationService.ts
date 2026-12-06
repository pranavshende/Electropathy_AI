import { prisma } from '../db/prisma.js';
import { doctorPatientService, ForbiddenPatientAccessError } from './doctorPatientService.js';

export class ConsultationService {
  private async getAuthorizedConsultation(doctorId: string, consultationId: string) {
    const consultation = await prisma.consultation.findUnique({
      where: { id: consultationId },
      include: {
        patient: {
          include: {
            allergies: { where: { supersededById: null }, orderBy: { recordedAt: 'desc' } },
            medicalHistory: { where: { supersededById: null }, orderBy: { recordedAt: 'desc' } },
            medications: { where: { supersededById: null }, orderBy: { recordedAt: 'desc' } },
            lifestyles: { orderBy: { recordedAt: 'desc' }, take: 1 },
            clinicalObservations: { orderBy: { recordedAt: 'desc' }, take: 5 },
            medicalDocuments: { orderBy: { uploadedAt: 'desc' } },
          },
        },
        doctor: {
          include: {
            user: { select: { fullName: true, email: true } },
          },
        },
        clinicalObservations: { orderBy: { recordedAt: 'desc' } },
        confirmedDiagnoses: { orderBy: { confirmedAt: 'desc' } },
        treatmentPlans: {
          orderBy: { createdAt: 'desc' },
          include: { items: { orderBy: { createdAt: 'asc' } } },
        },
        investigations: { where: { supersededById: null }, orderBy: { orderedAt: 'desc' } },
        followUps: { orderBy: { scheduledDate: 'asc' } },
      },
    });

    if (!consultation) return null;

    await doctorPatientService.verifyDoctorPatientAccess(doctorId, consultation.patientId);
    return consultation;
  }

  /**
   * Live DB KPIs for Doctor Dashboard (zero hardcoded fallbacks)
   */
  async getDoctorDashboard(doctorId: string, userId: string) {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const nextSevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const [
      totalPatients,
      todaysConsultations,
      pendingDrafts,
      newRegistrations7d,
      upcomingFollowUpsCount,
      overdueFollowUpsCount,
      pendingLibraryReviews,
      recentConsultations,
      upcomingFollowUps,
      unreadNotifications,
      recentPatientsAccess,
      recentAiConversations,
    ] = await Promise.all([
      prisma.doctorPatientAccess.count({
        where: { doctorId, revokedAt: null, patient: { isArchived: false } },
      }),
      prisma.consultation.count({
        where: { doctorId, visitDate: { gte: startOfToday } },
      }),
      prisma.consultation.count({
        where: { doctorId, status: { in: ['draft', 'in_progress', 'follow_up_required'] } },
      }),
      prisma.patient.count({
        where: {
          registeredByDoctorId: doctorId,
          createdAt: { gte: sevenDaysAgo },
        },
      }),
      prisma.followUp.count({
        where: {
          doctorId,
          status: 'scheduled',
          scheduledDate: { gte: startOfToday, lte: nextSevenDays },
        },
      }),
      prisma.followUp.count({
        where: {
          doctorId,
          status: 'scheduled',
          scheduledDate: { lt: startOfToday },
        },
      }),
      prisma.knowledgeDocument.count({
        where: { reviewStatus: 'pending_review' },
      }),
      prisma.consultation.findMany({
        where: { doctorId },
        orderBy: { visitDate: 'desc' },
        take: 10,
        include: {
          patient: { select: { id: true, patientCode: true, fullName: true, age: true, gender: true } },
          confirmedDiagnoses: { take: 1, orderBy: { confirmedAt: 'desc' } },
        },
      }),
      prisma.followUp.findMany({
        where: {
          doctorId,
          status: 'scheduled',
          scheduledDate: { gte: startOfToday },
        },
        orderBy: { scheduledDate: 'asc' },
        take: 10,
        include: {
          patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
        },
      }),
      prisma.notification.findMany({
        where: { userId, isRead: false },
        orderBy: { createdAt: 'desc' },
        take: 15,
      }),
      prisma.doctorPatientAccess.findMany({
        where: { doctorId, revokedAt: null },
        orderBy: { grantedAt: 'desc' },
        take: 6,
        include: {
          patient: {
            select: {
              id: true,
              patientCode: true,
              fullName: true,
              age: true,
              gender: true,
              phone: true,
              consultations: { take: 1, orderBy: { visitDate: 'desc' }, select: { visitDate: true, status: true, chiefComplaint: true } },
            },
          },
        },
      }),
      prisma.aIConversation.findMany({
        where: { doctorId },
        orderBy: { updatedAt: 'desc' },
        take: 6,
        include: {
          patient: { select: { id: true, patientCode: true, fullName: true } },
          messages: { take: 1, orderBy: { createdAt: 'desc' }, select: { content: true, role: true, createdAt: true } },
        },
      }),
    ]);

    return {
      kpis: {
        totalPatients,
        todaysConsultations,
        upcomingFollowUps: upcomingFollowUpsCount,
        overdueFollowUps: overdueFollowUpsCount,
        pendingDrafts,
        newRegistrations7d,
        pendingLibraryReviews,
      },
      recentPatients: recentPatientsAccess.map((a: any) => a.patient),
      recentConsultations,
      upcomingFollowUps,
      unreadNotifications,
      recentAiConversations,
    };
  }

  async startConsultation(
    doctorId: string,
    patientId: string,
    payload: { chiefComplaint?: string; status?: string; clinicalNotes?: string }
  ) {
    await doctorPatientService.verifyDoctorPatientAccess(doctorId, patientId);
    await doctorPatientService.ensurePatientNotArchived(patientId);

    const consultation = await prisma.$transaction(async (tx: any) => {
      const created = await tx.consultation.create({
        data: {
          patientId,
          doctorId,
          status: payload.status === 'draft' ? 'draft' : 'in_progress',
          chiefComplaint: payload.chiefComplaint?.trim() || null,
          clinicalNotes: payload.clinicalNotes?.trim() || null,
        },
      });

      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: patientId,
          eventType: 'CONSULTATION_STARTED',
          title: 'Consultation Initiated',
          description: created.chiefComplaint || 'New clinical consultation started by Doctor',
        },
      });

      return created;
    });

    return this.getAuthorizedConsultation(doctorId, consultation.id);
  }

  async getConsultation(doctorId: string, consultationId: string) {
    return this.getAuthorizedConsultation(doctorId, consultationId);
  }

  async updateConsultation(
    doctorId: string,
    consultationId: string,
    updates: {
      chiefComplaint?: string;
      clinicalNotes?: string;
      provisionalDiagnosis?: string;
      aiSummary?: string;
      outcomeStatus?: string;
      status?: string;
      expectedVersion?: number;
      isAutosave?: boolean;
    }
  ) {
    const existing = await this.getAuthorizedConsultation(doctorId, consultationId);
    if (!existing) throw new Error('Consultation not found.');
    await doctorPatientService.ensurePatientNotArchived(existing.patientId);

    const data: any = {
      version: { increment: 1 },
    };
    if (updates.isAutosave) {
      data.lastAutosavedAt = new Date();
    }
    if (updates.chiefComplaint !== undefined) data.chiefComplaint = updates.chiefComplaint;
    if (updates.clinicalNotes !== undefined) data.clinicalNotes = updates.clinicalNotes;
    if (updates.provisionalDiagnosis !== undefined) data.provisionalDiagnosis = updates.provisionalDiagnosis;
    if (updates.aiSummary !== undefined) data.aiSummary = updates.aiSummary;
    if (updates.outcomeStatus && ['ongoing', 'improved', 'resolved', 'unchanged', 'worsened'].includes(updates.outcomeStatus)) {
      data.outcomeStatus = updates.outcomeStatus;
    }
    // Autosave must NEVER automatically finalize a consultation
    if (!updates.isAutosave && updates.status && ['draft', 'in_progress', 'completed', 'follow_up_required'].includes(updates.status)) {
      data.status = updates.status;
      if (updates.status === 'completed' && !existing.completedAt) {
        data.completedAt = new Date();
      }
    }

    if (updates.expectedVersion !== undefined) {
      const updated = await prisma.consultation.updateMany({
        where: { id: consultationId, version: Number(updates.expectedVersion) },
        data,
      });
      if (updated.count === 0) {
        const err: any = new Error(
          'This consultation was modified in another session or tab. Reload the latest version before overwriting.'
        );
        err.statusCode = 409;
        err.code = 'CONFLICT_VERSION_MISMATCH';
        throw err;
      }
    } else {
      await prisma.consultation.update({
        where: { id: consultationId },
        data,
      });
    }

    return this.getAuthorizedConsultation(doctorId, consultationId);
  }

  async listDoctorConsultations(
    doctorId: string,
    filters: { patientId?: string; status?: string; search?: string; dateFrom?: string; dateTo?: string; page?: number; limit?: number } = {}
  ) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(50, Math.max(1, filters.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = { doctorId };
    if (filters.patientId) where.patientId = filters.patientId;
    if (filters.status && filters.status !== 'all') where.status = filters.status;
    if (filters.dateFrom || filters.dateTo) {
      where.visitDate = {};
      if (filters.dateFrom) where.visitDate.gte = new Date(filters.dateFrom);
      if (filters.dateTo) {
        const end = new Date(filters.dateTo);
        end.setHours(23, 59, 59, 999);
        where.visitDate.lte = end;
      }
    }
    if (filters.search?.trim()) {
      const q = filters.search.trim();
      where.OR = [
        { chiefComplaint: { contains: q, mode: 'insensitive' } },
        { provisionalDiagnosis: { contains: q, mode: 'insensitive' } },
        { patient: { fullName: { contains: q, mode: 'insensitive' } } },
        { patient: { patientCode: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [total, consultations] = await Promise.all([
      prisma.consultation.count({ where }),
      prisma.consultation.findMany({
        where,
        skip,
        take: limit,
        orderBy: { visitDate: 'desc' },
        include: {
          patient: { select: { id: true, patientCode: true, fullName: true, age: true, gender: true, phone: true } },
          confirmedDiagnoses: { orderBy: { confirmedAt: 'desc' } },
          treatmentPlans: { take: 1, orderBy: { createdAt: 'desc' } },
          followUps: { take: 2, orderBy: { scheduledDate: 'asc' } },
        },
      }),
    ]);

    return {
      consultations,
      total,
      pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async listPatientConsultations(doctorId: string, patientId: string) {
    await doctorPatientService.verifyDoctorPatientAccess(doctorId, patientId);

    return prisma.consultation.findMany({
      where: { patientId },
      orderBy: { visitDate: 'desc' },
      include: {
        confirmedDiagnoses: { orderBy: { confirmedAt: 'desc' } },
        treatmentPlans: { include: { items: true } },
        clinicalObservations: { orderBy: { recordedAt: 'desc' }, take: 1 },
        followUps: true,
      },
    });
  }

  async compareConsultations(doctorId: string, patientId: string, idA: string, idB: string) {
    await doctorPatientService.verifyDoctorPatientAccess(doctorId, patientId);

    const [visitA, visitB] = await Promise.all([
      prisma.consultation.findFirst({
        where: { id: idA, patientId },
        include: {
          clinicalObservations: { orderBy: { recordedAt: 'desc' }, take: 1 },
          confirmedDiagnoses: true,
          treatmentPlans: { include: { items: true } },
          investigations: true,
        },
      }),
      prisma.consultation.findFirst({
        where: { id: idB, patientId },
        include: {
          clinicalObservations: { orderBy: { recordedAt: 'desc' }, take: 1 },
          confirmedDiagnoses: true,
          treatmentPlans: { include: { items: true } },
          investigations: true,
        },
      }),
    ]);

    if (!visitA || !visitB) {
      throw new Error('Both consultation IDs must belong to this patient.');
    }

    return { visitA, visitB };
  }

  /**
   * Immutable Confirmed Diagnosis (never overwrites prior confirmed diagnoses)
   */
  async confirmDiagnosis(
    doctorId: string,
    consultationId: string,
    payload: {
      diagnosisName: string;
      icdOrCategoryCode?: string;
      clinicalJustification?: string;
      supersedesId?: string;
    }
  ) {
    const consultation = await this.getAuthorizedConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');
    await doctorPatientService.ensurePatientNotArchived(consultation.patientId);
    if (!payload.diagnosisName?.trim()) throw new Error('diagnosisName is required.');

    return prisma.$transaction(async (tx: any) => {
      const dx = await tx.confirmedDiagnosis.create({
        data: {
          consultationId,
          patientId: consultation.patientId,
          doctorId,
          diagnosisName: payload.diagnosisName.trim(),
          icdOrCategoryCode: payload.icdOrCategoryCode?.trim() || null,
          clinicalJustification: payload.clinicalJustification?.trim() || null,
          supersedesId: payload.supersedesId || null,
        },
      });

      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: consultation.patientId,
          eventType: 'DIAGNOSIS_CONFIRMED',
          title: 'Confirmed Diagnosis Recorded',
          description: dx.diagnosisName,
        },
      });

      return dx;
    });
  }

  /**
   * Doctor-approved / modified / rejected Treatment Plan + Items
   */
  async saveTreatmentPlan(
    doctorId: string,
    consultationId: string,
    payload: {
      approvalStatus?: 'ai_draft' | 'doctor_modified' | 'doctor_approved' | 'rejected';
      doctorModificationReason?: string;
      monitoringNotes?: string;
      items: {
        category: string;
        itemName: string;
        remedyCode?: string;
        dilution?: string;
        dosage?: string;
        frequency?: string;
        duration?: string;
        evidenceLevel?: string;
        contraindications?: string;
        sourceCitation?: string;
        doctorAction?: string;
      }[];
    }
  ) {
    const consultation = await this.getAuthorizedConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');
    await doctorPatientService.ensurePatientNotArchived(consultation.patientId);
    const approvalStatus =
      (payload as any).action === 'reject'
        ? 'rejected'
        : payload.approvalStatus || 'doctor_approved';

    const items = Array.isArray(payload.items) ? payload.items : [];
    if (approvalStatus !== 'rejected' && items.length === 0) {
      throw new Error('At least one treatment item is required.');
    }

    return prisma.$transaction(async (tx: any) => {
      const plan = await tx.treatmentPlan.create({
        data: {
          consultationId,
          patientId: consultation.patientId,
          doctorId,
          approvalStatus,
          doctorModificationReason: payload.doctorModificationReason?.trim() || null,
          monitoringNotes: payload.monitoringNotes?.trim() || null,
          approvedAt: ['doctor_approved', 'doctor_modified', 'rejected'].includes(approvalStatus) ? new Date() : null,
          ...(items.length > 0
            ? {
                items: {
                  create: items.map((item) => ({
                    category: item.category || 'electropathy_remedy',
                    itemName: item.itemName.trim(),
                    remedyCode: item.remedyCode?.trim() || null,
                    dilution: item.dilution?.trim() || null,
                    dosage: item.dosage?.trim() || null,
                    frequency: item.frequency?.trim() || null,
                    duration: item.duration?.trim() || null,
                    evidenceLevel: item.evidenceLevel?.trim() || null,
                    contraindications: item.contraindications?.trim() || null,
                    sourceCitation: item.sourceCitation?.trim() || null,
                    doctorAction: item.doctorAction || 'accepted',
                  })),
                },
              }
            : {}),
        },
        include: { items: true },
      });

      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: consultation.patientId,
          eventType: 'TREATMENT_PLAN_SAVED',
          title: `Treatment Plan (${approvalStatus})`,
          description: plan.items.map((i: any) => i.itemName).join(', '),
        },
      });

      return plan;
    });
  }

  async addInvestigation(
    doctorId: string,
    consultationId: string,
    payload: {
      testName: string;
      rationale?: string;
      urgency?: string;
      status?: string;
      resultSummary?: string;
      units?: string;
      referenceRange?: string;
      attachmentDocumentId?: string;
    }
  ) {
    const consultation = await this.getAuthorizedConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');
    await doctorPatientService.ensurePatientNotArchived(consultation.patientId);
    if (!payload.testName?.trim()) throw new Error('testName is required.');

    const urgency = ['routine', 'urgent', 'immediate'].includes(String(payload.urgency))
      ? String(payload.urgency)
      : 'routine';
    const status = ['ordered', 'pending', 'completed', 'cancelled'].includes(String(payload.status))
      ? String(payload.status)
      : 'ordered';

    return prisma.investigation.create({
      data: {
        consultationId,
        patientId: consultation.patientId,
        doctorId,
        testName: payload.testName.trim(),
        rationale: payload.rationale?.trim() || null,
        urgency,
        status,
        resultSummary: payload.resultSummary?.trim() || null,
        units: payload.units?.trim() || null,
        referenceRange: payload.referenceRange?.trim() || null,
        attachmentDocumentId: payload.attachmentDocumentId || null,
        completedAt: status === 'completed' ? new Date() : null,
      },
    });
  }

  async updateInvestigation(
    doctorId: string,
    consultationId: string,
    investigationId: string,
    payload: {
      status?: string;
      urgency?: string;
      resultSummary?: string;
      units?: string;
      referenceRange?: string;
      attachmentDocumentId?: string;
      amendmentReason?: string;
    }
  ) {
    const consultation = await this.getAuthorizedConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');
    await doctorPatientService.ensurePatientNotArchived(consultation.patientId);

    const existing = await prisma.investigation.findFirst({
      where: { id: investigationId, consultationId, doctorId },
    });
    if (!existing) throw new Error('Investigation not found.');

    // Completed investigation with existing result must retain immutable amendment provenance
    if (existing.status === 'completed' && existing.resultSummary) {
      const reason = payload.amendmentReason?.trim() || 'Clinician updated investigation result';
      const amended = await doctorPatientService.amendClinicalRecord(doctorId, consultation.patientId, {
        entityType: 'investigation',
        entityId: existing.id,
        reason,
        newData: payload,
      });
      return amended.amendedRecord;
    }

    const nextStatus =
      payload.status && ['ordered', 'pending', 'completed', 'cancelled'].includes(payload.status)
        ? payload.status
        : existing.status;
    const nextUrgency =
      payload.urgency && ['routine', 'urgent', 'immediate'].includes(payload.urgency)
        ? payload.urgency
        : existing.urgency;

    return prisma.investigation.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        urgency: nextUrgency,
        resultSummary: payload.resultSummary !== undefined ? payload.resultSummary.trim() || null : existing.resultSummary,
        units: payload.units !== undefined ? payload.units.trim() || null : existing.units,
        referenceRange: payload.referenceRange !== undefined ? payload.referenceRange.trim() || null : existing.referenceRange,
        attachmentDocumentId: payload.attachmentDocumentId !== undefined ? payload.attachmentDocumentId || null : existing.attachmentDocumentId,
        completedAt: nextStatus === 'completed' && !existing.completedAt ? new Date() : existing.completedAt,
      },
    });
  }

  async scheduleFollowUp(
    doctorId: string,
    userId: string,
    consultationId: string,
    payload: { scheduledDate: string; purpose: string; instructions?: string }
  ) {
    const consultation = await this.getAuthorizedConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');
    if (!payload.scheduledDate || !payload.purpose?.trim()) {
      throw new Error('scheduledDate and purpose are required.');
    }

    const scheduledDate = new Date(payload.scheduledDate);
    if (Number.isNaN(scheduledDate.getTime())) {
      throw new Error('Invalid scheduledDate.');
    }
    await doctorPatientService.ensurePatientNotArchived(consultation.patientId);

    return prisma.$transaction(async (tx: any) => {
      const followUp = await tx.followUp.create({
        data: {
          consultationId,
          patientId: consultation.patientId,
          doctorId,
          scheduledDate,
          purpose: payload.purpose.trim(),
          instructions: payload.instructions?.trim() || null,
          status: 'scheduled',
        },
      });

      await tx.notification.create({
        data: {
          userId,
          doctorId,
          patientId: consultation.patientId,
          followUpId: followUp.id,
          type: 'follow_up_due',
          title: `Follow-Up Scheduled: ${consultation.patient.fullName}`,
          message: `${followUp.purpose} on ${scheduledDate.toLocaleDateString()}`,
          dueAt: scheduledDate,
        },
      });

      return followUp;
    });
  }

  async scheduleAppointment(
    doctorId: string,
    userId: string,
    payload: {
      patientId: string;
      consultationId?: string;
      scheduledDate: string;
      scheduledTime?: string;
      appointmentType?: 'appointment' | 'follow_up';
      purpose: string;
      instructions?: string;
      notes?: string;
    }
  ) {
    await doctorPatientService.verifyDoctorPatientAccess(doctorId, payload.patientId);
    const patient = await prisma.patient.findUnique({ where: { id: payload.patientId } });
    if (!patient) throw new Error('Patient not found.');
    if (patient.isArchived) {
      const err: any = new Error('Archived patients cannot receive new appointments. Restore the patient first.');
      err.statusCode = 409;
      err.code = 'PATIENT_ARCHIVED';
      throw err;
    }

    const scheduledDate = new Date(payload.scheduledDate);
    if (Number.isNaN(scheduledDate.getTime())) {
      throw new Error('Invalid appointment date.');
    }
    const cleanTime = payload.scheduledTime?.trim() || null;

    if (cleanTime) {
      const dayStart = new Date(scheduledDate);
      dayStart.setUTCHours(0, 0, 0, 0);
      const dayEnd = new Date(scheduledDate);
      dayEnd.setUTCHours(23, 59, 59, 999);
      const conflict = await prisma.followUp.findFirst({
        where: {
          doctorId,
          status: 'scheduled',
          scheduledTime: cleanTime,
          scheduledDate: { gte: dayStart, lte: dayEnd },
        },
        include: { patient: { select: { fullName: true } } },
      });
      if (conflict) {
        const err: any = new Error(
          `Time slot ${cleanTime} on ${scheduledDate.toLocaleDateString()} already has an appointment${conflict.patient?.fullName ? ` with ${conflict.patient.fullName}` : ''}.`
        );
        err.statusCode = 409;
        err.code = 'APPOINTMENT_CONFLICT';
        throw err;
      }
    }

    return prisma.$transaction(async (tx: any) => {
      const item = await tx.followUp.create({
        data: {
          consultationId: payload.consultationId || null,
          patientId: payload.patientId,
          doctorId,
          appointmentType: payload.appointmentType || (payload.consultationId ? 'follow_up' : 'appointment'),
          scheduledDate,
          scheduledTime: payload.scheduledTime?.trim() || null,
          purpose: payload.purpose.trim(),
          instructions: payload.instructions?.trim() || null,
          notes: payload.notes?.trim() || null,
          status: 'scheduled',
        },
        include: {
          patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
        },
      });

      await tx.notification.create({
        data: {
          userId,
          doctorId,
          patientId: payload.patientId,
          followUpId: item.id,
          type: 'follow_up_due',
          title: `${item.appointmentType === 'appointment' ? 'Appointment' : 'Follow-Up'} Scheduled: ${patient.fullName}`,
          message: `${item.purpose} on ${scheduledDate.toLocaleDateString()}${item.scheduledTime ? ` at ${item.scheduledTime}` : ''}`,
          dueAt: scheduledDate,
        },
      });

      return item;
    });
  }

  async updateAppointment(
    doctorId: string,
    followUpId: string,
    updates: {
      scheduledDate?: string;
      scheduledTime?: string;
      purpose?: string;
      instructions?: string;
      notes?: string;
      status?: string;
    }
  ) {
    const existing = await prisma.followUp.findUnique({ where: { id: followUpId } });
    if (!existing) throw new Error('Appointment or follow-up not found.');
    if (existing.doctorId !== doctorId) {
      throw new ForbiddenPatientAccessError('Forbidden: Appointment belongs to another doctor.');
    }

    const data: any = {};
    if (updates.status) {
      if (!['scheduled', 'completed', 'missed', 'cancelled'].includes(updates.status)) {
        throw new Error('Invalid appointment status.');
      }
      data.status = updates.status;
    }
    if (updates.scheduledDate) {
      const d = new Date(updates.scheduledDate);
      if (Number.isNaN(d.getTime())) throw new Error('Invalid scheduledDate.');
      data.scheduledDate = d;
    }
    if (updates.scheduledTime !== undefined) data.scheduledTime = updates.scheduledTime?.trim() || null;
    if (updates.purpose !== undefined) data.purpose = updates.purpose.trim();
    if (updates.instructions !== undefined) data.instructions = updates.instructions?.trim() || null;
    if (updates.notes !== undefined) data.notes = updates.notes?.trim() || null;

    return prisma.followUp.update({
      where: { id: followUpId },
      data,
      include: {
        patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
        consultation: { select: { id: true, chiefComplaint: true, outcomeStatus: true } },
      },
    });
  }

  async listFollowUps(doctorId: string, status?: string) {
    const where: any = { doctorId };
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    if (status === 'overdue') {
      where.status = 'scheduled';
      where.scheduledDate = { lt: startOfToday };
    } else if (status && status !== 'all') {
      where.status = status;
    }

    return prisma.followUp.findMany({
      where,
      orderBy: { scheduledDate: 'asc' },
      include: {
        patient: { select: { id: true, patientCode: true, fullName: true, phone: true } },
        consultation: { select: { id: true, chiefComplaint: true, outcomeStatus: true } },
      },
    });
  }

  async updateFollowUpStatus(doctorId: string, followUpId: string, status: string) {
    const existing = await prisma.followUp.findUnique({ where: { id: followUpId } });
    if (!existing) throw new Error('Follow-up not found.');
    if (existing.doctorId !== doctorId) {
      throw new ForbiddenPatientAccessError('Forbidden: Follow-up belongs to another doctor.');
    }
    if (!['scheduled', 'completed', 'missed', 'cancelled'].includes(status)) {
      throw new Error('Invalid follow-up status.');
    }
    return prisma.followUp.update({
      where: { id: followUpId },
      data: { status },
    });
  }

  async listNotifications(userId: string) {
    return prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  }

  async markNotificationRead(userId: string, notificationId: string) {
    const notif = await prisma.notification.findUnique({ where: { id: notificationId } });
    if (!notif || notif.userId !== userId) {
      throw new ForbiddenPatientAccessError('Notification not found or unauthorized.');
    }
    return prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true },
    });
  }

  async generateReport(doctorId: string, consultationId: string) {
    const consultation = await this.getAuthorizedConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');

    return {
      generatedAt: new Date().toISOString(),
      confidentialityNotice:
        'CONFIDENTIAL CONSULTATION RECORD — AI drafts are advisory only; confirmed diagnoses and approved plans reflect clinician decisions.',
      clinic: {
        clinicName: consultation.doctor.clinicName || 'Electropathy AI Clinical Practice',
        doctorName: consultation.doctor.user?.fullName || 'Treating Doctor',
        registrationNo: consultation.doctor.registrationNo || null,
        qualification: consultation.doctor.qualification || null,
      },
      patient: {
        patientCode: consultation.patient.patientCode,
        fullName: consultation.patient.fullName,
        age: consultation.patient.age,
        gender: consultation.patient.gender,
        phone: consultation.patient.phone,
        allergies: consultation.patient.allergies.map((a: any) => a.allergen),
      },
      consultation: {
        id: consultation.id,
        visitDate: consultation.visitDate,
        status: consultation.status,
        chiefComplaint: consultation.chiefComplaint,
        clinicalNotes: consultation.clinicalNotes,
        provisionalDiagnosis: consultation.provisionalDiagnosis,
        outcomeStatus: consultation.outcomeStatus,
      },
      latestVitals: consultation.clinicalObservations[0] || consultation.patient.clinicalObservations[0] || null,
      confirmedDiagnoses: consultation.confirmedDiagnoses,
      treatmentPlans: consultation.treatmentPlans.filter(
        (tp: any) => tp.approvalStatus === 'doctor_approved' || tp.approvalStatus === 'doctor_modified'
      ),
      aiDraftPlans: consultation.treatmentPlans.filter((tp: any) => tp.approvalStatus === 'ai_draft'),
      investigations: consultation.investigations,
      followUps: consultation.followUps,
    };
  }

  /**
   * Anonymized clinical outcome aggregates for Operational Admin (ADMIN-08: zero PII)
   * Supports range ('today'|'7d'|'30d'|'90d'|'custom'|'all') and dateFrom/dateTo filters.
   */
  async getAnonymizedOutcomeStats(options?: {
    range?: string;
    dateFrom?: string;
    dateTo?: string;
  }) {
    const range = (options?.range || 'all').toLowerCase();
    const now = new Date();
    let startDate: Date | null = null;
    let endDate: Date | null = null;

    if (range === 'today') {
      startDate = new Date(now);
      startDate.setUTCHours(0, 0, 0, 0);
      endDate = new Date(now);
      endDate.setUTCHours(23, 59, 59, 999);
    } else if (range === '7d') {
      startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      endDate = now;
    } else if (range === '30d') {
      startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      endDate = now;
    } else if (range === '90d') {
      startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
      endDate = now;
    } else if (range === 'custom' || options?.dateFrom || options?.dateTo) {
      if (options?.dateFrom) {
        const d = new Date(options.dateFrom);
        if (!Number.isNaN(d.getTime())) startDate = d;
      }
      if (options?.dateTo) {
        const d = new Date(options.dateTo);
        if (!Number.isNaN(d.getTime())) {
          d.setUTCHours(23, 59, 59, 999);
          endDate = d;
        }
      }
    }

    const createdFilter =
      startDate || endDate
        ? {
            ...(startDate ? { gte: startDate } : {}),
            ...(endDate ? { lte: endDate } : {}),
          }
        : undefined;

    const consultWhere = createdFilter ? { visitDate: createdFilter } : {};
    const convWhere = createdFilter ? { createdAt: createdFilter } : {};
    const recWhere = createdFilter ? { createdAt: createdFilter } : {};
    const docWhere = createdFilter ? { createdAt: createdFilter } : {};

    const [
      grouped,
      convByMode,
      feedbackGroups,
      kbGroups,
      activeDoctors,
      pendingDoctors,
      suspendedDoctors,
      consultDates,
      convDates,
      doctorProfiles,
      improvementGroups,
    ] = await Promise.all([
      prisma.consultation.groupBy({
        by: ['outcomeStatus'],
        where: consultWhere,
        _count: { id: true },
      }),
      prisma.aIConversation.groupBy({
        by: ['mode'],
        where: convWhere,
        _count: { id: true },
      }),
      prisma.aIRecommendation.groupBy({
        by: ['doctorFeedback'],
        where: recWhere,
        _count: { id: true },
      }),
      prisma.knowledgeDocument.groupBy({
        by: ['reviewStatus'],
        where: docWhere,
        _count: { id: true },
      }),
      prisma.doctor.count({ where: { verificationStatus: 'verified' } }),
      prisma.doctor.count({ where: { verificationStatus: 'pending' } }),
      prisma.doctor.count({ where: { verificationStatus: 'suspended' } }),
      prisma.consultation.findMany({
        where: consultWhere,
        select: { visitDate: true, doctorId: true, status: true },
        orderBy: { visitDate: 'asc' },
        take: 1500,
      }),
      prisma.aIConversation.findMany({
        where: convWhere,
        select: { createdAt: true, doctorId: true },
        orderBy: { createdAt: 'asc' },
        take: 1500,
      }),
      prisma.doctor.findMany({
        select: {
          id: true,
          verificationStatus: true,
          canVerifyReferences: true,
          user: { select: { fullName: true } },
          _count: { select: { registeredPatients: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.knowledgeImprovementRequest.groupBy({
        by: ['status'],
        _count: { id: true },
      }),
    ]);

    const dayMap = new Map<string, { date: string; consultations: number; aiConversations: number }>();
    for (const c of consultDates) {
      const key = new Date(c.visitDate).toISOString().slice(0, 10);
      const entry = dayMap.get(key) || { date: key, consultations: 0, aiConversations: 0 };
      entry.consultations += 1;
      dayMap.set(key, entry);
    }
    for (const conv of convDates) {
      const key = new Date(conv.createdAt).toISOString().slice(0, 10);
      const entry = dayMap.get(key) || { date: key, consultations: 0, aiConversations: 0 };
      entry.aiConversations += 1;
      dayMap.set(key, entry);
    }
    const dailyTrends = Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    const consultByDoc = new Map<string, number>();
    for (const c of consultDates) {
      consultByDoc.set(c.doctorId, (consultByDoc.get(c.doctorId) || 0) + 1);
    }
    const aiByDoc = new Map<string, number>();
    for (const conv of convDates) {
      aiByDoc.set(conv.doctorId, (aiByDoc.get(conv.doctorId) || 0) + 1);
    }

    const doctorActivity = doctorProfiles
      .map((d: any) => ({
        doctorId: d.id,
        doctorName: d.user?.fullName || 'Doctor',
        verificationStatus: d.verificationStatus,
        canVerifyReferences: Boolean(d.canVerifyReferences),
        totalPatientsManaged: d._count?.registeredPatients || 0,
        consultationsInRange: consultByDoc.get(d.id) || 0,
        aiChatsInRange: aiByDoc.get(d.id) || 0,
      }))
      .sort((a: any, b: any) => b.consultationsInRange + b.aiChatsInRange - (a.consultationsInRange + a.aiChatsInRange));

    const totalConsultations = grouped.reduce((sum: number, g: any) => sum + g._count.id, 0);
    return {
      filter: {
        range,
        dateFrom: startDate ? startDate.toISOString() : null,
        dateTo: endDate ? endDate.toISOString() : null,
      },
      totalConsultations,
      verifiedDoctors: activeDoctors,
      doctorStatusSummary: {
        verified: activeDoctors,
        pending: pendingDoctors,
        suspended: suspendedDoctors,
      },
      byOutcome: grouped.reduce((acc: Record<string, number>, g: any) => {
        acc[g.outcomeStatus] = g._count.id;
        return acc;
      }, {}),
      aiAdoption: convByMode.reduce((acc: Record<string, number>, g: any) => {
        acc[g.mode] = g._count.id;
        return acc;
      }, {}),
      feedbackSummary: feedbackGroups.reduce((acc: Record<string, number>, g: any) => {
        acc[g.doctorFeedback || 'unrated'] = g._count.id;
        return acc;
      }, {}),
      knowledgeSummary: kbGroups.reduce((acc: Record<string, number>, g: any) => {
        acc[g.reviewStatus] = g._count.id;
        return acc;
      }, {}),
      knowledgeRequestsSummary: improvementGroups.reduce((acc: Record<string, number>, g: any) => {
        acc[g.status] = g._count.id;
        return acc;
      }, {}),
      dailyTrends,
      doctorActivity,
    };
  }
}

export const consultationService = new ConsultationService();
