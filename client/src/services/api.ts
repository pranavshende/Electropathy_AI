import {
  AuthResponse,
  User,
  PatientCase,
  AdminOverview,
  AuditLogItem,
  GraphRagModeOption,
  GraphSubgraphResponse,
  GraphEntityDetailResponse,
} from '../types';
import {
  hydrateSecureStorage,
  getSecretSync,
  setSecret,
  removeSecret,
} from '../native/storage';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
const USER_CACHE_KEY = 'electropathy_user_cache';
const TRUSTED_DEVICE_PREFIX = 'electropathy_trusted_device_';

class ApiService {
  private refreshPromise: Promise<boolean> | null = null;

  async hydrateStorage(): Promise<void> {
    await hydrateSecureStorage();
  }

  private getAccessToken(preferAdmin = false): string | null {
    if (preferAdmin) {
      return getSecretSync('electropathy_admin_token') || getSecretSync('electropathy_token');
    }
    return getSecretSync('electropathy_token') || getSecretSync('electropathy_admin_token');
  }

  hasSessionTokens(): boolean {
    return Boolean(
      getSecretSync('electropathy_token') ||
        getSecretSync('electropathy_admin_token') ||
        getSecretSync('electropathy_refresh_token')
    );
  }

  getCachedUser(): User | null {
    try {
      const raw = getSecretSync(USER_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as User;
      return parsed && parsed.id && parsed.role ? parsed : null;
    } catch {
      return null;
    }
  }

  private cacheUser(user?: User | null): void {
    if (!user) return;
    try {
      const safeShell: User = {
        id: user.id,
        mobileNumber: user.mobileNumber,
        displayMobile: user.displayMobile,
        fullName: user.fullName,
        email: user.email,
        preferredLang: user.preferredLang,
        role: user.role,
        accountStatus: user.accountStatus,
        isActive: user.isActive,
        doctorProfile: user.doctorProfile
          ? {
              id: user.doctorProfile.id,
              userId: user.doctorProfile.userId,
              registrationNo: user.doctorProfile.registrationNo,
              specialization: user.doctorProfile.specialization,
              qualification: user.doctorProfile.qualification,
              verificationStatus: user.doctorProfile.verificationStatus,
              clinicName: user.doctorProfile.clinicName,
              canVerifyReferences: user.doctorProfile.canVerifyReferences,
            }
          : null,
      };
      void setSecret(USER_CACHE_KEY, JSON.stringify(safeShell));
    } catch {
      // Ignore storage quota errors
    }
  }

  private persistSession(tokens?: { accessToken: string; refreshToken?: string }, user?: User): void {
    if (tokens?.accessToken) {
      void setSecret('electropathy_token', tokens.accessToken);
      if (tokens.refreshToken) {
        void setSecret('electropathy_refresh_token', tokens.refreshToken);
      }
      if (user?.role === 'admin') {
        void setSecret('electropathy_admin_token', tokens.accessToken);
      }
    }
    if (user) {
      this.cacheUser(user);
    }
  }

  getTrustedDeviceToken(portal: 'doctor' | 'admin'): string | null {
    return getSecretSync(`${TRUSTED_DEVICE_PREFIX}${portal}`);
  }

  saveTrustedDeviceToken(portal: 'doctor' | 'admin', token?: string): void {
    if (token) {
      void setSecret(`${TRUSTED_DEVICE_PREFIX}${portal}`, token);
    }
  }

  clearTrustedDeviceToken(portal: 'doctor' | 'admin'): void {
    void removeSecret(`${TRUSTED_DEVICE_PREFIX}${portal}`);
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
    void removeSecret('electropathy_token');
    void removeSecret('electropathy_refresh_token');
    void removeSecret('electropathy_admin_token');
    void removeSecret(USER_CACHE_KEY);
  }

  private async runSingleTabRefresh(initialRefreshToken: string): Promise<boolean> {
    // Re-read inside lock in case another tab just rotated the refresh token
    const currentRefreshToken = getSecretSync('electropathy_refresh_token');
    if (!currentRefreshToken) return false;
    if (currentRefreshToken !== initialRefreshToken && this.getAccessToken()) {
      return true;
    }

    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: currentRefreshToken }),
      });

      if (res.status === 400 || res.status === 401 || res.status === 403) {
        this.clearTokens();
        return false;
      }

      if (!res.ok) {
        // Preserve tokens on transient 5xx (e.g. cold start / restart)
        return false;
      }

      const data = await res.json();
      if (data.success && data.tokens?.accessToken) {
        this.persistSession(data.tokens, data.user);
        return true;
      }
      this.clearTokens();
      return false;
    } catch {
      // Preserve tokens on network failure
      return false;
    }
  }

  private async tryRefreshSession(): Promise<boolean> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      const initialRefreshToken = getSecretSync('electropathy_refresh_token');
      if (!initialRefreshToken) return false;

      try {
        if (typeof navigator !== 'undefined' && navigator.locks?.request) {
          return await navigator.locks.request('electropathy_refresh_lock', async () =>
            this.runSingleTabRefresh(initialRefreshToken)
          );
        }
        return await this.runSingleTabRefresh(initialRefreshToken);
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
      // Only end session if refresh token was explicitly rejected/cleared (not on transient 5xx/network error)
      if (!getSecretSync('electropathy_refresh_token')) {
        this.clearTokens();
        window.dispatchEvent(new CustomEvent('electropathy:session-ended'));
      }
    }

    if (res.status === 403) {
      try {
        const cloned = res.clone();
        const body = await cloned.json();
        if (body?.code === 'ACCOUNT_SUSPENDED') {
          this.clearTokens();
          window.dispatchEvent(new CustomEvent('electropathy:session-ended'));
        }
      } catch {
        // Ignore non-JSON 403
      }
    }

    return res;
  }

  // --- Clinical Auth & 2FA (Doctor & Admin Only) ---

  async loginWithPassword(
    identifier: string,
    password: string,
    portal: 'doctor' | 'admin' = 'doctor',
    trustedDeviceToken?: string | null
  ): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier,
        password,
        portal,
        ...(trustedDeviceToken ? { trustedDeviceToken } : {}),
      }),
    });
    const data: AuthResponse = await res.json();
    if (data.success && data.tokens?.accessToken) {
      this.persistSession(data.tokens, data.user);
    }
    return data;
  }

  async verify2fa(challengeToken: string, otp: string, trustDevice = false): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/verify-2fa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeToken, otp, trustDevice }),
    });
    const data: AuthResponse = await res.json();
    if (data.success && data.tokens?.accessToken) {
      this.persistSession(data.tokens, data.user);
      if (data.trustedDeviceToken && data.user?.role) {
        const portal = data.user.role === 'admin' ? 'admin' : 'doctor';
        this.saveTrustedDeviceToken(portal, data.trustedDeviceToken);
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

  async adminLogin(email: string, password: string, trustedDeviceToken?: string | null): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email,
        password,
        ...(trustedDeviceToken ? { trustedDeviceToken } : {}),
      }),
    });
    const data: AuthResponse = await res.json();
    if (data.success && data.tokens?.accessToken) {
      this.persistSession(data.tokens, data.user);
    }
    return data;
  }

  async updateProfile(data: {
    fullName?: string;
    email?: string;
    preferredLang?: string;
    profilePhotoUrl?: string | null;
    notificationPrefs?: Record<string, any>;
    clinicName?: string;
    specialization?: string;
  }): Promise<{ success: boolean; user?: User; message?: string }> {
    const res = await this.fetchWithAuth('/auth/profile', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    return res.json();
  }

  async changePassword(currentPassword: string, newPassword: string) {
    const res = await this.fetchWithAuth('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const data = await res.json();
    if (data.success && data.tokens?.accessToken) {
      this.persistSession(data.tokens);
    }
    return data;
  }

  async completePasswordReset(token: string, newPassword: string): Promise<{ success: boolean; message?: string }> {
    const res = await fetch(`${API_BASE_URL}/auth/complete-password-reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, newPassword }),
    });
    return res.json();
  }

  async getMe(): Promise<{
    success: boolean;
    user?: User;
    message?: string;
    authRejected?: boolean;
    transientError?: boolean;
  }> {
    if (!this.hasSessionTokens()) {
      return { success: false, authRejected: true };
    }

    if (!this.getAccessToken() && getSecretSync('electropathy_refresh_token')) {
      const refreshed = await this.tryRefreshSession();
      if (!refreshed) {
        return getSecretSync('electropathy_refresh_token')
          ? { success: false, transientError: true }
          : { success: false, authRejected: true };
      }
    }

    try {
      const res = await this.fetchWithAuth('/auth/me', { method: 'GET' });
      if (res.status === 401 || res.status === 403) {
        if (!getSecretSync('electropathy_refresh_token')) {
          this.clearTokens();
          return { success: false, authRejected: true };
        }
        return { success: false, transientError: true };
      }
      if (!res.ok) {
        return { success: false, transientError: true };
      }
      const data = await res.json();
      if (data.success && data.user) {
        this.cacheUser(data.user);
      }
      return data;
    } catch {
      return { success: false, transientError: true };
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

  // --- Phase 2: Doctor-Managed Patient Directory, Vitals & Encrypted Documents ---

  async getDoctorPatients(params: { search?: string; gender?: string; archived?: 'active' | 'archived' | 'all'; page?: number; limit?: number } = {}) {
    const query = new URLSearchParams({
      search: params.search || '',
      gender: params.gender || 'all',
      archived: params.archived || 'active',
      page: String(params.page || 1),
      limit: String(params.limit || 15),
    }).toString();
    const res = await this.fetchWithAuth(`/doctor/patients?${query}`, { method: 'GET' });
    return res.json();
  }

  async archiveDoctorPatient(patientId: string, reason: string) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/archive`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    return res.json();
  }

  async restoreDoctorPatient(patientId: string) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/restore`, {
      method: 'POST',
    });
    return res.json();
  }

  async updatePatientLifestyle(patientId: string, lifestyle: any) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/lifestyle`, {
      method: 'POST',
      body: JSON.stringify(lifestyle),
    });
    return res.json();
  }

  async amendPatientRecord(patientId: string, payload: { entityType: string; entityId: string; newData: Record<string, any>; reason: string }) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/amendments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  async downloadPatientReportPdf(patientId: string, patientCode: string): Promise<void> {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/report?format=pdf`, { method: 'GET' });
    if (!res.ok) throw new Error('Unable to download authorized patient report.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `patient-summary-${patientCode || patientId.slice(0, 8)}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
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
    password?: string;
    registrationNo?: string;
    specialization?: string;
    qualification?: string;
    clinicName?: string;
    autoVerify?: boolean;
    canVerifyReferences?: boolean;
    sendInvite?: boolean;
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

  async adminSetDoctorReviewer(doctorId: string, canVerifyReferences: boolean) {
    const res = await this.fetchWithAuth(
      `/admin/doctors/${doctorId}/reviewer`,
      {
        method: 'PATCH',
        body: JSON.stringify({ canVerifyReferences }),
      },
      true
    );
    return res.json();
  }

  async adminGetDoctorActivity(doctorId: string) {
    const res = await this.fetchWithAuth(`/admin/doctors/${doctorId}/activity`, { method: 'GET' }, true);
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
    limit = 50,
    filters?: { search?: string; actorId?: string; category?: string; dateFrom?: string; dateTo?: string }
  ): Promise<{ success: boolean; logs: AuditLogItem[]; total: number; totalPages: number }> {
    const qs = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      ...(filters?.search ? { search: filters.search } : {}),
      ...(filters?.actorId && filters.actorId !== 'all' ? { actorId: filters.actorId } : {}),
      ...(filters?.category && filters.category !== 'all' ? { category: filters.category } : {}),
      ...(filters?.dateFrom ? { dateFrom: filters.dateFrom } : {}),
      ...(filters?.dateTo ? { dateTo: filters.dateTo } : {}),
    }).toString();
    const res = await this.fetchWithAuth(`/admin/audit-logs?${qs}`, { method: 'GET' }, true);
    return res.json();
  }

  // --- Phase 3: Doctor Dashboard, Consultations, Diagnoses, Treatment Plans & Follow-Ups ---

  async getDoctorDashboard() {
    const res = await this.fetchWithAuth('/doctor/dashboard', { method: 'GET' });
    return res.json();
  }

  async getPatientTimeline(patientId: string) {
    const res = await this.fetchWithAuth(`/doctor/patients/${patientId}/timeline`, { method: 'GET' });
    return res.json();
  }

  async listDoctorConsultations(
    filters: { patientId?: string; status?: string; search?: string; dateFrom?: string; dateTo?: string; page?: number; limit?: number } = {}
  ) {
    const params = new URLSearchParams();
    if (filters.patientId) params.set('patientId', filters.patientId);
    if (filters.status) params.set('status', filters.status);
    if (filters.search) params.set('search', filters.search);
    if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
    if (filters.dateTo) params.set('dateTo', filters.dateTo);
    if (filters.page) params.set('page', String(filters.page));
    if (filters.limit) params.set('limit', String(filters.limit));
    const res = await this.fetchWithAuth(`/doctor/consultations?${params.toString()}`, { method: 'GET' });
    return res.json();
  }

  async scheduleAppointment(payload: {
    patientId: string;
    consultationId?: string;
    scheduledDate: string;
    scheduledTime?: string;
    appointmentType?: 'appointment' | 'follow_up';
    purpose: string;
    instructions?: string;
    notes?: string;
  }) {
    const res = await this.fetchWithAuth('/doctor/appointments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  async updateAppointment(
    id: string,
    updates: { scheduledDate?: string; scheduledTime?: string; purpose?: string; instructions?: string; notes?: string; status?: string }
  ) {
    const res = await this.fetchWithAuth(`/doctor/appointments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    return res.json();
  }

  async listAiConversations(params: { mode?: string; patientId?: string; search?: string } = {}) {
    const qs = new URLSearchParams();
    if (params.mode) qs.set('mode', params.mode);
    if (params.patientId) qs.set('patientId', params.patientId);
    if (params.search) qs.set('search', params.search);
    const res = await this.fetchWithAuth(`/doctor/ai/conversations?${qs.toString()}`, { method: 'GET' });
    return res.json();
  }

  async getAiConversationById(convId: string) {
    const res = await this.fetchWithAuth(`/doctor/ai/conversations/${convId}`, { method: 'GET' });
    return res.json();
  }

  async renameAiConversation(convId: string, title: string) {
    const res = await this.fetchWithAuth(`/doctor/ai/conversations/${convId}`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    });
    return res.json();
  }

  async deleteAiConversation(convId: string) {
    const res = await this.fetchWithAuth(`/doctor/ai/conversations/${convId}`, { method: 'DELETE' });
    return res.json();
  }

  async searchMedicalLibrary(params: { q?: string; category?: string; page?: number; limit?: number } = {}) {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category) qs.set('category', params.category);
    if (params.page) qs.set('page', String(params.page));
    if (params.limit) qs.set('limit', String(params.limit));
    const res = await this.fetchWithAuth(`/doctor/medical-library?${qs.toString()}`, { method: 'GET' });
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

  async updateInvestigation(consultationId: string, invId: string, payload: any) {
    const res = await this.fetchWithAuth(`/doctor/consultations/${consultationId}/investigations/${invId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  async downloadConsultationReportPdf(consultationId: string, filename = 'consultation-report.pdf'): Promise<void> {
    const res = await this.fetchWithAuth(`/doctor/consultations/${consultationId}/report?format=pdf`, { method: 'GET' });
    if (!res.ok) throw new Error('Unable to download authorized consultation report.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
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

  async submitMessageFeedback(payload: {
    aiConversationId: string;
    messageId?: string;
    recommendationId?: string;
    category: string;
    reason?: string;
  }) {
    const res = await this.fetchWithAuth('/doctor/ai/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  private async consumeSseStream(
    path: string,
    body: Record<string, any>,
    hooks: {
      signal?: AbortSignal;
      onEvent: (event: string, data: any) => void;
    }
  ): Promise<void> {
    const token = this.getAccessToken(false);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    let res = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers,
      signal: hooks.signal,
      body: JSON.stringify(body),
    });

    if (res.status === 401 && (await this.tryRefreshSession())) {
      const nextToken = this.getAccessToken(false);
      const retryHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
      if (nextToken) retryHeaders['Authorization'] = `Bearer ${nextToken}`;
      res = await fetch(`${API_BASE_URL}${path}`, {
        method: 'POST',
        headers: retryHeaders,
        signal: hooks.signal,
        body: JSON.stringify(body),
      });
    }

    if (!res.ok || !res.body) {
      let msg = 'Unable to connect to AI Assistant stream.';
      try {
        const errJson = await res.json();
        msg = errJson.message || msg;
      } catch {
        // Ignore parse error
      }
      throw new Error(msg);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let currentEvent = 'message';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const frames = buffer.split('\n\n');
      buffer = frames.pop() || '';
      for (const frame of frames) {
        const lines = frame.split('\n');
        currentEvent = 'message';
        const dataLines: string[] = [];
        for (const line of lines) {
          if (line.startsWith('event:')) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }
        if (dataLines.length > 0) {
          try {
            hooks.onEvent(currentEvent, JSON.parse(dataLines.join('\n')));
          } catch {
            // Skip malformed JSON line
          }
        }
      }
    }
  }

  async streamGeneralKnowledgeQuery(
    query: string,
    preferredLang: string,
    aiConversationId: string | undefined,
    hooks: { signal?: AbortSignal; onEvent: (event: string, data: any) => void },
    ragMode?: GraphRagModeOption
  ) {
    return this.consumeSseStream(
      '/doctor/ai/general-knowledge/stream',
      { query, preferredLang, aiConversationId, ...(ragMode ? { ragMode } : {}) },
      hooks
    );
  }

  async streamConsultationAiMessage(
    consultationId: string,
    query: string,
    preferredLang: string,
    hooks: { signal?: AbortSignal; onEvent: (event: string, data: any) => void },
    attachedDocumentId?: string,
    ragMode?: GraphRagModeOption
  ) {
    return this.consumeSseStream(
      `/doctor/consultations/${consultationId}/ai/message/stream`,
      { query, preferredLang, attachedDocumentId, ...(ragMode ? { ragMode } : {}) },
      hooks
    );
  }

  async analyzePatientDocument(docId: string, question?: string) {
    const res = await this.fetchWithAuth(`/doctor/documents/${docId}/analyze`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    });
    return res.json();
  }

  async listDoctorImprovementRequests() {
    const res = await this.fetchWithAuth('/doctor/knowledge-requests', { method: 'GET' });
    return res.json();
  }

  async createDoctorImprovementRequest(payload: { category: string; topic: string; details: string }) {
    const res = await this.fetchWithAuth('/doctor/knowledge-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.json();
  }

  // --- Phase 5: 8-Collection Dataset Ingestion, Doctor Verification, Prompts & Health ---

  async adminGetSystemHealth() {
    const res = await this.fetchWithAuth('/admin/health', { method: 'GET' }, true);
    return res.json();
  }

  async adminGetOutcomeAnalytics(filters?: { range?: string; dateFrom?: string; dateTo?: string }) {
    const qs = new URLSearchParams({
      range: filters?.range || 'all',
      ...(filters?.dateFrom ? { dateFrom: filters.dateFrom } : {}),
      ...(filters?.dateTo ? { dateTo: filters.dateTo } : {}),
    }).toString();
    const res = await this.fetchWithAuth(`/admin/analytics/outcomes?${qs}`, { method: 'GET' }, true);
    return res.json();
  }

  async adminDownloadOutcomeAnalyticsCsv(filters?: { range?: string; dateFrom?: string; dateTo?: string }) {
    const qs = new URLSearchParams({
      range: filters?.range || 'all',
      ...(filters?.dateFrom ? { dateFrom: filters.dateFrom } : {}),
      ...(filters?.dateTo ? { dateTo: filters.dateTo } : {}),
    }).toString();
    const res = await this.fetchWithAuth(`/admin/analytics/export?${qs}`, { method: 'GET' }, true);
    if (!res.ok) throw new Error('Failed to export report CSV.');
    return res.blob();
  }

  async adminListDatasets(reviewStatus = 'all', filters?: { documentType?: string; search?: string }) {
    const qs = new URLSearchParams({
      reviewStatus,
      ...(filters?.documentType && filters.documentType !== 'all' ? { documentType: filters.documentType } : {}),
      ...(filters?.search ? { search: filters.search } : {}),
    }).toString();
    const res = await this.fetchWithAuth(`/admin/datasets?${qs}`, { method: 'GET' }, true);
    return res.json();
  }

  async adminGetDatasetVersions(docId: string) {
    const res = await this.fetchWithAuth(`/admin/datasets/${docId}/versions`, { method: 'GET' }, true);
    return res.json();
  }

  async adminUploadDataset(
    file: File,
    meta: {
      collectionType: string;
      evidenceClass: string;
      sourceName: string;
      title?: string;
      publicationDate?: string;
      documentType?: string;
    }
  ) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('collectionType', meta.collectionType);
    formData.append('evidenceClass', meta.evidenceClass);
    formData.append('sourceName', meta.sourceName);
    if (meta.title) formData.append('title', meta.title);
    if (meta.publicationDate) formData.append('publicationDate', meta.publicationDate);
    if (meta.documentType) formData.append('documentType', meta.documentType);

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

  async adminArchiveDataset(docId: string, action: 'archive' | 'restore') {
    const res = await this.fetchWithAuth(
      `/admin/datasets/${docId}/archive`,
      { method: 'PATCH', body: JSON.stringify({ action }) },
      true
    );
    return res.json();
  }

  async adminResetDoctorPassword(doctorId: string) {
    const res = await this.fetchWithAuth(
      `/admin/doctors/${doctorId}/reset-password`,
      { method: 'POST', body: JSON.stringify({}) },
      true
    );
    return res.json();
  }

  async adminGetFeedbackReports(filters?: { status?: string; category?: string }) {
    const qs = new URLSearchParams({
      ...(filters?.status ? { status: filters.status } : {}),
      ...(filters?.category ? { category: filters.category } : {}),
    }).toString();
    const res = await this.fetchWithAuth(`/admin/ai/feedback${qs ? `?${qs}` : ''}`, { method: 'GET' }, true);
    return res.json();
  }

  async adminResolveFeedback(id: string, resolutionStatus: 'open' | 'reviewed' | 'resolved', resolutionNotes?: string) {
    const res = await this.fetchWithAuth(
      `/admin/ai/feedback/${id}`,
      { method: 'PATCH', body: JSON.stringify({ resolutionStatus, resolutionNotes }) },
      true
    );
    return res.json();
  }

  async adminListKnowledgeRequests(status = 'all') {
    const res = await this.fetchWithAuth(
      `/admin/knowledge-requests?status=${encodeURIComponent(status)}`,
      { method: 'GET' },
      true
    );
    return res.json();
  }

  async adminResolveKnowledgeRequest(
    id: string,
    status: 'submitted' | 'under_review' | 'resolved' | 'rejected',
    adminNotes?: string
  ) {
    const res = await this.fetchWithAuth(
      `/admin/knowledge-requests/${id}`,
      { method: 'PATCH', body: JSON.stringify({ status, adminNotes }) },
      true
    );
    return res.json();
  }

  async adminGetPlatformSettings() {
    const res = await this.fetchWithAuth('/admin/settings', { method: 'GET' }, true);
    return res.json();
  }

  async adminUpdatePlatformSettings(
    settingKey: 'ai_quality_preferences' | 'platform_branding' | 'notification_defaults' | 'graph_rag_mode',
    settingValue: Record<string, any>
  ) {
    const res = await this.fetchWithAuth(
      '/admin/settings',
      { method: 'PUT', body: JSON.stringify({ settingKey, settingValue }) },
      true
    );
    return res.json();
  }

  async getRagSubgraph(params: { q?: string; entityId?: string; hops?: number }): Promise<GraphSubgraphResponse> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.entityId) qs.set('entityId', params.entityId);
    if (params.hops) qs.set('hops', String(params.hops));
    const res = await this.fetchWithAuth(`/doctor/rag/graph${qs.toString() ? `?${qs.toString()}` : ''}`, {
      method: 'GET',
    });
    return res.json();
  }

  async getRagEntityDetail(entityId: string): Promise<GraphEntityDetailResponse> {
    const res = await this.fetchWithAuth(`/doctor/rag/entities/${encodeURIComponent(entityId)}`, {
      method: 'GET',
    });
    return res.json();
  }

  async adminTriggerRagReindex(mode: 'incremental' | 'full_leiden', asyncRun = true) {
    const res = await this.fetchWithAuth(
      '/admin/rag/reindex',
      { method: 'POST', body: JSON.stringify({ mode, async: asyncRun }) },
      true
    );
    return res.json();
  }

  async adminGetRagJobStatus(jobId: string) {
    const res = await this.fetchWithAuth(`/admin/rag/jobs/${encodeURIComponent(jobId)}`, { method: 'GET' }, true);
    return res.json();
  }

  async adminListRagJobs() {
    const res = await this.fetchWithAuth('/admin/rag/jobs', { method: 'GET' }, true);
    return res.json();
  }

  async adminSeedCollections() {
    const res = await this.fetchWithAuth('/admin/datasets/seed-collections', { method: 'POST' }, true);
    return res.json();
  }

  async doctorListPendingDatasets() {
    const res = await this.fetchWithAuth('/doctor/knowledge/pending', { method: 'GET' });
    return res.json();
  }

  async doctorVerifyDataset(docId: string, action: 'verify' | 'reject', reviewComments?: string) {
    const res = await this.fetchWithAuth(`/doctor/knowledge/${docId}/verify`, {
      method: 'POST',
      body: JSON.stringify({ action, reviewComments }),
    });
    return res.json();
  }

  async getSystemStatus(): Promise<{
    reachable: boolean;
    services: {
      backend: { status: 'active' | 'inactive'; uptimeSec?: number };
      database: { status: 'active' | 'inactive'; latencyMs?: number | null; circuitBreaker?: string };
      ragModel: {
        status: 'active' | 'inactive';
        indexedChunks?: number;
        graphEntities?: number;
        graphRelations?: number;
        graphCommunities?: number;
        activeGraphVersion?: number;
        llmConfigured?: boolean;
        embeddingModel?: string;
      };
    };
  }> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const statusUrl = API_BASE_URL ? `${API_BASE_URL.replace(/\/+$/, '')}/status` : '/api/status';

    try {
      const res = await fetch(statusUrl, {
        method: 'GET',
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      if (!data?.services) {
        throw new Error('Malformed status payload');
      }
      return {
        reachable: true,
        services: {
          backend: {
            status: data.services.backend?.status === 'active' ? 'active' : 'inactive',
            uptimeSec: data.services.backend?.uptimeSec,
          },
          database: {
            status: data.services.database?.status === 'active' ? 'active' : 'inactive',
            latencyMs: data.services.database?.latencyMs,
            circuitBreaker: data.services.database?.circuitBreaker,
          },
          ragModel: {
            status: data.services.ragModel?.status === 'active' ? 'active' : 'inactive',
            indexedChunks: data.services.ragModel?.indexedChunks,
            graphEntities: data.services.ragModel?.graphEntities,
            graphRelations: data.services.ragModel?.graphRelations,
            graphCommunities: data.services.ragModel?.graphCommunities,
            activeGraphVersion: data.services.ragModel?.activeGraphVersion,
            llmConfigured: data.services.ragModel?.llmConfigured,
            embeddingModel: data.services.ragModel?.embeddingModel,
          },
        },
      };
    } catch {
      return {
        reachable: false,
        services: {
          backend: { status: 'inactive' },
          database: { status: 'inactive' },
          ragModel: { status: 'inactive' },
        },
      };
    } finally {
      window.clearTimeout(timer);
    }
  }

  async registerPushDeviceToken(token: string, platform: string): Promise<{ success: boolean }> {
    try {
      const res = await this.fetchWithAuth('/auth/device-token', {
        method: 'POST',
        body: JSON.stringify({ token, platform }),
      });
      return res.json();
    } catch {
      return { success: false };
    }
  }
}

export const api = new ApiService();
