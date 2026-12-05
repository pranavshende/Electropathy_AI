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
      recentConsultations,
      upcomingFollowUps,
      unreadNotifications,
    ] = await Promise.all([
      prisma.doctorPatientAccess.count({
        where: { doctorId, revokedAt: null },
      }),
      prisma.consultation.count({
        where: { doctorId, visitDate: { gte: startOfToday } },
      }),
      prisma.consultation.count({
        where: { doctorId, status: { in: ['draft', 'in_progress'] } },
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
    ]);

    return {
      kpis: {
        totalPatients,
        todaysConsultations,
        upcomingFollowUps: upcomingFollowUpsCount,
        pendingDrafts,
        newRegistrations7d,
      },
      recentConsultations,
      upcomingFollowUps,
      unreadNotifications,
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
    if (updates.status && ['draft', 'in_progress', 'completed'].includes(updates.status)) {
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

  async listFollowUps(doctorId: string, status?: string) {
    const where: any = { doctorId };
    if (status && status !== 'all') where.status = status;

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
    const grouped = await prisma.consultation.groupBy({
      by: ['outcomeStatus'],
      _count: { id: true },
    });

    const totalConsultations = grouped.reduce((sum: number, g: any) => sum + g._count.id, 0);
    return {
      totalConsultations,
      byOutcome: grouped.reduce((acc: Record<string, number>, g: any) => {
        acc[g.outcomeStatus] = g._count.id;
        return acc;
      }, {}),
    };
  }
}

export const consultationService = new ConsultationService();
