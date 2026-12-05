import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { DoctorPatientSummary, DoctorPatientProfile } from '../types';
import { DoctorPatientRegistrationModal } from './DoctorPatientRegistrationModal';
import { PatientClinicalProfile } from './PatientClinicalProfile';
import { Search, UserPlus, Users, AlertTriangle, FileText, HeartPulse, ChevronRight, Loader2 } from 'lucide-react';

export const DoctorPatientsDirectory: React.FC = () => {
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [gender, setGender] = useState('all');
  const [total, setTotal] = useState(0);

  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [selectedProfile, setSelectedProfile] = useState<DoctorPatientProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);

  const loadPatients = async () => {
    setLoading(true);
    try {
      const res = await api.getDoctorPatients({ search, gender, limit: 20 });
      if (res.success) {
        setPatients(res.patients || []);
        setTotal(res.total || 0);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPatients();
  }, [gender]);

  const openPatientProfile = async (patientId: string) => {
    setLoadingProfile(true);
    try {
      const res = await api.getDoctorPatientProfile(patientId);
      if (res.success && res.patient) {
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
        Loading Patient Clinical Profile...
      </div>
    );
  }

  if (selectedProfile) {
    return (
      <PatientClinicalProfile
        patient={selectedProfile}
        onBack={() => {
          setSelectedProfile(null);
          loadPatients();
        }}
        onRefresh={() => openPatientProfile(selectedProfile.id)}
      />
    );
  }

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', width: '100%' }}>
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
          <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Users size={22} color="#0284C7" />
            <span>Patient Directory ({total})</span>
          </h2>
          <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
            Doctor-managed patient records protected by strict DoctorPatientAccess isolation
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowRegisterModal(true)}
          className="btn-primary"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '10px 18px' }}
        >
          <UserPlus size={16} />
          <span>+ Register New Patient</span>
        </button>
      </div>

      {/* Search & Filter Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadPatients();
        }}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: '18px',
          backgroundColor: '#FFFFFF',
          padding: '12px',
          borderRadius: '14px',
          border: '1px solid #E2E8F0',
        }}
      >
        <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
          <input
            className="input-field"
            placeholder="Search by Name, PAT-ID, Phone, City, or Symptom..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ paddingLeft: '36px' }}
          />
        </div>
        <select className="input-field" value={gender} onChange={(e) => setGender(e.target.value)} style={{ width: '140px' }}>
          <option value="all">All Genders</option>
          <option value="male">Male</option>
          <option value="female">Female</option>
          <option value="other">Other</option>
        </select>
        <button type="submit" className="btn-primary" style={{ padding: '8px 18px' }}>
          Search
        </button>
      </form>

      {/* Patient Cards */}
      {loading ? (
        <div style={{ padding: '40px', textAlign: 'center', color: '#64748B' }}>Loading authorized patients...</div>
      ) : patients.length === 0 ? (
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '16px',
            border: '1px dashed #CBD5E1',
            padding: '48px 24px',
            textAlign: 'center',
          }}
        >
          <Users size={34} color="#94A3B8" style={{ margin: '0 auto 10px' }} />
          <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: '4px' }}>No matching patients found</div>
          <div style={{ fontSize: '0.82rem', color: '#64748B', marginBottom: '14px' }}>
            Register a new patient to start recording vitals, documents, and consultations.
          </div>
          <button type="button" onClick={() => setShowRegisterModal(true)} className="btn-primary" style={{ padding: '8px 18px' }}>
            + Register First Patient
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '14px' }}>
          {patients.map((p) => {
            const latestVitals = p.clinicalObservations?.[0];
            return (
              <div
                key={p.id}
                onClick={() => openPatientProfile(p.id)}
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '14px',
                  border: '1px solid #E2E8F0',
                  padding: '16px',
                  cursor: 'pointer',
                  transition: 'box-shadow 0.15s ease',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: '1rem', color: '#0F172A' }}>{p.fullName}</div>
                    <div style={{ fontSize: '0.74rem', color: '#64748B', marginTop: '2px' }}>
                      <strong style={{ color: '#0369A1' }}>{p.patientCode}</strong>
                      {p.age ? ` • ${p.age} yrs` : ''}
                      {p.gender ? ` • ${p.gender}` : ''}
                      {p.city ? ` • ${p.city}` : ''}
                    </div>
                  </div>
                  <ChevronRight size={18} color="#94A3B8" />
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', fontSize: '0.72rem' }}>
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
                    {p._count?.medicalDocuments || 0} Docs
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showRegisterModal && (
        <DoctorPatientRegistrationModal
          onClose={() => setShowRegisterModal(false)}
          onRegistered={(patient) => {
            setShowRegisterModal(false);
            setSelectedProfile(patient);
          }}
        />
      )}
    </div>
  );
};
