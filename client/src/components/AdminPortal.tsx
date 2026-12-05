import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { AdminOverview, AuditLogItem } from '../types';
import {
  ShieldCheck,
  Users,
  History,
  Lock,
  Mail,
  Search,
  CheckCircle,
  XCircle,
  Eye,
  EyeOff,
  LogOut,
  Loader2,
  ShieldAlert,
  BookOpen,
  RefreshCw,
  UserPlus,
  KeyRound,
  ArrowLeft,
  Upload,
  Sliders,
  BarChart3,
  Sun,
  Moon,
  LayoutDashboard,
  Settings,
  Download,
  Archive,
  RotateCcw,
  Menu,
  X,
} from 'lucide-react';
import { useTheme } from './ThemeContext';

interface AdminPortalProps {
  onBackToApp: () => void;
}

type AdminTab = 'overview' | 'doctors' | 'library' | 'ai_management' | 'reports' | 'activity' | 'settings';

const FRIENDLY_ACTION_LABELS: Record<string, string> = {
  ADMIN_CREATED_DOCTOR: 'Doctor account created',
  ADMIN_VERIFIED_DOCTOR: 'Doctor verification updated',
  ADMIN_UPDATED_USER_STATUS: 'Account access status updated',
  ADMIN_RESET_DOCTOR_PASSWORD: 'Doctor account recovery password set',
  ADMIN_STAGED_DATASET: 'Medical reference uploaded for review',
  ADMIN_ROLLED_BACK_DATASET: 'Medical reference rolled back',
  ADMIN_ARCHIVE_REFERENCE: 'Medical reference archived',
  ADMIN_RESTORE_REFERENCE: 'Medical reference restored for review',
  ADMIN_UPDATED_PROMPT: 'AI settings updated',
  USER_PROFILE_UPDATED: 'Account profile updated',
  USER_PASSWORD_CHANGED: 'Account password changed',
  DOCTOR_REGISTERED_PATIENT: 'New patient registered by doctor',
};

const FRIENDLY_CATEGORY_MAP: Record<string, string> = {
  diseases_conditions: 'Diseases & Conditions',
  symptoms_findings: 'Symptoms',
  electropathy_literature: 'Electropathy Remedies',
  clinical_guidelines: 'Clinical Guidelines',
  contraindications_interactions: 'Contraindications',
  medical_investigations: 'Medical Investigations',
  diagnostic_criteria: 'Treatment References',
  emergency_red_flags: 'Emergency Warning Signs',
};

function friendlyRefStatus(reviewStatus: string): { label: string; bg: string; color: string } {
  if (reviewStatus === 'verified') return { label: 'Approved', bg: '#D1FAE5', color: '#047857' };
  if (reviewStatus === 'pending_review') return { label: 'Awaiting Review', bg: '#FEF3C7', color: '#B45309' };
  if (reviewStatus === 'deprecated') return { label: 'Archived', bg: '#E2E8F0', color: '#475569' };
  return { label: 'Rejected', bg: '#FEE2E2', color: '#B91C1C' };
}

