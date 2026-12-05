import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { DoctorDashboardData, ConsultationDetail, DoctorPatientSummary } from '../types';
import { DoctorPatientRegistrationModal } from './DoctorPatientRegistrationModal';
import { ConsultationDetailView } from './ConsultationDetailView';
import {
  Users,
  Stethoscope,
  Calendar,
  FileEdit,
  Bell,
  UserPlus,
  Play,
  RefreshCw,
  Check,
  Loader2,
} from 'lucide-react';

interface DoctorDashboardProps {
  onOpenPatientsDirectory: () => void;
}

export const DoctorDashboard: React.FC<DoctorDashboardProps> = ({ onOpenPatientsDirectory }) => {
  const [data, setData] = useState<DoctorDashboardData | null>(null);
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [loading, setLoading] = useState(true);
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [activeConsultation, setActiveConsultation] = useState<ConsultationDetail | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [dashRes, patRes] = await Promise.all([
        api.getDoctorDashboard(),
        api.getDoctorPatients({ limit: 50 }),
      ]);
      if (dashRes.success) {
        setData({
          kpis: dashRes.kpis,
          recentConsultations: dashRes.recentConsultations || [],
          upcomingFollowUps: dashRes.upcomingFollowUps || [],
          unreadNotifications: dashRes.unreadNotifications || [],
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
    const res = await api.startConsultation(selectedPatientId, { chiefComplaint });
    if (res.success && res.consultation) {
      setChiefComplaint('');
      setActiveConsultation(res.consultation);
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

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Action Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800, color: '#0F172A' }}>
            Doctor Clinical Dashboard
          </h2>
          <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
            Live PostgreSQL KPIs • Patient Consultations • Follow-Up Reminders
          </div>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={loadDashboard}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              border: '1px solid #CBD5E1',
              background: '#FFFFFF',
              cursor: 'pointer',
              fontSize: '0.8rem',
              fontWeight: 600,
            }}
          >
            <RefreshCw size={14} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setShowRegisterModal(true)}
            className="btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 16px' }}
          >
            <UserPlus size={16} />
            <span>+ Add New Patient</span>
          </button>
        </div>
      </div>

      {/* Live KPI Cards */}
      {loading && !data ? (
        <div style={{ padding: '48px', textAlign: 'center', color: '#64748B' }}>
          <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 8px' }} />
          Loading live clinical dashboard...
        </div>
      ) : (
        data && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px' }}>
              <div
                onClick={onOpenPatientsDirectory}
                style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px', cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748B', fontSize: '0.74rem', fontWeight: 700 }}>
                  <span>TOTAL PATIENTS</span>
                  <Users size={16} color="#0284C7" />
                </div>
                <div style={{ fontSize: '1.9rem', fontWeight: 900, color: '#0F172A', marginTop: '6px' }}>
                  {data.kpis.totalPatients}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#059669' }}>+{data.kpis.newRegistrations7d} in last 7 days</div>
              </div>

              <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748B', fontSize: '0.74rem', fontWeight: 700 }}>
                  <span>TODAY'S CONSULTATIONS</span>
                  <Stethoscope size={16} color="#0F4C81" />
                </div>
                <div style={{ fontSize: '1.9rem', fontWeight: 900, color: '#0F4C81', marginTop: '6px' }}>
                  {data.kpis.todaysConsultations}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Recorded today</div>
              </div>

              <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748B', fontSize: '0.74rem', fontWeight: 700 }}>
                  <span>UPCOMING FOLLOW-UPS</span>
                  <Calendar size={16} color="#059669" />
                </div>
                <div style={{ fontSize: '1.9rem', fontWeight: 900, color: '#059669', marginTop: '6px' }}>
                  {data.kpis.upcomingFollowUps}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Scheduled next 7 days</div>
              </div>

              <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748B', fontSize: '0.74rem', fontWeight: 700 }}>
                  <span>OPEN / DRAFT VISITS</span>
                  <FileEdit size={16} color="#D97706" />
                </div>
                <div style={{ fontSize: '1.9rem', fontWeight: 900, color: '#D97706', marginTop: '6px' }}>
                  {data.kpis.pendingDrafts}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748B' }}>In-progress or draft</div>
              </div>
            </div>

            {/* Quick Start Consultation Bar */}
            <form
              onSubmit={handleStartConsultation}
              style={{
                background: '#FFFFFF',
                borderRadius: '14px',
                border: '1px solid #BAE6FD',
                padding: '16px',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '10px',
                alignItems: 'center',
              }}
            >
              <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0F4C81', marginRight: '6px' }}>
                Start New Consultation:
              </div>
              <select
                className="input-field"
                value={selectedPatientId}
                onChange={(e) => setSelectedPatientId(e.target.value)}
                required
                style={{ minWidth: '240px', flex: 1 }}
              >
                <option value="">Select authorized patient...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.fullName} ({p.patientCode})
                  </option>
                ))}
              </select>
              <input
                className="input-field"
                placeholder="Chief complaint (optional)"
                value={chiefComplaint}
                onChange={(e) => setChiefComplaint(e.target.value)}
                style={{ flex: 1, minWidth: '220px' }}
              />
              <button
                type="submit"
                className="btn-primary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 18px' }}
              >
                <Play size={14} />
                <span>Start Consultation</span>
              </button>
            </form>

            {/* Operational Queues */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '16px' }}>
              {/* Recent Consultations */}
              <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px' }}>
                <h3 style={{ margin: '0 0 12px', fontSize: '0.95rem', color: '#0F172A' }}>
                  Recent Consultations ({data.recentConsultations.length})
                </h3>
                {data.recentConsultations.length === 0 ? (
                  <div style={{ fontSize: '0.8rem', color: '#64748B' }}>No consultations started yet.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {data.recentConsultations.map((c) => (
                      <div
                        key={c.id}
                        onClick={() => openConsultation(c.id)}
                        style={{
                          padding: '10px 12px',
                          borderRadius: '10px',
                          background: '#F8FAFC',
                          border: '1px solid #E2E8F0',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.84rem', color: '#0F172A' }}>
                            {c.patient?.fullName} ({c.patient?.patientCode})
                          </div>
                          <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                            {c.chiefComplaint || 'General visit'} • {new Date(c.visitDate).toLocaleDateString()}
                          </div>
                        </div>
                        <span
                          style={{
                            padding: '2px 8px',
                            borderRadius: '999px',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            background: c.status === 'completed' ? '#DEF7EC' : '#FEF3C7',
                            color: c.status === 'completed' ? '#03543F' : '#92400E',
                          }}
                        >
                          {c.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Follow-Ups & Notifications */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px' }}>
                  <h3 style={{ margin: '0 0 12px', fontSize: '0.95rem', color: '#0F172A' }}>
                    Upcoming Follow-Ups ({data.upcomingFollowUps.length})
                  </h3>
                  {data.upcomingFollowUps.length === 0 ? (
                    <div style={{ fontSize: '0.8rem', color: '#64748B' }}>No scheduled follow-ups.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {data.upcomingFollowUps.map((f) => (
                        <div
                          key={f.id}
                          style={{
                            padding: '8px 12px',
                            borderRadius: '10px',
                            background: '#F8FAFC',
                            border: '1px solid #E2E8F0',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '0.82rem' }}>{f.patient?.fullName}</div>
                            <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                              {new Date(f.scheduledDate).toLocaleDateString()} • {f.purpose}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openConsultation(f.consultationId)}
                            style={{
                              padding: '4px 10px',
                              borderRadius: '6px',
                              border: '1px solid #BAE6FD',
                              background: '#E0F2FE',
                              color: '#0369A1',
                              fontWeight: 700,
                              fontSize: '0.72rem',
                              cursor: 'pointer',
                            }}
                          >
                            Open
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px' }}>
                  <h3 style={{ margin: '0 0 10px', fontSize: '0.95rem', color: '#0F172A', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Bell size={16} color="#0284C7" />
                    <span>Notifications ({data.unreadNotifications.length})</span>
                  </h3>
                  {data.unreadNotifications.length === 0 ? (
                    <div style={{ fontSize: '0.8rem', color: '#64748B' }}>No unread reminders.</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {data.unreadNotifications.map((n) => (
                        <div
                          key={n.id}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '8px',
                            background: '#EFF6FF',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '8px',
                          }}
                        >
                          <div style={{ fontSize: '0.78rem' }}>
                            <strong>{n.title}:</strong> {n.message}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleMarkNotifRead(n.id)}
                            title="Mark read"
                            style={{ background: 'none', border: 'none', color: '#059669', cursor: 'pointer' }}
                          >
                            <Check size={16} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )
      )}

      {showRegisterModal && (
        <DoctorPatientRegistrationModal
          onClose={() => setShowRegisterModal(false)}
          onRegistered={() => {
            setShowRegisterModal(false);
            loadDashboard();
          }}
        />
      )}
    </div>
  );
};
