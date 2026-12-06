import React, { useState } from 'react';
import { api } from '../services/api';
import { DoctorPatientProfile } from '../types';
import { X, UserPlus, HeartPulse, ClipboardList, CheckCircle2, Loader2, ChevronDown, ChevronUp } from 'lucide-react';

interface DoctorPatientRegistrationModalProps {
  onClose: () => void;
  onRegistered: (patient: DoctorPatientProfile) => void;
}

export const DoctorPatientRegistrationModal: React.FC<DoctorPatientRegistrationModalProps> = ({
  onClose,
  onRegistered,
}) => {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Collapsible sections (non-mandatory fields never block registration)
  const [openHistory, setOpenHistory] = useState(false);
  const [openVitals, setOpenVitals] = useState(false);

  // Section 1: Basic Info & Consent
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('male');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [occupation, setOccupation] = useState('');
  // Non-preselected explicit consents per DPDP / clinical privacy governance
  const [clinicalConsentGranted, setClinicalConsentGranted] = useState(false);
  const [aiConsentGranted, setAiConsentGranted] = useState(false);

  // Section 2: Optional Baseline History & Lifestyle
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [conditionsText, setConditionsText] = useState('');
  const [familyHistoryText, setFamilyHistoryText] = useState('');
  const [allergiesText, setAllergiesText] = useState('');
  const [medicationsText, setMedicationsText] = useState('');
  const [diet, setDiet] = useState('');
  const [sleep, setSleep] = useState('');
  const [physicalActivity, setPhysicalActivity] = useState('');
  const [stressFactors, setStressFactors] = useState('');
  const [substanceUse, setSubstanceUse] = useState('');

  // Section 3: Optional Clinical Measurements (Vitals)
  const [bpSys, setBpSys] = useState('');
  const [bpDia, setBpDia] = useState('');
  const [heartRate, setHeartRate] = useState('');
  const [temperatureC, setTemperatureC] = useState('');
  const [spo2, setSpo2] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [additionalFindings, setAdditionalFindings] = useState('');

  const computedBmi = (() => {
    const h = parseFloat(heightCm);
    const w = parseFloat(weightKg);
    if (!h || !w || h <= 0 || w <= 0) return null;
    const hm = h / 100;
    return (w / (hm * hm)).toFixed(1);
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim()) {
      setError('Patient full name is required.');
      return;
    }

    if (dateOfBirth && age) {
      const dob = new Date(dateOfBirth);
      const calcAge = Math.floor((Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
      if (Math.abs(parseInt(age, 10) - calcAge) > 2) {
        setError(`Entered age (${age}) does not match date of birth (~${calcAge} yrs).`);
        return;
      }
    }

    const medicalHistory = [
      ...conditionsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((condition) => ({ condition, status: 'current' })),
      ...familyHistoryText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((condition) => ({ condition, status: 'family_history' })),
    ];

    const allergies = allergiesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((allergen) => ({ allergen, severity: 'moderate' }));

    const medications = medicationsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((medicationName) => ({ medicationName }));

    setSubmitting(true);
    try {
      const res = await api.registerDoctorPatient({
        fullName: fullName.trim(),
        age: age ? parseInt(age, 10) : undefined,
        dateOfBirth: dateOfBirth || undefined,
        gender,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        city: city.trim() || undefined,
        address: address.trim() || undefined,
        occupation: occupation.trim() || undefined,
        consentGranted: clinicalConsentGranted,
        clinicalConsentGranted,
        aiConsentGranted,
        consentVersion: 'v2.0',
        chiefComplaint: chiefComplaint.trim() || undefined,
        medicalHistory,
        allergies,
        medications,
        lifestyle:
          diet || sleep || physicalActivity || stressFactors || substanceUse
            ? {
                diet: diet.trim() || undefined,
                sleep: sleep.trim() || undefined,
                physicalActivity: physicalActivity.trim() || undefined,
                stressFactors: stressFactors.trim() || undefined,
                substanceUse: substanceUse.trim() || undefined,
              }
            : undefined,
        vitals: {
          bloodPressureSys: bpSys ? parseInt(bpSys, 10) : undefined,
          bloodPressureDia: bpDia ? parseInt(bpDia, 10) : undefined,
          heartRate: heartRate ? parseInt(heartRate, 10) : undefined,
          temperatureC: temperatureC ? parseFloat(temperatureC) : undefined,
          spo2: spo2 ? parseInt(spo2, 10) : undefined,
          heightCm: heightCm ? parseFloat(heightCm) : undefined,
          weightKg: weightKg ? parseFloat(weightKg) : undefined,
          additionalFindings: additionalFindings.trim() || undefined,
        },
      });

      if (res.success && res.patient) {
        onRegistered(res.patient);
      } else {
        setError(res.message || 'Failed to register patient.');
      }
    } catch {
      setError('Error connecting to server while registering patient.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '16px',
      }}
    >
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '20px',
          width: '100%',
          maxWidth: '760px',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
          padding: '24px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: '#E0F2FE',
                color: '#0284C7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <UserPlus size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#0F172A' }}>
                Register New Patient
              </h2>
              <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
                Auto-generates PAT-YYYY-XXXX ID • Only Patient Full Name is mandatory
              </div>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close register new patient dialog"
            onClick={onClose}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748B' }}
          >
            <X size={20} />
          </button>
        </div>

        {error && (
          <div
            style={{
              backgroundColor: '#FEE2E2',
              border: '1px solid #FCA5A5',
              color: '#991B1B',
              padding: '10px 12px',
              borderRadius: '10px',
              fontSize: '0.8rem',
              marginBottom: '14px',
            }}
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Section 1: Basic Demographics & Consent */}
          <div style={{ border: '1px solid #E2E8F0', borderRadius: '14px', padding: '16px', backgroundColor: '#F8FAFC' }}>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#0F4C81', marginBottom: '12px' }}>
              1. Basic Information &amp; Consent
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px' }}>
              <div>
                <label className="input-label">Full Name *</label>
                <input
                  className="input-field"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                  required
                />
              </div>
              <div>
                <label className="input-label">Age (years)</label>
                <input
                  type="number"
                  className="input-field"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div>
                <label className="input-label">Date of Birth</label>
                <input
                  type="date"
                  className="input-field"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                />
              </div>
              <div>
                <label className="input-label">Gender</label>
                <select className="input-field" value={gender} onChange={(e) => setGender(e.target.value)}>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="input-label">Phone</label>
                <input
                  className="input-field"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 or 10-digit"
                />
              </div>
              <div>
                <label className="input-label">City</label>
                <input
                  className="input-field"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div>
                <label className="input-label">Email</label>
                <input
                  type="email"
                  className="input-field"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Optional"
                />
              </div>
              <div>
                <label className="input-label">Occupation</label>
                <input
                  className="input-field"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  placeholder="Optional"
                />
              </div>
            </div>

            <div style={{ marginTop: '10px' }}>
              <label className="input-label">Address</label>
              <input
                className="input-field"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Optional street / locality"
              />
            </div>

            <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px', background: '#F8FAFC', padding: '10px 12px', borderRadius: '10px', border: '1px solid #E2E8F0' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: '#334155', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={clinicalConsentGranted}
                  onChange={(e) => setClinicalConsentGranted(e.target.checked)}
                />
                <span>Patient consent obtained for clinical treatment &amp; encrypted medical record storage</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: '#334155', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={aiConsentGranted}
                  onChange={(e) => setAiConsentGranted(e.target.checked)}
                />
                <span>Permission obtained for de-identified clinical data processing via external AI Assistant</span>
              </label>
            </div>
          </div>

          {/* Section 2: Optional Baseline Medical History */}
          <div style={{ border: '1px solid #E2E8F0', borderRadius: '14px', overflow: 'hidden' }}>
            <button
              type="button"
              onClick={() => setOpenHistory(!openHistory)}
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 16px',
                background: '#FFFFFF',
                border: 'none',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.85rem',
                color: '#0F4C81',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <ClipboardList size={16} />
                2. Baseline Medical History, Allergies &amp; Medications (Optional)
              </span>
              {openHistory ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {openHistory && (
              <div style={{ padding: '0 16px 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label className="input-label">Primary Chief Complaint</label>
                  <input
                    className="input-field"
                    value={chiefComplaint}
                    onChange={(e) => setChiefComplaint(e.target.value)}
                    placeholder="e.g. Recurrent cervical lymphadenitis"
                  />
                </div>
                <div>
                  <label className="input-label">Known Conditions (comma-separated)</label>
                  <input
                    className="input-field"
                    value={conditionsText}
                    onChange={(e) => setConditionsText(e.target.value)}
                    placeholder="e.g. Hypertension, Type 2 Diabetes"
                  />
                </div>
                <div>
                  <label className="input-label">Known Allergies (comma-separated)</label>
                  <input
                    className="input-field"
                    value={allergiesText}
                    onChange={(e) => setAllergiesText(e.target.value)}
                    placeholder="e.g. Penicillin, Sulfa drugs"
                  />
                </div>
                <div>
                  <label className="input-label">Current Medications (comma-separated)</label>
                  <input
                    className="input-field"
                    value={medicationsText}
                    onChange={(e) => setMedicationsText(e.target.value)}
                    placeholder="e.g. Metformin 500mg"
                  />
                </div>
                <div>
                  <label className="input-label">Family History (comma-separated)</label>
                  <input
                    className="input-field"
                    value={familyHistoryText}
                    onChange={(e) => setFamilyHistoryText(e.target.value)}
                    placeholder="e.g. Diabetes, CAD in father"
                  />
                </div>
                <div>
                  <label className="input-label">Diet Notes</label>
                  <input
                    className="input-field"
                    value={diet}
                    onChange={(e) => setDiet(e.target.value)}
                    placeholder="e.g. Vegetarian, low-salt diet"
                  />
                </div>
                <div>
                  <label className="input-label">Sleep Pattern</label>
                  <input
                    className="input-field"
                    value={sleep}
                    onChange={(e) => setSleep(e.target.value)}
                    placeholder="e.g. 7 hours/night, restful"
                  />
                </div>
                <div>
                  <label className="input-label">Physical Activity</label>
                  <input
                    className="input-field"
                    value={physicalActivity}
                    onChange={(e) => setPhysicalActivity(e.target.value)}
                    placeholder="e.g. 30 min daily walk"
                  />
                </div>
                <div>
                  <label className="input-label">Stress Factors</label>
                  <input
                    className="input-field"
                    value={stressFactors}
                    onChange={(e) => setStressFactors(e.target.value)}
                    placeholder="e.g. Work pressure"
                  />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label className="input-label">Substance Use (optional)</label>
                  <input
                    className="input-field"
                    value={substanceUse}
                    onChange={(e) => setSubstanceUse(e.target.value)}
                    placeholder="e.g. Non-smoker, no alcohol"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Optional Clinical Measurements (Vitals) */}
          <div style={{ border: '1px solid #E2E8F0', borderRadius: '14px', overflow: 'hidden' }}>
            <button
              type="button"
              onClick={() => setOpenVitals(!openVitals)}
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 16px',
                background: '#FFFFFF',
                border: 'none',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.85rem',
                color: '#0F4C81',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <HeartPulse size={16} />
                3. Clinical Measurements &amp; Baseline Vitals (Optional)
              </span>
              {openVitals ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {openVitals && (
              <div style={{ padding: '0 16px 16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                <div>
                  <label className="input-label">BP Systolic (mmHg)</label>
                  <input type="number" className="input-field" value={bpSys} onChange={(e) => setBpSys(e.target.value)} placeholder="120" />
                </div>
                <div>
                  <label className="input-label">BP Diastolic (mmHg)</label>
                  <input type="number" className="input-field" value={bpDia} onChange={(e) => setBpDia(e.target.value)} placeholder="80" />
                </div>
                <div>
                  <label className="input-label">Heart Rate (bpm)</label>
                  <input type="number" className="input-field" value={heartRate} onChange={(e) => setHeartRate(e.target.value)} placeholder="72" />
                </div>
                <div>
                  <label className="input-label">Temp (°C)</label>
                  <input type="number" step="0.1" className="input-field" value={temperatureC} onChange={(e) => setTemperatureC(e.target.value)} placeholder="37.0" />
                </div>
                <div>
                  <label className="input-label">SpO2 (%)</label>
                  <input type="number" className="input-field" value={spo2} onChange={(e) => setSpo2(e.target.value)} placeholder="98" />
                </div>
                <div>
                  <label className="input-label">Height (cm)</label>
                  <input type="number" step="0.1" className="input-field" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} placeholder="170" />
                </div>
                <div>
                  <label className="input-label">Weight (kg)</label>
                  <input type="number" step="0.1" className="input-field" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} placeholder="68" />
                </div>
                <div>
                  <label className="input-label">Computed BMI</label>
                  <div style={{ padding: '8px 10px', background: '#F1F5F9', borderRadius: '8px', fontSize: '0.84rem', fontWeight: 700, color: '#0F4C81' }}>
                    {computedBmi ? `${computedBmi} kg/m²` : '—'}
                  </div>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label className="input-label">Additional Exam / Lab Notes</label>
                  <input
                    className="input-field"
                    value={additionalFindings}
                    onChange={(e) => setAdditionalFindings(e.target.value)}
                    placeholder="Optional physical exam or baseline lab summary"
                  />
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                padding: '9px 16px',
                borderRadius: '10px',
                border: '1px solid #CBD5E1',
                background: '#FFFFFF',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary"
              style={{
                padding: '9px 20px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              <span>{submitting ? 'Registering...' : 'Save Patient Record'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
