export type UserType = 'practitioner' | 'admin';
export type UserRole = 'doctor' | 'admin';
export type LegacyUserRole = UserRole | 'patient' | 'student' | 'researcher' | 'practitioner';
export type AccountStatus = 'active' | 'pending_verification' | 'suspended' | 'decommissioned_patient_account';
export type PreferredLang = 'en' | 'hi' | 'mr';

export interface DoctorProfile {
  id: string;
  userId: string;
  registrationNo?: string;
  specialization?: string;
  qualification?: string;
  verificationStatus: 'pending' | 'verified' | 'suspended';
  clinicName?: string;
  signatureUrl?: string;
  verifiedAt?: Date;
  canVerifyReferences?: boolean;
}

export interface User {
  id: string;
  mobileNumber: string;
  fullName?: string;
  email?: string;
  userType?: string;
  preferredLang: PreferredLang;
  role: LegacyUserRole;
  accountStatus: AccountStatus;
  isActive: boolean;
  profilePhotoUrl?: string;
  notificationPrefs?: Record<string, any>;
  tokenVersion?: number;
  doctorProfile?: DoctorProfile;
  createdAt: Date;
  updatedAt: Date;
}

export interface OtpRecord {
  mobileNumber: string;
  otpHash: string;
  attempts: number;
  expiresAt: Date;
  lastSentAt: Date;
  isUsed: boolean;
}

export interface JwtPayload {
  userId: string;
  mobileNumber: string;
  role: LegacyUserRole;
  doctorId?: string;
  tokenVersion?: number;
}

export interface TwoFactorChallengePayload {
  type: '2fa_pending';
  userId: string;
  mobileNumber: string;
  role: UserRole;
}
