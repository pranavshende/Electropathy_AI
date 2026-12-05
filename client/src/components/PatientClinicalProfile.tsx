import React, { useState } from 'react';
import { api } from '../services/api';
import { DoctorPatientProfile } from '../types';
import {
  ArrowLeft,
  AlertTriangle,
  HeartPulse,
  FileText,
  Pill,
  History,
  Upload,
  Eye,
  Plus,
  ShieldCheck,
  Edit2,
  Save,
} from 'lucide-react';

interface PatientClinicalProfileProps {
  patient: DoctorPatientProfile;
  onBack: () => void;
  onRefresh: () => Promise<void>;
}

export const PatientClinicalProfile: React.FC<PatientClinicalProfileProps> = ({
  patient,
  onBack,
  onRefresh,
}) => {
  const latestVitals = patient.clinicalObservations?.[0];

  // Inline edit demographics
  const [editingDemo, setEditingDemo] = useState(false);
  const [demoForm, setDemoForm] = useState({
    fullName: patient.fullName,
    age: patient.age ? String(patient.age) : '',
    phone: patient.phone || '',
    city: patient.city || '',
  });

  // Inline forms
  const [showVitalsForm, setShowVitalsForm] = useState(false);
  const [vitalsForm, setVitalsForm] = useState({
    bloodPressureSys: '',
    bloodPressureDia: '',
    heartRate: '',
    temperatureC: '',
    spo2: '',
    heightCm: '',
    weightKg: '',
    additionalFindings: '',
  });

  const [newAllergy, setNewAllergy] = useState({ allergen: '', severity: 'moderate', reaction: '' });
  const [showAllergyForm, setShowAllergyForm] = useState(false);

  const [newHistory, setNewHistory] = useState({ condition: '', status: 'current', description: '' });
  const [showHistoryForm, setShowHistoryForm] = useState(false);

  const [newMed, setNewMed] = useState({ medicationName: '', dosage: '', frequency: '' });
  const [showMedForm, setShowMedForm] = useState(false);

  // Encrypted document upload
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docType, setDocType] = useState('lab_report');
  const [docNotes, setDocNotes] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const handleSaveDemo = async () => {
    setActionError(null);
    const res = await api.updateDoctorPatient(patient.id, {
      fullName: demoForm.fullName,
      age: demoForm.age ? parseInt(demoForm.age, 10) : null,
      phone: demoForm.phone,
      city: demoForm.city,
    });
    if (res.success) {
      setEditingDemo(false);
      await onRefresh();
    } else {
      setActionError(res.message || 'Failed to update demographics.');
    }
  };

  const handleAddVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const res = await api.recordPatientVitals(patient.id, vitalsForm);
    if (res.success) {
      setShowVitalsForm(false);
      setVitalsForm({
        bloodPressureSys: '',
        bloodPressureDia: '',
        heartRate: '',
        temperatureC: '',
        spo2: '',
        heightCm: '',
        weightKg: '',
        additionalFindings: '',
      });
      await onRefresh();
    } else {
      setActionError(res.message || 'Failed to record vitals.');
    }
  };

  const handleAddAllergy = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.addPatientAllergy(patient.id, newAllergy);
    if (res.success) {
      setNewAllergy({ allergen: '', severity: 'moderate', reaction: '' });
      setShowAllergyForm(false);
      await onRefresh();
    }
  };

  const handleAddHistory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.addPatientMedicalHistory(patient.id, newHistory);
    if (res.success) {
      setNewHistory({ condition: '', status: 'current', description: '' });
      setShowHistoryForm(false);
      await onRefresh();
    }
  };

  const handleAddMed = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.addPatientMedication(patient.id, newMed);
    if (res.success) {
      setNewMed({ medicationName: '', dosage: '', frequency: '' });
      setShowMedForm(false);
      await onRefresh();
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setActionError(null);
    setUploadingDoc(true);
    try {
      const res = await api.uploadPatientDocument(patient.id, file, docType, docNotes);
      if (res.success) {
        setDocNotes('');
        await onRefresh();
      } else {
        setActionError(res.message || 'Document upload failed.');
      }
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleOpenDocument = async (docId: string) => {
    setActionError(null);
    try {
      const url = await api.fetchDoctorDocumentBlobUrl(docId);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      setActionError(err.message || 'Unable to stream encrypted document.');
    }
  };

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', width: '100%' }}>
      {/* Top Patient Header */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '16px',
          border: '1px solid #E2E8F0',
          padding: '18px 20px',
          marginBottom: '16px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <button
            type="button"
            onClick={onBack}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
              borderRadius: '10px',
              border: '1px solid #CBD5E1',
              background: '#F8FAFC',
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: '0.8rem',
            }}
          >
            <ArrowLeft size={15} />
            <span>Directory</span>
          </button>

          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#0F172A' }}>
                {patient.fullName}
              </h2>
              <span
                style={{
                  padding: '2px 10px',
                  borderRadius: '999px',
                  backgroundColor: '#E0F2FE',
                  color: '#0369A1',
                  fontSize: '0.72rem',
                  fontWeight: 800,
                }}
              >
                {patient.patientCode}
              </span>
              <span
                style={{
                  padding: '2px 10px',
                  borderRadius: '999px',
                  backgroundColor: patient.consentStatus === 'consented' ? '#DEF7EC' : '#FEF3C7',
                  color: patient.consentStatus === 'consented' ? '#03543F' : '#92400E',
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <ShieldCheck size={12} />
                {patient.consentStatus === 'consented' ? 'Consented' : patient.consentStatus}
              </span>
            </div>
            <div style={{ fontSize: '0.8rem', color: '#64748B', marginTop: '3px' }}>
              {[
                patient.age ? `${patient.age} yrs` : null,
                patient.gender,
                patient.phone,
                patient.city,
              ]
                .filter(Boolean)
                .join(' • ') || 'No optional demographics entered'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setEditingDemo(!editingDemo)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '7px 14px',
            borderRadius: '10px',
            border: '1px solid #CBD5E1',
            background: '#FFFFFF',
            cursor: 'pointer',
            fontSize: '0.8rem',
            fontWeight: 600,
          }}
        >
          <Edit2 size={14} />
          <span>Edit Demographics</span>
        </button>
      </div>

      {editingDemo && (
        <div
          style={{
            backgroundColor: '#F8FAFC',
            borderRadius: '14px',
            border: '1px solid #CBD5E1',
            padding: '14px',
            marginBottom: '16px',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: '10px',
          }}
        >
          <input
            className="input-field"
            value={demoForm.fullName}
            onChange={(e) => setDemoForm({ ...demoForm, fullName: e.target.value })}
            placeholder="Full Name"
          />
          <input
            type="number"
            className="input-field"
            value={demoForm.age}
            onChange={(e) => setDemoForm({ ...demoForm, age: e.target.value })}
            placeholder="Age"
          />
          <input
            className="input-field"
            value={demoForm.phone}
            onChange={(e) => setDemoForm({ ...demoForm, phone: e.target.value })}
            placeholder="Phone"
          />
          <input
            className="input-field"
            value={demoForm.city}
            onChange={(e) => setDemoForm({ ...demoForm, city: e.target.value })}
            placeholder="City"
          />
          <button
            type="button"
            onClick={handleSaveDemo}
            className="btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
          >
            <Save size={14} />
            <span>Save Changes</span>
          </button>
        </div>
      )}

      {actionError && (
        <div
          style={{
            backgroundColor: '#FEE2E2',
            border: '1px solid #FCA5A5',
            color: '#991B1B',
            padding: '10px 14px',
            borderRadius: '10px',
            marginBottom: '14px',
            fontSize: '0.8rem',
          }}
        >
          {actionError}
        </div>
      )}

      {/* SINGLE SCROLLABLE 2-COLUMN CLINICAL SUMMARY SHEET (UI-07) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '18px' }}>
        {/* LEFT COLUMN: Allergies, Permanent History, Medications, Legacy Cases */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Active Allergies Alert Banner */}
          <div
            style={{
              backgroundColor: patient.allergies.length > 0 ? '#FEF2F2' : '#FFFFFF',
              borderRadius: '14px',
              border: patient.allergies.length > 0 ? '1px solid #FECACA' : '1px solid #E2E8F0',
              padding: '16px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: '#991B1B', fontSize: '0.88rem' }}>
                <AlertTriangle size={16} />
                <span>Allergies &amp; Sensitivities ({patient.allergies.length})</span>
              </div>
              <button
                type="button"
                onClick={() => setShowAllergyForm(!showAllergyForm)}
                style={{ background: 'none', border: 'none', color: '#0F4C81', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Plus size={14} /> Add
              </button>
            </div>

            {showAllergyForm && (
              <form onSubmit={handleAddAllergy} style={{ display: 'flex', gap: '6px', marginBottom: '10px', flexWrap: 'wrap' }}>
                <input
                  className="input-field"
                  placeholder="Allergen (e.g. Penicillin)"
                  value={newAllergy.allergen}
                  onChange={(e) => setNewAllergy({ ...newAllergy, allergen: e.target.value })}
                  required
                  style={{ flex: 1, minWidth: '140px' }}
                />
                <select
                  className="input-field"
                  value={newAllergy.severity}
                  onChange={(e) => setNewAllergy({ ...newAllergy, severity: e.target.value })}
                  style={{ width: '120px' }}
                >
                  <option value="mild">Mild</option>
                  <option value="moderate">Moderate</option>
                  <option value="severe">Severe</option>
                </select>
                <button type="submit" className="btn-primary" style={{ padding: '6px 12px' }}>Save</button>
              </form>
            )}

            {patient.allergies.length === 0 ? (
              <div style={{ fontSize: '0.8rem', color: '#64748B' }}>No known allergies recorded.</div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {patient.allergies.map((a) => (
                  <span
                    key={a.id}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '999px',
                      backgroundColor: '#FEE2E2',
                      color: '#991B1B',
                      fontWeight: 700,
                      fontSize: '0.76rem',
                    }}
                  >
                    {a.allergen} {a.severity ? `(${a.severity})` : ''}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Permanent Medical History */}
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <div style={{ fontWeight: 800, color: '#0F172A', fontSize: '0.9rem' }}>
                Permanent Medical History ({patient.medicalHistory.length})
              </div>
              <button
                type="button"
                onClick={() => setShowHistoryForm(!showHistoryForm)}
                style={{ background: 'none', border: 'none', color: '#0F4C81', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Plus size={14} /> Add Condition
              </button>
            </div>

            {showHistoryForm && (
              <form onSubmit={handleAddHistory} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    className="input-field"
                    placeholder="Condition (e.g. Type 2 Diabetes)"
                    value={newHistory.condition}
                    onChange={(e) => setNewHistory({ ...newHistory, condition: e.target.value })}
                    required
                  />
                  <select
                    className="input-field"
                    value={newHistory.status}
                    onChange={(e) => setNewHistory({ ...newHistory, status: e.target.value })}
                    style={{ width: '140px' }}
                  >
                    <option value="current">Current</option>
                    <option value="historical">Historical</option>
                    <option value="family_history">Family History</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
                <button type="submit" className="btn-primary" style={{ alignSelf: 'flex-start', padding: '6px 14px' }}>
                  Save History
                </button>
              </form>
            )}

            {patient.medicalHistory.length === 0 ? (
              <div style={{ fontSize: '0.8rem', color: '#64748B' }}>No permanent medical history recorded yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {patient.medicalHistory.map((h) => (
                  <div
                    key={h.id}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '10px',
                      backgroundColor: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0F172A' }}>{h.condition}</div>
                      {h.description && <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{h.description}</div>}
                    </div>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0369A1', textTransform: 'uppercase' }}>
                      {h.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Current & Historical Medications */}
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: '#0F172A', fontSize: '0.9rem' }}>
                <Pill size={16} color="#0284C7" />
                <span>Medications ({patient.medications.length})</span>
              </div>
              <button
                type="button"
                onClick={() => setShowMedForm(!showMedForm)}
                style={{ background: 'none', border: 'none', color: '#0F4C81', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Plus size={14} /> Add Medication
              </button>
            </div>

            {showMedForm && (
              <form onSubmit={handleAddMed} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginBottom: '12px' }}>
                <input
                  className="input-field"
                  placeholder="Medication Name"
                  value={newMed.medicationName}
                  onChange={(e) => setNewMed({ ...newMed, medicationName: e.target.value })}
                  required
                />
                <input
                  className="input-field"
                  placeholder="Dosage (e.g. 500mg)"
                  value={newMed.dosage}
                  onChange={(e) => setNewMed({ ...newMed, dosage: e.target.value })}
                />
                <button type="submit" className="btn-primary" style={{ gridColumn: '1 / -1', justifySelf: 'start', padding: '6px 14px' }}>
                  Save Medication
                </button>
              </form>
            )}

            {patient.medications.length === 0 ? (
              <div style={{ fontSize: '0.8rem', color: '#64748B' }}>No medications recorded.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {patient.medications.map((m) => (
                  <div key={m.id} style={{ padding: '8px 12px', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#0F172A' }}>
                      {m.medicationName} {m.dosage ? `• ${m.dosage}` : ''}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                      Status: {m.medicationStatus} {m.frequency ? `• ${m.frequency}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Legacy Archived Cases */}
          {patient.legacyCases?.length > 0 && (
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px' }}>
              <div style={{ fontWeight: 800, color: '#0F172A', fontSize: '0.9rem', marginBottom: '8px' }}>
                Archived Clinical Cases ({patient.legacyCases.length})
              </div>
              {patient.legacyCases.map((c) => (
                <div key={c.id} style={{ padding: '8px 10px', borderRadius: '8px', background: '#F8FAFC', fontSize: '0.78rem', marginBottom: '6px' }}>
                  <div style={{ fontWeight: 700 }}>{c.chiefComplaints?.[0]?.complaint || 'Legacy Case Record'}</div>
                  <div style={{ color: '#64748B' }}>
                    Status: {c.status} • {new Date(c.createdAt).toLocaleDateString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Latest Vitals & Trends, Encrypted Documents, Longitudinal Timeline */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {/* Vitals & Clinical Observations */}
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: '#0F172A', fontSize: '0.9rem' }}>
                <HeartPulse size={16} color="#DC2626" />
                <span>Latest Vitals &amp; Measurements</span>
              </div>
              <button
                type="button"
                onClick={() => setShowVitalsForm(!showVitalsForm)}
                style={{ background: 'none', border: 'none', color: '#0F4C81', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Plus size={14} /> Record Vitals
              </button>
            </div>

            {showVitalsForm && (
              <form
                onSubmit={handleAddVitals}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '8px',
                  padding: '12px',
                  backgroundColor: '#F8FAFC',
                  borderRadius: '10px',
                  marginBottom: '12px',
                }}
              >
                <input type="number" className="input-field" placeholder="BP Sys" value={vitalsForm.bloodPressureSys} onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressureSys: e.target.value })} />
                <input type="number" className="input-field" placeholder="BP Dia" value={vitalsForm.bloodPressureDia} onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressureDia: e.target.value })} />
                <input type="number" className="input-field" placeholder="HR (bpm)" value={vitalsForm.heartRate} onChange={(e) => setVitalsForm({ ...vitalsForm, heartRate: e.target.value })} />
                <input type="number" step="0.1" className="input-field" placeholder="Temp °C" value={vitalsForm.temperatureC} onChange={(e) => setVitalsForm({ ...vitalsForm, temperatureC: e.target.value })} />
                <input type="number" className="input-field" placeholder="SpO2 %" value={vitalsForm.spo2} onChange={(e) => setVitalsForm({ ...vitalsForm, spo2: e.target.value })} />
                <input type="number" step="0.1" className="input-field" placeholder="Weight kg" value={vitalsForm.weightKg} onChange={(e) => setVitalsForm({ ...vitalsForm, weightKg: e.target.value })} />
                <input type="number" step="0.1" className="input-field" placeholder="Height cm" value={vitalsForm.heightCm} onChange={(e) => setVitalsForm({ ...vitalsForm, heightCm: e.target.value })} />
                <input
                  className="input-field"
                  placeholder="Exam / Lab findings"
                  value={vitalsForm.additionalFindings}
                  onChange={(e) => setVitalsForm({ ...vitalsForm, additionalFindings: e.target.value })}
                  style={{ gridColumn: 'span 2' }}
                />
                <button type="submit" className="btn-primary" style={{ gridColumn: '1 / -1', padding: '7px 14px' }}>
                  Save Vitals
                </button>
              </form>
            )}

            {!latestVitals ? (
              <div style={{ fontSize: '0.8rem', color: '#64748B' }}>No vitals recorded yet.</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                <div style={{ padding: '10px', borderRadius: '10px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: 700 }}>BLOOD PRESSURE</div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0F172A' }}>
                    {latestVitals.bloodPressureSys && latestVitals.bloodPressureDia
                      ? `${latestVitals.bloodPressureSys}/${latestVitals.bloodPressureDia}`
                      : '—'}
                  </div>
                </div>
                <div style={{ padding: '10px', borderRadius: '10px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: 700 }}>HEART RATE</div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0F172A' }}>
                    {latestVitals.heartRate ? `${latestVitals.heartRate} bpm` : '—'}
                  </div>
                </div>
                <div style={{ padding: '10px', borderRadius: '10px', background: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: 700 }}>TEMP / SpO2</div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#0F172A' }}>
                    {latestVitals.temperatureC ? `${latestVitals.temperatureC}°C` : '—'} / {latestVitals.spo2 ? `${latestVitals.spo2}%` : '—'}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Encrypted Medical Documents */}
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: '#0F172A', fontSize: '0.9rem' }}>
                <FileText size={16} color="#0F4C81" />
                <span>Encrypted Clinical Documents ({patient.medicalDocuments.length})</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '12px', alignItems: 'center' }}>
              <select className="input-field" value={docType} onChange={(e) => setDocType(e.target.value)} style={{ width: '150px' }}>
                <option value="lab_report">Lab Report</option>
                <option value="xray">X-Ray / Scan</option>
                <option value="prescription">Prior Prescription</option>
                <option value="discharge_summary">Discharge Summary</option>
                <option value="other">Other</option>
              </select>
              <input
                className="input-field"
                placeholder="Notes (optional)"
                value={docNotes}
                onChange={(e) => setDocNotes(e.target.value)}
                style={{ flex: 1, minWidth: '140px' }}
              />
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '10px',
                  backgroundColor: '#0F4C81',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  cursor: uploadingDoc ? 'wait' : 'pointer',
                }}
              >
                <Upload size={14} />
                <span>{uploadingDoc ? 'Encrypting...' : 'Upload PDF / Image'}</span>
                <input
                  type="file"
                  accept=".pdf,image/png,image/jpeg,image/webp"
                  onChange={handleFileUpload}
                  disabled={uploadingDoc}
                  style={{ display: 'none' }}
                />
              </label>
            </div>

            {patient.medicalDocuments.length === 0 ? (
              <div style={{ fontSize: '0.8rem', color: '#64748B' }}>No medical documents uploaded yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {patient.medicalDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 12px',
                      borderRadius: '10px',
                      backgroundColor: '#F8FAFC',
                      border: '1px solid #E2E8F0',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.8rem', color: '#0F172A' }}>{doc.originalName}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
                        {doc.documentType} • {Math.round(doc.fileSize / 1024)} KB • {new Date(doc.uploadedAt).toLocaleDateString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenDocument(doc.id)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '5px 10px',
                        borderRadius: '8px',
                        border: '1px solid #BAE6FD',
                        backgroundColor: '#E0F2FE',
                        color: '#0369A1',
                        fontWeight: 700,
                        fontSize: '0.74rem',
                        cursor: 'pointer',
                      }}
                    >
                      <Eye size={13} />
                      <span>View</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Longitudinal Health Timeline */}
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, color: '#0F172A', fontSize: '0.9rem', marginBottom: '10px' }}>
              <History size={16} color="#0284C7" />
              <span>Longitudinal Clinical Timeline ({patient.timelineEvents.length})</span>
            </div>
            {patient.timelineEvents.length === 0 ? (
              <div style={{ fontSize: '0.8rem', color: '#64748B' }}>No timeline events yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '280px', overflowY: 'auto' }}>
                {patient.timelineEvents.map((ev) => (
                  <div key={ev.id} style={{ padding: '8px 10px', borderLeft: '3px solid #0284C7', background: '#F8FAFC', borderRadius: '0 8px 8px 0' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 700, color: '#0F172A' }}>
                      <span>{ev.title}</span>
                      <span style={{ color: '#64748B', fontWeight: 500 }}>{new Date(ev.createdAt).toLocaleDateString()}</span>
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#475569', marginTop: '2px' }}>{ev.description}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
