import { AuthResponse, User, PatientCase, AdminOverview, AuditLogItem } from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

class ApiService {
  private refreshPromise: Promise<boolean> | null = null;

  private getAccessToken(preferAdmin = false): string | null {
    if (preferAdmin) {
      return localStorage.getItem('electropathy_admin_token') || localStorage.getItem('electropathy_token');
    }
    return localStorage.getItem('electropathy_token') || localStorage.getItem('electropathy_admin_token');
  }

  private getHeaders(preferAdmin = false): HeadersInit {
    const token = this.getAccessToken(preferAdmin);
    const headers: HeadersInit = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  private clearTokens(): void {
    localStorage.removeItem('electropathy_token');
    localStorage.removeItem('electropathy_refresh_token');
    localStorage.removeItem('electropathy_admin_token');
  }

  private async tryRefreshSession(): Promise<boolean> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      const refreshToken = localStorage.getItem('electropathy_refresh_token');
      if (!refreshToken) return false;

      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });

        if (!res.ok) {
          this.clearTokens();
          return false;
        }

        const data = await res.json();
        if (data.success && data.tokens?.accessToken) {
          localStorage.setItem('electropathy_token', data.tokens.accessToken);
          if (data.tokens.refreshToken) {
            localStorage.setItem('electropathy_refresh_token', data.tokens.refreshToken);
          }
          if (data.user?.role === 'admin') {
            localStorage.setItem('electropathy_admin_token', data.tokens.accessToken);
          }
          return true;
        }
        this.clearTokens();
        return false;
      } catch {
        return false;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  /**
   * Authenticated fetch with automatic single-flight 401 refresh retry
   */
  private async fetchWithAuth(path: string, init: RequestInit = {}, preferAdmin = false): Promise<Response> {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: {
        ...this.getHeaders(preferAdmin),
        ...(init.headers || {}),
      },
    });

    if (res.status === 401) {
      const refreshed = await this.tryRefreshSession();
      if (refreshed) {
        return fetch(`${API_BASE_URL}${path}`, {
          ...init,
          headers: {
            ...this.getHeaders(preferAdmin),
            ...(init.headers || {}),
          },
        });
      }
    }

    return res;
  }

  // --- Clinical Auth & 2FA (Doctor & Admin Only) ---

  async loginWithPassword(
    identifier: string,
    password: string,
    portal: 'doctor' | 'admin' = 'doctor'
  ): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier, password, portal }),
    });
    return res.json();
  }

  async verify2fa(challengeToken: string, otp: string): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/verify-2fa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeToken, otp }),
    });
    const data: AuthResponse = await res.json();
    if (data.success && data.tokens?.accessToken) {
      localStorage.setItem('electropathy_token', data.tokens.accessToken);
      if (data.tokens.refreshToken) {
        localStorage.setItem('electropathy_refresh_token', data.tokens.refreshToken);
      }
      if (data.user?.role === 'admin') {
        localStorage.setItem('electropathy_admin_token', data.tokens.accessToken);
      }
    }
    return data;
  }

  async resend2fa(challengeToken: string): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/resend-2fa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeToken }),
    });
    return res.json();
  }

  async adminLogin(email: string, password: string): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    return res.json();
  }

  async updateProfile(data: {
    fullName?: string;
    email?: string;
    preferredLang?: string;
    password?: string;
  }): Promise<{ success: boolean; user?: User; message?: string }> {
    const res = await this.fetchWithAuth('/auth/profile', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.json();
  }

  async getMe(): Promise<{ success: boolean; user?: User; message?: string }> {
    const token = this.getAccessToken();
    if (!token) return { success: false };

    try {
      const res = await this.fetchWithAuth('/auth/me', { method: 'GET' });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          this.clearTokens();
        }
        return { success: false };
      }
      return res.json();
    } catch {
      return { success: false };
    }
  }

  async logout(): Promise<void> {
    const token = this.getAccessToken();
    try {
      if (token) {
        await fetch(`${API_BASE_URL}/auth/logout`, {
          method: 'POST',
          headers: this.getHeaders(),
        });
      }
    } finally {
      this.clearTokens();
    }
  }

  // --- Doctor-Only Patient Cases & Clinical CDSS APIs (/api/doctor/* & /api/patients/*) ---

  async createPatientCase(caseData: any): Promise<{ success: boolean; case: PatientCase; message?: string }> {
    const res = await this.fetchWithAuth('/patients', {
      method: 'POST',
      body: JSON.stringify(caseData),
    });
    return res.json();
  }

  async getPatientCases(): Promise<{ success: boolean; cases: PatientCase[]; count: number }> {
    const res = await this.fetchWithAuth('/patients', { method: 'GET' });
    return res.json();
  }

  async getPatientCaseById(id: string): Promise<{ success: boolean; case: PatientCase }> {
    const res = await this.fetchWithAuth(`/patients/${id}`, { method: 'GET' });
    return res.json();
  }

  async updatePatientCase(id: string, data: any): Promise<{ success: boolean; case: PatientCase; message?: string }> {
    const res = await this.fetchWithAuth(`/patients/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    return res.json();
  }

  async adminChat(data: { query: string; patientId?: string }) {
    const res = await this.fetchWithAuth('/doctor/chat', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.json();
  }

  async searchAdminPatients(q = '', limit = 10) {
    const query = new URLSearchParams({ q, limit: String(limit) }).toString();
    const res = await this.fetchWithAuth(`/doctor/patients/search?${query}`, { method: 'GET' });
    return res.json();
  }

  async getAdminPatientSummary(patientId: string) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/summary`, { method: 'GET' });
    return res.json();
  }

  async getAdminKnowledge(page = 1, limit = 50) {
    const res = await this.fetchWithAuth(`/doctor/knowledge?page=${page}&limit=${limit}`, { method: 'GET' });
    return res.json();
  }

  async evaluateProtocol(data: { freeTextQuery?: string; patientInput?: any; severity?: number }) {
    const res = await this.fetchWithAuth('/doctor/protocol/evaluate', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.json();
  }

  async getMappingMatrix() {
    const res = await this.fetchWithAuth('/doctor/protocol/matrix', { method: 'GET' });
    return res.json();
  }

  async getDualTableStats() {
    const res = await this.fetchWithAuth('/doctor/protocol/dual-table-stats', { method: 'GET' });
    return res.json();
  }

  async adminGetPatientProfiles(params: {
    search?: string;
    status?: string;
    minAge?: number;
    maxAge?: number;
    symptom?: string;
    page?: number;
    limit?: number;
  }) {
    const query = new URLSearchParams({
      search: params.search || '',
      status: params.status || '',
      minAge: params.minAge !== undefined ? String(params.minAge) : '',
      maxAge: params.maxAge !== undefined ? String(params.maxAge) : '',
      symptom: params.symptom || '',
      page: String(params.page || 1),
      limit: String(params.limit || 15),
    }).toString();

    const res = await this.fetchWithAuth(`/doctor/patient-profiles?${query}`, { method: 'GET' });
    return res.json();
  }

  async adminGetPatientProfileDetails(patientId: string) {
    const res = await this.fetchWithAuth(`/doctor/patient-profiles/${patientId}`, { method: 'GET' });
    return res.json();
  }

  async adminVerifyPatientObservation(patientId: string, obsId: string, status: string, note?: string) {
    const res = await this.fetchWithAuth(`/doctor/patient-profiles/${patientId}/observations/${obsId}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ status, note }),
    });
    return res.json();
  }

  async adminUpdatePatientProfile(patientId: string, data: any) {
    const res = await this.fetchWithAuth(`/doctor/patient-profiles/${patientId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
    return res.json();
  }

  async adminReExtractPatientProfile(patientId: string) {
    const res = await this.fetchWithAuth(`/doctor/patient-profiles/${patientId}/re-extract`, {
      method: 'POST',
    });
    return res.json();
  }

  // --- Phase 2: Doctor-Managed Patient Directory, Vitals & Encrypted Documents ---

  async getDoctorPatients(params: { search?: string; gender?: string; page?: number; limit?: number } = {}) {
    const query = new URLSearchParams({
      search: params.search || '',
      gender: params.gender || 'all',
      page: String(params.page || 1),
      limit: String(params.limit || 15),
    }).toString();
    const res = await this.fetchWithAuth(`/doctor/patients?${query}`, { method: 'GET' });
    return res.json();
  }

  async registerDoctorPatient(payload: any) {
    const res = await this.fetchWithAuth('/doctor/patients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  async getDoctorPatientProfile(patientId: string) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}`, { method: 'GET' });
    return res.json();
  }

  async updateDoctorPatient(patientId: string, updates: any) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    return res.json();
  }

  async recordPatientVitals(patientId: string, vitals: any) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/vitals`, {
      method: 'POST',
      body: JSON.stringify(vitals),
    });
    return res.json();
  }

  async addPatientMedicalHistory(patientId: string, entry: any) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/medical-history`, {
      method: 'POST',
      body: JSON.stringify(entry),
    });
    return res.json();
  }

  async addPatientAllergy(patientId: string, entry: any) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/allergies`, {
      method: 'POST',
      body: JSON.stringify(entry),
    });
    return res.json();
  }

  async addPatientMedication(patientId: string, entry: any) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/medications`, {
      method: 'POST',
      body: JSON.stringify(entry),
    });
    return res.json();
  }

  async uploadPatientDocument(patientId: string, file: File, documentType = 'lab_report', notes = '') {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('documentType', documentType);
    if (notes) formData.append('notes', notes);

    const token = this.getAccessToken(false);
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    let res = await fetch(`${API_BASE_URL}/doctor/patients/${patientId}/documents`, {
      method: 'POST',
      headers,
      body: formData,
    });

    if (res.status === 401 && (await this.tryRefreshSession())) {
      const nextToken = this.getAccessToken(false);
      const retryHeaders: Record<string, string> = {};
      if (nextToken) retryHeaders['Authorization'] = `Bearer ${nextToken}`;
      res = await fetch(`${API_BASE_URL}/doctor/patients/${patientId}/documents`, {
        method: 'POST',
        headers: retryHeaders,
        body: formData,
      });
    }

    return res.json();
  }

  async fetchDoctorDocumentBlobUrl(docId: string): Promise<string> {
    const token = this.getAccessToken(false);
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    let res = await fetch(`${API_BASE_URL}/doctor/documents/${docId}`, {
      method: 'GET',
      headers,
    });

    if (res.status === 401 && (await this.tryRefreshSession())) {
      const nextToken = this.getAccessToken(false);
      const retryHeaders: Record<string, string> = {};
      if (nextToken) retryHeaders['Authorization'] = `Bearer ${nextToken}`;
      res = await fetch(`${API_BASE_URL}/doctor/documents/${docId}`, {
        method: 'GET',
        headers: retryHeaders,
      });
    }

    if (!res.ok) {
      throw new Error('Unauthorized or failed to download clinical document.');
    }

    const blob = await res.blob();
    return URL.createObjectURL(blob);
  }

  // --- Operational Administrator APIs (Non-Clinical Governance Only) ---

  async adminGetOverview(): Promise<{ success: boolean; overview: AdminOverview; message?: string }> {
    const res = await this.fetchWithAuth('/admin/overview', { method: 'GET' }, true);
    return res.json();
  }

  async adminGetDoctors(status = '') {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    const res = await this.fetchWithAuth(`/admin/doctors${query}`, { method: 'GET' }, true);
    return res.json();
  }

  async adminCreateDoctor(data: {
    fullName: string;
    email: string;
    mobileNumber: string;
    password: string;
    registrationNo?: string;
    specialization?: string;
    qualification?: string;
    clinicName?: string;
  }) {
    const res = await this.fetchWithAuth(
      '/admin/doctors',
      {
        method: 'POST',
        body: JSON.stringify(data),
      },
      true
    );
    return res.json();
  }

  async adminVerifyDoctor(doctorId: string, verificationStatus: 'verified' | 'pending' | 'suspended') {
    const res = await this.fetchWithAuth(
      `/admin/doctors/${doctorId}/verify`,
      {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus }),
      },
      true
    );
    return res.json();
  }

  async adminGetUsers(params: { search?: string; status?: string; role?: string; page?: number; limit?: number }) {
    const query = new URLSearchParams({
      search: params.search || '',
      status: params.status || '',
      role: params.role || '',
      page: String(params.page || 1),
      limit: String(params.limit || 20),
    }).toString();

    const res = await this.fetchWithAuth(`/admin/users?${query}`, { method: 'GET' }, true);
    return res.json();
  }

  async adminGetUserDetails(userId: string) {
    const res = await this.fetchWithAuth(`/admin/users/${userId}`, { method: 'GET' }, true);
    return res.json();
  }

  async adminUpdateUserStatus(userId: string, isActive: boolean) {
    const res = await this.fetchWithAuth(
      `/admin/users/${userId}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      },
      true
    );
    return res.json();
  }

  async adminGetAuditLogs(
    page = 1,
    limit = 50
  ): Promise<{ success: boolean; logs: AuditLogItem[]; total: number; totalPages: number }> {
    const res = await this.fetchWithAuth(`/admin/audit-logs?page=${page}&limit=${limit}`, { method: 'GET' }, true);
    return res.json();
  }

  // --- Phase 3: Doctor Dashboard, Consultations, Diagnoses, Treatment Plans & Follow-Ups ---

  async getDoctorDashboard() {
    const res = await this.fetchWithAuth('/doctor/dashboard', { method: 'GET' });
    return res.json();
  }

  async listPatientConsultations(patientId: string) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/consultations`, { method: 'GET' });
    return res.json();
  }

  async startConsultation(patientId: string, payload: { chiefComplaint?: string; status?: string; clinicalNotes?: string } = {}) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/consultations`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  async getConsultation(consultationId: string) {
    const res = await this.fetchWithAuth(`/doctor/consultations/${consultationId}`, { method: 'GET' });
    return res.json();
  }

  async updateConsultation(consultationId: string, updates: any) {
    const res = await this.fetchWithAuth(`/doctor/consultations/${consultationId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    return res.json();
  }

  async compareConsultations(patientId: string, a: string, b: string) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/consultations/compare?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`, {
      method: 'GET',
    });
    return res.json();
  }

  async confirmDiagnosis(consultationId: string, payload: any) {
    const res = await this.fetchWithAuth(`/doctor/consultations/${consultationId}/confirm-diagnosis`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  async saveTreatmentPlan(consultationId: string, payload: any) {
    const res = await this.fetchWithAuth(`/doctor/consultations/${consultationId}/treatment-plan`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  async addInvestigation(consultationId: string, payload: any) {
    const res = await this.fetchWithAuth(`/doctor/consultations/${consultationId}/investigations`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  async scheduleFollowUp(consultationId: string, payload: { scheduledDate: string; purpose: string; instructions?: string }) {
    const res = await this.fetchWithAuth(`/doctor/consultations/${consultationId}/follow-ups`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  async listFollowUps(status = 'all') {
    const res = await this.fetchWithAuth(`/doctor/follow-ups?status=${encodeURIComponent(status)}`, { method: 'GET' });
    return res.json();
  }

  async updateFollowUpStatus(followUpId: string, status: string) {
    const res = await this.fetchWithAuth(`/doctor/follow-ups/${followUpId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    return res.json();
  }

  async markNotificationRead(notificationId: string) {
    const res = await this.fetchWithAuth(`/doctor/notifications/${notificationId}/read`, { method: 'PATCH' });
    return res.json();
  }

  async getConsultationReport(consultationId: string) {
    const res = await this.fetchWithAuth(`/doctor/consultations/${consultationId}/report`, { method: 'GET' });
    return res.json();
  }

  // --- Phase 4: Dual-Mode AI Clinical Copilot & Confirmation-Gated Extraction ---

  async sendConsultationAiMessage(consultationId: string, query: string, preferredLang = 'en') {
    const res = await this.fetchWithAuth(`/doctor/consultations/${consultationId}/ai/message`, {
      method: 'POST',
      body: JSON.stringify({ query, preferredLang }),
    });
    return res.json();
  }

  async getConsultationAiHistory(consultationId: string) {
    const res = await this.fetchWithAuth(`/doctor/consultations/${consultationId}/ai/history`, {
      method: 'GET',
    });
    return res.json();
  }

  async reviewPendingExtraction(
    consultationId: string,
    extractionId: string,
    action: 'confirm' | 'reject',
    editedData?: any
  ) {
    const res = await this.fetchWithAuth(
      `/doctor/consultations/${consultationId}/ai/extractions/${extractionId}/confirm`,
      {
        method: 'POST',
        body: JSON.stringify({ action, editedData }),
      }
    );
    return res.json();
  }

  async promoteDifferentialToConfirmed(consultationId: string, ddxId: string, clinicalJustification?: string) {
    const res = await this.fetchWithAuth(`/doctor/consultations/${consultationId}/ddx/${ddxId}/promote`, {
      method: 'POST',
      body: JSON.stringify({ clinicalJustification }),
    });
    return res.json();
  }

  async sendGeneralKnowledgeQuery(query: string, preferredLang = 'en', aiConversationId?: string) {
    const res = await this.fetchWithAuth('/doctor/ai/general-knowledge', {
      method: 'POST',
      body: JSON.stringify({ query, preferredLang, aiConversationId }),
    });
    return res.json();
  }

  async submitAiFeedback(recId: string, doctorFeedback: string, feedbackReason?: string) {
    const res = await this.fetchWithAuth(`/doctor/ai/recommendations/${recId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ doctorFeedback, feedbackReason }),
    });
    return res.json();
  }

  // --- Phase 5: 8-Collection Dataset Ingestion, Doctor Verification, Prompts & Health ---

  async adminGetSystemHealth() {
    const res = await this.fetchWithAuth('/admin/health', { method: 'GET' }, true);
    return res.json();
  }

  async adminGetOutcomeAnalytics() {
    const res = await this.fetchWithAuth('/admin/analytics/outcomes', { method: 'GET' }, true);
    return res.json();
  }

  async adminListDatasets(reviewStatus = 'all') {
    const res = await this.fetchWithAuth(`/admin/datasets?reviewStatus=${encodeURIComponent(reviewStatus)}`, { method: 'GET' }, true);
    return res.json();
  }

  async adminUploadDataset(
    file: File,
    meta: { collectionType: string; evidenceClass: string; sourceName: string; title?: string }
  ) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('collectionType', meta.collectionType);
    formData.append('evidenceClass', meta.evidenceClass);
    formData.append('sourceName', meta.sourceName);
    if (meta.title) formData.append('title', meta.title);

    const token = this.getAccessToken(true);
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE_URL}/admin/datasets/upload`, {
      method: 'POST',
      headers,
      body: formData,
    });
    return res.json();
  }

  async adminRollbackDataset(docId: string) {
    const res = await this.fetchWithAuth(`/admin/datasets/${docId}/rollback`, { method: 'POST' }, true);
    return res.json();
  }

  async adminSeedCollections() {
    const res = await this.fetchWithAuth('/admin/datasets/seed-collections', { method: 'POST' }, true);
    return res.json();
  }

  async adminGetPrompts() {
    const res = await this.fetchWithAuth('/admin/prompts', { method: 'GET' }, true);
    return res.json();
  }

  async adminUpdatePrompt(promptKey: string, customInstructions: string) {
    const res = await this.fetchWithAuth(
      '/admin/prompts',
      {
        method: 'PUT',
        body: JSON.stringify({ promptKey, customInstructions }),
      },
      true
    );
    return res.json();
  }

  async adminRollbackPrompt(promptKey: string, version: number) {
    const res = await this.fetchWithAuth(
      '/admin/prompts/rollback',
      {
        method: 'POST',
        body: JSON.stringify({ promptKey, version }),
      },
      true
    );
    return res.json();
  }

  async doctorListPendingDatasets() {
    const res = await this.fetchWithAuth('/doctor/knowledge/pending', { method: 'GET' });
    return res.json();
  }

  async doctorVerifyDataset(docId: string, action: 'verify' | 'reject') {
    const res = await this.fetchWithAuth(`/doctor/knowledge/${docId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    return res.json();
  }
}

export const api = new ApiService();
