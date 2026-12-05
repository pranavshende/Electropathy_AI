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
  Stethoscope,
  Database,
  RefreshCw,
  UserPlus,
  KeyRound,
  ArrowLeft,
  Upload,
  Sliders,
  Activity,
  BarChart3,
  Sun,
  Moon,
} from 'lucide-react';
import { useTheme } from './ThemeContext';

interface AdminPortalProps {
  onBackToApp: () => void;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({ onBackToApp }) => {
  const { theme, toggleTheme } = useTheme();
  const [adminUser, setAdminUser] = useState<any | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'doctors' | 'datasets' | 'prompts' | 'outcomes' | 'health' | 'users' | 'audit'>('overview');

  // Phase 5/6 Operational Tabs State
  const [datasets, setDatasets] = useState<any[]>([]);
  const [datasetMeta, setDatasetMeta] = useState({
    collectionType: 'clinical_guidelines',
    evidenceClass: 'Class_I_Evidence_Based',
    sourceName: '',
    title: '',
  });
  const [datasetMsg, setDatasetMsg] = useState<string | null>(null);
  const [promptData, setPromptData] = useState<{ lockedSafetyPreamble: string; configs: any[] } | null>(null);
  const [promptKey, setPromptKey] = useState('consultation_copilot');
  const [promptText, setPromptText] = useState('');
  const [outcomeStats, setOutcomeStats] = useState<any | null>(null);
  const [systemHealth, setSystemHealth] = useState<any | null>(null);

  // Login Form + 2FA State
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

  // Operational Overview State
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Doctors Management State
  const [doctors, setDoctors] = useState<any[]>([]);
  const [showCreateDoctor, setShowCreateDoctor] = useState(false);
  const [doctorForm, setDoctorForm] = useState({
    fullName: '',
    email: '',
    mobileNumber: '',
    password: '',
    registrationNo: '',
    specialization: 'Electropathy',
    qualification: '',
    clinicName: '',
  });
  const [doctorActionMsg, setDoctorActionMsg] = useState<string | null>(null);

  // Users State
  const [users, setUsers] = useState<any[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [userTotal, setUserTotal] = useState(0);
  const [selectedUserDetail, setSelectedUserDetail] = useState<any | null>(null);

  // Audit Logs State
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);

  useEffect(() => {
    const checkAdminSession = async () => {
      const token = localStorage.getItem('electropathy_admin_token') || localStorage.getItem('electropathy_token');
      if (!token) return;
      const me = await api.getMe();
      if (me.success && me.user?.role === 'admin') {
        setAdminUser(me.user);
      }
    };
    checkAdminSession();
  }, []);

  useEffect(() => {
    if (adminUser) {
      if (activeTab === 'overview') loadOverview();
      if (activeTab === 'doctors') loadDoctors();
      if (activeTab === 'datasets') loadDatasets();
      if (activeTab === 'prompts') loadPrompts();
      if (activeTab === 'outcomes') loadOutcomes();
      if (activeTab === 'health') loadHealth();
      if (activeTab === 'users') loadUsers();
      if (activeTab === 'audit') loadAuditLogs();
    }
  }, [activeTab, adminUser]);

  const loadDatasets = async () => {
    const res = await api.adminListDatasets();
    if (res.success) setDatasets(res.documents || []);
  };

  const loadPrompts = async () => {
    const res = await api.adminGetPrompts();
    if (res.success) {
      setPromptData({ lockedSafetyPreamble: res.lockedSafetyPreamble, configs: res.configs || [] });
      const active = (res.configs || []).find((c: any) => c.promptKey === promptKey && c.isActive);
      if (active) setPromptText(active.customInstructions);
    }
  };

  const loadOutcomes = async () => {
    const res = await api.adminGetOutcomeAnalytics();
    if (res.success) setOutcomeStats(res);
  };

  const loadHealth = async () => {
    const res = await api.adminGetSystemHealth();
    if (res.success) setSystemHealth(res.health);
  };

  const handleUploadDataset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDatasetMsg(null);
    const res = await api.adminUploadDataset(file, {
      ...datasetMeta,
      sourceName: datasetMeta.sourceName || 'Admin Clinical Upload',
    });
    if (res.success) {
      setDatasetMsg(res.message);
      await loadDatasets();
    } else {
      setDatasetMsg(res.message || 'Dataset upload failed.');
    }
    e.target.value = '';
  };

