import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { DoctorKnowledgeVerifyView } from './DoctorKnowledgeVerifyView'; // used cleanly by Medical Library
import { DoctorPatientRegistrationModal } from './DoctorPatientRegistrationModal';
import { ConsultationDetailView } from './ConsultationDetailView';
import { ClinicalCopilotPanel } from './ClinicalCopilotPanel';
import { MobileBottomSheet } from './MobileBottomSheet';
import { DoctorDashboardData, ConsultationDetail, DoctorPatientSummary, User } from '../types';
import { DoctorNavTab } from './ClinicalSidebar';
import { useTranslation } from '../i18n/LanguageContext';
import { useVoiceInput } from '../utils/useVoiceInput';
import { COMMON_COMPLAINT_CHIPS } from '../utils/transliteration';
import { impactLight, notifySuccess } from '../native/haptics';
import {
  Users,
  Stethoscope,
  MessageSquareHeart,
  CalendarClock,
  ChevronRight,
  Bell,
  Check,
  RefreshCw,
  Loader2,
  AlertCircle,
  Zap,
  Mic,
  MicOff,
  Search,
  Maximize2,
  Minimize2,
} from 'lucide-react';

interface DoctorDashboardProps {
  user: User;
  onNavigateTab: (tab: DoctorNavTab) => void;
  onOpenPatientProfile: (patientId: string) => void;
  onOpenConsultationId: (consultationId: string) => void;
  onOpenAiConversation: (convId: string, patientId?: string | null, consultationId?: string | null) => void;
}

// In-memory SWR cache (zero PHI persisted to disk; cleared on session end)
let dashboardSwrCache: { data: DoctorDashboardData; patients: DoctorPatientSummary[] } | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('electropathy:session-ended', () => {
    dashboardSwrCache = null;
  });
}

