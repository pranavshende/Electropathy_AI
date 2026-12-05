import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { DoctorKnowledgeVerifyView } from './DoctorKnowledgeVerifyView'; // used cleanly by Medical Library
import { DoctorPatientRegistrationModal } from './DoctorPatientRegistrationModal';
import { ConsultationDetailView } from './ConsultationDetailView';
import { DoctorDashboardData, ConsultationDetail, DoctorPatientSummary, User } from '../types';
import { DoctorNavTab } from './ClinicalSidebar';
import {
  UserPlus,
  Stethoscope,
  MessageSquareHeart,
  History,
  CalendarClock,
  ChevronRight,
  Bell,
  Check,
  RefreshCw,
  Loader2,
  AlertCircle,
} from 'lucide-react';

interface DoctorDashboardProps {
  user: User;
  onNavigateTab: (tab: DoctorNavTab) => void;
  onOpenPatientProfile: (patientId: string) => void;
  onOpenConsultationId: (consultationId: string) => void;
  onOpenAiConversation: (convId: string, patientId?: string | null, consultationId?: string | null) => void;
}

export const DoctorDashboard: React.FC<DoctorDashboardProps> = ({
  user,
  onNavigateTab,
  onOpenPatientProfile,
  onOpenAiConversation,
}) => {
  const [data, setData] = useState<DoctorDashboardData | null>(null);
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [showStartConsultModal, setShowStartConsultModal] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [startingConsult, setStartingConsult] = useState(false);
  const [activeConsultation, setActiveConsultation] = useState<ConsultationDetail | null>(null);

  void DoctorKnowledgeVerifyView;

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [dashRes, patRes] = await Promise.all([
        api.getDoctorDashboard(),
        api.getDoctorPatients({ limit: 30 }),
      ]);
      if (dashRes.success) {
        setData({
          kpis: dashRes.kpis,
          recentPatients: dashRes.recentPatients || [],
          recentConsultations: dashRes.recentConsultations || [],
          upcomingFollowUps: dashRes.upcomingFollowUps || [],
          unreadNotifications: dashRes.unreadNotifications || [],
          recentAiConversations: dashRes.recentAiConversations || [],
        });
      }
      if (patRes.success) {
        setPatients(patRes.patients || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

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
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-main)' }}>
            Welcome, {greetingName}
          </h2>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '2px' }}>
            Here&apos;s what&apos;s happening in your clinic today.
          </div>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="theme-card"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            borderRadius: '10px',
            border: '1px solid var(--border-medium)',
            background: '#FFFFFF',
            cursor: 'pointer',
            fontSize: '0.8rem',
            fontWeight: 600,
          }}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* 4 Clean KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
        {[
          { label: 'Total patients', value: loading ? '—' : data?.kpis?.totalPatients ?? 0, onClick: () => onNavigateTab('patients') },
          { label: "Today's visits", value: loading ? '—' : data?.kpis?.todaysConsultations ?? 0, onClick: () => onNavigateTab('consultations') },
          { label: 'Follow-ups', value: loading ? '—' : data?.kpis?.upcomingFollowUps ?? 0, onClick: () => onNavigateTab('appointments') },
          {
            label: 'Pending reviews',
            value: loading ? '—' : (data?.kpis?.pendingDrafts ?? 0) + (data?.kpis?.pendingLibraryReviews ?? 0),
            onClick: () => onNavigateTab('consultations'),
          },
        ].map((card, i) => (
          <div
            key={i}
            onClick={card.onClick}
            className="theme-card"
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '14px',
              padding: '16px 18px',
              border: '1px solid var(--border-light)',
              cursor: 'pointer',
            }}
          >
            <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-muted)' }}>{card.label}</div>
            <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#0B2D3E', marginTop: '4px' }}>{card.value}</div>
          </div>
        ))}
      </div>

      {/* Quick Actions */}
      <div>
        <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-main)', marginBottom: '10px' }}>Quick actions</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            onClick={() => setShowRegisterModal(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '10px 18px',
              borderRadius: '10px',
              border: 'none',
              background: '#157A8C',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '0.84rem',
              cursor: 'pointer',
            }}
          >
            <UserPlus size={16} /> + Add patient
          </button>
          <button
            type="button"
            onClick={() => setShowStartConsultModal(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '10px 18px',
              borderRadius: '10px',
              border: 'none',
              background: '#0F4C5C',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '0.84rem',
              cursor: 'pointer',
            }}
          >
            <Stethoscope size={16} /> Start consultation
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('ai_assistant')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '10px 18px',
              borderRadius: '10px',
              border: 'none',
              background: '#0B2D3E',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '0.84rem',
              cursor: 'pointer',
            }}
          >
            <MessageSquareHeart size={16} /> Ask AI Assistant
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('history')}
            className="theme-card"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '10px 16px',
              borderRadius: '10px',
              border: '1px solid var(--border-medium)',
              background: '#FFFFFF',
              color: 'var(--text-main)',
              fontWeight: 700,
              fontSize: '0.84rem',
              cursor: 'pointer',
            }}
          >
            <History size={16} color="#0F766E" /> View Patient History
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('appointments')}
            className="theme-card"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '10px 16px',
              borderRadius: '10px',
              border: '1px solid var(--border-medium)',
              background: '#FFFFFF',
              color: 'var(--text-main)',
              fontWeight: 700,
              fontSize: '0.84rem',
              cursor: 'pointer',
            }}
          >
            <CalendarClock size={16} color="#0F4C81" /> Schedule Appointment
          </button>
        </div>
      </div>

      {/* Main 2-Column Content Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', alignItems: 'start' }}>
        {/* Left Column: Recent Patients & Recent Consultations */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="theme-card" style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>Recent patients</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('patients')}
                style={{ background: 'none', border: 'none', color: '#0D9488', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
              >
                View all
              </button>
            </div>

            {loading ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <Loader2 size={20} className="animate-spin" style={{ margin: '0 auto' }} />
              </div>
            ) : recentPatients.length === 0 ? (
              <div style={{ padding: '22px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                No patients registered yet. Click <strong>+ Add patient</strong> to register your first patient.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {recentPatients.slice(0, 5).map((p: any) => {
                  const initials = (p.fullName || 'P').split(/\s+/).slice(0, 2).map((x: string) => x[0]?.toUpperCase()).join('');
                  const lastVisit = p.consultations?.[0]?.visitDate
                    ? `Last visit ${new Date(p.consultations[0].visitDate).toLocaleDateString()}`
                    : p.patientCode;
                  return (
                    <div
                      key={p.id}
                      onClick={() => onOpenPatientProfile(p.id)}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1px solid var(--border-light)',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: '#E6F4F1', color: '#0F766E', fontWeight: 800, fontSize: '0.76rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {initials}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{p.fullName}</div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{lastVisit}</div>
                        </div>
                      </div>
                      <span style={{ fontSize: '0.78rem', color: '#0D9488', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                        View profile <ChevronRight size={14} />
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="theme-card" style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>Recent consultations</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('consultations')}
                style={{ background: 'none', border: 'none', color: '#0D9488', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
              >
                View all
              </button>
            </div>
            {(!data?.recentConsultations || data.recentConsultations.length === 0) ? (
              <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                No consultations recorded yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {data.recentConsultations.slice(0, 5).map((c) => (
                  <div
                    key={c.id}
                    onClick={() => openConsultation(c.id)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: '1px solid var(--border-light)',
                      cursor: 'pointer',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{c.patient?.fullName || 'Patient'}</div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        {c.chiefComplaint || 'Clinical visit'} • {new Date(c.visitDate).toLocaleDateString()}
                      </div>
                    </div>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '3px 8px', borderRadius: '999px', background: c.status === 'completed' ? '#D1FAE5' : '#E0F2FE', color: c.status === 'completed' ? '#047857' : '#0369A1' }}>
                      {c.status === 'completed' ? 'Completed' : 'In Progress'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: AI Clinical Assistant Card, Follow-Ups, Recent AI Conversations & Reminders */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div
            className="theme-card"
            style={{
              backgroundColor: '#E6F4F1',
              borderRadius: '14px',
              border: '1px solid #B2DFDB',
              padding: '20px',
            }}
          >
            <h3 style={{ margin: '0 0 6px', fontSize: '1.02rem', fontWeight: 800, color: '#0B2D3E' }}>
              AI Clinical Assistant
            </h3>
            <p style={{ margin: '0 0 14px', fontSize: '0.84rem', color: '#334155', lineHeight: 1.45 }}>
              Ask a general clinical question, explore Electropathy treatment references, or open patient-specific differential support.
            </p>
            <button
              type="button"
              onClick={() => onNavigateTab('ai_assistant')}
              style={{
                width: '100%',
                padding: '10px 16px',
                borderRadius: '10px',
                border: 'none',
                background: '#157A8C',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '0.86rem',
                cursor: 'pointer',
              }}
            >
              Start conversation
            </button>
          </div>

          <div className="theme-card" style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800 }}>Upcoming follow-ups</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('appointments')}
                style={{ background: 'none', border: 'none', color: '#0D9488', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
              >
                Schedule
              </button>
            </div>
            {(data?.kpis?.overdueFollowUps || 0) > 0 && (
              <div style={{ padding: '7px 10px', borderRadius: '8px', background: '#FEE2E2', color: '#991B1B', fontSize: '0.76rem', fontWeight: 700, marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertCircle size={14} /> {data?.kpis?.overdueFollowUps} overdue follow-up(s) need attention
              </div>
            )}
            {(!data?.upcomingFollowUps || data.upcomingFollowUps.length === 0) ? (
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '10px 0' }}>
                No upcoming appointments scheduled.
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

          <div className="theme-card" style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800 }}>Recent AI conversations</h3>
              <button
                type="button"
                onClick={() => onNavigateTab('ai_assistant')}
                style={{ background: 'none', border: 'none', color: '#0D9488', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
              >
                Open Assistant
              </button>
            </div>
            {(!data?.recentAiConversations || data.recentAiConversations.length === 0) ? (
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No AI conversations yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {data.recentAiConversations.slice(0, 4).map((c: any) => (
                  <div
                    key={c.id}
                    onClick={() => onOpenAiConversation(c.id, c.patientId, c.consultationId)}
                    style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.78rem', cursor: 'pointer' }}
                  >
                    <div style={{ fontWeight: 700 }}>{c.title || 'AI Consultation'}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {c.mode === 'patient_consultation' ? `Patient: ${c.patient?.fullName || 'Chart'}` : 'General Medical Research'} • {new Date(c.updatedAt).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {data?.unreadNotifications && data.unreadNotifications.length > 0 && (
            <div className="theme-card" style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <div style={{ fontWeight: 800, fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                <Bell size={15} color="#D97706" /> Reminders ({data.unreadNotifications.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {data.unreadNotifications.slice(0, 3).map((n) => (
                  <div key={n.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', padding: '6px 8px', background: '#FFFBEB', borderRadius: '8px' }}>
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

      {/* Quick Start Consultation Modal */}
      {showStartConsultModal && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
          onClick={() => setShowStartConsultModal(false)}
        >
          <form
            onSubmit={handleStartConsultation}
            onClick={(e) => e.stopPropagation()}
            className="theme-card"
            style={{ background: '#FFFFFF', borderRadius: '16px', padding: '22px', width: '100%', maxWidth: '460px', display: 'flex', flexDirection: 'column', gap: '12px' }}
          >
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Start Consultation</h3>
            <select
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              required
              className="input-field"
              style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
            >
              <option value="">Select authorized patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>
              ))}
            </select>
            <input
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
              placeholder="Chief complaint / visit reason (optional)"
              className="input-field"
              style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setShowStartConsultModal(false)} style={{ padding: '8px 14px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'transparent', cursor: 'pointer' }}>Cancel</button>
              <button type="submit" disabled={startingConsult || !selectedPatientId} style={{ padding: '8px 16px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}>
                {startingConsult ? 'Starting...' : 'Start Visit'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
