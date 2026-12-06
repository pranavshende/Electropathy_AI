import React, { useState } from 'react';
import { api } from '../services/api';
import { DoctorPatientProfile } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { X, UserPlus, HeartPulse, ClipboardList, CheckCircle2, Loader2, ChevronDown, ChevronUp } from 'lucide-react';

interface DoctorPatientRegistrationModalProps {
  onClose: () => void;
  onRegistered: (patient: DoctorPatientProfile) => void;
}

export const DoctorPatientRegistrationModal: React.FC<DoctorPatientRegistrationModalProps> = ({
  onClose,
  onRegistered,
}) => {
  const { tr } = useTranslation();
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
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)' }}>
                {tr('Register New Patient', 'नया रोगी पंजीकृत करें', 'नवीन रुग्ण नोंदणी करा')}
              </h2>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {tr('Auto-generates PAT-YYYY-XXXX ID • Only Patient Full Name is mandatory', 'स्वतः PAT-YYYY-XXXX ID बनाता है • केवल रोगी का पूरा नाम अनिवार्य है', 'आपोआप PAT-YYYY-XXXX आयडी तयार होतो • फक्त रुग्णाचे पूर्ण नाव आवश्यक आहे')}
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
          <div style={{ border: '1px solid var(--border-light)', borderRadius: '14px', padding: '16px', backgroundColor: 'var(--bg-elevated)' }}>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--primary)', marginBottom: '12px' }}>
              {tr('1. Basic Information & Consent', '1. बुनियादी जानकारी और सहमति', '१. प्राथमिक माहिती आणि संमती')}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px' }}>
              <div>
                <label className="input-label">{tr('Full Name *', 'पूरा नाम *', 'पूर्ण नाव *')}</label>
                <input
                  className="input-field"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={tr('e.g. Rahul Sharma', 'उदा. राहुल शर्मा', 'उदा. राहुल शर्मा')}
                  required
                />
              </div>
              <div>
                <label className="input-label">{tr('Age (years)', 'आयु (वर्ष)', 'वय (वर्षे)')}</label>
                <input
                  type="number"
                  className="input-field"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder={tr('Optional', 'वैकल्पिक', 'ऐच्छिक')}
                />
              </div>
              <div>
                <label className="input-label">{tr('Date of Birth', 'जन्म तिथि', 'जन्मतारीख')}</label>
                <input
                  type="date"
                  className="input-field"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                />
              </div>
              <div>
                <label className="input-label">{tr('Gender', 'लिंग', 'लिंग')}</label>
                <select className="input-field" value={gender} onChange={(e) => setGender(e.target.value)}>
                  <option value="male">{tr('Male', 'पुरुष', 'पुरुष')}</option>
                  <option value="female">{tr('Female', 'महिला', 'स्त्री')}</option>
                  <option value="other">{tr('Other', 'अन्य', 'इतर')}</option>
                </select>
              </div>
              <div>
                <label className="input-label">{tr('Phone', 'फ़ोन नंबर', 'फोन क्रमांक')}</label>
                <input
                  className="input-field"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={tr('+91 or 10-digit', '+91 या 10 अंक', '+91 किंवा १०-अंकी')}
                />
              </div>
              <div>
                <label className="input-label">{tr('City', 'शहर', 'शहर')}</label>
                <input
                  className="input-field"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder={tr('Optional', 'वैकल्पिक', 'ऐच्छिक')}
                />
              </div>
              <div>
                <label className="input-label">{tr('Email', 'ईमेल', 'ईमेल')}</label>
                <input
                  type="email"
                  className="input-field"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={tr('Optional', 'वैकल्पिक', 'ऐच्छिक')}
                />
              </div>
              <div>
                <label className="input-label">{tr('Occupation', 'व्यवसाय', 'व्यवसाय')}</label>
                <input
                  className="input-field"
                  value={occupation}
                  onChange={(e) => setOccupation(e.target.value)}
                  placeholder={tr('Optional', 'वैकल्पिक', 'ऐच्छिक')}
                />
              </div>
            </div>

            <div style={{ marginTop: '10px' }}>
              <label className="input-label">{tr('Address', 'पता', 'पत्ता')}</label>
              <input
                className="input-field"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder={tr('Optional street / locality', 'वैकल्पिक गली / मोहल्ला', 'ऐच्छिक पत्ता / परिसर')}
              />
            </div>

            <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px', background: 'var(--bg-surface)', padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-light)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-main)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={clinicalConsentGranted}
                  onChange={(e) => setClinicalConsentGranted(e.target.checked)}
                />
                <span>{tr('Patient consent obtained for clinical treatment & encrypted medical record storage', 'क्लिनिकल उपचार और सुरक्षित चिकित्सा रिकॉर्ड संग्रहण के लिए रोगी की सहमति प्राप्त हुई', 'क्लिनिकल उपचार आणि सुरक्षित वैद्यकीय नोंदणीसाठी रुग्णाची संमती घेतली आहे')}</span>
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-main)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={aiConsentGranted}
                  onChange={(e) => setAiConsentGranted(e.target.checked)}
                />
                <span>{tr('Permission obtained for de-identified clinical data processing via external AI Assistant', 'एआई सहायक के माध्यम से अनाम क्लिनिकल डेटा विश्लेषण की अनुमति प्राप्त हुई', 'एआय सहाय्यकाद्वारे निनावी क्लिनिकल माहिती विश्लेषणासाठी परवानगी घेतली आहे')}</span>
              </label>
            </div>
          </div>

          {/* Section 2: Optional Baseline Medical History */}
          <div style={{ border: '1px solid var(--border-light)', borderRadius: '14px', overflow: 'hidden' }}>
            <button
              type="button"
              onClick={() => setOpenHistory(!openHistory)}
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 16px',
                background: 'var(--bg-surface)',
                border: 'none',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.85rem',
                color: 'var(--primary)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <ClipboardList size={16} />
                {tr('2. Baseline Medical History, Allergies & Medications (Optional)', '2. प्रारंभिक चिकित्सा इतिहास, एलर्जी और दवाएं (वैकल्पिक)', '२. प्राथमिक वैद्यकीय इतिहास, अ‍ॅलर्जी आणि औषधे (ऐच्छिक)')}
              </span>
              {openHistory ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {openHistory && (
              <div style={{ padding: '0 16px 16px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label className="input-label">{tr('Primary Chief Complaint', 'प्रमुख मुख्य शिकायत', 'मुख्य तक्रार')}</label>
                  <input
                    className="input-field"
                    value={chiefComplaint}
                    onChange={(e) => setChiefComplaint(e.target.value)}
                    placeholder={tr('e.g. Recurrent cervical lymphadenitis', 'उदा. बार-बार गले की ग्रंथियों में सूजन', 'उदा. वारंवार होणारी गाठ किंवा ताप')}
                  />
                </div>
                <div>
                  <label className="input-label">{tr('Known Conditions (comma-separated)', 'ज्ञात बीमारियां (कॉमा से अलग)', 'माहित असलेले आजार (स्वल्पविरामाने वेगळे करा)')}</label>
                  <input
                    className="input-field"
                    value={conditionsText}
                    onChange={(e) => setConditionsText(e.target.value)}
                    placeholder={tr('e.g. Hypertension, Type 2 Diabetes', 'उदा. उच्च रक्तचाप, मधुमेह', 'उदा. उच्च रक्तदाब, मधुमेह')}
                  />
                </div>
                <div>
                  <label className="input-label">{tr('Known Allergies (comma-separated)', 'ज्ञात एलर्जी (कॉमा से अलग)', 'अ‍ॅलर्जी (स्वल्पविरामाने वेगळे करा)')}</label>
                  <input
                    className="input-field"
                    value={allergiesText}
                    onChange={(e) => setAllergiesText(e.target.value)}
                    placeholder={tr('e.g. Penicillin, Sulfa drugs', 'उदा. पेनिसिलिन, सल्फा दवाएं', 'उदा. पेनिसिलिन, सल्फा औषधे')}
                  />
                </div>
                <div>
                  <label className="input-label">{tr('Current Medications (comma-separated)', 'वर्तमान दवाएं (कॉमा से अलग)', 'सध्याची औषधे (स्वल्पविरामाने वेगळे करा)')}</label>
                  <input
                    className="input-field"
                    value={medicationsText}
                    onChange={(e) => setMedicationsText(e.target.value)}
                    placeholder="e.g. Metformin 500mg"
                  />
                </div>
                <div>
                  <label className="input-label">{tr('Family History (comma-separated)', 'पारिवारिक इतिहास', 'कौटुंबिक वैद्यकीय इतिहास')}</label>
                  <input
                    className="input-field"
                    value={familyHistoryText}
                    onChange={(e) => setFamilyHistoryText(e.target.value)}
                    placeholder={tr('e.g. Diabetes, CAD in father', 'उदा. पिता को मधुमेह या हृदय रोग', 'उदा. वडिलांना मधुमेह किंवा हृदयविकार')}
                  />
                </div>
                <div>
                  <label className="input-label">{tr('Diet Notes', 'आहार विवरण', 'आहार सवयी')}</label>
                  <input
                    className="input-field"
                    value={diet}
                    onChange={(e) => setDiet(e.target.value)}
                    placeholder={tr('e.g. Vegetarian, low-salt diet', 'उदा. शाकाहारी, कम नमक आहार', 'उदा. शाकाहारी, कमी मिठाचा आहार')}
                  />
                </div>
                <div>
                  <label className="input-label">{tr('Sleep Pattern', 'नींद की स्थिति', 'झोपेचे प्रमाण')}</label>
                  <input
                    className="input-field"
                    value={sleep}
                    onChange={(e) => setSleep(e.target.value)}
                    placeholder={tr('e.g. 7 hours/night, restful', 'उदा. 7 घंटे/रात, अच्छी नींद', 'उदा. ७ तास/रात्र, शांत झोप')}
                  />
                </div>
                <div>
                  <label className="input-label">{tr('Physical Activity', 'शारीरिक गतिविधि', 'शारीरिक हालचाल')}</label>
                  <input
                    className="input-field"
                    value={physicalActivity}
                    onChange={(e) => setPhysicalActivity(e.target.value)}
                    placeholder={tr('e.g. 30 min daily walk', 'उदा. रोज़ 30 मिनट टहलना', 'उदा. दररोज ३० मिनिटे चालणे')}
                  />
                </div>
                <div>
                  <label className="input-label">{tr('Stress Factors', 'तनाव के कारण', 'तणावाचे घटक')}</label>
                  <input
                    className="input-field"
                    value={stressFactors}
                    onChange={(e) => setStressFactors(e.target.value)}
                    placeholder={tr('e.g. Work pressure', 'उदा. कार्य दबाव', 'उदा. कामाचा ताण')}
                  />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label className="input-label">{tr('Substance Use (optional)', 'नशे की आदत (वैकल्पिक)', 'व्यसन माहिती (ऐच्छिक)')}</label>
                  <input
                    className="input-field"
                    value={substanceUse}
                    onChange={(e) => setSubstanceUse(e.target.value)}
                    placeholder={tr('e.g. Non-smoker, no alcohol', 'उदा. धूम्रपान व मद्यपान रहित', 'उदा. धूम्रपान किंवा मद्यपान नाही')}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Optional Clinical Measurements (Vitals) */}
          <div style={{ border: '1px solid var(--border-light)', borderRadius: '14px', overflow: 'hidden' }}>
            <button
              type="button"
              onClick={() => setOpenVitals(!openVitals)}
              style={{
                width: '100%',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '12px 16px',
                background: 'var(--bg-surface)',
                border: 'none',
                cursor: 'pointer',
                fontWeight: 700,
                fontSize: '0.85rem',
                color: 'var(--primary)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                <HeartPulse size={16} />
                {tr('3. Clinical Measurements & Baseline Vitals (Optional)', '3. क्लिनिकल माप और प्रारंभिक वाइटल्स (वैकल्पिक)', '३. क्लिनिकल मोजमाप आणि प्राथमिक वाइटल्स (ऐच्छिक)')}
              </span>
              {openVitals ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {openVitals && (
              <div style={{ padding: '0 16px 16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px' }}>
                <div>
                  <label className="input-label">{tr('BP Systolic (mmHg)', 'सिस्टोलिक BP (mmHg)', 'सिस्टोलिक BP (mmHg)')}</label>
                  <input type="number" className="input-field" value={bpSys} onChange={(e) => setBpSys(e.target.value)} placeholder="120" />
                </div>
                <div>
                  <label className="input-label">{tr('BP Diastolic (mmHg)', 'डायस्टोलिक BP (mmHg)', 'डायस्टोलिक BP (mmHg)')}</label>
                  <input type="number" className="input-field" value={bpDia} onChange={(e) => setBpDia(e.target.value)} placeholder="80" />
                </div>
                <div>
                  <label className="input-label">{tr('Heart Rate (bpm)', 'हृदय गति (bpm)', 'हृदयाचे ठोके (bpm)')}</label>
                  <input type="number" className="input-field" value={heartRate} onChange={(e) => setHeartRate(e.target.value)} placeholder="72" />
                </div>
                <div>
                  <label className="input-label">{tr('Temp (°C)', 'तापमान (°C)', 'तापमान (°C)')}</label>
                  <input type="number" step="0.1" className="input-field" value={temperatureC} onChange={(e) => setTemperatureC(e.target.value)} placeholder="37.0" />
                </div>
                <div>
                  <label className="input-label">SpO2 (%)</label>
                  <input type="number" className="input-field" value={spo2} onChange={(e) => setSpo2(e.target.value)} placeholder="98" />
                </div>
                <div>
                  <label className="input-label">{tr('Height (cm)', 'ऊंचाई (cm)', 'उंची (cm)')}</label>
                  <input type="number" step="0.1" className="input-field" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} placeholder="170" />
                </div>
                <div>
                  <label className="input-label">{tr('Weight (kg)', 'वज़न (kg)', 'वजन (kg)')}</label>
                  <input type="number" step="0.1" className="input-field" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} placeholder="68" />
                </div>
                <div>
                  <label className="input-label">{tr('Computed BMI', 'गणित BMI', 'गणना केलेला BMI')}</label>
                  <div style={{ padding: '8px 10px', background: 'var(--bg-elevated)', borderRadius: '8px', fontSize: '0.84rem', fontWeight: 700, color: 'var(--primary)' }}>
                    {computedBmi ? `${computedBmi} kg/m²` : '—'}
                  </div>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <label className="input-label">{tr('Additional Exam / Lab Notes', 'अतिरिक्त जांच / लैब नोट्स', 'अतिरिक्त तपासणी / लॅब नोंदी')}</label>
                  <input
                    className="input-field"
                    value={additionalFindings}
                    onChange={(e) => setAdditionalFindings(e.target.value)}
                    placeholder={tr('Optional physical exam or baseline lab summary', 'वैकल्पिक शारीरिक जांच या प्रारंभिक लैब सारांश', 'ऐच्छिक शारीरिक तपासणी किंवा लॅब सारांश')}
                  />
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary"
              style={{
                padding: '9px 16px',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              {tr('Cancel', 'रद्द करें', 'रद्द करा')}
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
              <span>{submitting ? tr('Registering...', 'पंजीकरण हो रहा है...', 'नोंदणी होत आहे...') : tr('Save Patient Record', 'रोगी रिकॉर्ड सहेजें', 'रुग्ण नोंद जतन करा')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