  const handleSeedCollections = async () => {
    const res = await api.adminSeedCollections();
    if (res.success) {
      setDatasetMsg(`Seeded ${res.seededDocuments} docs (${res.indexedChunks} pgvector chunks).`);
      await loadDatasets();
    }
  };

  const handleSavePrompt = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.adminUpdatePrompt(promptKey, promptText);
    if (res.success) await loadPrompts();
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
      } else {
        setLoginError(res.message || 'Invalid administrator credentials');
      }
    } catch {
      setLoginError('Unable to connect to administration server.');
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
      } else {
        setLoginError(res.message || '2FA verification failed.');
      }
    } catch {
      setLoginError('Unable to verify 2FA OTP.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleAdminLogout = async () => {
    await api.logout();
    setAdminUser(null);
    onBackToApp();
  };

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

  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    setDoctorActionMsg(null);
    const res = await api.adminCreateDoctor(doctorForm);
    if (res.success) {
      setDoctorActionMsg('Doctor account provisioned and verified.');
      setShowCreateDoctor(false);
      setDoctorForm({
        fullName: '',
        email: '',
        mobileNumber: '',
        password: '',
        registrationNo: '',
        specialization: 'Electropathy',
        qualification: '',
        clinicName: '',
      });
      loadDoctors();
    } else {
      setDoctorActionMsg(res.message || 'Failed to provision doctor.');
    }
  };

  const handleVerifyDoctor = async (doctorId: string, status: 'verified' | 'suspended') => {
    const res = await api.adminVerifyDoctor(doctorId, status);
    if (res.success) loadDoctors();
  };

  const loadUsers = async () => {
    const res = await api.adminGetUsers({ search: userSearch });
    if (res.success) {
      setUsers(res.users || []);
      setUserTotal(res.total || 0);
    }
  };

  const loadAuditLogs = async () => {
    const res = await api.adminGetAuditLogs();
    if (res.success) setAuditLogs(res.logs || []);
  };

  const toggleUserStatus = async (userId: string, currentStatus: boolean) => {
    if (!window.confirm(`Are you sure you want to ${currentStatus ? 'deactivate' : 'activate'} this account?`)) return;
    const res = await api.adminUpdateUserStatus(userId, !currentStatus);
    if (res.success) {
      loadUsers();
      if (selectedUserDetail?.id === userId) {
        setSelectedUserDetail((prev: any) => ({ ...prev, isActive: !currentStatus }));
      }
    }
  };

  if (!adminUser) {
    return (
      <div style={{ maxWidth: '460px', margin: '48px auto', width: '100%' }}>
        <button
          type="button"
          onClick={onBackToApp}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: 'none',
            border: 'none',
            color: '#0F4C81',
            fontWeight: 600,
            cursor: 'pointer',
            marginBottom: '16px',
          }}
        >
          <ArrowLeft size={16} />
          <span>Back to Clinical Sign-In</span>
        </button>

        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '20px',
            border: '1px solid #E2E8F0',
            padding: '28px',
            boxShadow: '0 20px 40px -15px rgba(15, 23, 42, 0.1)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
            <ShieldCheck size={24} color="#0F4C81" />
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0F172A' }}>
              Operational Admin Portal
            </h2>
          </div>
          <p style={{ fontSize: '0.8rem', color: '#64748B', marginBottom: '18px' }}>
            Non-clinical governance portal protected with Password + BlackSMS 2FA.
          </p>

          {loginError && (
            <div
              style={{
                backgroundColor: '#FEE2E2',
                border: '1px solid #FCA5A5',
                color: '#991B1B',
                padding: '9px 12px',
                borderRadius: '8px',
                fontSize: '0.78rem',
                marginBottom: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <ShieldAlert size={15} />
              <span>{loginError}</span>
            </div>
          )}

          {loginStep === 'credentials' ? (
            <form onSubmit={handleAdminStep1} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label className="input-label">Administrator Email</label>
                <div style={{ position: 'relative' }}>
                  <Mail size={15} style={{ position: 'absolute', left: '11px', top: '11px', color: '#94A3B8' }} />
                  <input
                    type="email"
                    className="input-field"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@electropathy.ai"
                    required
                    style={{ paddingLeft: '34px' }}
                  />
                </div>
              </div>
              <div>
                <label className="input-label">Password</label>
                <div style={{ position: 'relative' }}>
                  <Lock size={15} style={{ position: 'absolute', left: '11px', top: '11px', color: '#94A3B8' }} />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    className="input-field"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter administrator password"
                    required
                    style={{ paddingLeft: '34px', paddingRight: '36px' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    style={{
                      position: 'absolute',
                      right: '8px',
                      top: '8px',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: '#64748B',
                    }}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <button type="submit" disabled={loginLoading} className="btn-primary" style={{ height: '40px' }}>
                {loginLoading ? <Loader2 size={16} className="animate-spin" /> : 'Continue to 2FA Verification'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminVerify2fa} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ fontSize: '0.8rem', color: '#334155' }}>
                Enter the 6-digit OTP dispatched to <strong>{maskedMobile}</strong>.
              </div>
              {devOtp && (
                <div
                  style={{
                    backgroundColor: '#EFF6FF',
                    border: '1px dashed #93C5FD',
                    color: '#1E40AF',
                    padding: '8px',
                    borderRadius: '8px',
                    fontSize: '0.76rem',
                    textAlign: 'center',
                  }}
                >
                  Development 2FA OTP: <strong>{devOtp}</strong>
                </div>
              )}
              <div style={{ position: 'relative' }}>
                <KeyRound size={15} style={{ position: 'absolute', left: '11px', top: '12px', color: '#94A3B8' }} />
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  className="input-field"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit OTP"
                  required
                  style={{ paddingLeft: '34px', letterSpacing: '0.2em', fontWeight: 700 }}
                />
              </div>
              <button type="submit" disabled={loginLoading} className="btn-primary" style={{ height: '40px' }}>
                {loginLoading ? 'Verifying...' : 'Verify & Enter Admin Console'}
              </button>
              <button
                type="button"
                onClick={() => setLoginStep('credentials')}
                style={{ background: 'none', border: 'none', color: '#64748B', cursor: 'pointer', fontSize: '0.78rem' }}
              >
                ← Back
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', width: '100%' }}>
      {/* Top Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          padding: '16px 20px',
          backgroundColor: '#090D16',
          color: '#FFFFFF',
          borderRadius: '16px',
          marginBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <ShieldCheck size={24} color="#38BDF8" />
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>Electropathy AI — Operational Admin Console</div>
            <div style={{ fontSize: '0.74rem', color: '#94A3B8' }}>
              Non-Clinical Governance Only • Clinical records &amp; AI chats are isolated to treating Doctors
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={toggleTheme}
            style={{
              padding: '7px 10px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(255,255,255,0.08)',
              color: '#FFFFFF',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          </button>
          <span style={{ fontSize: '0.78rem', color: '#CBD5E1' }}>{adminUser.email}</span>
          <button
            type="button"
            onClick={handleAdminLogout}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.2)',
              background: 'rgba(255,255,255,0.08)',
              color: '#FFFFFF',
              cursor: 'pointer',
              fontSize: '0.78rem',
              fontWeight: 600,
            }}
          >
            <LogOut size={14} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px' }}>
        {[
          { id: 'overview', label: 'Overview', icon: Database },
          { id: 'doctors', label: 'Doctors', icon: Stethoscope },
          { id: 'datasets', label: '8-Collection Datasets', icon: Upload },
          { id: 'prompts', label: 'AI Prompts', icon: Sliders },
          { id: 'outcomes', label: 'Outcome Analytics', icon: BarChart3 },
          { id: 'health', label: 'System Health', icon: Activity },
          { id: 'users', label: 'User Accounts', icon: Users },
          { id: 'audit', label: 'Audit Logs', icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as any)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 16px',
                borderRadius: '10px',
                border: active ? '1px solid #0284C7' : '1px solid #E2E8F0',
                backgroundColor: active ? '#0F4C81' : '#FFFFFF',
                color: active ? '#FFFFFF' : '#334155',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
              }}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, color: '#0F172A' }}>Live Operational Metrics</h3>
            <button
              type="button"
              onClick={loadOverview}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                background: '#FFFFFF',
                cursor: 'pointer',
                fontSize: '0.78rem',
              }}
            >
              <RefreshCw size={13} />
              <span>Refresh</span>
            </button>
          </div>

          {loadingOverview || !overview ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#64748B' }}>Loading live database metrics...</div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
              <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '18px' }}>
                <div style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 700 }}>VERIFIED DOCTORS</div>
                <div style={{ fontSize: '1.8rem', fontWeight: 900, color: '#0F4C81', marginTop: '6px' }}>
                  {overview.doctors.verified} / {overview.doctors.total}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748B' }}>{overview.doctors.pending} pending approval</div>
              </div>

              <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '18px' }}>
                <div style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 700 }}>ACTIVE CLINICIAN ACCOUNTS</div>
                <div style={{ fontSize: '1.8rem', fontWeight: 900, color: '#059669', marginTop: '6px' }}>
                  {overview.users.active}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                  {overview.users.decommissionedPatients} legacy patient accounts archived
                </div>
              </div>

              <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '18px' }}>
                <div style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 700 }}>STANDALONE PATIENT RECORDS</div>
                <div style={{ fontSize: '1.8rem', fontWeight: 900, color: '#0F172A', marginTop: '6px' }}>
                  {overview.patients.totalRecords}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748B' }}>Accessible only by treating Doctors</div>
              </div>

              <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '18px' }}>
                <div style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 700 }}>KNOWLEDGE BASE</div>
                <div style={{ fontSize: '1.8rem', fontWeight: 900, color: '#0284C7', marginTop: '6px' }}>
                  {overview.knowledgeBase.totalChunks} chunks
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                  Across {overview.knowledgeBase.totalDocuments} documents
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* DOCTORS ONBOARDING & VERIFICATION TAB */}
      {activeTab === 'doctors' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ margin: 0, color: '#0F172A' }}>Authorized Doctors ({doctors.length})</h3>
            <button
              type="button"
              onClick={() => setShowCreateDoctor(!showCreateDoctor)}
              className="btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px' }}
            >
              <UserPlus size={15} />
              <span>Provision Doctor Account</span>
            </button>
          </div>

          {doctorActionMsg && (
            <div style={{ padding: '10px 14px', borderRadius: '8px', background: '#EFF6FF', color: '#1E40AF', fontSize: '0.82rem' }}>
              {doctorActionMsg}
            </div>
          )}

          {showCreateDoctor && (
            <form
              onSubmit={handleCreateDoctor}
              style={{
                background: '#FFFFFF',
                borderRadius: '14px',
                border: '1px solid #CBD5E1',
                padding: '18px',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '12px',
              }}
            >
              <input
                className="input-field"
                placeholder="Full Name (e.g. Dr. Ashish Wandhare)"
                value={doctorForm.fullName}
                onChange={(e) => setDoctorForm({ ...doctorForm, fullName: e.target.value })}
                required
              />
              <input
                type="email"
                className="input-field"
                placeholder="Email Address"
                value={doctorForm.email}
                onChange={(e) => setDoctorForm({ ...doctorForm, email: e.target.value })}
                required
              />
              <input
                className="input-field"
                placeholder="10-digit Mobile (for BlackSMS 2FA)"
                value={doctorForm.mobileNumber}
                onChange={(e) => setDoctorForm({ ...doctorForm, mobileNumber: e.target.value })}
                required
              />
              <input
                type="password"
                className="input-field"
                placeholder="Initial Password (min 8 chars)"
                value={doctorForm.password}
                onChange={(e) => setDoctorForm({ ...doctorForm, password: e.target.value })}
                required
              />
              <input
                className="input-field"
                placeholder="Medical Registration No."
                value={doctorForm.registrationNo}
                onChange={(e) => setDoctorForm({ ...doctorForm, registrationNo: e.target.value })}
              />
              <input
                className="input-field"
                placeholder="Clinic Name"
                value={doctorForm.clinicName}
                onChange={(e) => setDoctorForm({ ...doctorForm, clinicName: e.target.value })}
              />
              <div style={{ gridColumn: '1 / -1', display: 'flex', gap: '8px' }}>
                <button type="submit" className="btn-primary" style={{ padding: '8px 18px' }}>
                  Create &amp; Verify Doctor
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateDoctor(false)}
                  style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#FFF' }}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', overflow: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', textAlign: 'left', borderBottom: '1px solid #E2E8F0' }}>
                  <th style={{ padding: '12px' }}>Doctor</th>
                  <th style={{ padding: '12px' }}>Contact</th>
                  <th style={{ padding: '12px' }}>Registration</th>
                  <th style={{ padding: '12px' }}>Status</th>
                  <th style={{ padding: '12px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {doctors.map((doc) => (
                  <tr key={doc.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '12px', fontWeight: 700 }}>{doc.user?.fullName || 'Doctor'}</td>
                    <td style={{ padding: '12px' }}>
                      <div>{doc.user?.email}</div>
                      <div style={{ fontSize: '0.74rem', color: '#64748B' }}>{doc.user?.mobileNumber}</div>
                    </td>
                    <td style={{ padding: '12px' }}>{doc.registrationNo || '—'}</td>
                    <td style={{ padding: '12px' }}>
                      <span
                        style={{
                          padding: '3px 10px',
                          borderRadius: '999px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          background: doc.verificationStatus === 'verified' ? '#DEF7EC' : '#FEF3C7',
                          color: doc.verificationStatus === 'verified' ? '#03543F' : '#92400E',
                        }}
                      >
                        {doc.verificationStatus}
                      </span>
                    </td>
                    <td style={{ padding: '12px', display: 'flex', gap: '8px' }}>
                      {doc.verificationStatus !== 'verified' && (
                        <button
                          type="button"
                          onClick={() => handleVerifyDoctor(doc.id, 'verified')}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '6px',
                            border: 'none',
                            background: '#059669',
                            color: '#FFF',
                            cursor: 'pointer',
                            fontSize: '0.74rem',
                          }}
                        >
                          Verify
                        </button>
                      )}
                      {doc.verificationStatus !== 'suspended' && (
                        <button
                          type="button"
                          onClick={() => handleVerifyDoctor(doc.id, 'suspended')}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '6px',
                            border: 'none',
                            background: '#DC2626',
                            color: '#FFF',
                            cursor: 'pointer',
                            fontSize: '0.74rem',
                          }}
                        >
                          Suspend
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DATASETS & 8-COLLECTION RAG TAB */}
      {activeTab === 'datasets' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
            <h3 style={{ margin: 0 }}>Multi-Format Dataset Upload (Staged as Pending Doctor Review)</h3>
            <button type="button" onClick={handleSeedCollections} className="btn-primary" style={{ padding: '8px 14px' }}>
              Sync 8 Seed Collections
            </button>
          </div>
          {datasetMsg && <div style={{ padding: '10px 14px', borderRadius: '8px', background: '#EFF6FF', color: '#1E40AF', fontSize: '0.82rem' }}>{datasetMsg}</div>}
          <div className="theme-card" style={{ background: '#FFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
            <select className="input-field" value={datasetMeta.collectionType} onChange={(e) => setDatasetMeta({ ...datasetMeta, collectionType: e.target.value })}>
              <option value="diseases_conditions">diseases_conditions</option>
              <option value="symptoms_findings">symptoms_findings</option>
              <option value="diagnostic_criteria">diagnostic_criteria</option>
              <option value="medical_investigations">medical_investigations</option>
              <option value="clinical_guidelines">clinical_guidelines</option>
              <option value="electropathy_literature">electropathy_literature</option>
              <option value="contraindications_interactions">contraindications_interactions</option>
              <option value="emergency_red_flags">emergency_red_flags</option>
            </select>
            <select className="input-field" value={datasetMeta.evidenceClass} onChange={(e) => setDatasetMeta({ ...datasetMeta, evidenceClass: e.target.value })}>
              <option value="Class_I_Evidence_Based">Class I: Evidence-Based</option>
              <option value="Class_I_Clinical_Reference">Class I: Clinical Reference</option>
              <option value="Class_I_Mandatory_Safety">Class I: Mandatory Safety</option>
              <option value="Class_II_A_Doctor_Curated">Class II-A: Doctor Curated</option>
              <option value="Class_II_B_Traditional_Unvalidated">Class II-B: Traditional Unvalidated</option>
            </select>
            <input className="input-field" placeholder="Source / Publisher Name" value={datasetMeta.sourceName} onChange={(e) => setDatasetMeta({ ...datasetMeta, sourceName: e.target.value })} />
            <label className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', cursor: 'pointer' }}>
              <Upload size={15} /> Upload .xlsx / .csv / .json / .txt
              <input type="file" accept=".xlsx,.xls,.csv,.json,.txt" onChange={handleUploadDataset} style={{ display: 'none' }} />
            </label>
          </div>
          <div className="theme-card" style={{ background: '#FFF', borderRadius: '14px', border: '1px solid #E2E8F0', overflow: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', textAlign: 'left', borderBottom: '1px solid #E2E8F0' }}>
                  <th style={{ padding: '10px' }}>Document</th>
                  <th style={{ padding: '10px' }}>Collection</th>
                  <th style={{ padding: '10px' }}>Evidence Class</th>
                  <th style={{ padding: '10px' }}>Status</th>
                  <th style={{ padding: '10px' }}>Rollback</th>
                </tr>
              </thead>
              <tbody>
                {datasets.map((d) => (
                  <tr key={d.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '10px', fontWeight: 700 }}>{d.title || d.fileName} (v{d.version})</td>
                    <td style={{ padding: '10px' }}>{d.collectionType}</td>
                    <td style={{ padding: '10px' }}>{d.evidenceClass}</td>
                    <td style={{ padding: '10px', fontWeight: 700 }}>{d.reviewStatus}</td>
                    <td style={{ padding: '10px' }}>
                      <button type="button" onClick={() => api.adminRollbackDataset(d.id).then(loadDatasets)} style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #CBD5E1', background: '#FFF', cursor: 'pointer', fontSize: '0.72rem' }}>
                        Deprecate / Rollback
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* AI PROMPT CONFIG TAB */}
      {activeTab === 'prompts' && promptData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ padding: '14px', borderRadius: '12px', background: '#FEF3C7', border: '1px solid #FCD34D', fontSize: '0.8rem', color: '#78350F', whiteSpace: 'pre-wrap' }}>
            {promptData.lockedSafetyPreamble}
          </div>
          <form onSubmit={handleSavePrompt} className="theme-card" style={{ background: '#FFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <select className="input-field" value={promptKey} onChange={(e) => setPromptKey(e.target.value)} style={{ maxWidth: '280px' }}>
              <option value="consultation_copilot">consultation_copilot</option>
              <option value="general_knowledge">general_knowledge</option>
            </select>
            <textarea className="input-field" rows={5} value={promptText} onChange={(e) => setPromptText(e.target.value)} placeholder="Additional clinic-specific prompt instructions (appended after locked safety preamble)" style={{ height: 'auto', padding: '10px' }} />
            <button type="submit" className="btn-primary" style={{ alignSelf: 'flex-start', padding: '8px 18px' }}>Save New Prompt Version</button>
          </form>
        </div>
      )}

      {/* ANONYMIZED OUTCOMES TAB */}
      {activeTab === 'outcomes' && outcomeStats && (
        <div className="theme-card" style={{ background: '#FFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '18px' }}>
          <h3 style={{ marginTop: 0 }}>Anonymized Clinical Outcome Aggregates ({outcomeStats.totalConsultations} Consultations)</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
            {Object.entries(outcomeStats.byOutcome || {}).map(([statusKey, count]) => (
              <div key={statusKey} style={{ padding: '12px', borderRadius: '10px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748B' }}>{statusKey}</div>
                <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#0F4C81' }}>{String(count)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SYSTEM HEALTH TAB */}
      {activeTab === 'health' && systemHealth && (
        <div className="theme-card" style={{ background: '#FFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '18px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
          <div><strong>Database:</strong> {systemHealth.database} ({systemHealth.dbLatencyMs} ms)</div>
          <div><strong>pgvector:</strong> {systemHealth.pgvector}</div>
          <div><strong>Gemini API Configured:</strong> {systemHealth.geminiConfigured ? 'Yes' : 'No'}</div>
          <div><strong>Checked At:</strong> {new Date(systemHealth.timestamp).toLocaleString()}</div>
        </div>
      )}

      {/* USERS GOVERNANCE TAB */}
      {activeTab === 'users' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1, maxWidth: '380px' }}>
              <Search size={15} style={{ position: 'absolute', left: '11px', top: '11px', color: '#94A3B8' }} />
              <input
                className="input-field"
                placeholder="Search accounts by name, email, or mobile..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadUsers()}
                style={{ paddingLeft: '34px' }}
              />
            </div>
            <button type="button" onClick={loadUsers} className="btn-primary" style={{ padding: '8px 16px' }}>
              Search ({userTotal})
            </button>
          </div>

          <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', overflow: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ background: '#F8FAFC', textAlign: 'left', borderBottom: '1px solid #E2E8F0' }}>
                  <th style={{ padding: '12px' }}>Account</th>
                  <th style={{ padding: '12px' }}>Role</th>
                  <th style={{ padding: '12px' }}>Status</th>
                  <th style={{ padding: '12px' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '12px' }}>
                      <div style={{ fontWeight: 700 }}>{u.fullName || 'Unnamed Account'}</div>
                      <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                        {u.email || '—'} • {u.mobileNumber}
                      </div>
                    </td>
                    <td style={{ padding: '12px', textTransform: 'uppercase', fontWeight: 700, fontSize: '0.72rem' }}>
                      {u.role}
                    </td>
                    <td style={{ padding: '12px' }}>
                      {u.isActive ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#059669' }}>
                          <CheckCircle size={14} /> Active
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#DC2626' }}>
                          <XCircle size={14} /> {u.accountStatus || 'Inactive'}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '12px' }}>
                      {u.accountStatus !== 'decommissioned_patient_account' && (
                        <button
                          type="button"
                          onClick={() => toggleUserStatus(u.id, u.isActive)}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '6px',
                            border: '1px solid #CBD5E1',
                            background: '#FFFFFF',
                            cursor: 'pointer',
                            fontSize: '0.74rem',
                          }}
                        >
                          {u.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MASKED AUDIT LOGS TAB */}
      {activeTab === 'audit' && (
        <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', overflow: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', textAlign: 'left', borderBottom: '1px solid #E2E8F0' }}>
                <th style={{ padding: '12px' }}>Timestamp</th>
                <th style={{ padding: '12px' }}>Actor</th>
                <th style={{ padding: '12px' }}>Action</th>
                <th style={{ padding: '12px' }}>Target / Summary</th>
              </tr>
            </thead>
            <tbody>
              {auditLogs.map((log) => (
                <tr key={log.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                  <td style={{ padding: '12px', color: '#64748B' }}>{new Date(log.createdAt).toLocaleString()}</td>
                  <td style={{ padding: '12px', fontWeight: 600 }}>{log.admin?.fullName || log.actorRole || 'System'}</td>
                  <td style={{ padding: '12px', fontWeight: 700, color: '#0F4C81' }}>{log.action}</td>
                  <td style={{ padding: '12px', color: '#475569' }}>
                    {log.maskedSummary || log.targetId || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
