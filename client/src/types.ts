export type UserType = 'practitioner' | 'admin';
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
  signatureUrl?: string;
  verifiedAt?: string;
  canVerifyReferences?: boolean;
}

export interface User {
  id: string;
  mobileNumber: string;
  displayMobile?: string;
  fullName?: string;
  email?: string;
  userType?: UserType;
  preferredLang: PreferredLang;
  role: UserRole;
  accountStatus?: string;
  isActive?: boolean;
  profilePhotoUrl?: string | null;
  notificationPrefs?: Record<string, any> | null;
  doctorProfile?: DoctorProfileSummary | null;
}

export interface AuthResponse {
  success: boolean;
  message: string;
  requires2FA?: boolean;
  challengeToken?: string;
  maskedMobile?: string;
  role?: UserRole;
  devOtp?: string;
  isSampleOtp?: boolean;
  tokens?: {
    accessToken: string;
    refreshToken: string;
  };
  trustedDeviceToken?: string;
  user?: User;
}

export interface PatientCase {
  id: string;
  practitionerId: string;
  patientId?: string;
  patientName: string;
  age: number;
  gender: 'male' | 'female' | 'other';
  contactNumber: string;
  city: string;
  occupation?: string;
  chiefComplaints: {
    complaint: string;
    duration: string;
    severity: number;
    factors?: string;
  }[];
  presentIllness: {
    description: string;
    previousTreatments?: string;
    responseToTreatment?: string;
  };
  pastMedical: {
    chronicConditions: string[];
    surgeries?: string;
    allergies: string[];
  };
  lifestyle: {
    diet: string;
    sleep: string;
    appetite: string;
    stressLevel: string;
  };
  electropathyDetails?: {
    temperament?: string;
    previousElectropathy?: string;
    notes?: string;
  };
  status: 'draft' | 'submitted' | 'in_review' | 'completed';
  createdAt: string;
}

