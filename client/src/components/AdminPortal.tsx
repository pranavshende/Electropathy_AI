import React, { useState, useEffect, useCallback } from 'react';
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
  Copy,
  Check,
  Award,
  Activity,
  ChevronDown,
  MessageSquareHeart,
  FileClock,
} from 'lucide-react';
import { useTheme } from './ThemeContext';

interface AdminPortalProps {
  onBackToApp: () => void;
}

type AdminTab = 'overview' | 'doctors' | 'library' | 'ai_quality' | 'reports' | 'activity' | 'settings';
type SettingsSection = 'profile' | 'branding' | 'notifications' | 'security';

const FRIENDLY_ACTION_LABELS: Record<string, string> = {
  ADMIN_PROVISIONED_DOCTOR: 'Doctor account created',
  ADMIN_CREATED_DOCTOR: 'Doctor account created',
  ADMIN_VERIFIED_DOCTOR: 'Doctor verification updated',
  ADMIN_UPDATED_REVIEWER_ACCESS: 'Reference reviewer access updated',
  ADMIN_UPDATED_USER_STATUS: 'Account access status updated',
  ADMIN_ISSUED_PASSWORD_RESET_LINK: 'Single-use password recovery link generated',
  ADMIN_RESET_DOCTOR_PASSWORD: 'Doctor account recovery password updated',
  ADMIN_STAGED_DATASET: 'Medical reference uploaded for review',
  ADMIN_ROLLED_BACK_DATASET: 'Medical reference rolled back',
  ADMIN_ARCHIVE_REFERENCE: 'Medical reference archived',
  ADMIN_RESTORE_REFERENCE: 'Medical reference restored for review',
  ADMIN_RESOLVED_AI_FEEDBACK: 'Doctor AI feedback updated',
  ADMIN_UPDATED_KNOWLEDGE_REQUEST: 'Knowledge improvement request updated',
  ADMIN_UPDATED_PLATFORM_SETTING: 'Platform preferences saved',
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

const DOC_TYPE_LABELS: Record<string, string> = {
  reference_book: 'Reference Book',
  clinical_guideline: 'Clinical Guideline',
  formulation_compendium: 'Formulation Compendium',
  research_paper: 'Research Paper',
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
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('profile');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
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

  // Doctors Management
  const [doctors, setDoctors] = useState<any[]>([]);
  const [docSearch, setDocSearch] = useState('');
  const [docStatusFilter, setDocStatusFilter] = useState('all');
  const [showCreateDoctor, setShowCreateDoctor] = useState(false);
  const [doctorForm, setDoctorForm] = useState({
    fullName: '',
    email: '',
    mobileNumber: '',
    password: '',
    registrationNo: '',
    specialization: 'Electropathy & Integrative Medicine',
    qualification: '',
    clinicName: '',
    autoVerify: false,
    canVerifyReferences: false,
    sendInvite: false,
  });
  const [doctorMsg, setDoctorMsg] = useState<string | null>(null);
  const [recoveryModal, setRecoveryModal] = useState<{ doctorName: string; resetUrl: string; expiresAt: string } | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);
  const [activityModal, setActivityModal] = useState<any | null>(null);

  // Medical Knowledge Library
  const [references, setReferences] = useState<any[]>([]);
  const [refFilter, setRefFilter] = useState('all');
  const [refDocTypeFilter, setRefDocTypeFilter] = useState('all');
  const [refSearch, setRefSearch] = useState('');
  const [refMeta, setRefMeta] = useState({
    collectionType: 'clinical_guidelines',
    evidenceClass: 'Class_I_Evidence_Based',
    documentType: 'clinical_guideline',
    sourceName: '',
    title: '',
    publicationDate: '',
  });
  const [refMsg, setRefMsg] = useState<string | null>(null);
  const [uploadingRef, setUploadingRef] = useState(false);
  const [versionModal, setVersionModal] = useState<{ title: string; versions: any[] } | null>(null);

  // AI Quality & Feedback
  const [aiPrefs, setAiPrefs] = useState({
    citationRequired: true,
    responseTone: 'balanced',
    defaultLanguage: 'en',
    includeSafetyWarnings: true,
    maxReferencesPerReply: 5,
  });
  const [feedbackList, setFeedbackList] = useState<any[]>([]);
  const [feedbackSummary, setFeedbackSummary] = useState<Record<string, number>>({});
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState('all');
  const [knowledgeRequests, setKnowledgeRequests] = useState<any[]>([]);
  const [krStatusFilter, setKrStatusFilter] = useState('all');
  const [aiMsg, setAiMsg] = useState<string | null>(null);

  // Reports
  const [analytics, setAnalytics] = useState<any | null>(null);
  const [dateRange, setDateRange] = useState<'today' | '7d' | '30d' | '90d' | 'custom' | 'all'>('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  // Activity & Security
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [auditPage, setAuditPage] = useState(1);
  const [auditTotalPages, setAuditTotalPages] = useState(1);
  const [auditSearch, setAuditSearch] = useState('');
  const [auditCategory, setAuditCategory] = useState('all');
  const [auditFrom, setAuditFrom] = useState('');
  const [auditTo, setAuditTo] = useState('');
  const [platformStatus, setPlatformStatus] = useState<'Available' | 'Temporarily Unavailable' | 'Maintenance Required'>('Available');

  // Platform & Admin Profile Settings
  const [brandingPrefs, setBrandingPrefs] = useState({
    platformName: 'Electropathy AI',
    organizationName: 'Electropathy Clinical Practice Network',
    supportEmail: 'support@electropathyai.local',
    supportPhone: '',
    maintenanceBanner: '',
  });
  const [notifPrefs, setNotifPrefs] = useState({
    enableInAppAlerts: true,
    followUpReminderHours: 24,
    requireConsentBeforeAiAnalysis: true,
  });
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

  const loadOverview = useCallback(async () => {
    setLoadingOverview(true);
    try {
      const res = await api.adminGetOverview();
      if (res.success) setOverview(res.overview);
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const loadDoctors = useCallback(async () => {
    const res = await api.adminGetDoctors();
    if (res.success) setDoctors(res.doctors || []);
  }, []);

  const loadReferences = useCallback(async () => {
    const res = await api.adminListDatasets('all');
    if (res.success) setReferences(res.documents || []);
  }, []);

  const loadAiQuality = useCallback(async () => {
    const [sRes, fRes, kRes] = await Promise.all([
      api.adminGetPlatformSettings(),
      api.adminGetFeedbackReports({ status: feedbackStatusFilter }),
      api.adminListKnowledgeRequests(krStatusFilter),
    ]);
    if (sRes.success && sRes.settings?.ai_quality_preferences) {
      setAiPrefs(sRes.settings.ai_quality_preferences);
    }
    if (fRes.success) {
      setFeedbackList(fRes.feedback || []);
      setFeedbackSummary(fRes.summary || {});
    }
    if (kRes.success) {
      setKnowledgeRequests(kRes.requests || []);
    }
  }, [feedbackStatusFilter, krStatusFilter]);

  const loadReports = useCallback(async () => {
    const res = await api.adminGetOutcomeAnalytics({
      range: dateRange,
      dateFrom: dateRange === 'custom' ? customFrom : undefined,
      dateTo: dateRange === 'custom' ? customTo : undefined,
    });
    if (res.success) setAnalytics(res);
  }, [dateRange, customFrom, customTo]);

  const loadActivity = useCallback(async () => {
    const [aRes, hRes] = await Promise.all([
      api.adminGetAuditLogs(auditPage, 25, {
        search: auditSearch,
        category: auditCategory,
        dateFrom: auditFrom,
        dateTo: auditTo,
      }),
      api.adminGetSystemHealth(),
    ]);
    if (aRes.success) {
      setAuditLogs(aRes.logs || []);
      setAuditTotalPages(aRes.totalPages || 1);
    }
    if (hRes.success && hRes.health) {
      setPlatformStatus(hRes.health.database === 'connected' ? 'Available' : 'Temporarily Unavailable');
    } else {
      setPlatformStatus('Maintenance Required');
    }
  }, [auditPage, auditSearch, auditCategory, auditFrom, auditTo]);

  const loadPlatformSettings = useCallback(async () => {
    const res = await api.adminGetPlatformSettings();
    if (res.success && res.settings) {
      if (res.settings.platform_branding) setBrandingPrefs(res.settings.platform_branding);
      if (res.settings.notification_defaults) setNotifPrefs(res.settings.notification_defaults);
    }
  }, []);

  useEffect(() => {
    if (!adminUser) return;
    if (activeTab === 'overview') loadOverview();
    if (activeTab === 'doctors') loadDoctors();
    if (activeTab === 'library') loadReferences();
    if (activeTab === 'ai_quality') loadAiQuality();
    if (activeTab === 'reports') loadReports();
    if (activeTab === 'activity') loadActivity();
    if (activeTab === 'settings') loadPlatformSettings();
  }, [activeTab, adminUser, loadOverview, loadDoctors, loadReferences, loadAiQuality, loadReports, loadActivity, loadPlatformSettings]);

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
      setLoginError('Unable to verify verification code.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setDoctorMsg(null);
    const res = await api.adminCreateDoctor({
      fullName: doctorForm.fullName,
      email: doctorForm.email,
      mobileNumber: doctorForm.mobileNumber,
      password: doctorForm.sendInvite ? undefined : doctorForm.password,
      registrationNo: doctorForm.registrationNo,
      specialization: doctorForm.specialization,
      qualification: doctorForm.qualification,
      clinicName: doctorForm.clinicName,
      autoVerify: doctorForm.autoVerify,
      canVerifyReferences: doctorForm.canVerifyReferences,
      sendInvite: doctorForm.sendInvite,
    });
    if (res.success) {
      setDoctorMsg(
        doctorForm.autoVerify
          ? 'Doctor account created and verified.'
          : 'Doctor account created (Pending verification — approve when credentials are checked).'
      );
      if (res.recoveryLink?.resetUrl) {
        setRecoveryModal({
          doctorName: doctorForm.fullName,
          resetUrl: res.recoveryLink.resetUrl,
          expiresAt: res.recoveryLink.expiresAt,
        });
      }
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
        autoVerify: false,
        canVerifyReferences: false,
        sendInvite: false,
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

  const handleToggleReviewer = async (doc: any) => {
    const next = !doc.canVerifyReferences;
    const res = await api.adminSetDoctorReviewer(doc.id, next);
    if (res.success) {
      setDoctorMsg(
        next
          ? `${doc.user?.fullName || 'Doctor'} authorized to review Medical Library references.`
          : `Reference review access revoked for ${doc.user?.fullName || 'Doctor'}.`
      );
      loadDoctors();
    }
  };

  const handleGenerateRecoveryLink = async (doc: any) => {
    setDoctorMsg(null);
    const res = await api.adminResetDoctorPassword(doc.id);
    if (res.success && res.resetUrl) {
      setCopiedRecovery(false);
      setRecoveryModal({
        doctorName: doc.user?.fullName || 'Doctor',
        resetUrl: res.resetUrl,
        expiresAt: res.expiresAt,
      });
      setDoctorMsg('Single-use 24-hour password recovery link generated and prior sessions signed out.');
    } else {
      setDoctorMsg(res.message || 'Could not generate recovery link.');
    }
  };

  const handleOpenDoctorActivity = async (docId: string) => {
    const res = await api.adminGetDoctorActivity(docId);
    if (res.success) setActivityModal(res.activity);
  };

  const handleUploadReference = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingRef(true);
    setRefMsg(null);
    try {
      const res = await api.adminUploadDataset(file, {
        collectionType: refMeta.collectionType,
        evidenceClass: refMeta.evidenceClass,
        documentType: refMeta.documentType,
        sourceName: refMeta.sourceName || 'Clinic Medical Editorial Team',
        title: refMeta.title || undefined,
        publicationDate: refMeta.publicationDate || undefined,
      });
      if (res.success) {
        setRefMsg('Medical reference uploaded and placed in Awaiting Review for authorized Reviewer approval.');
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

  const handleViewVersions = async (doc: any) => {
    const res = await api.adminGetDatasetVersions(doc.id);
    if (res.success) {
      setVersionModal({ title: doc.title || doc.fileName, versions: res.versions || [] });
    }
  };

  const handleRollbackVersion = async (docId: string) => {
    const res = await api.adminRollbackDataset(docId);
    if (res.success) {
      setRefMsg('Selected version rolled back and placed in Awaiting Review for reviewer verification.');
      setVersionModal(null);
      loadReferences();
    } else {
      setRefMsg(res.message || 'Rollback failed.');
    }
  };

  const handleSaveAiPrefs = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiMsg(null);
    const res = await api.adminUpdatePlatformSettings('ai_quality_preferences', aiPrefs);
    if (res.success) {
      setAiMsg('Structured AI quality preferences saved.');
    } else {
      setAiMsg(res.message || 'Could not save AI preferences.');
    }
  };

  const handleResolveFeedback = async (id: string, resolutionStatus: 'open' | 'reviewed' | 'resolved') => {
    const res = await api.adminResolveFeedback(id, resolutionStatus);
    if (res.success) {
      setAiMsg(`Feedback marked as ${resolutionStatus}.`);
      loadAiQuality();
    }
  };

  const handleResolveKnowledgeReq = async (
    id: string,
    status: 'submitted' | 'under_review' | 'resolved' | 'rejected'
  ) => {
    const res = await api.adminResolveKnowledgeRequest(id, status);
    if (res.success) {
      setAiMsg(`Knowledge improvement request updated to ${status.replace('_', ' ')}.`);
      loadAiQuality();
    }
  };

  const handleDownloadCsvReport = async () => {
    try {
      const blob = await api.adminDownloadOutcomeAnalyticsCsv({
        range: dateRange,
        dateFrom: dateRange === 'custom' ? customFrom : undefined,
        dateTo: dateRange === 'custom' ? customTo : undefined,
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `electropathy-admin-report-${dateRange}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // ignore download errors
    }
  };

  const handleAdminLogout = async () => {
    await api.logout();
    setAdminUser(null);
    onBackToApp();
  };

  const openProfileSettings = (section: SettingsSection) => {
    setSettingsSection(section);
    setActiveTab('settings');
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
  };

  if (!adminUser) {
    return (
      <div style={{ maxWidth: '460px', margin: '48px auto', width: '100%', padding: '0 16px' }}>
        <button
          type="button"
          onClick={onBackToApp}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 600, cursor: 'pointer', marginBottom: '16px' }}
        >
          <ArrowLeft size={16} /> Back to Doctor Sign-In
        </button>

        <div className="theme-card" style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '28px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '10px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: '#08142E',
                border: '1px solid rgba(15, 76, 92, 0.2)',
                overflow: 'hidden',
                flexShrink: 0,
              }}
            >
              <img src="/logo-mark.png" alt="Electropathy AI Logo" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
            </div>
            <div>
              <h2 className="font-editorial" style={{ margin: 0, fontSize: '1.3rem', fontWeight: 600, color: 'var(--text-main)' }}>Admin Dashboard Sign-In</h2>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Electropathy AI Governance Portal</div>
            </div>
          </div>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '18px' }}>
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
                <label htmlFor="admin-portal-email" className="input-label">Administrator Email</label>
                <div style={{ position: 'relative' }}>
                  <Mail size={15} style={{ position: 'absolute', left: '11px', top: '11px', color: '#94A3B8' }} />
                  <input id="admin-portal-email" name="email" type="email" autoComplete="username" className="input-field" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@electropathy.ai" required style={{ paddingLeft: '34px' }} />
                </div>
              </div>
              <div>
                <label htmlFor="admin-portal-password" className="input-label">Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={15} style={{ position: 'absolute', left: '11px', top: '11px', color: '#94A3B8' }} />
                  <input id="admin-portal-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" className="input-field" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter password" required style={{ paddingLeft: '34px', paddingRight: '36px' }} />
                  <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)} style={{ position: 'absolute', right: '8px', top: '8px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={loginLoading} className="btn-primary" style={{ height: '40px', borderRadius: '10px', fontWeight: 700, cursor: 'pointer' }}>
                {loginLoading ? 'Checking...' : 'Continue to Verification'}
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

  // Exact 6 primary Admin destinations
  const NAV_ITEMS: Array<{ id: AdminTab; label: string; icon: any }> = [
    { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'doctors', label: 'Doctors', icon: Users },
    { id: 'library', label: 'Medical Knowledge', icon: BookOpen },
    { id: 'ai_quality', label: 'AI Quality & Feedback', icon: Sliders },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'activity', label: 'Activity & Security', icon: History },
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
    if (refFilter !== 'all' && r.reviewStatus !== refFilter) return false;
    if (refDocTypeFilter !== 'all' && r.documentType !== refDocTypeFilter) return false;
    if (refSearch.trim()) {
      const q = refSearch.toLowerCase();
      return (
        String(r.title || '').toLowerCase().includes(q) ||
        String(r.fileName || '').toLowerCase().includes(q) ||
        String(r.sourceName || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const sidebarContent = (
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: '100%', padding: '18px 12px', color: '#E2E8F0', position: 'relative' }}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '4px 6px', marginBottom: '22px' }}>
          <div style={{ width: '36px', height: '36px', borderRadius: '9px', background: '#08142E', border: '1px solid rgba(255,255,255,0.16)', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <img src="/logo-mark.png" alt="Electropathy AI Logo" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          </div>
          <div>
            <div className="font-editorial" style={{ fontWeight: 600, fontSize: '1.05rem', color: '#F8FAFC' }}>{brandingPrefs.platformName || 'Electropathy AI'}</div>
            <div style={{ fontSize: '0.68rem', color: '#93A1B1' }}>Admin Portal</div>
          </div>
        </div>

        <nav aria-label="Admin primary navigation" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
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
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  borderLeft: `2.5px solid ${active ? '#5EEAD4' : 'transparent'}`,
                  cursor: 'pointer',
                  fontSize: '0.84rem',
                  fontWeight: active ? 600 : 400,
                  background: active ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
                  color: active ? '#FFFFFF' : '#B4C0CC',
                  textAlign: 'left',
                  transition: 'background 0.15s ease, color 0.15s ease',
                }}
              >
                <Icon size={16} style={{ color: active ? '#5EEAD4' : 'currentColor', opacity: active ? 1 : 0.8 }} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Admin Profile Menu in Footer */}
      <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)', paddingTop: '12px', position: 'relative' }}>
        {profileMenuOpen && (
          <div
            style={{
              position: 'absolute',
              bottom: '64px',
              left: '0',
              right: '0',
              background: '#0F172A',
              border: '1px solid rgba(255,255,255,0.14)',
              borderRadius: '12px',
              padding: '6px',
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
              boxShadow: '0 14px 30px rgba(0,0,0,0.35)',
              zIndex: 50,
            }}
          >
            <button type="button" onClick={() => openProfileSettings('profile')} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#E2E8F0', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Users size={14} /> My Profile
            </button>
            <button type="button" onClick={() => openProfileSettings('branding')} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#E2E8F0', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Settings size={14} /> Branding & Platform Settings
            </button>
            <button type="button" onClick={() => openProfileSettings('notifications')} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#E2E8F0', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <MessageSquareHeart size={14} /> Notifications & Privacy
            </button>
            <button type="button" onClick={() => openProfileSettings('security')} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#E2E8F0', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Lock size={14} /> Account Security & Password
            </button>
            <button type="button" onClick={toggleTheme} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'transparent', color: '#E2E8F0', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px' }}>
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
            </button>
            <button type="button" onClick={handleAdminLogout} style={{ textAlign: 'left', padding: '8px 10px', borderRadius: '8px', border: 'none', background: 'rgba(239,68,68,0.14)', color: '#FCA5A5', fontSize: '0.8rem', fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setProfileMenuOpen(!profileMenuOpen)}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            padding: '8px 10px',
            borderRadius: '10px',
            border: '1px solid rgba(255,255,255,0.12)',
            background: 'rgba(255,255,255,0.06)',
            color: '#F8FAFC',
            cursor: 'pointer',
          }}
        >
          <div style={{ textAlign: 'left', minWidth: 0 }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {adminUser.fullName || 'Administrator'}
            </div>
            <div style={{ fontSize: '0.68rem', color: '#94A3B8' }}>Profile & Settings</div>
          </div>
          <ChevronDown size={15} />
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Mobile Header */}
      <div className="hide-on-desktop" style={{ position: 'sticky', top: 0, zIndex: 40, background: '#111C26', color: '#FFFFFF', padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
        <button type="button" onClick={() => setMobileMenuOpen(true)} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '8px', padding: '6px', color: '#FFF', display: 'flex' }}>
          <Menu size={20} />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <img
            src="/logo-mark.png"
            alt="Electropathy AI"
            style={{ width: '28px', height: '28px', borderRadius: '7px', objectFit: 'cover', border: '1px solid rgba(255,255,255,0.16)' }}
          />
          <span className="font-editorial" style={{ fontWeight: 600, fontSize: '1rem', color: '#F8FAFC' }}>Admin Portal</span>
        </div>
        <button type="button" onClick={() => openProfileSettings('profile')} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', borderRadius: '8px', padding: '6px 10px', color: '#FFF', fontSize: '0.76rem', fontWeight: 600 }}>
          Settings
        </button>
      </div>

      {mobileMenuOpen && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, display: 'flex', background: 'rgba(15,23,42,0.5)' }} onClick={() => setMobileMenuOpen(false)}>
          <div style={{ width: '260px', background: '#111C26', height: '100%', position: 'relative' }} onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setMobileMenuOpen(false)} style={{ position: 'absolute', top: '12px', right: '10px', background: 'rgba(255,255,255,0.12)', border: 'none', borderRadius: '8px', padding: '4px', color: '#FFF' }}>
              <X size={16} />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      <div style={{ flex: 1, display: 'flex' }}>
        <aside className="hide-on-mobile" style={{ width: '240px', flexShrink: 0, background: '#111C26', borderRight: '1px solid rgba(255,255,255,0.06)', height: '100vh', maxHeight: '100vh', alignSelf: 'flex-start', position: 'sticky', top: 0, overflowY: 'auto', zIndex: 20 }}>
          {sidebarContent}
        </aside>

        <main style={{ flex: 1, minWidth: 0, padding: '24px', maxWidth: '1260px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* 1. DASHBOARD OVERVIEW */}
          {activeTab === 'overview' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '12px', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
                <div>
                  <h2 className="font-editorial" style={{ margin: 0, fontSize: '1.65rem', fontWeight: 600 }}>Admin Dashboard</h2>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                    Clinic operations, doctor verification, and medical knowledge governance (patient records remain restricted to treating Doctors)
                  </div>
                </div>
                <button type="button" onClick={loadOverview} className="btn-secondary" style={{ padding: '8px 14px', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem' }}>
                  <RefreshCw size={14} /> Refresh
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '12px' }}>
                {[
                  { label: 'Total Doctors', value: overview?.doctors?.total ?? 0 },
                  { label: 'Verified Doctors', value: overview?.doctors?.verified ?? 0 },
                  { label: 'Pending Approvals', value: overview?.doctors?.pending ?? 0 },
                  { label: 'Active Accounts', value: overview?.users?.active ?? 0 },
                  { label: 'Total Patients (Aggregate)', value: overview?.patients?.totalRecords ?? 0 },
                  { label: 'Total Consultations', value: overview?.consultations?.total ?? 0 },
                  { label: 'Approved References', value: overview?.knowledgeBase?.approved ?? 0 },
                  { label: 'Awaiting Review', value: overview?.knowledgeBase?.awaitingReview ?? 0 },
                ].map((kpi, idx) => (
                  <div key={idx} className="theme-card" style={{ borderRadius: '12px', border: '1px solid var(--border-light)', padding: '16px 18px' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{kpi.label}</div>
                    <div className="kpi-number" style={{ fontSize: '1.75rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '4px' }}>
                      {loadingOverview ? '—' : kpi.value}
                    </div>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                <button type="button" onClick={() => { setActiveTab('doctors'); setShowCreateDoctor(true); }} className="btn-primary" style={{ padding: '9px 16px', display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem' }}>
                  <UserPlus size={15} /> Add Doctor
                </button>
                <button type="button" onClick={() => { setDocStatusFilter('pending'); setActiveTab('doctors'); }} className="btn-accent" style={{ padding: '9px 16px', fontSize: '0.84rem' }}>
                  Review Doctor Approvals ({overview?.doctors?.pending ?? 0})
                </button>
                <button type="button" onClick={() => setActiveTab('library')} className="btn-secondary" style={{ padding: '9px 16px', fontSize: '0.84rem' }}>
                  Upload Medical Reference
                </button>
                <button type="button" onClick={() => setActiveTab('reports')} className="btn-secondary" style={{ padding: '9px 16px', fontSize: '0.84rem' }}>
                  View Reports
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
                <div className="theme-card" style={{ borderRadius: '12px', border: '1px solid var(--border-light)', padding: '18px' }}>
                  <h3 style={{ margin: '0 0 10px', fontSize: '0.98rem', fontWeight: 600 }}>Items Requiring Attention</h3>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.84rem' }}>
                    <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--warning-light)', border: '1px solid var(--border-light)', color: 'var(--warning)' }}>
                      <strong>{overview?.doctors?.pending ?? 0}</strong> Doctor account(s) awaiting credential verification
                    </div>
                    <div style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--primary-light)', border: '1px solid var(--border-light)', color: 'var(--primary)' }}>
                      <strong>{overview?.knowledgeBase?.awaitingReview ?? 0}</strong> Medical Reference(s) awaiting Reviewer approval
                    </div>
                  </div>
                </div>

                <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                  <h3 style={{ margin: '0 0 10px', fontSize: '1rem', fontWeight: 800 }}>Recent Activity</h3>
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

          {/* 2. DOCTORS */}
          {activeTab === 'doctors' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Doctors</h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Provision doctor accounts, verify registrations, grant reference reviewer authority, and issue single-use recovery links
                  </div>
                </div>
                <button type="button" onClick={() => setShowCreateDoctor(!showCreateDoctor)} style={{ padding: '10px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <UserPlus size={15} /> + Add Doctor
                </button>
              </div>

              {doctorMsg && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem', fontWeight: 600 }}>{doctorMsg}</div>}

              {showCreateDoctor && (
                <form onSubmit={handleCreateDoctor} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                    <input className="input-field" placeholder="Doctor Full Name *" value={doctorForm.fullName} onChange={(e) => setDoctorForm({ ...doctorForm, fullName: e.target.value })} required />
                    <input className="input-field" type="email" placeholder="Email *" value={doctorForm.email} onChange={(e) => setDoctorForm({ ...doctorForm, email: e.target.value })} required />
                    <input className="input-field" placeholder="Mobile (+91...) *" value={doctorForm.mobileNumber} onChange={(e) => setDoctorForm({ ...doctorForm, mobileNumber: e.target.value })} required />
                    {!doctorForm.sendInvite && (
                      <input className="input-field" type="password" placeholder="Initial Password (min 8 chars) *" value={doctorForm.password} onChange={(e) => setDoctorForm({ ...doctorForm, password: e.target.value })} required={!doctorForm.sendInvite} minLength={8} />
                    )}
                    <input className="input-field" placeholder="Registration Number" value={doctorForm.registrationNo} onChange={(e) => setDoctorForm({ ...doctorForm, registrationNo: e.target.value })} />
                    <input className="input-field" placeholder="Qualifications (e.g., BEMS, MD)" value={doctorForm.qualification} onChange={(e) => setDoctorForm({ ...doctorForm, qualification: e.target.value })} />
                    <input className="input-field" placeholder="Clinic Name" value={doctorForm.clinicName} onChange={(e) => setDoctorForm({ ...doctorForm, clinicName: e.target.value })} />
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', fontSize: '0.8rem' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                      <input type="checkbox" checked={doctorForm.sendInvite} onChange={(e) => setDoctorForm({ ...doctorForm, sendInvite: e.target.checked })} />
                      Generate single-use setup link (no preset password)
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                      <input type="checkbox" checked={doctorForm.autoVerify} onChange={(e) => setDoctorForm({ ...doctorForm, autoVerify: e.target.checked })} />
                      Mark credentials verified immediately
                    </label>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                      <input type="checkbox" checked={doctorForm.canVerifyReferences} onChange={(e) => setDoctorForm({ ...doctorForm, canVerifyReferences: e.target.checked })} />
                      Authorize as Medical Reference Reviewer
                    </label>
                  </div>
                  <div>
                    <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                      Create Doctor Account
                    </button>
                  </div>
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
                        {d.canVerifyReferences && (
                          <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', fontWeight: 700, background: '#E0F2FE', color: '#0369A1', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Award size={11} /> Reference Reviewer
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                        {d.user?.email} • {d.user?.mobileNumber} • Reg: {d.registrationNo || 'Not provided'} • {d.qualification || 'Qualifications on file'} • {d.clinicName || 'Clinic'}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {d.verificationStatus !== 'verified' && (
                        <button type="button" onClick={() => handleVerifyDoctor(d.id, 'verified')} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: 'none', background: '#10B981', color: '#FFF', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}>
                          <CheckCircle size={13} /> Verify
                        </button>
                      )}
                      {d.verificationStatus !== 'suspended' && (
                        <button type="button" onClick={() => handleVerifyDoctor(d.id, 'suspended')} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: '1px solid #FCA5A5', background: '#FEF2F2', color: '#B91C1C', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}>
                          <XCircle size={13} /> Suspend
                        </button>
                      )}
                      <button type="button" onClick={() => handleToggleReviewer(d)} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: '1px solid #BAE6FD', background: d.canVerifyReferences ? '#E0F2FE' : '#F8FAFC', color: '#0369A1', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}>
                        <Award size={13} /> {d.canVerifyReferences ? 'Revoke Reviewer' : 'Grant Reviewer'}
                      </button>
                      <button type="button" onClick={() => handleOpenDoctorActivity(d.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', fontWeight: 600, fontSize: '0.76rem', cursor: 'pointer' }}>
                        <Activity size={13} /> Activity
                      </button>
                      <button type="button" onClick={() => handleGenerateRecoveryLink(d)} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', fontWeight: 600, fontSize: '0.76rem', cursor: 'pointer' }}>
                        Send Recovery Link
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {recoveryModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setRecoveryModal(null)}>
                  <div onClick={(e) => e.stopPropagation()} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '16px', padding: '22px', width: '100%', maxWidth: '480px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>Single-Use Password Recovery Link</h3>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      Share this single-use link with <strong>{recoveryModal.doctorName}</strong>. Prior sessions have been signed out. Expires {new Date(recoveryModal.expiresAt).toLocaleString()}.
                    </div>
                    <input readOnly value={recoveryModal.resetUrl} className="input-field" style={{ fontSize: '0.78rem', fontFamily: 'monospace' }} />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(recoveryModal.resetUrl);
                          setCopiedRecovery(true);
                        }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {copiedRecovery ? <Check size={14} /> : <Copy size={14} />}
                        {copiedRecovery ? 'Copied' : 'Copy Link'}
                      </button>
                      <button type="button" onClick={() => setRecoveryModal(null)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', cursor: 'pointer' }}>Close</button>
                    </div>
                  </div>
                </div>
              )}

              {activityModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setActivityModal(null)}>
                  <div onClick={(e) => e.stopPropagation()} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '16px', padding: '22px', width: '100%', maxWidth: '500px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>Doctor Operational Activity — {activityModal.doctorName}</h3>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Aggregate operational counts only; patient records remain private.</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px', fontSize: '0.82rem' }}>
                      <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-page)' }}>Active Patients: <strong>{activityModal.activePatients}</strong></div>
                      <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-page)' }}>Archived Patients: <strong>{activityModal.archivedPatients}</strong></div>
                      <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-page)' }}>Consultations: <strong>{activityModal.totalConsultations}</strong> ({activityModal.draftConsultations} drafts)</div>
                      <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-page)' }}>AI Conversations: <strong>{activityModal.aiConversations}</strong></div>
                      <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-page)' }}>References Reviewed: <strong>{activityModal.reviewedKnowledgeDocs}</strong></div>
                      <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-page)' }}>Last Visit: <strong>{activityModal.lastConsultationAt ? new Date(activityModal.lastConsultationAt).toLocaleDateString() : '—'}</strong></div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="button" onClick={() => setActivityModal(null)} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', cursor: 'pointer' }}>Close</button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* 3. MEDICAL KNOWLEDGE */}
          {activeTab === 'library' && (
            <>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Medical Knowledge</h2>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Upload clinical references with document metadata; authorized Reference Reviewers approve items before live AI use
                </div>
              </div>

              {refMsg && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem', fontWeight: 600 }}>{refMsg}</div>}

              <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '10px', alignItems: 'center' }}>
                <input className="input-field" placeholder="Reference Title *" value={refMeta.title} onChange={(e) => setRefMeta({ ...refMeta, title: e.target.value })} />
                <input className="input-field" placeholder="Author / Source *" value={refMeta.sourceName} onChange={(e) => setRefMeta({ ...refMeta, sourceName: e.target.value })} />
                <input className="input-field" type="date" title="Publication Date" value={refMeta.publicationDate} onChange={(e) => setRefMeta({ ...refMeta, publicationDate: e.target.value })} />
                <select className="input-field" value={refMeta.documentType} onChange={(e) => setRefMeta({ ...refMeta, documentType: e.target.value })}>
                  {Object.entries(DOC_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
                <select className="input-field" value={refMeta.collectionType} onChange={(e) => setRefMeta({ ...refMeta, collectionType: e.target.value })}>
                  {Object.entries(FRIENDLY_CATEGORY_MAP).map(([id, label]) => (
                    <option key={id} value={id}>{label}</option>
                  ))}
                </select>
                <label style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', padding: '10px 14px', borderRadius: '10px', background: '#157A8C', color: '#FFF', fontWeight: 700, fontSize: '0.82rem', cursor: uploadingRef ? 'wait' : 'pointer' }}>
                  <Upload size={15} /> {uploadingRef ? 'Uploading...' : 'Upload Reference'}
                  <input type="file" accept=".json,.csv,.xlsx,.xls,.txt" onChange={handleUploadReference} disabled={uploadingRef} style={{ display: 'none' }} />
                </label>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'pending_review', label: 'Awaiting Review' },
                    { id: 'verified', label: 'Approved' },
                    { id: 'rejected', label: 'Rejected' },
                    { id: 'deprecated', label: 'Archived' },
                  ].map((f) => (
                    <button key={f.id} type="button" onClick={() => setRefFilter(f.id)} style={{ padding: '6px 12px', borderRadius: '999px', border: '1px solid var(--border-medium)', background: refFilter === f.id ? '#0B2D3E' : 'var(--bg-surface)', color: refFilter === f.id ? '#FFF' : 'var(--text-main)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}>
                      {f.label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <input className="input-field" placeholder="Search title or source..." value={refSearch} onChange={(e) => setRefSearch(e.target.value)} style={{ width: '200px' }} />
                  <select className="input-field" value={refDocTypeFilter} onChange={(e) => setRefDocTypeFilter(e.target.value)}>
                    <option value="all">All Types</option>
                    {Object.entries(DOC_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </div>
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
                          {doc.documentType && (
                            <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '0.7rem', background: '#F1F5F9', color: '#334155', fontWeight: 600 }}>
                              {DOC_TYPE_LABELS[doc.documentType] || doc.documentType}
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                          Source: {doc.sourceName || 'Clinical Team'} • Version {doc.version || 1} {doc.publicationDate ? `• Published ${doc.publicationDate}` : ''} • Uploaded {new Date(doc.createdAt).toLocaleDateString()}
                        </div>
                        {doc.reviewComments && (
                          <div style={{ fontSize: '0.75rem', color: '#B45309', marginTop: '4px' }}>
                            Reviewer Notes: {doc.reviewComments}
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button type="button" onClick={() => handleViewVersions(doc)} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}>
                          <FileClock size={13} /> History
                        </button>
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

              {versionModal && (
                <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setVersionModal(null)}>
                  <div onClick={(e) => e.stopPropagation()} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '16px', padding: '22px', width: '100%', maxWidth: '520px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>Version History — {versionModal.title}</h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '320px', overflowY: 'auto' }}>
                      {versionModal.versions.map((v) => {
                        const st = friendlyRefStatus(v.reviewStatus);
                        return (
                          <div key={v.id} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border-light)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                            <div style={{ fontSize: '0.8rem' }}>
                              <strong>Version {v.version}</strong> <span style={{ padding: '1px 7px', borderRadius: '999px', fontSize: '0.68rem', background: st.bg, color: st.color, fontWeight: 700 }}>{st.label}</span>
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Uploaded {new Date(v.createdAt).toLocaleDateString()}</div>
                            </div>
                            {v.reviewStatus !== 'pending_review' && (
                              <button type="button" onClick={() => handleRollbackVersion(v.id)} style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}>
                                Restore Version
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      <button type="button" onClick={() => setVersionModal(null)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', cursor: 'pointer' }}>Close</button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* 4. AI QUALITY & FEEDBACK */}
          {activeTab === 'ai_quality' && (
            <>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>AI Quality & Feedback</h2>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                  Structured clinical assistant preferences, sanitized Doctor feedback triage, and knowledge improvement requests
                </div>
              </div>

              {aiMsg && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem', fontWeight: 600 }}>{aiMsg}</div>}

              <form onSubmit={handleSaveAiPrefs} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#F0FDFA', border: '1px solid #99F6E4', fontSize: '0.8rem', color: '#115E59' }}>
                  <strong>Clinical Safety Guardrails Locked:</strong> Clinician-only access, source grounding, and separation between Doctor decisions and AI suggestions are permanently enforced.
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Default Language</label>
                    <select value={aiPrefs.defaultLanguage} onChange={(e) => setAiPrefs({ ...aiPrefs, defaultLanguage: e.target.value })} className="input-field" style={{ width: '100%' }}>
                      <option value="en">English</option>
                      <option value="hi">Hindi</option>
                      <option value="mr">Marathi</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Response Detail Style</label>
                    <select value={aiPrefs.responseTone} onChange={(e) => setAiPrefs({ ...aiPrefs, responseTone: e.target.value })} className="input-field" style={{ width: '100%' }}>
                      <option value="concise">Concise Summary</option>
                      <option value="balanced">Balanced Clinical Guidance</option>
                      <option value="detailed">Detailed Clinical Rationale</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Max Citations Shown</label>
                    <input type="number" min={1} max={10} value={aiPrefs.maxReferencesPerReply} onChange={(e) => setAiPrefs({ ...aiPrefs, maxReferencesPerReply: Number(e.target.value) || 5 })} className="input-field" style={{ width: '100%' }} />
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', fontSize: '0.82rem' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={aiPrefs.citationRequired} onChange={(e) => setAiPrefs({ ...aiPrefs, citationRequired: e.target.checked })} />
                    Always display medical source citations
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={aiPrefs.includeSafetyWarnings} onChange={(e) => setAiPrefs({ ...aiPrefs, includeSafetyWarnings: e.target.checked })} />
                    Highlight contraindication & red-flag warnings
                  </label>
                </div>
                <div>
                  <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                    Save AI Quality Preferences
                  </button>
                </div>
              </form>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
                <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
                    <h4 style={{ margin: 0, fontWeight: 800 }}>Doctor Feedback ({feedbackList.length})</h4>
                    <select value={feedbackStatusFilter} onChange={(e) => setFeedbackStatusFilter(e.target.value)} className="input-field" style={{ padding: '4px 8px', fontSize: '0.76rem' }}>
                      <option value="all">All ({(feedbackSummary.open || 0) + (feedbackSummary.reviewed || 0) + (feedbackSummary.resolved || 0)})</option>
                      <option value="open">Open ({feedbackSummary.open || 0})</option>
                      <option value="reviewed">Reviewed ({feedbackSummary.reviewed || 0})</option>
                      <option value="resolved">Resolved ({feedbackSummary.resolved || 0})</option>
                    </select>
                  </div>
                  {feedbackList.length === 0 ? (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No doctor feedback matching filter (patient details excluded).</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {feedbackList.slice(0, 12).map((fb) => (
                        <div key={fb.id} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border-light)', fontSize: '0.8rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                            <strong>{fb.doctorFeedback} {fb.feedbackCategory ? `• ${fb.feedbackCategory}` : ''}</strong>
                            <span style={{ fontSize: '0.7rem', textTransform: 'capitalize', padding: '1px 7px', borderRadius: '999px', background: fb.resolutionStatus === 'resolved' ? '#D1FAE5' : '#FEF3C7', color: fb.resolutionStatus === 'resolved' ? '#047857' : '#B45309', fontWeight: 700 }}>
                              {fb.resolutionStatus || 'open'}
                            </span>
                          </div>
                          {fb.feedbackReason && <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '4px' }}>{fb.feedbackReason}</div>}
                          {fb.resolutionStatus !== 'resolved' && (
                            <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                              {fb.resolutionStatus === 'open' && (
                                <button type="button" onClick={() => handleResolveFeedback(fb.id, 'reviewed')} style={{ padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--border-medium)', fontSize: '0.72rem', cursor: 'pointer' }}>Mark Reviewed</button>
                              )}
                              <button type="button" onClick={() => handleResolveFeedback(fb.id, 'resolved')} style={{ padding: '3px 8px', borderRadius: '6px', border: 'none', background: '#0F766E', color: '#FFF', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}>Mark Resolved</button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
                    <h4 style={{ margin: 0, fontWeight: 800 }}>Knowledge Improvement Requests ({knowledgeRequests.length})</h4>
                    <select value={krStatusFilter} onChange={(e) => setKrStatusFilter(e.target.value)} className="input-field" style={{ padding: '4px 8px', fontSize: '0.76rem' }}>
                      <option value="all">All</option>
                      <option value="submitted">Submitted</option>
                      <option value="under_review">Under Review</option>
                      <option value="resolved">Resolved</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>
                  {knowledgeRequests.length === 0 ? (
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No doctor knowledge improvement requests yet.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {knowledgeRequests.slice(0, 12).map((kr) => (
                        <div key={kr.id} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border-light)', fontSize: '0.8rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
                            <strong>{kr.topic}</strong>
                            <span style={{ fontSize: '0.7rem', textTransform: 'capitalize', padding: '1px 7px', borderRadius: '999px', background: '#EFF6FF', color: '#1E40AF', fontWeight: 700 }}>
                              {kr.status.replace('_', ' ')}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '3px' }}>{kr.details || kr.description}</div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                            Requested by {kr.doctor?.user?.fullName || 'Clinician'}
                          </div>
                          {kr.status !== 'resolved' && kr.status !== 'rejected' && (
                            <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                              <button type="button" onClick={() => handleResolveKnowledgeReq(kr.id, 'under_review')} style={{ padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--border-medium)', fontSize: '0.72rem', cursor: 'pointer' }}>In Review</button>
                              <button type="button" onClick={() => handleResolveKnowledgeReq(kr.id, 'resolved')} style={{ padding: '3px 8px', borderRadius: '6px', border: 'none', background: '#0F766E', color: '#FFF', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}>Mark Resolved</button>
                              <button type="button" onClick={() => handleResolveKnowledgeReq(kr.id, 'rejected')} style={{ padding: '3px 8px', borderRadius: '6px', border: '1px solid #FCA5A5', color: '#B91C1C', fontSize: '0.72rem', cursor: 'pointer' }}>Reject</button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* 5. REPORTS */}
          {activeTab === 'reports' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Reports & Analytics</h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Date-filtered aggregate adoption, clinical outcome distribution, and non-PHI doctor activity</div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                  <select value={dateRange} onChange={(e) => setDateRange(e.target.value as any)} className="input-field" style={{ padding: '8px 10px', borderRadius: '10px' }}>
                    <option value="today">Today</option>
                    <option value="7d">Last 7 Days</option>
                    <option value="30d">Last 30 Days</option>
                    <option value="90d">Last 90 Days</option>
                    <option value="custom">Custom Range</option>
                    <option value="all">All Time</option>
                  </select>
                  {dateRange === 'custom' && (
                    <>
                      <input type="date" className="input-field" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
                      <input type="date" className="input-field" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
                    </>
                  )}
                  <button type="button" onClick={handleDownloadCsvReport} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '10px', border: 'none', background: '#0B2D3E', color: '#FFF', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}>
                    <Download size={14} /> Download CSV
                  </button>
                </div>
              </div>

              {analytics && (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '16px' }}>
                    <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                      <h4 style={{ margin: '0 0 12px', fontWeight: 800 }}>AI Assistant Usage ({dateRange.toUpperCase()})</h4>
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
                      <h4 style={{ margin: '0 0 12px', fontWeight: 800 }}>Aggregate Clinical Outcomes ({analytics.totalConsultations || 0})</h4>
                      {Object.entries(analytics.byOutcome || {}).length === 0 ? (
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No consultation outcomes recorded in selected window.</div>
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

                  {/* Non-PHI Doctor Activity Table */}
                  <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
                    <h4 style={{ margin: '0 0 12px', fontWeight: 800 }}>Doctor Activity Summary (Selected Window)</h4>
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                        <thead>
                          <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-medium)', color: 'var(--text-muted)' }}>
                            <th style={{ padding: '8px' }}>Doctor</th>
                            <th style={{ padding: '8px' }}>Status</th>
                            <th style={{ padding: '8px' }}>Reviewer</th>
                            <th style={{ padding: '8px' }}>Patients Managed</th>
                            <th style={{ padding: '8px' }}>Consultations (Range)</th>
                            <th style={{ padding: '8px' }}>AI Chats (Range)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(analytics.doctorActivity || []).map((row: any) => (
                            <tr key={row.doctorId} style={{ borderBottom: '1px solid var(--border-light)' }}>
                              <td style={{ padding: '8px', fontWeight: 600 }}>{row.doctorName}</td>
                              <td style={{ padding: '8px', textTransform: 'capitalize' }}>{row.verificationStatus}</td>
                              <td style={{ padding: '8px' }}>{row.canVerifyReferences ? 'Authorized' : '—'}</td>
                              <td style={{ padding: '8px' }}>{row.totalPatientsManaged}</td>
                              <td style={{ padding: '8px' }}>{row.consultationsInRange}</td>
                              <td style={{ padding: '8px' }}>{row.aiChatsInRange}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* 6. ACTIVITY & SECURITY */}
          {activeTab === 'activity' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Activity & Security</h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Searchable administrative security log & service availability (clinical records masked)</div>
                </div>
                <span style={{ padding: '6px 14px', borderRadius: '999px', fontSize: '0.8rem', fontWeight: 800, background: platformStatus === 'Available' ? '#D1FAE5' : '#FEF3C7', color: platformStatus === 'Available' ? '#047857' : '#B45309' }}>
                  Platform Status: {platformStatus}
                </span>
              </div>

              <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
                <input className="input-field" placeholder="Search action or actor..." value={auditSearch} onChange={(e) => { setAuditPage(1); setAuditSearch(e.target.value); }} />
                <select className="input-field" value={auditCategory} onChange={(e) => { setAuditPage(1); setAuditCategory(e.target.value); }}>
                  <option value="all">All Categories</option>
                  <option value="auth">Sign-In & Passwords</option>
                  <option value="doctor">Doctor Governance</option>
                  <option value="knowledge">Medical Knowledge</option>
                  <option value="clinical">Clinical Activity</option>
                  <option value="settings">Settings</option>
                </select>
                <input type="date" className="input-field" value={auditFrom} onChange={(e) => { setAuditPage(1); setAuditFrom(e.target.value); }} />
                <input type="date" className="input-field" value={auditTo} onChange={(e) => { setAuditPage(1); setAuditTo(e.target.value); }} />
              </div>

              <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
                {auditLogs.length === 0 ? (
                  <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>No administrative events matching filters.</div>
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

                {auditTotalPages > 1 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '12px', fontSize: '0.8rem' }}>
                    <button type="button" disabled={auditPage <= 1} onClick={() => setAuditPage((p) => Math.max(1, p - 1))} style={{ padding: '5px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', cursor: auditPage <= 1 ? 'not-allowed' : 'pointer' }}>
                      Previous
                    </button>
                    <span>Page {auditPage} of {auditTotalPages}</span>
                    <button type="button" disabled={auditPage >= auditTotalPages} onClick={() => setAuditPage((p) => Math.min(auditTotalPages, p + 1))} style={{ padding: '5px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', cursor: auditPage >= auditTotalPages ? 'not-allowed' : 'pointer' }}>
                      Next
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {/* PROFILE MENU SETTINGS VIEW (NOT IN PRIMARY 6-ITEM NAV) */}
          {activeTab === 'settings' && (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>Admin Profile & Platform Settings</h2>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Manage persisted branding, notification defaults, administrator profile, and security</div>
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[
                    { id: 'profile', label: 'My Profile' },
                    { id: 'branding', label: 'Branding & Support' },
                    { id: 'notifications', label: 'Notifications' },
                    { id: 'security', label: 'Password & Security' },
                  ].map((s) => (
                    <button key={s.id} type="button" onClick={() => setSettingsSection(s.id as SettingsSection)} style={{ padding: '6px 12px', borderRadius: '999px', border: '1px solid var(--border-medium)', background: settingsSection === s.id ? '#0B2D3E' : 'var(--bg-surface)', color: settingsSection === s.id ? '#FFF' : 'var(--text-main)', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer' }}>
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              {settingsMsg && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem', fontWeight: 600 }}>{settingsMsg}</div>}

              {settingsSection === 'profile' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await api.updateProfile({ fullName: adminFullName, email: adminEmail });
                    if (res.success) setSettingsMsg('Administrator profile updated.');
                  }}
                  className="theme-card"
                  style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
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
                    <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>Save My Profile</button>
                  </div>
                </form>
              )}

              {settingsSection === 'branding' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await api.adminUpdatePlatformSettings('platform_branding', brandingPrefs);
                    if (res.success) setSettingsMsg('Branding & support settings persisted.');
                  }}
                  className="theme-card"
                  style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}
                >
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Platform Display Name</label>
                      <input className="input-field" value={brandingPrefs.platformName} onChange={(e) => setBrandingPrefs({ ...brandingPrefs, platformName: e.target.value })} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Organization Name</label>
                      <input className="input-field" value={brandingPrefs.organizationName} onChange={(e) => setBrandingPrefs({ ...brandingPrefs, organizationName: e.target.value })} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Support Contact Email</label>
                      <input className="input-field" value={brandingPrefs.supportEmail} onChange={(e) => setBrandingPrefs({ ...brandingPrefs, supportEmail: e.target.value })} style={{ width: '100%' }} />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Support Phone</label>
                      <input className="input-field" value={brandingPrefs.supportPhone} onChange={(e) => setBrandingPrefs({ ...brandingPrefs, supportPhone: e.target.value })} style={{ width: '100%' }} />
                    </div>
                  </div>
                  <div>
                    <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>Save Branding Settings</button>
                  </div>
                </form>
              )}

              {settingsSection === 'notifications' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await api.adminUpdatePlatformSettings('notification_defaults', notifPrefs);
                    if (res.success) setSettingsMsg('Notification and consent defaults saved.');
                  }}
                  className="theme-card"
                  style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}
                >
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem' }}>
                    <input type="checkbox" checked={notifPrefs.enableInAppAlerts} onChange={(e) => setNotifPrefs({ ...notifPrefs, enableInAppAlerts: e.target.checked })} />
                    Enable in-app clinical follow-up alerts for Doctors
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem' }}>
                    <input type="checkbox" checked={notifPrefs.requireConsentBeforeAiAnalysis} onChange={(e) => setNotifPrefs({ ...notifPrefs, requireConsentBeforeAiAnalysis: e.target.checked })} />
                    Require documented patient AI consent prior to external report analysis
                  </label>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, marginBottom: '4px' }}>Follow-Up Reminder Lead Time (Hours)</label>
                    <input type="number" min={1} max={168} className="input-field" value={notifPrefs.followUpReminderHours} onChange={(e) => setNotifPrefs({ ...notifPrefs, followUpReminderHours: Number(e.target.value) || 24 })} />
                  </div>
                  <div>
                    <button type="submit" style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>Save Notification Defaults</button>
                  </div>
                </form>
              )}

              {settingsSection === 'security' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await api.changePassword(adminCurrPwd, adminNewPwd);
                    if (res.success) {
                      setAdminCurrPwd('');
                      setAdminNewPwd('');
                      setSettingsMsg('Administrator password updated and active sessions rotated.');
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
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};
