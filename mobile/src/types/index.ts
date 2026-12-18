export type UserRole = 'doctor' | 'admin';
export type PreferredLang = 'en' | 'hi' | 'mr';

export interface DoctorProfileSummary {
  id: string;
  userId: string;
  registrationNo?: string;
  specialization?: string;
  qualification?: string;
  verificationStatus: 'pending' | 'verified' | 'suspended';
  clinicName?: string;
  canVerifyReferences?: boolean;
}

export interface User {
  id: string;
  mobileNumber: string;
  displayMobile?: string;
  fullName?: string;
  email?: string;
  preferredLang: PreferredLang;
  role: UserRole;
  accountStatus?: string;
  isActive?: boolean;
  doctorProfile?: DoctorProfileSummary | null;
}

export interface AuthResponse {
  success: boolean;
  message?: string;
  requires2FA?: boolean;
  challengeToken?: string;
  maskedMobile?: string;
  devOtp?: string;
  tokens?: {
    accessToken: string;
    refreshToken: string;
  };
  trustedDeviceToken?: string;
  user?: User;
}

export interface DoctorPatientSummary {
  id: string;
  patientCode: string;
  fullName: string;
  age?: number;
  gender?: string;
  phone?: string;
  city?: string;
  isArchived?: boolean;
}

export interface DoctorDashboardData {
  kpis: {
    totalPatients: number;
    todayConsultations?: number;
    overdueFollowUps?: number;
    activeAiThreads?: number;
  };
  recentPatients: DoctorPatientSummary[];
  recentConsultations: any[];
  upcomingFollowUps: any[];
  unreadNotifications: any[];
  recentAiConversations: any[];
}
