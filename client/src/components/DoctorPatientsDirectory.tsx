import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { DoctorPatientSummary, DoctorPatientProfile } from '../types';
import { DoctorPatientRegistrationModal } from './DoctorPatientRegistrationModal';
import { PatientClinicalProfile } from './PatientClinicalProfile';
import {
  Search,
  Users,
  AlertTriangle,
  FileText,
  HeartPulse,
  ChevronRight,
  Loader2,
  Calendar,
} from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';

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
  const { tr, trStatus } = useTranslation();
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

  const loadPatients = useCallback(async () => {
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
  }, [search, gender, archivedFilter, page]);

  const openPatientProfile = useCallback(async (patientId: string, newlyCreated = false) => {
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
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.getDoctorPatients({ search, gender, archived: archivedFilter, page, limit: 15 }).then((res) => {
      if (!cancelled && res.success) {
        setPatients(res.patients || []);
        setTotal(res.total || res.pagination?.total || 0);
        setTotalPages(res.pagination?.totalPages || 1);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [gender, archivedFilter, page]);

  useEffect(() => {
    if (!initialPatientId) return;
    let cancelled = false;
    api.getDoctorPatientProfile(initialPatientId).then((res) => {
      if (!cancelled && res.success && res.patient) {
        setJustRegistered(false);
        setSelectedProfile(res.patient);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialPatientId]);

  if (loadingProfile) {
    return (
      <div style={{ padding: '60px', textAlign: 'center', color: 'var(--primary)', fontWeight: 600 }}>
        <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 8px' }} />
        {tr('Loading patient clinical profile...', 'रोगी का क्लिनिकल प्रोफ़ाइल लोड हो रहा है...', 'रुग्णाचे क्लिनिकल प्रोफाइल लोड होत आहे...')}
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
            <span>{tr('Patients', 'रोगी', 'रुग्ण')} ({total})</span>
          </h2>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            {tr(
              'Manage your registered clinic patients, vitals, clinical history, and consultations',
              'अपने पंजीकृत क्लिनिक रोगियों, वाइटल्स, क्लिनिकल इतिहास और परामर्शों का प्रबंधन करें',
              'तुमच्या नोंदणीकृत क्लिनिक रुग्णांची माहिती, वाइटल्स, क्लिनिकल इतिहास आणि सल्लामसलती व्यवस्थापित करा'
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowRegisterModal(true)}
          className="btn-primary"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '9px 16px',
            fontSize: '0.84rem',
          }}
        >
          <Users size={15} />
          <span>{tr('+ Add Patient', '+ रोगी जोड़ें', '+ रुग्ण जोडा')}</span>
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
          padding: '12px',
          borderRadius: '12px',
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
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          <Search size={15} color="#5C6773" />
          <input
            type="text"
            placeholder={tr(
              'Search by patient name, patient ID (PAT-...), or phone...',
              'रोगी के नाम, आईडी (PAT-...) या फ़ोन से खोजें...',
              'रुग्णाचे नाव, आयडी (PAT-...) किंवा फोनवरून शोधा...'
            )}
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
          style={{ width: '140px', padding: '9px 10px' }}
        >
          <option value="all">{tr('All Genders', 'सभी लिंग', 'सर्व लिंग')}</option>
          <option value="male">{trStatus('male')}</option>
          <option value="female">{trStatus('female')}</option>
          <option value="other">{trStatus('other')}</option>
        </select>

        <div style={{ display: 'flex', background: 'var(--bg-subtle)', padding: '3px', borderRadius: '10px', border: '1px solid var(--border-light)' }}>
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
                borderRadius: '7px',
                border: 'none',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                background: archivedFilter === mode ? 'var(--primary)' : 'transparent',
                color: archivedFilter === mode ? '#FFFFFF' : 'var(--text-muted)',
              }}
            >
              {mode === 'active' ? trStatus('active') : trStatus('archived')}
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
          {tr('Search', 'खोजें', 'शोधा')}
        </button>
      </form>

      {/* Patient Cards */}
      {loading ? (
        <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <Loader2 size={24} className="animate-spin" style={{ margin: '0 auto 8px' }} />
          {tr('Loading patients...', 'रोगी लोड हो रहे हैं...', 'रुग्ण यादी लोड होत आहे...')}
        </div>
      ) : patients.length === 0 ? (
        <div
          className="theme-card"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderRadius: '16px',
            border: '1px dashed var(--border-medium)',
            padding: '48px 24px',
            textAlign: 'center',
          }}
        >
          <Users size={34} color="#94A3B8" style={{ margin: '0 auto 10px' }} />
          <div style={{ fontWeight: 700, color: 'var(--text-main)', marginBottom: '4px' }}>
            {tr('No matching patients found', 'कोई मेल खाने वाला रोगी नहीं मिला', 'जुळणारे रुग्ण आढळले नाहीत')}
          </div>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '14px' }}>
            {tr(
              'Register a patient to begin recording clinical history, vitals, and consultations.',
              'क्लिनिकल इतिहास, वाइटल्स और परामर्श दर्ज करना शुरू करने के लिए रोगी को पंजीकृत करें।',
              'क्लिनिकल इतिहास, वाइटल्स आणि सल्लामसलत नोंदवण्यासाठी रुग्णाची नोंदणी करा.'
            )}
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
            {tr('+ Add First Patient', '+ पहला रोगी जोड़ें', '+ पहिला रुग्ण जोडा')}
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
                    backgroundColor: 'var(--bg-surface)',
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
                        {p.age ? ` • ${p.age} ${tr('yrs', 'वर्ष', 'वर्षे')}` : ''}
                        {p.gender ? ` • ${trStatus(p.gender)}` : ''}
                        {p.city ? ` • ${p.city}` : ''}
                      </div>
                    </div>
                    <ChevronRight size={18} color="#94A3B8" />
                  </div>

                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span>
                      {tr('Last Consultation:', 'पिछला परामर्श:', 'मागील सल्लामसलत:')}{' '}
                      <strong>
                        {lastConsult?.visitDate
                          ? new Date(lastConsult.visitDate).toLocaleDateString()
                          : tr('None yet', 'अभी कोई नहीं', 'अद्याप नाही')}
                      </strong>
                    </span>
                    {nextFollowUp?.scheduledDate && (
                      <span style={{ color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Calendar size={12} /> {tr('Follow-up:', 'फ़ॉलो-अप:', 'पाठपुरावा:')} {new Date(nextFollowUp.scheduledDate).toLocaleDateString()}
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
                      {p.consentStatus === 'consented'
                        ? trStatus('active')
                        : tr('Consent Pending', 'सहमति लंबित', 'संमती प्रलंबित')}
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
                        {p.allergies.length} {tr('Allergy', 'एलर्जी', 'अ‍ॅलर्जी')}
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
                          ? `${tr('BP', 'बीपी', 'रक्तदाब')} ${latestVitals.bloodPressureSys}/${latestVitals.bloodPressureDia}`
                          : tr('Vitals Logged', 'वाइटल्स दर्ज', 'वाइटल्स नोंदवले')}
                      </span>
                    )}
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '3px 8px',
                        borderRadius: '999px',
                        background: 'var(--bg-subtle)',
                        color: 'var(--text-muted)',
                        fontWeight: 600,
                      }}
                    >
                      <FileText size={11} />
                      {p._count?.medicalDocuments || 0} {tr('Reports', 'रिपोर्ट', 'अहवाल')}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', marginTop: '18px' }}>
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', cursor: 'pointer' }}>
                {tr('Previous', 'पिछला', 'मागील')}
              </button>
              <span style={{ alignSelf: 'center', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                {tr(`Page ${page} of ${totalPages}`, `पृष्ठ ${page} / ${totalPages}`, `पान ${page} / ${totalPages}`)}
              </span>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', cursor: 'pointer' }}>
                {tr('Next', 'अगला', 'पुढील')}
              </button>
            </div>
          )}
        </>
      )}

      {showRegisterModal && (
        <DoctorPatientRegistrationModal
          onClose={() => setShowRegisterModal(false)}
          onRegistered={async (patient, startIntake) => {
            setShowRegisterModal(false);
            if (startIntake && onAskAiAboutPatient) {
              const consultRes = await api.startConsultation(patient.id, { status: 'in_progress' }).catch(() => null);
              if (consultRes?.success && consultRes.consultation?.id) {
                onAskAiAboutPatient(patient.id, consultRes.consultation.id);
                return;
              }
            }
            setJustRegistered(true);
            setSelectedProfile(patient);
          }}
        />
      )}
    </div>
  );
};
