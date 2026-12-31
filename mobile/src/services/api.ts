import { AdminOverviewData, AuthResponse, DoctorDashboardData, DoctorPatientSummary, User } from '../types';
import { clearSessionSecrets, getSecret, SECRET_KEYS, setSecret } from './storage';

const DEFAULT_API_BASE = 'https://electropathy-ai.onrender.com/api';
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_BASE).replace(/\/+$/, '');

function formatRateLimitMessage(res: Response): string {
  const retryAfter = res.headers.get('retry-after') || res.headers.get('ratelimit-reset');
  const sec = retryAfter ? Number(retryAfter) : NaN;
  if (Number.isFinite(sec) && sec > 0) {
    const wait = sec >= 60 ? `${Math.ceil(sec / 60)} minute(s)` : `${Math.ceil(sec)} seconds`;
    return `Too many requests (HTTP 429). Please wait ${wait} and try again.`;
  }
  return 'Too many requests (HTTP 429). Please wait a moment and try again.';
}

async function safeParseJson(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    if (res.status === 429) {
      return {
        success: false,
        message: formatRateLimitMessage(res),
      };
    }
    if (res.status >= 500) {
      return {
        success: false,
        message: `Server is temporarily unavailable (HTTP ${res.status}). Please try again shortly.`,
      };
    }
    const trimmed = text.trim();
    const looksLikeHtml = /^<!doctype|<html/i.test(trimmed);
    const detail = !looksLikeHtml && trimmed ? trimmed.slice(0, 140) : res.statusText || 'unexpected response';
    return {
      success: false,
      message: `Server returned HTTP ${res.status} (${detail})`,
    };
  }
}

type SessionEndedListener = () => void;

class MobileApiService {
  private refreshPromise: Promise<boolean> | null = null;
  private listeners = new Set<SessionEndedListener>();

  onSessionEnded(fn: SessionEndedListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emitSessionEnded(): void {
    for (const fn of this.listeners) fn();
  }

  async hasSessionTokens(): Promise<boolean> {
    const [access, refresh] = await Promise.all([
      getSecret(SECRET_KEYS.ACCESS_TOKEN),
      getSecret(SECRET_KEYS.REFRESH_TOKEN),
    ]);
    return Boolean(access || refresh);
  }

  async getCachedUser(): Promise<User | null> {
    try {
      const raw = await getSecret(SECRET_KEYS.USER_CACHE);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as User;
      return parsed?.id && parsed?.role ? parsed : null;
    } catch {
      return null;
    }
  }

  private async persistSession(tokens?: { accessToken: string; refreshToken?: string }, user?: User): Promise<void> {
    if (tokens?.accessToken) {
      await setSecret(SECRET_KEYS.ACCESS_TOKEN, tokens.accessToken);
      if (tokens.refreshToken) {
        await setSecret(SECRET_KEYS.REFRESH_TOKEN, tokens.refreshToken);
      }
    }
    if (user) {
      await setSecret(SECRET_KEYS.USER_CACHE, JSON.stringify(user));
    }
  }

  private async tryRefreshSession(): Promise<boolean> {
    if (this.refreshPromise) return this.refreshPromise;

    this.refreshPromise = (async () => {
      const refreshToken = await getSecret(SECRET_KEYS.REFRESH_TOKEN);
      if (!refreshToken) return false;
      try {
        const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          await clearSessionSecrets();
          return false;
        }
        if (!res.ok) return false;
        const data = await res.json();
        if (data.success && data.tokens?.accessToken) {
          await this.persistSession(data.tokens, data.user);
          return true;
        }
        await clearSessionSecrets();
        return false;
      } catch {
        return false;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  private async safeFetch(url: string, init: RequestInit): Promise<Response | null> {
    try {
      return await fetch(url, init);
    } catch {
      return null;
    }
  }

  private async requestJson<T = any>(
    path: string,
    init: RequestInit = {}
  ): Promise<T & { success: boolean; message?: string }> {
    try {
      const res = await this.fetchWithAuth(path, init);
      return await safeParseJson(res);
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'Unable to reach server. Check your internet connection.',
      } as T & { success: boolean; message?: string };
    }
  }

  async fetchWithAuth(path: string, init: RequestInit = {}): Promise<Response> {
    const token = await getSecret(SECRET_KEYS.ACCESS_TOKEN);
    const makeHeaders = (t: string | null) => ({
      'Content-Type': 'application/json',
      ...(t ? { Authorization: `Bearer ${t}` } : {}),
      ...(init.headers || {}),
    });

    let res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers: makeHeaders(token) });
    if (res.status === 401) {
      const refreshed = await this.tryRefreshSession();
      if (refreshed) {
        const nextToken = await getSecret(SECRET_KEYS.ACCESS_TOKEN);
        res = await fetch(`${API_BASE_URL}${path}`, { ...init, headers: makeHeaders(nextToken) });
      } else {
        const stillHasRefresh = await getSecret(SECRET_KEYS.REFRESH_TOKEN);
        if (!stillHasRefresh) {
          await clearSessionSecrets();
          this.emitSessionEnded();
        }
      }
    }
    return res;
  }

  async loginWithPassword(identifier: string, password: string, portal: 'doctor' | 'admin' = 'doctor'): Promise<AuthResponse> {
    const trustedKey = portal === 'admin' ? SECRET_KEYS.TRUSTED_ADMIN : SECRET_KEYS.TRUSTED_DOCTOR;
    const trustedDeviceToken = await getSecret(trustedKey);
    const endpoint = portal === 'admin' ? '/admin/login' : '/auth/login';
    const body =
      portal === 'admin'
        ? { email: identifier, password, ...(trustedDeviceToken ? { trustedDeviceToken } : {}) }
        : { identifier, password, portal, ...(trustedDeviceToken ? { trustedDeviceToken } : {}) };

    const res = await this.safeFetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res) {
      return { success: false, message: 'Unable to reach server. Check your internet connection.' };
    }
    const data: AuthResponse = await safeParseJson(res);
    if (data.success && data.tokens?.accessToken) {
      await this.persistSession(data.tokens, data.user);
    }
    return data;
  }

