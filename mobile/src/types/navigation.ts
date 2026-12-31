export type DoctorTabParamList = {
  Home: undefined;
  AI: {
    conversationId?: string;
    consultationId?: string;
    patientId?: string;
    patientName?: string;
    mode?: 'general' | 'patient';
  } | undefined;
  Patients: { openAdd?: boolean } | undefined;
  Visits: { openStart?: boolean } | undefined;
  Appointments: { openSchedule?: boolean } | undefined;
  More: undefined;
};

export type DoctorStackParamList = {
  DoctorTabs: undefined;
  PatientDetail: { patientId: string; patientName?: string };
  ConsultationDetail: { consultationId: string };
  MedicalLibrary: undefined;
};

export type AdminTabParamList = {
  AdminDashboard: undefined;
  AdminDoctors: { filter?: string; openAdd?: boolean } | undefined;
  AdminKnowledge: { openUpload?: boolean } | undefined;
  AdminAiQuality: undefined;
  AdminReports: undefined;
  AdminActivity: undefined;
};
