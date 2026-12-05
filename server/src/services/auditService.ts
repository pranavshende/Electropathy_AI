import { prisma } from '../db/prisma.js';

export class AuditService {
  async log(
    adminId: string,
    action: string,
    targetId?: string,
    details?: any,
    ipAddress?: string,
    options?: { actorRole?: string; patientId?: string; maskedSummary?: string }
  ): Promise<void> {
    try {
      await prisma.auditLog.create({
        data: {
          adminId,
          actorRole: options?.actorRole || null,
          action,
          targetId: targetId || null,
          patientId: options?.patientId || null,
          maskedSummary: options?.maskedSummary || null,
          details: details || {},
          ipAddress: ipAddress || null,
        },
      });
    } catch (error) {
      console.error('[AUDIT LOG ERROR]', error);
    }
  }

  async getLogs(page = 1, limit = 50) {
    const skip = (page - 1) * limit;

    const [total, logs] = await Promise.all([
      prisma.auditLog.count(),
      prisma.auditLog.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          admin: {
            select: { id: true, fullName: true, email: true, role: true },
          },
        },
      }),
    ]);

    // Mask clinical identifiers for operational Admin audit view (ADMIN-03)
    const maskedLogs = logs.map((log: any) => ({
      id: log.id,
      adminId: log.adminId,
      actorRole: log.actorRole || log.admin?.role || 'system',
      action: log.action,
      targetId: log.patientId ? '[MASKED_PATIENT_REF]' : log.targetId,
      maskedSummary: log.maskedSummary || null,
      details: log.patientId ? { redacted: 'Clinical details restricted to treating Doctor' } : log.details,
      ipAddress: log.ipAddress,
      createdAt: log.createdAt,
      admin: log.admin,
    }));

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      logs: maskedLogs,
    };
  }
}

export const auditService = new AuditService();