  async verify2fa(challengeToken: string, otp: string, trustDevice = true): Promise<AuthResponse> {
    const res = await this.safeFetch(`${API_BASE_URL}/auth/verify-2fa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeToken, otp, trustDevice }),
    });
    if (!res) {
      return { success: false, message: 'Unable to reach server. Check your internet connection.' };
    }
    const data: AuthResponse = await safeParseJson(res);
    if (data.success && data.tokens?.accessToken) {
      await this.persistSession(data.tokens, data.user);
      if (data.trustedDeviceToken && data.user?.role) {
        const key = data.user.role === 'admin' ? SECRET_KEYS.TRUSTED_ADMIN : SECRET_KEYS.TRUSTED_DOCTOR;
        await setSecret(key, data.trustedDeviceToken);
      }
    }
    return data;
  }

  async getMe(): Promise<{ success: boolean; user?: User; authRejected?: boolean; message?: string }> {
    try {
      const res = await this.fetchWithAuth('/auth/me');
      if (res.status === 401 || res.status === 403) {
        return { success: false, authRejected: true };
      }
      const data = await safeParseJson(res);
      if (data.success && data.user) {
        await setSecret(SECRET_KEYS.USER_CACHE, JSON.stringify(data.user));
      }
      return data;
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'Unable to reach server. Check your internet connection.',
      };
    }
  }

  async logout(): Promise<void> {
    try {
      await this.fetchWithAuth('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    await clearSessionSecrets();
    this.emitSessionEnded();
  }

  // --- Shared System & Account ---

  async getSystemStatus(): Promise<{
    reachable: boolean;
    services?: {
      backend?: { status: string };
      database?: { status: string; latencyMs?: number | null };
      ragModel?: { status: string; indexedChunks?: number };
    };
  }> {
    try {
      const res = await this.safeFetch(`${API_BASE_URL}/status`, { method: 'GET' });
      if (!res) return { reachable: false };
      const data = await safeParseJson(res);
      return { reachable: Boolean(data.success), services: data.services };
    } catch {
      return { reachable: false };
    }
  }

  async updateProfile(payload: {
    fullName?: string;
    email?: string;
    preferredLang?: 'en' | 'hi' | 'mr';
    clinicName?: string;
    specialization?: string;
    notificationPrefs?: { followUpReminders?: boolean; pendingReferenceAlerts?: boolean };
  }): Promise<{ success: boolean; user?: User; message?: string }> {
    const data = await this.requestJson<{ user?: User }>('/auth/profile', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (data.success && data.user) {
      await setSecret(SECRET_KEYS.USER_CACHE, JSON.stringify(data.user));
    }
    return data;
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<{ success: boolean; message?: string }> {
    return this.requestJson('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  }

  // --- Doctor Portal: Dashboard, Patients, Consultations, Appointments, AI & Library ---

  async getDashboard(): Promise<{ success: boolean; message?: string } & Partial<DoctorDashboardData>> {
    return this.requestJson<Partial<DoctorDashboardData>>('/doctor/dashboard');
  }

  async getPatients(
    params: string | { search?: string; gender?: string; archived?: 'active' | 'archived' | 'all'; page?: number; limit?: number } = ''
  ): Promise<{ success: boolean; patients?: DoctorPatientSummary[]; total?: number; message?: string }> {
    const opts = typeof params === 'string' ? { search: params } : params;
    const qs = new URLSearchParams({
      search: opts.search?.trim() || '',
      gender: opts.gender || 'all',
      archived: opts.archived || 'active',
      page: String(opts.page || 1),
      limit: String(opts.limit || 30),
    }).toString();
    return this.requestJson<{ patients?: DoctorPatientSummary[]; total?: number }>(`/doctor/patients?${qs}`);
  }

  async registerPatient(payload: {
    fullName: string;
    age?: number;
    gender?: string;
    phone?: string;
    city?: string;
  }): Promise<{ success: boolean; patient?: DoctorPatientSummary; message?: string }> {
    return this.requestJson<{ patient?: DoctorPatientSummary }>('/doctor/patients', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getPatientProfile(patientId: string): Promise<any> {
    return this.requestJson(`/doctor/patients/${encodeURIComponent(patientId)}`);
  }

  async archivePatient(patientId: string, reason = 'Archived from mobile'): Promise<any> {
    return this.requestJson(`/doctor/patients/${encodeURIComponent(patientId)}/archive`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  async restorePatient(patientId: string): Promise<any> {
    return this.requestJson(`/doctor/patients/${encodeURIComponent(patientId)}/restore`, {
      method: 'POST',
    });
  }

  async recordVitals(
    patientId: string,
    vitals: { bloodPressureSys?: number; bloodPressureDia?: number; heartRate?: number; temperatureC?: number; spo2?: number }
  ): Promise<any> {
    return this.requestJson(`/doctor/patients/${encodeURIComponent(patientId)}/vitals`, {
      method: 'POST',
      body: JSON.stringify(vitals),
    });
  }

  async addAllergy(patientId: string, entry: { allergen: string; reaction?: string; severity?: string }): Promise<any> {
    return this.requestJson(`/doctor/patients/${encodeURIComponent(patientId)}/allergies`, {
      method: 'POST',
      body: JSON.stringify(entry),
    });
  }

  async uploadPatientDocument(patientId: string, uri: string, mimeType = 'image/jpeg', notes = ''): Promise<any> {
    try {
      const formData = new FormData();
      const fileName = uri.split('/').pop() || `scan-${Date.now()}.jpg`;
      formData.append('file', { uri, name: fileName, type: mimeType } as any);
      formData.append('documentType', 'lab_report');
      if (notes) formData.append('notes', notes);

      const token = await getSecret(SECRET_KEYS.ACCESS_TOKEN);
      const res = await fetch(`${API_BASE_URL}/doctor/patients/${encodeURIComponent(patientId)}/documents`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });
      return await safeParseJson(res);
    } catch (err: any) {
      return { success: false, message: err?.message || 'Document upload failed.' };
    }
  }

  async getConsultations(filters: {
    search?: string;
    status?: string;
    patientId?: string;
    limit?: number;
  } = {}): Promise<{ success: boolean; consultations?: any[]; message?: string }> {
    const qs = new URLSearchParams();
    if (filters.search?.trim()) qs.set('search', filters.search.trim());
    if (filters.status && filters.status !== 'all') qs.set('status', filters.status);
    if (filters.patientId) qs.set('patientId', filters.patientId);
    qs.set('limit', String(filters.limit || 25));
    return this.requestJson<{ consultations?: any[] }>(`/doctor/consultations?${qs.toString()}`);
  }

  async startConsultation(
    patientId: string,
    payload: { chiefComplaint?: string; status?: string; clinicalNotes?: string } = {}
  ): Promise<any> {
    return this.requestJson(`/doctor/patients/${encodeURIComponent(patientId)}/consultations`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getConsultation(consultationId: string): Promise<any> {
    return this.requestJson(`/doctor/consultations/${encodeURIComponent(consultationId)}`);
  }

  async updateConsultation(consultationId: string, updates: Record<string, any>): Promise<any> {
    return this.requestJson(`/doctor/consultations/${encodeURIComponent(consultationId)}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  }

  async confirmDiagnosis(
    consultationId: string,
    payload: { diagnosisName: string; clinicalJustification?: string }
  ): Promise<any> {
    return this.requestJson(`/doctor/consultations/${encodeURIComponent(consultationId)}/confirm-diagnosis`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async getConsultationReport(consultationId: string): Promise<any> {
    return this.requestJson(`/doctor/consultations/${encodeURIComponent(consultationId)}/report`);
  }

  async getAppointments(status = 'all'): Promise<{ success: boolean; followUps?: any[]; message?: string }> {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return this.requestJson<{ followUps?: any[] }>(`/doctor/appointments${qs}`);
  }

  async scheduleAppointment(payload: {
    patientId: string;
    consultationId?: string;
    scheduledDate: string;
    scheduledTime?: string;
    appointmentType?: 'appointment' | 'follow_up';
    purpose: string;
    instructions?: string;
  }): Promise<any> {
    return this.requestJson('/doctor/appointments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async updateAppointment(
    id: string,
    updates: { scheduledDate?: string; scheduledTime?: string; purpose?: string; status?: string }
  ): Promise<any> {
    return this.requestJson(`/doctor/appointments/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
  }

  async listAiConversations(params: { search?: string } = {}): Promise<{ success: boolean; conversations?: any[]; message?: string }> {
    const qs = params.search?.trim() ? `?search=${encodeURIComponent(params.search.trim())}` : '';
    return this.requestJson<{ conversations?: any[] }>(`/doctor/ai/conversations${qs}`);
  }

  async getAiConversationById(convId: string): Promise<any> {
    return this.requestJson(`/doctor/ai/conversations/${encodeURIComponent(convId)}`);
  }

  async deleteAiConversation(convId: string): Promise<any> {
    return this.requestJson(`/doctor/ai/conversations/${encodeURIComponent(convId)}`, { method: 'DELETE' });
  }

  async askGeneralAi(
    query: string,
    ragMode: 'auto' | 'local' | 'global' | 'drift' = 'auto',
    preferredLang = 'en',
    aiConversationId?: string
  ): Promise<any> {
    return this.requestJson('/doctor/ai/general-knowledge', {
      method: 'POST',
      body: JSON.stringify({ query, ragMode, preferredLang, ...(aiConversationId ? { aiConversationId } : {}) }),
    });
  }

  async askConsultationAi(
    consultationId: string,
    query: string,
    preferredLang = 'en',
    ragMode: 'auto' | 'local' | 'global' | 'drift' = 'auto'
  ): Promise<any> {
    return this.requestJson(`/doctor/consultations/${encodeURIComponent(consultationId)}/ai/message`, {
      method: 'POST',
      body: JSON.stringify({ query, preferredLang, ragMode }),
    });
  }

  async getConsultationAiHistory(consultationId: string): Promise<any> {
    return this.requestJson(`/doctor/consultations/${encodeURIComponent(consultationId)}/ai/history`);
  }

  async createKnowledgeImprovementRequest(payload: { category: string; topic: string; details: string }): Promise<any> {
    return this.requestJson('/doctor/knowledge-requests', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async searchMedicalLibrary(
    params: string | { q?: string; category?: string; page?: number; limit?: number } = ''
  ): Promise<{ success: boolean; items?: any[]; references?: any[]; total?: number; totalPages?: number; message?: string }> {
    const opts = typeof params === 'string' ? { q: params } : params;
    const qs = new URLSearchParams();
    if (opts.q?.trim()) qs.set('q', opts.q.trim());
    if (opts.category && opts.category !== 'all') qs.set('category', opts.category);
    if (opts.page) qs.set('page', String(opts.page));
    if (opts.limit) qs.set('limit', String(opts.limit));
    const qStr = qs.toString();
    return this.requestJson(`/doctor/medical-library${qStr ? `?${qStr}` : ''}`);
  }

  async listPendingDatasets(): Promise<any> {
    return this.requestJson('/doctor/knowledge/pending');
  }

  async verifyPendingDataset(docId: string, action: 'verify' | 'reject', reviewComments = ''): Promise<any> {
    return this.requestJson(`/doctor/knowledge/${encodeURIComponent(docId)}/verify`, {
      method: 'POST',
      body: JSON.stringify({ action, reviewComments }),
    });
  }

  // --- Admin Portal APIs ---

  async adminGetOverview(): Promise<{ success: boolean; overview?: AdminOverviewData; message?: string }> {
    return this.requestJson<{ overview?: AdminOverviewData }>('/admin/overview');
  }

  async adminGetDoctors(status = ''): Promise<{ success: boolean; doctors?: any[]; message?: string }> {
    const q = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return this.requestJson<{ doctors?: any[] }>(`/admin/doctors${q}`);
  }

  async adminCreateDoctor(payload: {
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
  }): Promise<any> {
    return this.requestJson('/admin/doctors', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async adminVerifyDoctor(doctorId: string, verificationStatus: 'verified' | 'pending' | 'suspended'): Promise<any> {
    return this.requestJson(`/admin/doctors/${encodeURIComponent(doctorId)}/verify`, {
      method: 'PATCH',
      body: JSON.stringify({ verificationStatus }),
    });
  }

  async adminSetDoctorReviewer(doctorId: string, canVerifyReferences: boolean): Promise<any> {
    return this.requestJson(`/admin/doctors/${encodeURIComponent(doctorId)}/reviewer`, {
      method: 'PATCH',
      body: JSON.stringify({ canVerifyReferences }),
    });
  }

  async adminGetDoctorActivity(doctorId: string): Promise<any> {
    return this.requestJson(`/admin/doctors/${encodeURIComponent(doctorId)}/activity`);
  }

  async adminResetDoctorPassword(doctorId: string): Promise<any> {
    return this.requestJson(`/admin/doctors/${encodeURIComponent(doctorId)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  async adminListDatasets(
    reviewStatus = 'all',
    filters?: { documentType?: string; search?: string }
  ): Promise<{ success: boolean; documents?: any[]; message?: string }> {
    const qs = new URLSearchParams({
      reviewStatus,
      ...(filters?.documentType && filters.documentType !== 'all' ? { documentType: filters.documentType } : {}),
      ...(filters?.search?.trim() ? { search: filters.search.trim() } : {}),
    }).toString();
    return this.requestJson<{ documents?: any[] }>(`/admin/datasets?${qs}`);
  }

  async adminGetDatasetVersions(docId: string): Promise<any> {
    return this.requestJson(`/admin/datasets/${encodeURIComponent(docId)}/versions`);
  }

  async adminArchiveDataset(docId: string, action: 'archive' | 'restore'): Promise<any> {
    return this.requestJson(`/admin/datasets/${encodeURIComponent(docId)}/archive`, {
      method: 'PATCH',
      body: JSON.stringify({ action }),
    });
  }

  async adminRollbackDataset(docId: string): Promise<any> {
    return this.requestJson(`/admin/datasets/${encodeURIComponent(docId)}/rollback`, {
      method: 'POST',
    });
  }

  async adminUploadTextDataset(meta: {
    title: string;
    sourceName: string;
    collectionType: string;
    evidenceClass: string;
    documentType: string;
    publicationDate?: string;
    contentText: string;
  }): Promise<any> {
    try {
      const formData = new FormData();
      const safeName = (meta.title || 'reference').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40);
      const dataUri = `data:text/plain;base64,${encodeBase64Utf8(meta.contentText)}`;
      formData.append('file', { uri: dataUri, name: `${safeName}.txt`, type: 'text/plain' } as any);
      formData.append('collectionType', meta.collectionType);
      formData.append('evidenceClass', meta.evidenceClass);
      formData.append('sourceName', meta.sourceName);
      formData.append('title', meta.title);
      formData.append('documentType', meta.documentType);
      if (meta.publicationDate) formData.append('publicationDate', meta.publicationDate);

      const token = await getSecret(SECRET_KEYS.ACCESS_TOKEN);
      const res = await fetch(`${API_BASE_URL}/admin/datasets/upload`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: formData,
      });
      return await safeParseJson(res);
    } catch (err: any) {
      return { success: false, message: err?.message || 'Dataset upload failed.' };
    }
  }

  async adminGetPlatformSettings(): Promise<any> {
    return this.requestJson('/admin/settings');
  }

  async adminUpdatePlatformSettings(
    settingKey: 'ai_quality_preferences' | 'platform_branding' | 'notification_defaults' | 'graph_rag_mode',
    settingValue: Record<string, any>
  ): Promise<any> {
    return this.requestJson('/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({ settingKey, settingValue }),
    });
  }

  async adminTriggerRagReindex(mode: 'incremental' | 'full_leiden'): Promise<any> {
    return this.requestJson('/admin/rag/reindex', {
      method: 'POST',
      body: JSON.stringify({ mode, async: true }),
    });
  }

  async adminGetFeedbackReports(status = 'all'): Promise<any> {
    const qs = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
    return this.requestJson(`/admin/ai/feedback${qs}`);
  }

  async adminResolveFeedback(id: string, resolutionStatus: 'open' | 'reviewed' | 'resolved', resolutionNotes?: string): Promise<any> {
    return this.requestJson(`/admin/ai/feedback/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ resolutionStatus, resolutionNotes }),
    });
  }

  async adminListKnowledgeRequests(status = 'all'): Promise<any> {
    return this.requestJson(`/admin/knowledge-requests?status=${encodeURIComponent(status)}`);
  }

  async adminResolveKnowledgeRequest(
    id: string,
    status: 'submitted' | 'under_review' | 'resolved' | 'rejected',
    adminNotes?: string
  ): Promise<any> {
    return this.requestJson(`/admin/knowledge-requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, adminNotes }),
    });
  }

  async adminGetOutcomeAnalytics(range = '30d'): Promise<any> {
    return this.requestJson(`/admin/analytics/outcomes?range=${encodeURIComponent(range)}`);
  }

  async adminExportAnalyticsCsv(range = '30d'): Promise<{ success: boolean; csv?: string; message?: string }> {
    try {
      const res = await this.fetchWithAuth(`/admin/analytics/export?range=${encodeURIComponent(range)}`);
      if (!res.ok) {
        const err = await safeParseJson(res);
        return { success: false, message: err.message || 'Failed to export report.' };
      }
      const csv = await res.text();
      return { success: true, csv };
    } catch (err: any) {
      return { success: false, message: err?.message || 'Unable to export CSV.' };
    }
  }

  async adminGetAuditLogs(
    page = 1,
    limit = 30,
    filters?: { search?: string; category?: string }
  ): Promise<any> {
    const qs = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      ...(filters?.search?.trim() ? { search: filters.search.trim() } : {}),
      ...(filters?.category && filters.category !== 'all' ? { category: filters.category } : {}),
    }).toString();
    return this.requestJson(`/admin/audit-logs?${qs}`);
  }
}

function encodeBase64Utf8(input: string): string {
  const bytes = encodeURIComponent(input).replace(/%([0-9A-F]{2})/g, (_, p1) =>
    String.fromCharCode(parseInt(p1, 16))
  );
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes.charCodeAt(i);
    const b = i + 1 < bytes.length ? bytes.charCodeAt(i + 1) : 0;
    const c = i + 2 < bytes.length ? bytes.charCodeAt(i + 2) : 0;
    const triplet = (a << 16) | (b << 8) | c;
    out += chars[(triplet >> 18) & 63];
    out += chars[(triplet >> 12) & 63];
    out += i + 1 < bytes.length ? chars[(triplet >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? chars[triplet & 63] : '=';
  }
  return out;
}

export const api = new MobileApiService();
