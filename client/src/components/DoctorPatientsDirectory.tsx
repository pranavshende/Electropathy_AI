import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { DoctorPatientSummary, DoctorPatientProfile } from '../types';
import { DoctorPatientRegistrationModal } from './DoctorPatientRegistrationModal';
import { PatientClinicalProfile } from './PatientClinicalProfile';
import {
  Search,
  UserPlus,
  Users,
  AlertTriangle,
  FileText,
  HeartPulse,
  ChevronRight,
  Loader2,
  Calendar,
} from 'lucide-react';

interface DoctorPatientsDirectoryProps {
  initialPatientId?: string | null;
  initialProfileTab?: string;
  onClearInitial?: () => void;
  onAskAiAboutPatient?: (patientId: string, consultationId?: string | null) => void;
}

export const DoctorPatientsDirectory: React.FC<DoctorPatientsDirectoryProps> = ({
  initialPatientId,
  initialProfileTab,
  onClearInitial,
  onAskAiAboutPatient,
}) => {
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [gender, setGender] = useState('all');
  const [archivedFilter, setArchivedFilter] = useState<'active' | 'archived'>('active');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<DoctorPatientProfile | null>(null);
  const [justRegistered, setJustRegistered] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const loadPatients = async () => {
    setLoading(true);
    try {
      const res = await api.getDoctorPatients({ search, gender, archived: archivedFilter, page, limit: 15 });
      if (res.success) {
        setPatients(res.patients || []);
        setTotal(res.total || res.pagination?.total || 0);
        setTotalPages(res.pagination?.totalPages || 1);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPatients();
  }, [gender, archivedFilter, page]);

  useEffect(() => {
    if (initialPatientId) {
      openPatientProfile(initialPatientId, false);
    }
  }, [initialPatientId]);

  const openPatientProfile = async (patientId: string, newlyCreated = false) => {
    setLoadingProfile(true);
    try {
      const res = await api.getDoctorPatientProfile(patientId);
      if (res.success && res.patient) {
        setJustRegistered(newlyCreated);
        setSelectedProfile(res.patient);
      }
    } finally {
      setLoadingProfile(false);
    }
  };

  if (loadingProfile) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: '#0F4C81', fontWeight: 600 }}>
        <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 8px' }} />
        Loading patient clinical profile...
      </div>
    );
  }

  if (selectedProfile) {
    return (
      <PatientClinicalProfile
        patient={selectedProfile}
        initialTab={initialProfileTab as any}
        justRegistered={justRegistered}
        onBack={() => {
          setSelectedProfile(null);
          setJustRegistered(false);
          if (onClearInitial) onClearInitial();
          loadPatients();
        }}
        onRefresh={() => openPatientProfile(selectedProfile.id, false)}
        onAskAiAboutPatient={onAskAiAboutPatient}
      />
    );
  }

  return (
    <div style={{ maxWidth: '1240px', margin: '0 auto', width: '100%' }}>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          marginBottom: '18px',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Users size={22} color="#0D9488" />
            <span>Patients ({total})</span>
          </h2>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Manage your registered clinic patients, vitals, clinical history, and consultations
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowRegisterModal(true)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 18px',
            borderRadius: '10px',
            border: 'none',
            background: '#157A8C',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '0.85rem',
            cursor: 'pointer',
          }}
        >
          <UserPlus size={16} />
          <span>+ Add Patient</span>
        </button>
      </div>

      {/* Search & Filter Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          loadPatients();
        }}
        className="theme-card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: '18px',
          backgroundColor: '#FFFFFF',
          padding: '12px',
          borderRadius: '14px',
          border: '1px solid var(--border-light)',
        }}
      >
        <div
          style={{
            flex: 1,
            minWidth: '220px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '0 12px',
            borderRadius: '10px',
            border: '1px solid var(--border-medium)',
            backgroundColor: 'var(--bg-page)',
          }}
        >
          <Search size={16} color="#64748B" />
          <input
            type="text"
            placeholder="Search by patient name, patient ID (PAT-...), or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              flex: 1,
              border: 'none',
              background: 'transparent',
              padding: '9px 0',
              fontSize: '0.84rem',
              outline: 'none',
              color: 'var(--text-main)',
            }}
          />
        </div>

        <select
          className="input-field"
          value={gender}
          onChange={(e) => {
            setGender(e.target.value);
            setPage(1);
          }}
          style={{ width: '140px', padding: '9px 10px', borderRadius: '10px' }}
        >
          <option value="all">All Genders</option>
          <option value="male">Male</option>
          <option value="female">Female</option>
          <option value="other">Other</option>
        </select>

        <div style={{ display: 'flex', background: 'var(--bg-page)', padding: '3px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}>
          {(['active', 'archived'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => {
                setArchivedFilter(mode);
                setPage(1);
              }}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                border: 'none',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
                background: archivedFilter === mode ? '#0B2D3E' : 'transparent',
                color: archivedFilter === mode ? '#FFFFFF' : 'var(--text-muted)',
              }}
            >
              {mode === 'active' ? 'Active' : 'Archived'}
            </button>
          ))}
        </div>

        <button
          type="submit"
          style={{
            padding: '9px 18px',
            borderRadius: '10px',
            border: 'none',
            backgroundColor: '#0B2D3E',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '0.84rem',
            cursor: 'pointer',
          }}
        >
          Search
        </button>
      </form>

      {/* Patient Cards */}
      {loading ? (
        <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 8px' }} />
          Loading patients...
        </div>
      ) : patients.length === 0 ? (
        <div
          className="theme-card"
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '16px',
            border: '1px dashed var(--border-medium)',
            padding: '48px 24px',
            textAlign: 'center',
          }}
        >
          <Users size={34} color="#94A3B8" style={{ margin: '0 auto 10px' }} />
          <div style={{ fontWeight: 700, color: 'var(--text-main)', marginBottom: '4px' }}>No matching patients found</div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
            Register a patient to begin recording clinical history, vitals, and consultations.
          </div>
          <button
            type="button"
            onClick={() => setShowRegisterModal(true)}
            style={{
              padding: '9px 18px',
              borderRadius: '10px',
              border: 'none',
              background: '#157A8C',
              color: '#FFFFFF',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            + Add First Patient
          </button>
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '14px' }}>
            {patients.map((p: any) => {
              const latestVitals = p.clinicalObservations?.[0];
              const lastConsult = p.consultations?.[0];
              const nextFollowUp = p.followUps?.[0];
              return (
                <div
                  key={p.id}
                  onClick={() => openPatientProfile(p.id, false)}
                  className="theme-card"
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '14px',
                    border: '1px solid var(--border-light)',
                    padding: '16px',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--text-main)' }}>{p.fullName}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        <strong style={{ color: '#0D9488' }}>{p.patientCode}</strong>
                        {p.age ? ` • ${p.age} yrs` : ''}
                        {p.gender ? ` • ${p.gender}` : ''}
                        {p.city ? ` • ${p.city}` : ''}
                      </div>
                    </div>
                    <ChevronRight size={18} color="#94A3B8" />
                  </div>

                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span>
                      Last Consultation: <strong>{lastConsult?.visitDate ? new Date(lastConsult.visitDate).toLocaleDateString() : 'None yet'}</strong>
                    </span>
                    {nextFollowUp?.scheduledDate && (
                      <span style={{ color: '#0369A1', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Calendar size={12} /> Follow-up: {new Date(nextFollowUp.scheduledDate).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', fontSize: '0.72rem' }}>
                    <span
                      style={{
                        padding: '3px 8px',
                        borderRadius: '999px',
                        background: p.consentStatus === 'consented' ? '#D1FAE5' : '#FEF3C7',
                        color: p.consentStatus === 'consented' ? '#047857' : '#92400E',
                        fontWeight: 700,
                      }}
                    >
                      {p.consentStatus === 'consented' ? 'Active' : 'Consent Pending'}
                    </span>
                    {p.allergies && p.allergies.length > 0 && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 8px',
                          borderRadius: '999px',
                          background: '#FEE2E2',
                          color: '#991B1B',
                          fontWeight: 700,
                        }}
                      >
                        <AlertTriangle size={11} />
                        {p.allergies.length} Allergy
                      </span>
                    )}
                    {latestVitals && (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          padding: '3px 8px',
                          borderRadius: '999px',
                          background: '#E0F2FE',
                          color: '#0369A1',
                          fontWeight: 700,
                        }}
                      >
                        <HeartPulse size={11} />
                        {latestVitals.bloodPressureSys && latestVitals.bloodPressureDia
                          ? `BP ${latestVitals.bloodPressureSys}/${latestVitals.bloodPressureDia}`
                          : 'Vitals Logged'}
                      </span>
                    )}
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '3px 8px',
                        borderRadius: '999px',
                        background: '#F1F5F9',
                        color: '#475569',
                        fontWeight: 600,
                      }}
                    >
                      <FileText size={11} />
                      {p._count?.medicalDocuments || 0} Reports
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginTop: '18px' }}>
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', cursor: 'pointer' }}>
                Previous
              </button>
              <span style={{ alignSelf: 'center', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Page {page} of {totalPages}
              </span>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', cursor: 'pointer' }}>
                Next
              </button>
            </div>
          )}
        </>
      )}

      {showRegisterModal && (
        <DoctorPatientRegistrationModal
          onClose={() => setShowRegisterModal(false)}
          onRegistered={(patient) => {
            setShowRegisterModal(false);
            setJustRegistered(true);
            setSelectedProfile(patient);
          }}
        />
      )}
    </div>
  );
};