export interface Message {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  feedback?: string;
  createdAt: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  language: string;
  messageCount: number;
  lastMessage?: { content: string; role: string; createdAt: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminOverview {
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
  consultations?: {
    total: number;
  };
  knowledgeBase: {
    totalDocuments: number;
    approved?: number;
    awaitingReview?: number;
    archived?: number;
    totalChunks: number;
  };
  recentActivities?: AuditLogItem[];
}

export interface AuditLogItem {
  id: string;
  adminId: string;
  actorRole?: string;
  action: string;
  targetId?: string;
  maskedSummary?: string | null;
  details?: any;
  ipAddress?: string;
  createdAt: string;
  admin?: { id: string; fullName: string; email: string; role?: string };
}

// ---------------------------------------------
// Patient Profiling & Medical History Management
// ---------------------------------------------

export interface PatientProfileSummary {
  id: string;
  userId?: string | null;
  fullName: string;
  dateOfBirth?: string | null;
  age?: number | null;
  gender?: string | null;
  phone?: string | null;
  email?: string | null;
  location?: string | null;
  consentStatus: string;
  profileStatus: 'active' | 'needs_review' | 'verified';
  completenessScore: number;
  primarySymptoms: string;
  totalConversations: number;
  lastInteractionAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface PatientSymptomItem {
  id: string;
  patientId: string;
  symptom: string;
  description?: string | null;
  severity?: string | null;
  duration?: string | null;
  onsetDate?: string | null;
  currentStatus: 'active' | 'improving' | 'resolved' | 'worsened' | 'recurred';
  originalLanguage?: string | null;
  originalStatement?: string | null;
  sourceConversationId?: string | null;
  sourceMessageId?: string | null;
  verificationStatus: 'ai_extracted' | 'patient_confirmed' | 'practitioner_verified' | 'needs_review' | 'corrected';
  extractionConfidence: number;
  recordedAt: string;
  updatedAt: string;
}

export interface PatientMedicalHistoryItem {
  id: string;
  patientId: string;
  condition: string;
  description?: string | null;
  status: 'current' | 'historical' | 'family_history' | 'resolved';
  onsetDate?: string | null;
  sourceConversationId?: string | null;
  sourceMessageId?: string | null;
  originalStatement?: string | null;
  verificationStatus: 'ai_extracted' | 'patient_confirmed' | 'practitioner_verified' | 'needs_review' | 'corrected';
  extractionConfidence: number;
  recordedAt: string;
  updatedAt: string;
}

export interface PatientMedicationItem {
  id: string;
  patientId: string;
  medicationName: string;
  condition?: string | null;
  dosage?: string | null;
  frequency?: string | null;
  duration?: string | null;
  medicationStatus: 'current' | 'previous' | 'stopped' | 'adverse_reaction';
  sideEffects?: string | null;
  treatmentOutcome?: string | null;
  sourceConversationId?: string | null;
  sourceMessageId?: string | null;
  originalStatement?: string | null;
  verificationStatus: 'ai_extracted' | 'patient_confirmed' | 'practitioner_verified' | 'needs_review' | 'corrected';
  recordedAt: string;
  updatedAt: string;
}

export interface PatientAllergyItem {
  id: string;
  patientId: string;
  allergen: string;
  reaction?: string | null;
  severity?: string | null;
  sourceConversationId?: string | null;
  sourceMessageId?: string | null;
  originalStatement?: string | null;
  verificationStatus: string;
  recordedAt: string;
  updatedAt: string;
}

export interface PatientLifestyleItem {
  id: string;
  patientId: string;
  diet?: string | null;
  sleep?: string | null;
  physicalActivity?: string | null;
  substanceUse?: string | null;
  stressFactors?: string | null;
  sourceConversationId?: string | null;
  recordedAt: string;
  updatedAt: string;
}

export interface PatientObservationItem {
  id: string;
  patientId: string;
  category: string;
  extractedInformation: any;
  originalStatement: string;
  language: string;
  sourceConversationId: string;
  sourceMessageId?: string | null;
  confidence: number;
  verificationStatus: 'ai_extracted' | 'patient_confirmed' | 'practitioner_verified' | 'needs_review' | 'corrected';
  verificationNote?: string | null;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientTimelineEventItem {
  id: string;
  patientId: string;
  eventType: string;
  title: string;
  description: string;
  fieldName?: string | null;
  previousValue?: any;
  updatedValue?: any;
  sourceConversationId?: string | null;
  sourceMessageId?: string | null;
  createdAt: string;
}

export interface PatientProfileDetail {
  profile: PatientProfileSummary;
  symptoms: PatientSymptomItem[];
  medications: PatientMedicationItem[];
  medicalHistory: PatientMedicalHistoryItem[];
  allergies: PatientAllergyItem[];
  lifestyle: PatientLifestyleItem | null;
  observations: PatientObservationItem[];
  timeline: PatientTimelineEventItem[];
  conversations?: ConversationSummary[];
}

// ---------------------------------------------
// Phase 2: Doctor-Managed Standalone Patients, Vitals & Documents
// ---------------------------------------------

export interface ClinicalObservationItem {
  id: string;
  patientId: string;
  consultationId?: string | null;
  bloodPressureSys?: number | null;
  bloodPressureDia?: number | null;
  heartRate?: number | null;
  temperatureC?: number | null;
  spo2?: number | null;
  heightCm?: number | null;
  weightKg?: number | null;
  bmi?: number | null;
  labFindings?: any;
  additionalFindings?: string | null;
  recordedAt: string;
}

export interface MedicalDocumentItem {
  id: string;
  patientId: string;
  consultationId?: string | null;
  fileName: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  documentType: string;
  notes?: string | null;
  uploadedAt: string;
}

export interface DoctorPatientSummary {
  id: string;
  patientCode: string;
  fullName: string;
  dateOfBirth?: string | null;
  age?: number | null;
  gender?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  city?: string | null;
  occupation?: string | null;
  consentStatus: string;
  isArchived?: boolean;
  archivedAt?: string | null;
  archiveReason?: string | null;
  createdAt: string;
  updatedAt: string;
  clinicalObservations?: ClinicalObservationItem[];
  allergies?: { id: string; allergen: string; severity?: string | null }[];
  _count?: {
    medicalDocuments: number;
    legacyCases: number;
    symptoms: number;
  };
}

export interface DoctorPatientProfile extends DoctorPatientSummary {
  consentRecords: {
    id: string;
    consentType: string;
    granted: boolean;
    notes?: string | null;
    recordedAt: string;
  }[];
  clinicalObservations: ClinicalObservationItem[];
  medicalDocuments: (MedicalDocumentItem & {
    aiAnalysisStatus?: string | null;
    aiAnalysisResult?: any;
    aiAnalyzedAt?: string | null;
  })[];
  clinicalAmendments?: Array<{
    id: string;
    entityType: string;
    entityId: string;
    reason: string;
    previousData: any;
    newData: any;
    version: number;
    createdAt: string;
  }>;
  symptoms: PatientSymptomItem[];
  medicalHistory: PatientMedicalHistoryItem[];
  medications: PatientMedicationItem[];
  allergies: PatientAllergyItem[];
  lifestyles: PatientLifestyleItem[];
  timelineEvents: PatientTimelineEventItem[];
  legacyCases: PatientCase[];
  legacyConversations: any[];
}

// ---------------------------------------------
// Phase 3: Consultations, Confirmed Diagnoses, Treatment Plans, Follow-Ups
// ---------------------------------------------

export interface ConfirmedDiagnosisItem {
  id: string;
  consultationId: string;
  diagnosisName: string;
  icdOrCategoryCode?: string | null;
  clinicalJustification?: string | null;
  supersedesId?: string | null;
  confirmedAt: string;
}

export interface TreatmentItemRecord {
  id: string;
  category: 'evidence_based_medical' | 'electropathy_remedy' | 'lifestyle' | 'supportive' | string;
  itemName: string;
  remedyCode?: string | null;
  dilution?: string | null;
  dosage?: string | null;
  frequency?: string | null;
  duration?: string | null;
  evidenceLevel?: string | null;
  contraindications?: string | null;
  sourceCitation?: string | null;
  doctorAction: 'accepted' | 'modified' | 'rejected' | string;
}

export interface TreatmentPlanRecord {
  id: string;
  consultationId: string;
  approvalStatus: 'ai_draft' | 'doctor_modified' | 'doctor_approved' | 'rejected' | string;
  doctorModificationReason?: string | null;
  monitoringNotes?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  items: TreatmentItemRecord[];
}

export interface InvestigationRecord {
  id: string;
  testName: string;
  rationale?: string | null;
  urgency: string;
  status: string;
  resultSummary?: string | null;
  units?: string | null;
  referenceRange?: string | null;
  attachmentDocumentId?: string | null;
  supersededById?: string | null;
  amendedAt?: string | null;
  orderedAt: string;
  completedAt?: string | null;
}

export interface FollowUpRecord {
  id: string;
  consultationId?: string | null;
  patientId: string;
  appointmentType?: 'appointment' | 'follow_up' | string;
  scheduledDate: string;
  scheduledTime?: string | null;
  purpose: string;
  instructions?: string | null;
  notes?: string | null;
  status: string;
  patient?: { id: string; patientCode: string; fullName: string; phone?: string | null };
  consultation?: { id: string; chiefComplaint?: string | null; outcomeStatus?: string | null } | null;
}

export interface NotificationRecord {
  id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  dueAt?: string | null;
  createdAt: string;
}

export interface ConsultationDetail {
  id: string;
  patientId: string;
  doctorId: string;
  status: 'draft' | 'in_progress' | 'completed' | string;
  chiefComplaint?: string | null;
  clinicalNotes?: string | null;
  aiSummary?: string | null;
  provisionalDiagnosis?: string | null;
  outcomeStatus: string;
  visitDate: string;
  completedAt?: string | null;
  version?: number;
  lastAutosavedAt?: string | null;
  patient: DoctorPatientProfile;
  clinicalObservations: ClinicalObservationItem[];
  confirmedDiagnoses: ConfirmedDiagnosisItem[];
  treatmentPlans: TreatmentPlanRecord[];
  investigations: InvestigationRecord[];
  followUps: FollowUpRecord[];
}

export interface DoctorDashboardData {
  kpis: {
    totalPatients: number;
    todaysConsultations: number;
    upcomingFollowUps: number;
    overdueFollowUps?: number;
    pendingDrafts: number;
    newRegistrations7d: number;
    pendingLibraryReviews?: number;
  };
  recentPatients?: any[];
  recentConsultations: any[];
  upcomingFollowUps: FollowUpRecord[];
  unreadNotifications: NotificationRecord[];
  recentAiConversations?: any[];
}

export type GraphRagModeOption = 'auto' | 'local' | 'global' | 'drift';
export type GraphRagRolloutMode = 'on' | 'shadow' | 'off';

export interface GraphNodeDto {
  id: string;
  canonicalName: string;
  normalizedKey?: string;
  entityType: string;
  description?: string | null;
  aliases?: string[];
  evidenceClass: string;
  reviewStatus?: string;
  degree: number;
  hopDistance?: number;
  relevanceScore?: number;
}

export interface GraphEdgeDto {
  id: string;
  sourceEntityId: string;
  targetEntityId: string;
  relationType: string;
  description?: string | null;
  weight: number;
  confidence?: number;
  evidenceClass: string;
  reviewStatus?: string;
}

export interface GraphPathStepDto {
  entityId?: string;
  entityName: string;
  entityType: string;
  relationToNext?: string;
}

export interface GraphPathDto {
  nodes: GraphPathStepDto[];
  hops: number;
  score: number;
  evidenceClass: string;
  summary: string;
}

export interface GraphSubgraphResponse {
  success: boolean;
  activeGraphVersion: number;
  source?: string;
  nodes: GraphNodeDto[];
  edges: GraphEdgeDto[];
  graphPaths: GraphPathDto[];
}

export interface GraphEntityDetailResponse {
  success: boolean;
  source?: string;
  entity: GraphNodeDto;
  outgoingRelations: Array<GraphEdgeDto & { targetEntity?: { id: string; canonicalName: string; entityType: string }; targetName?: string }>;
  incomingRelations: Array<GraphEdgeDto & { sourceEntity?: { id: string; canonicalName: string; entityType: string }; sourceName?: string }>;
  claims: Array<{ id: string; statement: string; evidenceClass: string; confidence?: number }>;
  linkedChunks: Array<{ id: string; collectionType: string; evidenceClass: string; citation: string; snippet: string }>;
  communities: Array<{ id: string; communityKey: string; level: number; evidenceScope: string }>;
}

export interface GraphIndexJobItem {
  id?: string;
  jobId?: string;
  triggerType?: string;
  mode?: 'incremental' | 'full_leiden';
  status: 'running' | 'completed' | 'failed';
  graphVersion?: number;
  activeGraphVersion?: number;
  tokensUsed?: number;
  estimatedCostUsd?: number;
  startedAt?: string;
  completedAt?: string | null;
  errorMessage?: string | null;
  stats?: Record<string, any>;
}
