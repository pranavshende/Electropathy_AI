import { AuthResponse, DoctorDashboardData, DoctorPatientSummary, User } from '../types';
import { clearSessionSecrets, getSecret, SECRET_KEYS, setSecret } from './storage';

const DEFAULT_API_BASE = 'https://electropathy-ai.onrender.com/api';
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_BASE).replace(/\/+$/, '');

async function safeParseJson(res: Response): Promise<any> {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return {
      success: false,
      message: `Server returned HTTP ${res.status} (${res.statusText || 'non-JSON response'})`,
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

    const res = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data: AuthResponse = await safeParseJson(res);
    if (data.success && data.tokens?.accessToken) {
      await this.persistSession(data.tokens, data.user);
    }
    return data;
  }

  async verify2fa(challengeToken: string, otp: string, trustDevice = true): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/verify-2fa`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeToken, otp, trustDevice }),
    });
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

  async getMe(): Promise<{ success: boolean; user?: User; authRejected?: boolean }> {
    const res = await this.fetchWithAuth('/auth/me');
    if (res.status === 401 || res.status === 403) {
      return { success: false, authRejected: true };
    }
    const data = await res.json();
    if (data.success && data.user) {
      await setSecret(SECRET_KEYS.USER_CACHE, JSON.stringify(data.user));
    }
    return data;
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

  async getDashboard(): Promise<{ success: boolean } & Partial<DoctorDashboardData>> {
    const res = await this.fetchWithAuth('/doctor/dashboard');
    return res.json();
  }

  async getPatients(search = ''): Promise<{ success: boolean; patients?: DoctorPatientSummary[] }> {
    const q = search.trim() ? `?search=${encodeURIComponent(search.trim())}&limit=30` : '?limit=30';
    const res = await this.fetchWithAuth(`/doctor/patients${q}`);
    return res.json();
  }

  async getConsultations(): Promise<{ success: boolean; consultations?: any[] }> {
    const res = await this.fetchWithAuth('/doctor/consultations?limit=25');
    return res.json();
  }

  async getAppointments(): Promise<{ success: boolean; followUps?: any[] }> {
    const res = await this.fetchWithAuth('/doctor/appointments');
    return res.json();
  }

  async askGeneralAi(query: string, ragMode: 'auto' | 'local' | 'global' | 'drift' = 'auto'): Promise<any> {
    const res = await this.fetchWithAuth('/doctor/ai/general-knowledge', {
      method: 'POST',
      body: JSON.stringify({ query, ragMode }),
    });
    return res.json();
  }

  async searchMedicalLibrary(query = ''): Promise<{ success: boolean; items?: any[] }> {
    const q = query.trim() ? `?search=${encodeURIComponent(query.trim())}` : '';
    const res = await this.fetchWithAuth(`/doctor/medical-library${q}`);
    return res.json();
  }
}

export const api = new MobileApiService();
