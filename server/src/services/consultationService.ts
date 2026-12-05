import { prisma } from '../db/prisma.js';
import { doctorPatientService, ForbiddenPatientAccessError } from './doctorPatientService.js';

export class ConsultationService {
  private async getAuthorizedConsultation(doctorId: string, consultationId: string) {
    const consultation = await prisma.consultation.findUnique({
      where: { id: consultationId },
      include: {
        patient: {
          include: {
            allergies: { orderBy: { recordedAt: 'desc' } },
            medicalHistory: { orderBy: { recordedAt: 'desc' } },
            medications: { orderBy: { recordedAt: 'desc' } },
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
        investigations: { orderBy: { orderedAt: 'desc' } },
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
        where: { doctorId, revokedAt: null },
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
    }
  ) {
    const existing = await this.getAuthorizedConsultation(doctorId, consultationId);
    if (!existing) throw new Error('Consultation not found.');

    const data: any = {};
    if (updates.chiefComplaint !== undefined) data.chiefComplaint = updates.chiefComplaint;
    if (updates.clinicalNotes !== undefined) data.clinicalNotes = updates.clinicalNotes;
    if (updates.provisionalDiagnosis !== undefined) data.provisionalDiagnosis = updates.provisionalDiagnosis;
    if (updates.aiSummary !== undefined) data.aiSummary = updates.aiSummary;
    if (updates.outcomeStatus && ['ongoing', 'improved', 'resolved', 'unchanged', 'worsened'].includes(updates.outcomeStatus)) {
      data.outcomeStatus = updates.outcomeStatus;
    }
    if (updates.status && ['draft', 'in_progress', 'completed', 'follow_up_required'].includes(updates.status)) {
      data.status = updates.status;
      if (updates.status === 'completed' && !existing.completedAt) {
        data.completedAt = new Date();
      }
    }

    await prisma.consultation.update({
      where: { id: consultationId },
      data,
    });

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
    if (!Array.isArray(payload.items) || payload.items.length === 0) {
      throw new Error('At least one treatment item is required.');
    }

    const approvalStatus = payload.approvalStatus || 'doctor_approved';

    return prisma.$transaction(async (tx: any) => {
      const plan = await tx.treatmentPlan.create({
        data: {
          consultationId,
          patientId: consultation.patientId,
          doctorId,
          approvalStatus,
          doctorModificationReason: payload.doctorModificationReason?.trim() || null,
          monitoringNotes: payload.monitoringNotes?.trim() || null,
          approvedAt: approvalStatus === 'doctor_approved' || approvalStatus === 'doctor_modified' ? new Date() : null,
          items: {
            create: payload.items.map((item) => ({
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
    payload: { testName: string; rationale?: string; urgency?: string; status?: string; resultSummary?: string }
  ) {
    const consultation = await this.getAuthorizedConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');
    if (!payload.testName?.trim()) throw new Error('testName is required.');

    return prisma.investigation.create({
      data: {
        consultationId,
        patientId: consultation.patientId,
        doctorId,
        testName: payload.testName.trim(),
        rationale: payload.rationale?.trim() || null,
        urgency: payload.urgency === 'urgent' ? 'urgent' : 'routine',
        status: payload.status || 'ordered',
        resultSummary: payload.resultSummary?.trim() || null,
        completedAt: payload.status === 'completed' ? new Date() : null,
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

    const scheduledDate = new Date(payload.scheduledDate);
    if (Number.isNaN(scheduledDate.getTime())) {
      throw new Error('Invalid appointment date.');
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
      investigations: consultation.investigations,
      followUps: consultation.followUps,
    };
  }

  /**
   * Anonymized clinical outcome aggregates for Operational Admin (ADMIN-08: zero PII)
   */
  async getAnonymizedOutcomeStats() {
    const [grouped, convByMode, feedbackGroups, kbGroups, activeDoctors] = await Promise.all([
      prisma.consultation.groupBy({
        by: ['outcomeStatus'],
        _count: { id: true },
      }),
      prisma.aIConversation.groupBy({
        by: ['mode'],
        _count: { id: true },
      }),
      prisma.aIRecommendation.groupBy({
        by: ['doctorFeedback'],
        _count: { id: true },
      }),
      prisma.knowledgeDocument.groupBy({
        by: ['reviewStatus'],
        _count: { id: true },
      }),
      prisma.doctor.count({ where: { verificationStatus: 'verified' } }),
    ]);

    const totalConsultations = grouped.reduce((sum: number, g: any) => sum + g._count.id, 0);
    return {
      totalConsultations,
      verifiedDoctors: activeDoctors,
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
    };
  }
}

export const consultationService = new ConsultationService();