export const AdminPortal: React.FC<AdminPortalProps> = ({ onBackToApp }) => {
  const { theme, toggleTheme } = useTheme();
  const [adminUser, setAdminUser] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Login + 2FA State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginStep, setLoginStep] = useState<'credentials' | 'otp_2fa'>('credentials');
  const [challengeToken, setChallengeToken] = useState('');
  const [maskedMobile, setMaskedMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [devOtp, setDevOtp] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Overview
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Doctors & Account Management
  const [doctors, setDoctors] = useState<any[]>([]);
  const [docSearch, setDocSearch] = useState('');
  const [docStatusFilter, setDocStatusFilter] = useState('all');
  const [showCreateDoctor, setShowCreateDoctor] = useState(false);
  const [selectedDoctor, setSelectedDoctor] = useState<any | null>(null);
  const [tempResetPwd, setTempResetPwd] = useState('');
  const [doctorForm, setDoctorForm] = useState({
    fullName: '',
    email: '',
    mobileNumber: '',
    password: '',
    registrationNo: '',
    specialization: 'Electropathy & Integrative Medicine',
    qualification: '',
    clinicName: '',
  });
  const [doctorMsg, setDoctorMsg] = useState<string | null>(null);

  // Knowledge Library
  const [references, setReferences] = useState<any[]>([]);
  const [refFilter, setRefFilter] = useState('all');
  const [refMeta, setRefMeta] = useState({
    collectionType: 'clinical_guidelines',
    evidenceClass: 'Class_I_Evidence_Based',
    sourceName: '',
    title: '',
  });
  const [refMsg, setRefMsg] = useState<string | null>(null);
  const [uploadingRef, setUploadingRef] = useState(false);

  // AI Management (Non-Technical Preferences + Feedback)
  const [aiConfigs, setAiConfigs] = useState<any[]>([]);
  const [aiDefaultLang, setAiDefaultLang] = useState<'en' | 'hi' | 'mr'>('en');
  const [aiDetailLevel, setAiDetailLevel] = useState<'concise' | 'standard' | 'detailed'>('standard');
  const [aiBehaviorNote, setAiBehaviorNote] = useState('');
  const [feedbackList, setFeedbackList] = useState<any[]>([]);
  const [aiMsg, setAiMsg] = useState<string | null>(null);

  // Reports & Analytics
  const [analytics, setAnalytics] = useState<any | null>(null);
  const [dateRange, setDateRange] = useState<'30d' | '7d' | 'all'>('30d');

  // Activity & Security
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [platformStatus, setPlatformStatus] = useState<'Available' | 'Temporarily Unavailable' | 'Maintenance Required'>('Available');

  // Admin Settings
  const [appBranding, setAppBranding] = useState('Electropathy AI Clinical Workspace');
  const [supportContact, setSupportContact] = useState('support@electropathy.ai');
  const [adminFullName, setAdminFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminCurrPwd, setAdminCurrPwd] = useState('');
  const [adminNewPwd, setAdminNewPwd] = useState('');
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);

  useEffect(() => {
    const checkAdminSession = async () => {
      const token = localStorage.getItem('electropathy_admin_token') || localStorage.getItem('electropathy_token');
      if (!token) return;
      const me = await api.getMe();
      if (me.success && me.user?.role === 'admin') {
        setAdminUser(me.user);
        setAdminFullName(me.user.fullName || '');
        setAdminEmail(me.user.email || '');
      }
    };
    checkAdminSession();
  }, []);

  useEffect(() => {
    if (!adminUser) return;
    if (activeTab === 'overview') loadOverview();
    if (activeTab === 'doctors') loadDoctors();
    if (activeTab === 'library') loadReferences();
    if (activeTab === 'ai_management') loadAiManagement();
    if (activeTab === 'reports') loadReports();
    if (activeTab === 'activity') loadActivity();
  }, [activeTab, adminUser]);

  const loadOverview = async () => {
    setLoadingOverview(true);
    try {
      const res = await api.adminGetOverview();
      if (res.success) setOverview(res.overview);
    } finally {
      setLoadingOverview(false);
    }
  };

  const loadDoctors = async () => {
    const res = await api.adminGetDoctors();
    if (res.success) setDoctors(res.doctors || []);
  };

  const loadReferences = async () => {
    const res = await api.adminListDatasets();
    if (res.success) setReferences(res.documents || []);
  };

  const loadAiManagement = async () => {
    const [pRes, fRes] = await Promise.all([api.adminGetPrompts(), api.adminGetFeedbackReports()]);
    if (pRes.success) {
      setAiConfigs(pRes.configs || []);
      const active = (pRes.configs || []).find((c: any) => c.promptKey === 'consultation_copilot' && c.isActive);
      if (active?.customInstructions) setAiBehaviorNote(active.customInstructions);
    }
    if (fRes.success) setFeedbackList(fRes.feedback || []);
  };

  const loadReports = async () => {
    const res = await api.adminGetOutcomeAnalytics();
    if (res.success) setAnalytics(res);
  };

  const loadActivity = async () => {
    const [aRes, hRes] = await Promise.all([api.adminGetAuditLogs(), api.adminGetSystemHealth()]);
    if (aRes.success) setAuditLogs(aRes.logs || []);
    if (hRes.success && hRes.health) {
      if (hRes.health.database === 'connected') setPlatformStatus('Available');
      else setPlatformStatus('Temporarily Unavailable');
    } else {
      setPlatformStatus('Maintenance Required');
    }
  };

  const handleAdminStep1 = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await api.adminLogin(email.trim(), password);
      if (res.success && res.requires2FA && res.challengeToken) {
        setChallengeToken(res.challengeToken);
        setMaskedMobile(res.maskedMobile || 'registered mobile');
        setDevOtp(res.devOtp || null);
        setLoginStep('otp_2fa');
      } else if (res.success && res.user) {
        setAdminUser(res.user);
        setAdminFullName(res.user.fullName || '');
        setAdminEmail(res.user.email || '');
      } else {
        setLoginError(res.message || 'Invalid administrator credentials.');
      }
    } catch {
      setLoginError('Unable to reach administration server.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleAdminVerify2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginLoading(true);
    try {
      const res = await api.verify2fa(challengeToken, otp.trim());
      if (res.success && res.user && res.user.role === 'admin') {
        setAdminUser(res.user);
        setAdminFullName(res.user.fullName || '');
        setAdminEmail(res.user.email || '');
      } else {
        setLoginError(res.message || '2FA verification failed.');
      }
    } catch {
      setLoginError('Unable to verify 2FA OTP.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setDoctorMsg(null);
    const res = await api.adminCreateDoctor(doctorForm);
    if (res.success) {
      setDoctorMsg('Doctor account created and verified.');
      setShowCreateDoctor(false);
      setDoctorForm({
        fullName: '',
        email: '',
        mobileNumber: '',
        password: '',
        registrationNo: '',
        specialization: 'Electropathy & Integrative Medicine',
        qualification: '',
        clinicName: '',
      });
      loadDoctors();
    } else {
      setDoctorMsg(res.message || 'Failed to create doctor account.');
    }
  };

  const handleVerifyDoctor = async (doctorId: string, status: 'verified' | 'pending' | 'suspended') => {
    const res = await api.adminVerifyDoctor(doctorId, status);
    if (res.success) {
      setDoctorMsg(`Doctor status updated to ${status}.`);
      loadDoctors();
    }
  };

  const handleResetDoctorPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDoctor || tempResetPwd.trim().length < 8) return;
    const res = await api.adminResetDoctorPassword(selectedDoctor.id, tempResetPwd.trim());
    if (res.success) {
      setDoctorMsg('Temporary recovery password set and existing sessions signed out.');
      setTempResetPwd('');
      setSelectedDoctor(null);
    } else {
      setDoctorMsg(res.message || 'Could not reset password.');
    }
  };

  const handleUploadReference = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingRef(true);
    setRefMsg(null);
    try {
      const res = await api.adminUploadDataset(file, {
        ...refMeta,
        sourceName: refMeta.sourceName || 'Clinic Medical Editorial Team',
      });
      if (res.success) {
        setRefMsg('Medical reference uploaded and placed in Awaiting Review for Doctor approval.');
        await loadReferences();
      } else {
        setRefMsg(res.message || 'Reference upload failed.');
      }
    } finally {
      setUploadingRef(false);
      e.target.value = '';
    }
  };

  const handleArchiveRestore = async (docId: string, action: 'archive' | 'restore') => {
    const res = await api.adminArchiveDataset(docId, action);
    if (res.success) {
      setRefMsg(action === 'archive' ? 'Medical reference archived.' : 'Medical reference restored to Awaiting Review.');
      loadReferences();
    }
  };

  const handleSaveAiSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiMsg(null);
    const composedPreference = `Default Language: ${aiDefaultLang.toUpperCase()} | Response Detail: ${aiDetailLevel} | Guidance: ${aiBehaviorNote || 'Balanced clinical summaries with clear differential reasoning'}`;
    const res = await api.adminUpdatePrompt('consultation_copilot', composedPreference);
    if (res.success) {
      setAiMsg('Approved AI assistant preferences saved.');
      loadAiManagement();
    } else {
      setAiMsg(res.message || 'Could not save AI settings.');
    }
  };

  const handleRestoreAiVersion = async (version: number) => {
    const res = await api.adminRollbackPrompt('consultation_copilot', version);
    if (res.success) {
      setAiMsg(`Restored configuration version #${version}.`);
      loadAiManagement();
    }
  };

  const handleDownloadCsvReport = () => {
    if (!analytics) return;
    const rows = [
      ['Metric', 'Value'],
      ['Verified Doctors', String(analytics.verifiedDoctors || 0)],
      ['Total Consultations', String(analytics.totalConsultations || 0)],
      ['General AI Conversations', String(analytics.aiAdoption?.general_knowledge || 0)],
      ['Patient Consultation AI Chats', String(analytics.aiAdoption?.patient_consultation || 0)],
      ...Object.entries(analytics.byOutcome || {}).map(([k, v]) => [`Outcome: ${k}`, String(v)]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `electropathy-aggregate-report-${dateRange}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleAdminLogout = async () => {
    await api.logout();
    setAdminUser(null);
    onBackToApp();
  };

  if (!adminUser) {
    return (
      <div style={{ maxWidth: '460px', margin: '48px auto', width: '100%' }}>
        <button
          type="button"
          onClick={onBackToApp}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', color: '#0F4C81', fontWeight: 600, cursor: 'pointer', marginBottom: '16px' }}
        >
          <ArrowLeft size={16} /> Back to Doctor Sign-In
        </button>

        <div className="theme-card" style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', border: '1px solid #E2E8F0', padding: '28px', boxShadow: '0 20px 40px -15px rgba(15, 23, 42, 0.1)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
            <ShieldCheck size={24} color="#0F766E" />
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>Admin Dashboard Sign-In</h2>
          </div>
          <p style={{ fontSize: '0.82rem', color: '#64748B', marginBottom: '18px' }}>
            Sign in with administrator credentials and 2-step mobile verification.
          </p>

          {loginError && (
            <div style={{ backgroundColor: '#FEE2E2', border: '1px solid #FCA5A5', color: '#991B1B', padding: '9px 12px', borderRadius: '8px', fontSize: '0.78rem', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldAlert size={15} /> {loginError}
            </div>
          )}

          {loginStep === 'credentials' ? (
            <form onSubmit={handleAdminStep1} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label className="input-label">Administrator Email</label>
                <div style={{ position: 'relative' }}>
                  <Mail size={15} style={{ position: 'absolute', left: '11px', top: '11px', color: '#94A3B8' }} />
                  <input type="email" className="input-field" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@electropathy.ai" required style={{ paddingLeft: '34px' }} />
                </div>
              </div>
              <div>
                <label className="input-label">Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={15} style={{ position: 'absolute', left: '11px', top: '11px', color: '#94A3B8' }} />
                  <input type={showPassword ? 'text' : 'password'} className="input-field" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" required style={{ paddingLeft: '34px', paddingRight: '36px' }} />
                  <button type="button" onClick={() => setShowPassword(!showPassword)} style={{ position: 'absolute', right: '8px', top: '8px', background: 'none', border: 'none', cursor: 'pointer', color: '#64748B' }}>
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={loginLoading} style={{ height: '40px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}>
                {loginLoading ? 'Checking...' : 'Continue to 2-Step Verification'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminVerify2fa} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: '0.82rem', color: '#334155' }}>
                Enter the 6-digit verification code sent to <strong>{maskedMobile}</strong>.
              </div>
              {devOtp && (
                <div style={{ backgroundColor: '#EFF6FF', border: '1px dashed #93C5FD', color: '#1E40AF', padding: '8px', borderRadius: '8px', fontSize: '0.76rem', textAlign: 'center' }}>
                  Verification Code: <strong>{devOtp}</strong>
                </div>
              )}
              <div style={{ position: 'relative' }}>
                <KeyRound size={15} style={{ position: 'absolute', left: '11px', top: '12px', color: '#94A3B8' }} />
                <input type="text" inputMode="numeric" maxLength={6} className="input-field" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="6-digit code" required style={{ paddingLeft: '34px', letterSpacing: '0.2em', fontWeight: 700 }} />
              </div>
              <button type="submit" disabled={loginLoading} style={{ height: '40px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}>
                {loginLoading ? 'Verifying...' : 'Verify & Open Admin Dashboard'}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: any }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'doctors', label: 'Doctor Management', icon: Users },
    { id: 'library', label: 'Knowledge Library', icon: BookOpen },
    { id: 'ai_management', label: 'AI Management', icon: Sliders },
    { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
    { id: 'activity', label: 'Activity & Security', icon: History },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const filteredDoctors = doctors.filter((d) => {
    if (docStatusFilter !== 'all' && d.verificationStatus !== docStatusFilter) return false;
    if (docSearch.trim()) {
      const q = docSearch.toLowerCase();
      return (
        d.user?.fullName?.toLowerCase().includes(q) ||
        d.user?.email?.toLowerCase().includes(q) ||
        d.registrationNo?.toLowerCase().includes(q) ||
        d.clinicName?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredRefs = references.filter((r) => {
    if (refFilter === 'all') return true;
    return r.reviewStatus === refFilter;
  });

  const sidebarContent = (
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%', padding: '18px 12px', color: '#E2E8F0' }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '4px 6px', marginBottom: '22px' }}>
          <div style={{ width: '34px', height: '34px', borderRadius: '10px', background: '#157A8C', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <ShieldCheck size={18} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.95rem', color: '#FFFFFF' }}>Electropathy AI</div>
            <div style={{ fontSize: '0.7rem', color: '#94A3B8' }}>Admin Dashboard</div>
          </div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.84rem',
                  fontWeight: active ? 700 : 500,
                  background: active ? '#157A8C' : 'transparent',
                  color: active ? '#FFFFFF' : '#CBD5E1',
                  textAlign: 'left',
                }}
              >
                <Icon size={16} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '12px' }}>
        <button
          type="button"
          onClick={toggleTheme}
          style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.05)', color: '#E2E8F0', fontSize: '0.8rem', cursor: 'pointer' }}
        >
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
          <span>{theme === 'dark' ? 'Light Theme' : 'Dark Theme'}</span>
        </button>
        <button
          type="button"
          onClick={handleAdminLogout}
          style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '9px 12px', borderRadius: '10px', border: '1px solid rgba(255,255,255,0.12)', background: 'rgba(255,255,255,0.05)', color: '#FCA5A5', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}
        >
          <LogOut size={15} /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Mobile Header */}
      <div className="hide-on-desktop" style={{ background: '#0B2D3E', color: '#FFFFFF', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button type="button" onClick={() => setMobileMenuOpen(true)} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '8px', padding: '6px', color: '#FFF', display: 'flex' }}>
          <Menu size={20} />
        </button>
        <span style={{ fontWeight: 800 }}>Admin Dashboard</span>
        <button type="button" onClick={handleAdminLogout} style={{ background: 'none', border: 'none', color: '#FCA5A5', fontWeight: 700, fontSize: '0.78rem' }}>
          Sign out
        </button>
      </div>

      {mobileMenuOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', background: 'rgba(15,23,42,0.5)' }} onClick={() => setMobileMenuOpen(false)}>
          <div style={{ width: '250px', background: '#0B2D3E', height: '100%', position: 'relative' }} onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setMobileMenuOpen(false)} style={{ position: 'absolute', top: '12px', right: '10px', background: 'rgba(255,255,255,0.12)', border: 'none', borderRadius: '8px', padding: '4px', color: '#FFF' }}>
              <X size={16} />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      <div style={{ flex: 1, display: 'flex' }}>
        <aside className="hide-on-mobile" style={{ width: '240px', flexShrink: 0, background: '#0B2D3E', minHeight: '100vh', position: 'sticky', top: 0 }}>
          {sidebarContent}
        </aside>

        <main style={{ flex: 1, minWidth: 0, padding: '22px', maxWidth: '1260px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* PAGE 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800 }}>Admin Overview</h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Clinic operations, doctor approvals, and medical library status (patient charts remain private to Doctors)
                  </div>
                </div>
                <button type="button" onClick={loadOverview} className="theme-card" style={{ padding: '8px 14px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: '#FFFFFF', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: 600 }}>
                  <RefreshCw size={14} /> Refresh
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '12px' }}>
                {[
                  { label: 'Total Doctors', value: overview?.doctors?.total ?? 0 },
                  { label: 'Verified Doctors', value: overview?.doctors?.verified ?? 0 },
                  { label: 'Active Doctors', value: overview?.users?.active ?? 0 },
                  { label: 'Pending Approvals', value: overview?.doctors?.pending ?? 0 },
                  { label: 'Total Patients (Aggregate)', value: overview?.patients?.totalRecords ?? 0 },
                  { label: 'Total Consultations', value: overview?.consultations?.total ?? 0 },
                  { label: 'Available References', value: overview?.knowledgeBase?.approved ?? 0 },
                  { label: 'Awaiting Review', value: overview?.knowledgeBase?.awaitingReview ?? 0 },
                ].map((kpi, idx) => (
                  <div key={idx} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 600 }}>{kpi.label}</div>
                    <div style={{ fontSize: '1.7rem', fontWeight: 800, color: '#0B2D3E', marginTop: '4px' }}>
                      {loadingOverview ? '—' : kpi.value}
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Actions */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <button type="button" onClick={() => { setActiveTab('doctors'); setShowCreateDoctor(true); }} style={{ padding: '10px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <UserPlus size={15} /> Add Doctor
                </button>
                <button type="button" onClick={() => { setDocStatusFilter('pending'); setActiveTab('doctors'); }} style={{ padding: '10px 16px', borderRadius: '10px', border: 'none', background: '#0B2D3E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                  Review Doctor Approvals ({overview?.doctors?.pending ?? 0})
                </button>
                <button type="button" onClick={() => setActiveTab('library')} className="theme-card" style={{ padding: '10px 16px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                  Upload Medical Reference
                </button>
                <button type="button" onClick={() => setActiveTab('reports')} className="theme-card" style={{ padding: '10px 16px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                  View Reports
                </button>
              </div>

              {/* Items Requiring Attention & Recent Activity */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
                <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                  <h3 style={{ margin: '0 0 10px', fontSize: '1rem', fontWeight: 800 }}>Items Requiring Attention</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.84rem' }}>
                    <div style={{ padding: '10px', borderRadius: '10px', background: '#FFFBEB', border: '1px solid #FDE68A' }}>
                      <strong>{overview?.doctors?.pending ?? 0}</strong> Doctor account(s) awaiting credential verification
                    </div>
                    <div style={{ padding: '10px', borderRadius: '10px', background: '#EFF6FF', border: '1px solid #BFDBFE' }}>
                      <strong>{overview?.knowledgeBase?.awaitingReview ?? 0}</strong> Medical Reference(s) awaiting Doctor clinical review
                    </div>
                  </div>
                </div>

                <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                  <h3 style={{ margin: '0 0 10px', fontSize: '1rem', fontWeight: 800 }}>Recent Administrative Activity</h3>
                  {(!overview?.recentActivities || overview.recentActivities.length === 0) ? (
                    <div style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>No recent activity recorded.</div>
                  ) : (
                    overview.recentActivities.slice(0, 6).map((act) => (
                      <div key={act.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                        <span>{FRIENDLY_ACTION_LABELS[act.action] || act.maskedSummary || act.action.replace(/_/g, ' ')}</span>
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>{new Date(act.createdAt).toLocaleDateString()}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}

          {/* PAGE 2: DOCTOR MANAGEMENT */}
          {activeTab === 'doctors' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Doctor Management</h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Create doctor accounts, verify qualifications, manage status, and support password recovery</div>
                </div>
                <button type="button" onClick={() => setShowCreateDoctor(!showCreateDoctor)} style={{ padding: '10px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <UserPlus size={15} /> + Add Doctor
                </button>
              </div>

              {doctorMsg && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem', fontWeight: 600 }}>{doctorMsg}</div>}

              {showCreateDoctor && (
                <form onSubmit={handleCreateDoctor} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                  <input className="input-field" placeholder="Doctor Full Name *" value={doctorForm.fullName} onChange={(e) => setDoctorForm({ ...doctorForm, fullName: e.target.value })} required />
                  <input className="input-field" type="email" placeholder="Email *" value={doctorForm.email} onChange={(e) => setDoctorForm({ ...doctorForm, email: e.target.value })} required />
                  <input className="input-field" placeholder="Mobile (+91...) *" value={doctorForm.mobileNumber} onChange={(e) => setDoctorForm({ ...doctorForm, mobileNumber: e.target.value })} required />
                  <input className="input-field" type="password" placeholder="Temporary Password *" value={doctorForm.password} onChange={(e) => setDoctorForm({ ...doctorForm, password: e.target.value })} required minLength={8} />
                  <input className="input-field" placeholder="Registration Number" value={doctorForm.registrationNo} onChange={(e) => setDoctorForm({ ...doctorForm, registrationNo: e.target.value })} />
                  <input className="input-field" placeholder="Qualifications (e.g., BEMS, MD)" value={doctorForm.qualification} onChange={(e) => setDoctorForm({ ...doctorForm, qualification: e.target.value })} />
                  <input className="input-field" placeholder="Clinic Name" value={doctorForm.clinicName} onChange={(e) => setDoctorForm({ ...doctorForm, clinicName: e.target.value })} />
                  <button type="submit" style={{ padding: '9px 14px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>Create & Verify Doctor</button>
                </form>
              )}

              <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px', display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ flex: '1 1 220px', display: 'flex', alignItems: 'center', gap: '8px', padding: '0 10px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)' }}>
                  <Search size={15} color="#64748B" />
                  <input value={docSearch} onChange={(e) => setDocSearch(e.target.value)} placeholder="Search by name, email, clinic, or registration..." style={{ flex: 1, border: 'none', background: 'transparent', padding: '8px 0', outline: 'none', fontSize: '0.84rem' }} />
                </div>
                <select value={docStatusFilter} onChange={(e) => setDocStatusFilter(e.target.value)} className="input-field" style={{ padding: '8px 12px', borderRadius: '10px' }}>
                  <option value="all">All Verification Statuses</option>
                  <option value="verified">Verified</option>
                  <option value="pending">Pending Approval</option>
                  <option value="suspended">Suspended</option>
                </select>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {filteredDoctors.map((d) => (
                  <div key={d.id} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: '0.96rem' }}>{d.user?.fullName || 'Doctor'}</strong>
                        <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 700, background: d.verificationStatus === 'verified' ? '#D1FAE5' : d.verificationStatus === 'pending' ? '#FEF3C7' : '#FEE2E2', color: d.verificationStatus === 'verified' ? '#047857' : d.verificationStatus === 'pending' ? '#B45309' : '#B91C1C' }}>
                          {d.verificationStatus === 'verified' ? 'Verified' : d.verificationStatus === 'pending' ? 'Pending Approval' : 'Suspended'}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                        {d.user?.email} • {d.user?.mobileNumber} • Reg: {d.registrationNo || 'Not provided'} • {d.qualification || 'Qualifications on file'} • {d.clinicName || 'Clinic'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {d.verificationStatus !== 'verified' && (
                        <button type="button" onClick={() => handleVerifyDoctor(d.id, 'verified')} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: 'none', background: '#10B981', color: '#FFF', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}>
                          <CheckCircle size={13} /> Verify & Activate
                        </button>
                      )}
                      {d.verificationStatus !== 'suspended' && (
                        <button type="button" onClick={() => handleVerifyDoctor(d.id, 'suspended')} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: '1px solid #FCA5A5', background: '#FEF2F2', color: '#B91C1C', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}>
                          <XCircle size={13} /> Suspend
                        </button>
                      )}
                      <button type="button" onClick={() => setSelectedDoctor(d)} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', fontWeight: 600, fontSize: '0.76rem', cursor: 'pointer' }}>
                        Reset Password
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {selectedDoctor && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setSelectedDoctor(null)}>
                  <form onSubmit={handleResetDoctorPassword} onClick={(e) => e.stopPropagation()} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '16px', padding: '22px', width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>Account Recovery: {selectedDoctor.user?.fullName}</h3>
                    <input type="password" value={tempResetPwd} onChange={(e) => setTempResetPwd(e.target.value)} placeholder="New temporary password (min 8 chars)" minLength={8} required className="input-field" />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                      <button type="button" onClick={() => setSelectedDoctor(null)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent' }}>Cancel</button>
                      <button type="submit" style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#0F4C81', color: '#FFF', fontWeight: 700 }}>Set Temporary Password</button>
                    </div>
                  </form>
                </div>
              )}
            </>
          )}

          {/* PAGE 3: KNOWLEDGE LIBRARY */}
          {activeTab === 'library' && (
            <>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Medical Knowledge Library</h2>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Upload clinical references for Doctor approval before they become available to the live AI Assistant
                </div>
              </div>

              {refMsg && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem', fontWeight: 600 }}>{refMsg}</div>}

              <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px', alignItems: 'center' }}>
                <input className="input-field" placeholder="Reference Title *" value={refMeta.title} onChange={(e) => setRefMeta({ ...refMeta, title: e.target.value })} />
                <input className="input-field" placeholder="Author / Source *" value={refMeta.sourceName} onChange={(e) => setRefMeta({ ...refMeta, sourceName: e.target.value })} />
                <select className="input-field" value={refMeta.collectionType} onChange={(e) => setRefMeta({ ...refMeta, collectionType: e.target.value })}>
                  {Object.entries(FRIENDLY_CATEGORY_MAP).map(([id, label]) => (
                    <option key={id} value={id}>{label}</option>
                  ))}
                </select>
                <label style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px 14px', borderRadius: '10px', background: '#157A8C', color: '#FFF', fontWeight: 700, fontSize: '0.82rem', cursor: uploadingRef ? 'wait' : 'pointer' }}>
                  <Upload size={15} /> {uploadingRef ? 'Uploading...' : 'Upload Medical Reference'}
                  <input type="file" accept=".json,.csv,.xlsx,.xls,.txt" onChange={handleUploadReference} disabled={uploadingRef} style={{ display: 'none' }} />
                </label>
              </div>

              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {[
                  { id: 'all', label: 'All References' },
                  { id: 'pending_review', label: 'Awaiting Review' },
                  { id: 'verified', label: 'Approved' },
                  { id: 'deprecated', label: 'Archived' },
                ].map((f) => (
                  <button key={f.id} type="button" onClick={() => setRefFilter(f.id)} style={{ padding: '6px 12px', borderRadius: '999px', border: '1px solid var(--border-medium)', background: refFilter === f.id ? '#0B2D3E' : 'var(--bg-surface)', color: refFilter === f.id ? '#FFF' : 'var(--text-main)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}>
                    {f.label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {filteredRefs.map((doc) => {
                  const st = friendlyRefStatus(doc.reviewStatus);
                  return (
                    <div key={doc.id} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px 16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <strong>{doc.title || doc.fileName}</strong>
                          <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 700, background: st.bg, color: st.color }}>{st.label}</span>
                          <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', background: '#EFF6FF', color: '#1E40AF', fontWeight: 600 }}>
                            {FRIENDLY_CATEGORY_MAP[doc.collectionType] || doc.collectionType}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                          Source: {doc.sourceName || 'Clinical Team'} • Version {doc.version || 1} • Uploaded {new Date(doc.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        {doc.reviewStatus !== 'deprecated' ? (
                          <button type="button" onClick={() => handleArchiveRestore(doc.id, 'archive')} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}>
                            <Archive size={13} /> Archive
                          </button>
                        ) : (
                          <button type="button" onClick={() => handleArchiveRestore(doc.id, 'restore')} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '8px', border: '1px solid #0F766E', background: '#F0FDFA', color: '#0F766E', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                            <RotateCcw size={13} /> Restore for Review
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* PAGE 4: AI MANAGEMENT (NON-TECHNICAL PREFERENCES + SANITIZED FEEDBACK) */}
          {activeTab === 'ai_management' && (
            <>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>AI Assistant Settings & Quality</h2>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Configure approved assistant behaviour while core clinical safety standards remain locked and protected
                </div>
              </div>

              {aiMsg && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem', fontWeight: 600 }}>{aiMsg}</div>}

              <form onSubmit={handleSaveAiSettings} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#F0FDFA', border: '1px solid #99F6E4', fontSize: '0.8rem', color: '#115E59' }}>
                  <strong>Clinical Safety Protection Active:</strong> Doctor-only guidance, citation requirements, and clear distinction between evidence-based care and traditional Electropathy references cannot be turned off.
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Default Response Language</label>
                    <select value={aiDefaultLang} onChange={(e) => setAiDefaultLang(e.target.value as any)} className="input-field" style={{ width: '100%' }}>
                      <option value="en">English</option>
                      <option value="hi">Hindi</option>
                      <option value="mr">Marathi</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Response Detail Preference</label>
                    <select value={aiDetailLevel} onChange={(e) => setAiDetailLevel(e.target.value as any)} className="input-field" style={{ width: '100%' }}>
                      <option value="concise">Concise Summary</option>
                      <option value="standard">Balanced Clinical Guidance</option>
                      <option value="detailed">Comprehensive Clinical Notes</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Approved Style & Emphasis Guidelines</label>
                  <textarea value={aiBehaviorNote} onChange={(e) => setAiBehaviorNote(e.target.value)} rows={3} placeholder="e.g., Emphasize red-flag precautions and clear follow-up timelines..." className="input-field" style={{ width: '100%' }} />
                </div>
                <div>
                  <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>Save Approved AI Settings</button>
                </div>
              </form>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
                <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                  <h4 style={{ margin: '0 0 10px', fontWeight: 800 }}>Configuration Version History</h4>
                  {aiConfigs.length === 0 ? (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Using default approved clinical configuration.</div>
                  ) : (
                    aiConfigs.slice(0, 6).map((cfg) => (
                      <div key={cfg.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                        <div>
                          <strong>Version #{cfg.version}</strong> {cfg.isActive && <span style={{ color: '#059669', fontWeight: 700 }}>(Active)</span>}
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{new Date(cfg.createdAt).toLocaleDateString()}</div>
                        </div>
                        {!cfg.isActive && (
                          <button type="button" onClick={() => handleRestoreAiVersion(cfg.version)} style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--border-medium)', fontSize: '0.74rem', cursor: 'pointer' }}>
                            Restore
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                  <h4 style={{ margin: '0 0 10px', fontWeight: 800 }}>Sanitized Doctor Feedback ({feedbackList.length})</h4>
                  {feedbackList.length === 0 ? (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No doctor feedback submitted yet (patient details are always excluded).</div>
                  ) : (
                    feedbackList.slice(0, 8).map((fb) => (
                      <div key={fb.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.8rem' }}>
                        <strong>{fb.doctorFeedback}</strong> • {fb.recommendationType}
                        {fb.feedbackReason && <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{fb.feedbackReason}</div>}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}

          {/* PAGE 5: REPORTS & ANALYTICS */}
          {activeTab === 'reports' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Reports & Analytics</h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Aggregate clinic adoption, reference verification, and outcome metrics (no patient identities)</div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <select value={dateRange} onChange={(e) => setDateRange(e.target.value as any)} className="input-field" style={{ padding: '8px 10px', borderRadius: '10px' }}>
                    <option value="7d">Last 7 Days</option>
                    <option value="30d">Last 30 Days</option>
                    <option value="all">All Time</option>
                  </select>
                  <button type="button" onClick={handleDownloadCsvReport} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '10px', border: 'none', background: '#0B2D3E', color: '#FFF', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}>
                    <Download size={14} /> Download CSV
                  </button>
                </div>
              </div>

              {analytics && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                  <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                    <h4 style={{ margin: '0 0 12px', fontWeight: 800 }}>AI Assistant Usage Breakdown</h4>
                    {[
                      { label: 'General Medical Assistant', count: analytics.aiAdoption?.general_knowledge || 0, color: '#0F766E' },
                      { label: 'Patient Consultation Assistant', count: analytics.aiAdoption?.patient_consultation || 0, color: '#0F4C81' },
                    ].map((row) => {
                      const max = Math.max(1, (analytics.aiAdoption?.general_knowledge || 0) + (analytics.aiAdoption?.patient_consultation || 0));
                      return (
                        <div key={row.label} style={{ marginBottom: '10px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 600 }}>
                            <span>{row.label}</span>
                            <span>{row.count}</span>
                          </div>
                          <div style={{ height: '8px', background: '#E2E8F0', borderRadius: '999px', marginTop: '4px', overflow: 'hidden' }}>
                            <div style={{ width: `${Math.round((row.count / max) * 100)}%`, height: '100%', background: row.color }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                    <h4 style={{ margin: '0 0 12px', fontWeight: 800 }}>Aggregate Clinical Outcomes</h4>
                    {Object.entries(analytics.byOutcome || {}).length === 0 ? (
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No consultation outcomes recorded yet.</div>
                    ) : (
                      Object.entries(analytics.byOutcome || {}).map(([status, count]) => (
                        <div key={status} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.82rem' }}>
                          <span style={{ textTransform: 'capitalize' }}>{status}</span>
                          <strong>{String(count)}</strong>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                    <h4 style={{ margin: '0 0 12px', fontWeight: 800 }}>Reference Verification Summary</h4>
                    {Object.entries(analytics.knowledgeSummary || {}).map(([k, v]) => (
                      <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.82rem' }}>
                        <span>{friendlyRefStatus(k).label}</span>
                        <strong>{String(v)}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* PAGE 6: ACTIVITY & SECURITY */}
          {activeTab === 'activity' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Activity & Security</h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Human-readable administrative activity history & service availability</div>
                </div>
                <span style={{ padding: '6px 14px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: 800, background: platformStatus === 'Available' ? '#D1FAE5' : '#FEF3C7', color: platformStatus === 'Available' ? '#047857' : '#B45309' }}>
                  Platform Status: {platformStatus}
                </span>
              </div>

              <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
                {auditLogs.length === 0 ? (
                  <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>No recent security or administrative events.</div>
                ) : (
                  auditLogs.map((log) => (
                    <div key={log.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border-light)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px', fontSize: '0.82rem' }}>
                      <div>
                        <strong>{FRIENDLY_ACTION_LABELS[log.action] || log.maskedSummary || log.action.replace(/_/g, ' ')}</strong>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                          Performed by {log.admin?.fullName || log.actorRole || 'Administrator'}
                        </div>
                      </div>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {/* PAGE 7: SETTINGS */}
          {activeTab === 'settings' && (
            <>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Platform & Administrator Settings</h2>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Manage clinic branding, contact preferences, and administrator security</div>
              </div>

              {settingsMsg && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem', fontWeight: 600 }}>{settingsMsg}</div>}

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await api.updateProfile({ fullName: adminFullName, email: adminEmail });
                  if (res.success) setSettingsMsg('Administrator profile and operational settings saved.');
                }}
                className="theme-card"
                style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}
              >
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Application Display Name</label>
                    <input className="input-field" value={appBranding} onChange={(e) => setAppBranding(e.target.value)} style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Support Contact Email</label>
                    <input className="input-field" value={supportContact} onChange={(e) => setSupportContact(e.target.value)} style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Administrator Full Name</label>
                    <input className="input-field" value={adminFullName} onChange={(e) => setAdminFullName(e.target.value)} style={{ width: '100%' }} />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Administrator Email</label>
                    <input className="input-field" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} style={{ width: '100%' }} />
                  </div>
                </div>
                <div>
                  <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>Save Operational Settings</button>
                </div>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await api.changePassword(adminCurrPwd, adminNewPwd);
                  if (res.success) {
                    setAdminCurrPwd('');
                    setAdminNewPwd('');
                    setSettingsMsg('Administrator password updated.');
                  } else {
                    setSettingsMsg(res.message || 'Could not update password.');
                  }
                }}
                className="theme-card"
                style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '10px' }}
              >
                <h4 style={{ margin: 0, fontWeight: 800 }}>Update Administrator Password</h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                  <input type="password" className="input-field" placeholder="Current Password" value={adminCurrPwd} onChange={(e) => setAdminCurrPwd(e.target.value)} required />
                  <input type="password" className="input-field" placeholder="New Password (min 8 chars)" value={adminNewPwd} onChange={(e) => setAdminNewPwd(e.target.value)} required minLength={8} />
                </div>
                <div>
                  <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#0B2D3E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>Change Password</button>
                </div>
              </form>
            </>
          )}
        </main>
      </div>
    </div>
  );
};