export const DoctorDashboard: React.FC<DoctorDashboardProps> = ({
  user,
  onNavigateTab,
  onOpenPatientProfile,
  onOpenAiConversation,
}) => {
  const { tr, language } = useTranslation();
  const [data, setData] = useState<DoctorDashboardData | null>(() => dashboardSwrCache?.data ?? null);
  const [patients, setPatients] = useState<DoctorPatientSummary[]>(() => dashboardSwrCache?.patients ?? []);
  const [loading, setLoading] = useState(() => !dashboardSwrCache);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showStartConsultModal, setShowStartConsultModal] = useState(false);
  const [quickPatientSearch, setQuickPatientSearch] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [startingConsult, setStartingConsult] = useState(false);
  const [activeConsultation, setActiveConsultation] = useState<ConsultationDetail | null>(null);
  const [showDockedCopilot, setShowDockedCopilot] = useState(false);
  const [dockedPatientId, setDockedPatientId] = useState<string | null>(null);

  void DoctorKnowledgeVerifyView;

  const {
    isSupported: voiceSupported,
    listening: voiceListening,
    toggleListening: toggleVoice,
  } = useVoiceInput(language, (spoken) => {
    setChiefComplaint((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
  });

  const loadDashboard = useCallback(async (isManual = false) => {
    if (!dashboardSwrCache) {
      setLoading(true);
    }
    if (isManual) {
      void impactLight();
    }
    try {
      const [dashRes, patRes] = await Promise.all([
        api.getDoctorDashboard(),
        api.getDoctorPatients({ limit: 30 }),
      ]);
      const nextData: DoctorDashboardData | null = dashRes.success
        ? {
            kpis: dashRes.kpis,
            recentPatients: dashRes.recentPatients || [],
            recentConsultations: dashRes.recentConsultations || [],
            upcomingFollowUps: dashRes.upcomingFollowUps || [],
            unreadNotifications: dashRes.unreadNotifications || [],
            recentAiConversations: dashRes.recentAiConversations || [],
          }
        : null;
      const nextPatients = patRes.success ? patRes.patients || [] : [];
      if (nextData) {
        setData(nextData);
      }
      if (patRes.success) {
        setPatients(nextPatients);
      }
      if (nextData) {
        dashboardSwrCache = { data: nextData, patients: patRes.success ? nextPatients : dashboardSwrCache?.patients ?? [] };
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const openConsultation = async (consultationId: string) => {
    const res = await api.getConsultation(consultationId);
    if (res.success && res.consultation) {
      setActiveConsultation(res.consultation);
    }
  };

  const handleStartConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPatientId) return;
    setStartingConsult(true);
    try {
      const res = await api.startConsultation(selectedPatientId, { chiefComplaint });
      if (res.success && res.consultation) {
        void notifySuccess();
        setChiefComplaint('');
        setShowStartConsultModal(false);
        setActiveConsultation(res.consultation);
      }
    } finally {
      setStartingConsult(false);
    }
  };

  const handleMarkNotifRead = async (id: string) => {
    await api.markNotificationRead(id);
    loadDashboard();
  };

  const handleQuickStartPatientAi = async (patientId: string) => {
    setStartingConsult(true);
    try {
      const existingRes = await api.listPatientConsultations(patientId);
      const existingInProgress = (existingRes.consultations || []).find((c: any) => c.status !== 'completed');
      if (existingInProgress?.id) {
        await openConsultation(existingInProgress.id);
        return;
      }
      const res = await api.startConsultation(patientId, { chiefComplaint: 'Quick Clinical AI Consult' });
      if (res.success && res.consultation) {
        setActiveConsultation(res.consultation);
      }
    } finally {
      setStartingConsult(false);
    }
  };

  const filteredQuickPatients = patients.filter((p) => {
    const q = quickPatientSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.fullName.toLowerCase().includes(q) ||
      p.patientCode.toLowerCase().includes(q) ||
      (p.phone || '').toLowerCase().includes(q)
    );
  });

  if (activeConsultation) {
    return (
      <ConsultationDetailView
        consultation={activeConsultation}
        onBack={() => {
          setActiveConsultation(null);
          loadDashboard();
        }}
        onRefresh={() => openConsultation(activeConsultation.id)}
      />
    );
  }

  const displayName = user.fullName || 'Doctor';
  const greetingName = /^Dr\./i.test(displayName) ? displayName : `Dr. ${displayName}`;
  const recentPatients = (data?.recentPatients && data.recentPatients.length > 0)
    ? data.recentPatients
    : patients.slice(0, 5);

  return (
    <div style={{ maxWidth: '1240px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Welcome Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '12px', paddingBottom: '6px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div>
          <h2 className="font-editorial" style={{ margin: 0, fontSize: '1.75rem', fontWeight: 600, color: 'var(--text-main)' }}>
            {tr(`Welcome, ${greetingName}`, `स्वागत है, ${greetingName}`, `स्वागत आहे, ${greetingName}`)}
          </h2>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '2px' }}>
            {tr(
              'Overview of active patients, visits, follow-ups, and clinical assistant activity.',
              'सक्रिय रोगियों, विजिट, फॉलो-अप और क्लिनिकल सहायक गतिविधि का अवलोकन।',
              'सक्रिय रुग्ण, भेटी, फॉलो-अप आणि क्लिनिकल सहाय्यक कार्याचा आढावा.'
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadDashboard(true)}
          className="btn-secondary"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            fontSize: '0.8rem',
          }}
        >
          <RefreshCw size={14} /> {tr('Refresh', 'रिफ्रेश', 'रिफ्रेश')}
        </button>
      </div>

      {/* Unified 4-KPI Classic Summary Strip */}
      <div
        className="theme-card"
        style={{
          borderRadius: '12px',
          border: '1px solid var(--border-light)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
          overflow: 'hidden',
        }}
      >
        {[
          { label: tr('Total active patients', 'कुल सक्रिय रोगी', 'एकूण सक्रिय रुग्ण'), value: loading ? '—' : data?.kpis?.totalPatients ?? 0, onClick: () => onNavigateTab('patients') },
          { label: tr("Today's consultations", 'आज के परामर्श', 'आजची सल्लामसलत'), value: loading ? '—' : data?.kpis?.todaysConsultations ?? 0, onClick: () => onNavigateTab('consultations') },
          { label: tr('Pending follow-ups', 'लंबित फॉलो-अप', 'प्रलंबित फॉलो-अप'), value: loading ? '—' : data?.kpis?.upcomingFollowUps ?? 0, onClick: () => onNavigateTab('appointments') },
          user.doctorProfile?.canVerifyReferences
            ? {
                label: tr('Reference reviews', 'संदर्भ समीक्षाएं', 'संदर्भ पुनरावलोकन'),
                value: loading ? '—' : data?.kpis?.pendingLibraryReviews ?? 0,
                onClick: () => onNavigateTab('library'),
              }
            : {
                label: tr('Draft consultations', 'ड्राफ्ट परामर्श', 'मसुदा सल्लामसलत'),
                value: loading ? '—' : data?.kpis?.pendingDrafts ?? 0,
                onClick: () => onNavigateTab('consultations'),
              },
        ].map((card, i) => (
          <div
            key={i}
            onClick={card.onClick}
            style={{
              padding: '18px 20px',
              borderRight: i < 3 ? '1px solid var(--border-subtle)' : 'none',
              cursor: 'pointer',
              transition: 'background 0.15s ease',
            }}
          >
            <div style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{card.label}</div>
            <div className="kpi-number" style={{ fontSize: '1.9rem', fontWeight: 600, color: 'var(--text-main)', marginTop: '6px' }}>{card.value}</div>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
      <div>
        <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '10px' }}>
          {tr('Quick Actions', 'त्वरित कार्य', 'त्वरित कृती')}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            onClick={() => setShowStartConsultModal(true)}
            className="btn-primary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 16px',
              fontSize: '0.84rem',
            }}
          >
            <Zap size={15} /> {tr('Quick Consult & AI', 'त्वरित परामर्श व AI', 'त्वरित सल्लामसलत व AI')}
          </button>
          <button
            type="button"
            onClick={() => setShowRegisterModal(true)}
            className="btn-accent"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 16px',
              fontSize: '0.84rem',
            }}
          >
            <Users size={15} /> {tr('+ Add patient', '+ रोगी जोड़ें', '+ रुग्ण जोडा')}
          </button>
          <button
            type="button"
            onClick={() => setShowDockedCopilot((v) => !v)}
            className="btn-secondary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 16px',
              fontSize: '0.84rem',
            }}
          >
            <MessageSquareHeart size={15} color="#0F4C5C" /> {tr('Dashboard AI Chat', 'डैशबोर्ड AI चैट', 'डॅशबोर्ड AI चॅट')}
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('appointments')}
            className="btn-secondary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 16px',
              fontSize: '0.84rem',
            }}
          >
            <CalendarClock size={15} color="#0F4C5C" /> {tr('Schedule Appointment', 'अपॉइंटमेंट शेड्यूल करें', 'अपॉइंटमेंट निश्चित करा')}
          </button>
        </div>
      </div>

      {/* Main 2-Column Content Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '18px', alignItems: 'start' }}>
        {/* Left Column: Recent Patients & Recent Consultations */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div className="theme-card" style={{ borderRadius: '12px', border: '1px solid var(--border-light)', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
              <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 600 }}>{tr('Recent patients', 'हाल के रोगी', 'अलीकडील रुग्ण')}</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('patients')}
                style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 600, fontSize: '0.78rem', cursor: 'pointer' }}
              >
                {tr('View all →', 'सभी देखें →', 'सर्व पहा →')}
              </button>
            </div>

            {loading ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <Loader2 size={20} className="animate-spin" style={{ margin: '0 auto' }} />
              </div>
            ) : recentPatients.length === 0 ? (
              <div style={{ padding: '22px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                {tr(
                  'No patients registered yet. Click + Add patient to register your first patient.',
                  'अभी तक कोई रोगी पंजीकृत नहीं है। पहला रोगी जोड़ने के लिए + रोगी जोड़ें पर क्लिक करें।',
                  'अद्याप कोणताही रुग्ण नोंदवलेला नाही. पहिला रुग्ण जोडण्यासाठी + रुग्ण जोडा वर क्लिक करा.'
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {recentPatients.slice(0, 5).map((p: any, idx: number) => {
                  const initials = (p.fullName || 'P').split(/\s+/).slice(0, 2).map((x: string) => x[0]?.toUpperCase()).join('');
                  const lastVisit = p.consultations?.[0]?.visitDate
                    ? `${tr('Last visit', 'पिछली विजिट', 'मागील भेट')} ${new Date(p.consultations[0].visitDate).toLocaleDateString()}`
                    : p.patientCode;
                  return (
                    <div
                      key={p.id}
                      onClick={() => onOpenPatientProfile(p.id)}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 4px',
                        borderBottom: idx < Math.min(recentPatients.length, 5) - 1 ? '1px solid var(--border-subtle)' : 'none',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: 'var(--primary-light)', color: 'var(--primary)', fontWeight: 700, fontSize: '0.74rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {initials}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-main)' }}>{p.fullName}</div>
                          <div className="font-mono-clinical" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{lastVisit}</div>
                        </div>
                      </div>
                      <span style={{ fontSize: '0.76rem', color: 'var(--primary)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                        {tr('View chart', 'चार्ट देखें', 'नोंद पहा')} <ChevronRight size={14} />
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="theme-card" style={{ borderRadius: '12px', border: '1px solid var(--border-light)', padding: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', paddingBottom: '8px', borderBottom: '1px solid var(--border-subtle)' }}>
              <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 600 }}>{tr('Recent consultations', 'हाल के परामर्श', 'अलीकडील सल्लामसलत')}</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('consultations')}
                style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 600, fontSize: '0.78rem', cursor: 'pointer' }}
              >
                {tr('View all →', 'सभी देखें →', 'सर्व पहा →')}
              </button>
            </div>
            {(!data?.recentConsultations || data.recentConsultations.length === 0) ? (
              <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                {tr('No consultations recorded yet.', 'अभी तक कोई परामर्श दर्ज नहीं है।', 'अद्याप कोणतीही सल्लामसलत नोंदवलेली नाही.')}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {data.recentConsultations.slice(0, 5).map((c, idx) => (
                  <div
                    key={c.id}
                    onClick={() => openConsultation(c.id)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 4px',
                      borderBottom: idx < Math.min(data.recentConsultations.length, 5) - 1 ? '1px solid var(--border-subtle)' : 'none',
                      cursor: 'pointer',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.86rem', color: 'var(--text-main)' }}>{c.patient?.fullName || tr('Patient', 'रोगी', 'रुग्ण')}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {c.chiefComplaint || tr('Clinical visit', 'क्लिनिकल विजिट', 'क्लिनिकल भेट')} • {new Date(c.visitDate).toLocaleDateString()}
                      </div>
                    </div>
                    <span className="classic-badge" style={{ color: c.status === 'completed' ? 'var(--success)' : 'var(--primary)', whiteSpace: 'nowrap' }}>
                      ● {c.status === 'completed' ? tr('Completed', 'पूर्ण', 'पूर्ण झाले') : tr('In Progress', 'प्रगति पर', 'सुरू आहे')}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Docked AI Clinical Assistant Card, Follow-Ups, Recent AI Conversations & Reminders */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div
            className="theme-card"
            style={{
              borderRadius: '12px',
              border: '1px solid var(--border-light)',
              borderTop: '3px solid var(--primary)',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <MessageSquareHeart size={18} color="var(--primary)" />
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  {tr('AI Clinical Assistant', 'एआई क्लिनिकल सहायक', 'एआय क्लिनिकल सहाय्यक')}
                </h3>
              </div>
              <div style={{ display: 'inline-flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => setShowDockedCopilot((v) => !v)}
                  className="btn-secondary"
                  style={{ padding: '5px 10px', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                >
                  {showDockedCopilot ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                  <span>
                    {showDockedCopilot
                      ? tr('Collapse', 'संक्षिप्त करें', 'लहान करा')
                      : tr('Open Chat Here', 'यहीं चैट खोलें', 'येथे चॅट उघडा')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('ai_assistant')}
                  style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
                >
                  {tr('Full Page →', 'पूर्ण पृष्ठ →', 'पूर्ण पान →')}
                </button>
              </div>
            </div>

            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
              {tr(
                '1-tap patient context for differential & 4-bottle protocol, or ask Electropathy reference questions right here.',
                'संभावित निदान व 4-बोतल प्रोटोकॉल के लिए 1-टैप रोगी चुनें, या यहीं सामान्य इलेक्ट्रोपैथी प्रश्न पूछें।',
                'निदान व ४-बॉटल प्रोटोकॉलसाठी १-टॅप रुग्ण निवडा किंवा येथेच सामान्य इलेक्ट्रोपॅथी प्रश्न विचारा.'
              )}
            </p>

            {/* 1-Tap Recent Patient Context Chips */}
            {recentPatients.length > 0 && (
              <div>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '6px' }}>
                  {tr('1-Tap Patient AI Consult', '1-टैप रोगी AI परामर्श', '१-टॅप रुग्ण AI सल्लामसलत')}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setDockedPatientId(null);
                      setShowDockedCopilot(true);
                    }}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '999px',
                      border: dockedPatientId === null && showDockedCopilot ? '1px solid var(--primary)' : '1px solid var(--border-medium)',
                      background: dockedPatientId === null && showDockedCopilot ? 'var(--primary)' : 'var(--bg-subtle)',
                      color: dockedPatientId === null && showDockedCopilot ? '#FFFFFF' : 'var(--text-main)',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {tr('General Reference', 'सामान्य संदर्भ', 'सामान्य संदर्भ')}
                  </button>
                  {recentPatients.slice(0, 3).map((p: any) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={startingConsult}
                      onClick={() => {
                        setDockedPatientId(p.id);
                        void handleQuickStartPatientAi(p.id);
                      }}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        border: '1px solid var(--border-medium)',
                        background: 'var(--bg-elevated)',
                        color: 'var(--primary)',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Stethoscope size={12} /> {p.fullName}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {showDockedCopilot ? (
              <div style={{ marginTop: '4px' }}>
                <ClinicalCopilotPanel mode="general_knowledge" />
              </div>
            ) : (
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setShowDockedCopilot(true)}
                  className="btn-primary"
                  style={{ flex: 1, minWidth: '160px', padding: '9px 14px', fontSize: '0.82rem' }}
                >
                  {tr('Ask AI Here', 'यहीं AI से पूछें', 'येथे AI ला विचारा')}
                </button>
                <button
                  type="button"
                  onClick={() => setShowStartConsultModal(true)}
                  className="btn-accent"
                  style={{ flex: 1, minWidth: '160px', padding: '9px 14px', fontSize: '0.82rem' }}
                >
                  {tr('Quick Patient AI', 'त्वरित रोगी AI', 'त्वरित रुग्ण AI')}
                </button>
              </div>
            )}
          </div>

          <div className="theme-card" style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800 }}>{tr('Upcoming follow-ups', 'आगामी फॉलो-अप', 'आगामी फॉलो-अप')}</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('appointments')}
                style={{ background: 'none', border: 'none', color: '#0D9488', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
              >
                {tr('Schedule', 'शेड्यूल करें', 'नियोजित करा')}
              </button>
            </div>
            {(data?.kpis?.overdueFollowUps || 0) > 0 && (
              <div style={{ padding: '7px 10px', borderRadius: '8px', background: '#FEE2E2', color: '#991B1B', fontSize: '0.76rem', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle size={14} /> {data?.kpis?.overdueFollowUps} {tr('overdue follow-up(s) need attention', 'अतिदेय फॉलो-अप पर ध्यान दें', 'मुदत उलटलेल्या फॉलो-अपकडे लक्ष द्या')}
              </div>
            )}
            {(!data?.upcomingFollowUps || data.upcomingFollowUps.length === 0) ? (
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '10px 0' }}>
                {tr('No upcoming appointments scheduled.', 'कोई आगामी अपॉइंटमेंट निर्धारित नहीं है।', 'कोणतीही आगामी अपॉइंटमेंट नियोजित नाही.')}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {data.upcomingFollowUps.slice(0, 5).map((f) => (
                  <div key={f.id} style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.8rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <strong>{f.patient?.fullName}</strong> • {new Date(f.scheduledDate).toLocaleDateString()} {f.scheduledTime || ''}
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{f.purpose}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="theme-card" style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800 }}>{tr('Recent AI conversations', 'हाल के एआई संवाद', 'अलीकडील एआय संभाषणे')}</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('ai_assistant')}
                style={{ background: 'none', border: 'none', color: '#0D9488', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
              >
                {tr('Open Assistant', 'सहायक खोलें', 'सहाय्यक उघडा')}
              </button>
            </div>
            {(!data?.recentAiConversations || data.recentAiConversations.length === 0) ? (
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{tr('No AI conversations yet.', 'अभी तक कोई एआई संवाद नहीं है।', 'अद्याप कोणतेही एआय संभाषण नाही.')}</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {data.recentAiConversations.slice(0, 4).map((c: any) => (
                  <div
                    key={c.id}
                    onClick={() => onOpenAiConversation(c.id, c.patientId, c.consultationId)}
                    style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.78rem', cursor: 'pointer' }}
                  >
                    <div style={{ fontWeight: 700 }}>{c.title || tr('AI Consultation', 'एआई परामर्श', 'एआय सल्लामसलत')}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {c.mode === 'patient_consultation' ? `${tr('Patient:', 'रोगी:', 'रुग्ण:')} ${c.patient?.fullName || tr('Chart', 'चार्ट', 'नोंद')}` : tr('General Medical Research', 'सामान्य चिकित्सा शोध', 'सामान्य वैद्यकीय संशोधन')} • {new Date(c.updatedAt).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {data?.unreadNotifications && data.unreadNotifications.length > 0 && (
            <div className="theme-card" style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <div style={{ fontWeight: 800, fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                <Bell size={15} color="#D97706" /> {tr(`Reminders (${data.unreadNotifications.length})`, `रिमाइंडर (${data.unreadNotifications.length})`, `स्मरणपत्रे (${data.unreadNotifications.length})`)}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {data.unreadNotifications.slice(0, 3).map((n) => (
                  <div key={n.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', padding: '6px 8px', background: 'var(--bg-elevated)', borderRadius: '8px' }}>
                    <span>{n.title}</span>
                    <button type="button" onClick={() => handleMarkNotifRead(n.id)} style={{ border: 'none', background: 'none', color: '#059669', cursor: 'pointer', fontWeight: 700 }}>
                      <Check size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Add Patient Modal -> redirects immediately to Patient Profile */}
      {showRegisterModal && (
        <DoctorPatientRegistrationModal
          onClose={() => setShowRegisterModal(false)}
          onRegistered={(createdPatient) => {
            setShowRegisterModal(false);
            if (createdPatient?.id) {
              onOpenPatientProfile(createdPatient.id);
            } else {
              loadDashboard();
            }
          }}
        />
      )}

      {/* Quick Consult Bottom Sheet / Modal (Search Patient + 1-Tap Recent + Voice Complaint -> AI Copilot) */}
      <MobileBottomSheet
        open={showStartConsultModal}
        onClose={() => setShowStartConsultModal(false)}
        maxWidth={500}
        title={
          <>
            <Zap size={18} color="var(--primary)" /> {tr('Quick Consult & AI Copilot', 'त्वरित परामर्श व AI कोपायलट', 'त्वरित सल्लामसलत व AI कोपायलट')}
          </>
        }
      >
        <form
          onSubmit={handleStartConsultation}
          style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
        >

            {recentPatients.length > 0 && (
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '5px' }}>
                  {tr('Recent Patients (1-Tap):', 'हाल के रोगी (1-टैप):', 'अलीकडील रुग्ण (१-टॅप):')}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {recentPatients.slice(0, 4).map((p: any) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setSelectedPatientId(p.id)}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        border: selectedPatientId === p.id ? '1px solid var(--primary)' : '1px solid var(--border-medium)',
                        background: selectedPatientId === p.id ? 'var(--primary)' : 'var(--bg-elevated)',
                        color: selectedPatientId === p.id ? '#FFFFFF' : 'var(--text-main)',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {p.fullName}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                value={quickPatientSearch}
                onChange={(e) => setQuickPatientSearch(e.target.value)}
                placeholder={tr('Filter patient by name, PAT code, or phone...', 'नाम, PAT कोड या फोन से खोजें...', 'नाव, PAT कोड किंवा फोनने शोधा...')}
                className="input-field"
                style={{ paddingLeft: '32px' }}
              />
            </div>

            <select
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              required
              className="input-field"
              style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
            >
              <option value="">{tr('Select authorized patient...', 'अधिकृत रोगी चुनें...', 'अधिकृत रुग्ण निवडा...')}</option>
              {filteredQuickPatients.map((p) => (
                <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>
              ))}
            </select>

            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <input
                value={chiefComplaint}
                onChange={(e) => setChiefComplaint(e.target.value)}
                placeholder={tr('Chief complaint / symptoms (optional)', 'मुख्य शिकायत / लक्षण (वैकल्पिक)', 'मुख्य तक्रार / लक्षणे (ऐच्छिक)')}
                className="input-field"
                style={{ flex: 1, padding: '10px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
              />
              {voiceSupported && (
                <button
                  type="button"
                  onClick={toggleVoice}
                  className={voiceListening ? 'mic-listening-pulse' : undefined}
                  aria-label="Dictate chief complaint"
                  style={{
                    width: '44px',
                    height: '44px',
                    borderRadius: '10px',
                    border: voiceListening ? '1px solid #DC2626' : '1px solid var(--border-medium)',
                    background: voiceListening ? '#FEE2E2' : 'var(--bg-elevated)',
                    color: voiceListening ? '#DC2626' : 'var(--primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  {voiceListening ? <MicOff size={16} /> : <Mic size={16} />}
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
              {COMMON_COMPLAINT_CHIPS.slice(0, 5).map((chip) => (
                <button
                  key={chip.en}
                  type="button"
                  onClick={() =>
                    setChiefComplaint((prev) =>
                      prev.trim() ? `${prev.trim()}, ${chip.en}` : chip.en
                    )
                  }
                  style={{
                    border: '1px solid var(--border-light)',
                    background: 'var(--bg-subtle)',
                    color: 'var(--text-muted)',
                    borderRadius: '999px',
                    padding: '2px 8px',
                    fontSize: '0.68rem',
                    cursor: 'pointer',
                  }}
                >
                  + {tr(chip.en, `${chip.en} (${chip.hi})`, `${chip.en} (${chip.mr})`)}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setShowStartConsultModal(false)} style={{ padding: '8px 14px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', cursor: 'pointer' }}>{tr('Cancel', 'रद्द करें', 'रद्द करा')}</button>
              <button type="submit" disabled={startingConsult || !selectedPatientId} className="btn-primary" style={{ padding: '8px 16px', fontWeight: 700, cursor: 'pointer' }}>
                {startingConsult ? tr('Opening...', 'खुल रहा है...', 'उघडत आहे...') : tr('Start & Open AI Copilot →', 'शुरू करें व AI खोलें →', 'सुरू करा व AI उघडा →')}
              </button>
            </div>
          </form>
      </MobileBottomSheet>
    </div>
  );
};
