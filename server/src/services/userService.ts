import bcrypt from 'bcryptjs';
import { prisma } from '../db/prisma.js';
import { User, PreferredLang, AccountStatus } from '../types/index.js';
import { normalizePhoneNumber } from '../utils/phone.js';

function mapUserRecord(user: any): User {
  const normalizedRole = user.role === 'practitioner' ? 'doctor' : user.role;
  return {
    id: user.id,
    mobileNumber: user.mobileNumber,
    fullName: user.fullName || undefined,
    email: user.email || undefined,
    userType: user.userType || undefined,
    preferredLang: (user.preferredLang || 'en') as PreferredLang,
    role: normalizedRole as any,
    accountStatus: (user.accountStatus || 'active') as AccountStatus,
    isActive: user.isActive,
    profilePhotoUrl: user.profilePhotoUrl || undefined,
    notificationPrefs: user.notificationPrefs || undefined,
    tokenVersion: user.tokenVersion ?? 1,
    doctorProfile: user.doctorProfile
      ? {
          id: user.doctorProfile.id,
          userId: user.doctorProfile.userId,
          registrationNo: user.doctorProfile.registrationNo || undefined,
          specialization: user.doctorProfile.specialization || undefined,
          qualification: user.doctorProfile.qualification || undefined,
          verificationStatus: user.doctorProfile.verificationStatus,
          clinicName: user.doctorProfile.clinicName || undefined,
          signatureUrl: user.doctorProfile.signatureUrl || undefined,
          verifiedAt: user.doctorProfile.verifiedAt || undefined,
          canVerifyReferences: Boolean(user.doctorProfile.canVerifyReferences),
        }
      : undefined,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

class UserService {
  async findByMobile(mobileNumber: string): Promise<User | null> {
    const norm = normalizePhoneNumber(mobileNumber);
    if (!norm.isValid) return null;

    let user = await prisma.user.findFirst({
      where: {
        OR: [{ mobileNumber: norm.e164 }, { mobileNumber: norm.national10Digit }],
      },
      include: { doctorProfile: true },
    });

    if (!user) return null;

    if (user.mobileNumber !== norm.e164) {
      try {
        user = await prisma.user.update({
          where: { id: user.id },
          data: { mobileNumber: norm.e164 },
          include: { doctorProfile: true },
        });
      } catch {
        // Ignore unique constraint race
      }
    }

    return mapUserRecord(user);
  }

  async findByIdentifier(identifier: string) {
    const trimmed = identifier.trim();
    if (!trimmed) return null;

    if (trimmed.includes('@')) {
      return prisma.user.findFirst({
        where: { email: trimmed.toLowerCase() },
        include: { doctorProfile: true },
      });
    }

    const norm = normalizePhoneNumber(trimmed);
    if (!norm.isValid) {
      return prisma.user.findFirst({
        where: { email: trimmed.toLowerCase() },
        include: { doctorProfile: true },
      });
    }

    return prisma.user.findFirst({
      where: {
        OR: [{ mobileNumber: norm.e164 }, { mobileNumber: norm.national10Digit }],
      },
      include: { doctorProfile: true },
    });
  }

  async findById(id: string): Promise<User | null> {
    const user = await prisma.user.findUnique({
      where: { id },
      include: { doctorProfile: true },
    });
    if (!user) return null;
    return mapUserRecord(user);
  }

  async findByEmail(email: string) {
    return prisma.user.findFirst({
      where: { email: email.toLowerCase().trim() },
      include: { doctorProfile: true },
    });
  }

  /**
   * Safe self-profile update: strictly blocks any role or userType escalation!
   */
  async updateProfile(
    userId: string,
    updates: {
      fullName?: string;
      email?: string;
      preferredLang?: PreferredLang;
      passwordHash?: string;
      profilePhotoUrl?: string | null;
      notificationPrefs?: Record<string, any>;
      clinicName?: string;
      specialization?: string;
    }
  ): Promise<User> {
    const dataToUpdate: any = {};
    if (updates.fullName !== undefined) dataToUpdate.fullName = updates.fullName;
    if (updates.email !== undefined) dataToUpdate.email = updates.email.toLowerCase();
    if (updates.passwordHash !== undefined) dataToUpdate.passwordHash = updates.passwordHash;
    if (updates.preferredLang !== undefined) dataToUpdate.preferredLang = updates.preferredLang;
    if (updates.profilePhotoUrl !== undefined) dataToUpdate.profilePhotoUrl = updates.profilePhotoUrl;
    if (updates.notificationPrefs !== undefined) dataToUpdate.notificationPrefs = updates.notificationPrefs;

    const doctorUpdate: any = {};
    if (updates.clinicName !== undefined) doctorUpdate.clinicName = updates.clinicName;
    if (updates.specialization !== undefined) doctorUpdate.specialization = updates.specialization;

    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...dataToUpdate,
        ...(Object.keys(doctorUpdate).length > 0
          ? { doctorProfile: { update: doctorUpdate } }
          : {}),
      },
      include: { doctorProfile: true },
    });

    return mapUserRecord(user);
  }

  /**
   * Admin-only Doctor onboarding (ADMIN-02: No public self-registration).
   */
  async createDoctorByAdmin(params: {
    fullName: string;
    email: string;
    mobileNumber: string;
    password: string;
    registrationNo?: string;
    specialization?: string;
    qualification?: string;
    clinicName?: string;
    verifiedByAdminId: string;
    autoVerify?: boolean;
    canVerifyReferences?: boolean;
  }): Promise<User> {
    const norm = normalizePhoneNumber(params.mobileNumber);
    if (!norm.isValid) {
      throw new Error(norm.error || 'Valid 10-digit Indian mobile number is required for 2FA.');
    }

    const emailLower = params.email.toLowerCase().trim();
    const existing = await prisma.user.findFirst({
      where: {
        OR: [{ mobileNumber: norm.e164 }, { email: emailLower }],
      },
    });
    if (existing) {
      throw new Error('An account with this mobile number or email already exists.');
    }

    const passwordHash = await bcrypt.hash(params.password, 12);
    // Security default: newly provisioned doctor accounts require explicit Admin verification
    const isVerified = params.autoVerify === true;

    const created = await prisma.user.create({
      data: {
        mobileNumber: norm.e164,
        email: emailLower,
        fullName: params.fullName.trim(),
        passwordHash,
        role: 'doctor',
        userType: 'practitioner',
        accountStatus: isVerified ? 'active' : 'pending_verification',
        isActive: true,
        preferredLang: 'en',
        doctorProfile: {
          create: {
            registrationNo: params.registrationNo?.trim() || null,
            specialization: params.specialization?.trim() || 'Electropathy',
            qualification: params.qualification?.trim() || null,
            clinicName: params.clinicName?.trim() || null,
            verificationStatus: isVerified ? 'verified' : 'pending',
            verifiedAt: isVerified ? new Date() : null,
            verifiedByAdminId: isVerified ? params.verifiedByAdminId : null,
            canVerifyReferences: Boolean(params.canVerifyReferences),
          },
        },
      },
      include: { doctorProfile: true },
    });

    return mapUserRecord(created);
  }

  async setReviewerPermission(doctorId: string, canVerifyReferences: boolean) {
    return prisma.doctor.update({
      where: { id: doctorId },
      data: { canVerifyReferences },
      include: {
        user: {
          select: { id: true, fullName: true, email: true, role: true },
        },
      },
    });
  }

  async verifyDoctorAccount(doctorId: string, adminId: string, status: 'verified' | 'pending' | 'suspended') {
    const doctor = await prisma.doctor.update({
      where: { id: doctorId },
      data: {
        verificationStatus: status,
        verifiedAt: status === 'verified' ? new Date() : null,
        verifiedByAdminId: status === 'verified' ? adminId : null,
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            mobileNumber: true,
            role: true,
            isActive: true,
            accountStatus: true,
          },
        },
      },
    });

    await prisma.user.update({
      where: { id: doctor.userId },
      data: {
        accountStatus: status === 'verified' ? 'active' : status === 'suspended' ? 'suspended' : 'pending_verification',
        isActive: status !== 'suspended',
      },
    });

    return doctor;
  }

  /**
   * Paginated clinician/account list for Operational Admin Console (no clinical PII).
   */
  async getUsersForAdmin(params: { search?: string; status?: string; role?: string; page?: number; limit?: number }) {
    const page = params.page || 1;
    const limit = Math.min(params.limit || 20, 100);
    const skip = (page - 1) * limit;

    const where: any = {};

    if (params.search) {
      where.OR = [
        { fullName: { contains: params.search, mode: 'insensitive' } },
        { mobileNumber: { contains: params.search } },
        { email: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    if (params.status === 'active') where.isActive = true;
    if (params.status === 'inactive') where.isActive = false;
    if (params.role) where.role = params.role;

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          mobileNumber: true,
          fullName: true,
          email: true,
          role: true,
          accountStatus: true,
          isActive: true,
          preferredLang: true,
          createdAt: true,
          updatedAt: true,
          doctorProfile: {
            select: {
              id: true,
              registrationNo: true,
              specialization: true,
              qualification: true,
              verificationStatus: true,
              clinicName: true,
              verifiedAt: true,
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
      users,
    };
  }

  async setUserActiveStatus(userId: string, isActive: boolean) {
    return prisma.user.update({
      where: { id: userId },
      data: {
        isActive,
        accountStatus: isActive ? 'active' : 'suspended',
      },
      select: {
        id: true,
        mobileNumber: true,
        fullName: true,
        email: true,
        role: true,
        accountStatus: true,
        isActive: true,
      },
    });
  }

  async setPassword(userId: string, plainPassword: string): Promise<void> {
    const passwordHash = await bcrypt.hash(plainPassword, 12);
    await prisma.user.update({
      where: { id: userId },
      data: { passwordHash },
    });
  }
}

export const userService = new UserService();
