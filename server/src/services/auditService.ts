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

  async getLogs(
    page = 1,
    limit = 50,
    filters?: {
      search?: string;
      actorId?: string;
      category?: string;
      dateFrom?: string;
      dateTo?: string;
    }
  ) {
    const skip = (page - 1) * limit;
    const where: any = {};

    if (filters?.actorId && filters.actorId !== 'all') {
      where.adminId = filters.actorId;
    }

    if (filters?.dateFrom || filters?.dateTo) {
      where.createdAt = {};
      if (filters.dateFrom) {
        const from = new Date(filters.dateFrom);
        if (!Number.isNaN(from.getTime())) where.createdAt.gte = from;
      }
      if (filters.dateTo) {
        const to = new Date(filters.dateTo);
        if (!Number.isNaN(to.getTime())) {
          to.setUTCHours(23, 59, 59, 999);
          where.createdAt.lte = to;
        }
      }
    }

    if (filters?.category && filters.category !== 'all') {
      const cat = filters.category.toLowerCase();
      if (cat === 'auth') {
        where.OR = [
          { action: { contains: 'LOGIN', mode: 'insensitive' } },
          { action: { contains: 'PASSWORD', mode: 'insensitive' } },
          { action: { contains: 'OTP', mode: 'insensitive' } },
          { action: { contains: 'REGISTER', mode: 'insensitive' } },
        ];
      } else if (cat === 'doctor') {
        where.action = { contains: 'DOCTOR', mode: 'insensitive' };
      } else if (cat === 'knowledge') {
        where.OR = [
          { action: { contains: 'DATASET', mode: 'insensitive' } },
          { action: { contains: 'KNOWLEDGE', mode: 'insensitive' } },
          { action: { contains: 'REFERENCE', mode: 'insensitive' } },
        ];
      } else if (cat === 'clinical') {
        where.OR = [
          { action: { contains: 'PATIENT', mode: 'insensitive' } },
          { action: { contains: 'CONSULTATION', mode: 'insensitive' } },
          { action: { contains: 'AMEND', mode: 'insensitive' } },
          { action: { contains: 'ARCHIV', mode: 'insensitive' } },
        ];
      } else if (cat === 'settings') {
        where.OR = [
          { action: { contains: 'SETTING', mode: 'insensitive' } },
          { action: { contains: 'PROMPT', mode: 'insensitive' } },
          { action: { contains: 'QUALITY', mode: 'insensitive' } },
        ];
      }
    }

    if (filters?.search?.trim()) {
      const q = filters.search.trim();
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : []),
        {
          OR: [
            { action: { contains: q, mode: 'insensitive' } },
            { maskedSummary: { contains: q, mode: 'insensitive' } },
            { admin: { fullName: { contains: q, mode: 'insensitive' } } },
            { admin: { email: { contains: q, mode: 'insensitive' } } },
          ],
        },
      ];
    }

    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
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
