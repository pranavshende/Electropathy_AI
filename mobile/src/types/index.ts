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
  notificationPrefs?: {
    followUpReminders?: boolean;
    pendingReferenceAlerts?: boolean;
  } | null;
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
  lastConsultationAt?: string;
  nextFollowUpAt?: string;
  allergyCount?: number;
  reportCount?: number;
  latestVitals?: {
    bloodPressureSys?: number;
    bloodPressureDia?: number;
    heartRate?: number;
    temperatureC?: number;
    spo2?: number;
  } | null;
}

export interface DoctorDashboardData {
  kpis: {
    totalPatients: number;
    todayConsultations?: number;
    overdueFollowUps?: number;
    pendingFollowUps?: number;
    draftConsultations?: number;
    activeAiThreads?: number;
  };
  recentPatients: DoctorPatientSummary[];
  recentConsultations: any[];
  upcomingFollowUps: any[];
  unreadNotifications: any[];
  recentAiConversations: any[];
}

export interface AdminOverviewData {
  users: {
    total: number;
    active: number;
    inactive: number;
    decommissionedPatients: number;
    newLast7Days: number;
  };
  doctors: {
    total: number;
    verified: number;
    pending: number;
  };
  patients: {
    totalRecords: number;
  };
  consultations: {
    total: number;
  };
  knowledgeBase: {
    totalDocuments: number;
    approved: number;
    awaitingReview: number;
    archived: number;
    totalChunks: number;
  };
  recentActivities: Array<{
    id: string;
    actorRole?: string;
    action: string;
    maskedSummary?: string | null;
    createdAt: string;
    admin?: { fullName?: string; email?: string; role?: string } | null;
  }>;
}
