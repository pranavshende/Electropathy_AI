import React, { useState } from 'react';
import { api } from '../services/api';
import { DoctorPatientProfile } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { BiLabel, BilingualFormBar } from './BiLabel';
import { BiInput } from './BiInput';
import { COMMON_ALLERGY_CHIPS, COMMON_COMPLAINT_CHIPS, COMMON_CONDITION_CHIPS } from '../utils/transliteration';
import { X, UserPlus, HeartPulse, ClipboardList, CheckCircle2, Loader2, ChevronDown, ChevronUp } from 'lucide-react';

interface DoctorPatientRegistrationModalProps {
  onClose: () => void;
  onRegistered: (patient: DoctorPatientProfile, startIntake?: boolean) => void;
}

export const DoctorPatientRegistrationModal: React.FC<DoctorPatientRegistrationModalProps> = ({
  onClose,
  onRegistered,
}) => {
  const { tr } = useTranslation();
  const [submitting, setSubmitting] = useState(false);
  const [startIntakeAfterSave, setStartIntakeAfterSave] = useState(true);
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
  const [patientPreferredLang, setPatientPreferredLang] = useState<'en' | 'hi' | 'mr'>('mr');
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
        try {
          localStorage.setItem(`electropathy_patient_lang_${res.patient.id}`, patientPreferredLang);
        } catch {
          // Ignore storage error
        }
        onRegistered(res.patient, startIntakeAfterSave);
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
          <BilingualFormBar />

          {/* Section 1: Basic Demographics & Consent */}
          <div style={{ border: '1px solid var(--border-light)', borderRadius: '14px', padding: '16px', backgroundColor: 'var(--bg-elevated)' }}>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--primary)', marginBottom: '12px' }}>
              {tr('1. Basic Information & Consent', '1. बुनियादी जानकारी और सहमति', '१. प्राथमिक माहिती आणि संमती')}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px' }}>
              <div>
                <BiInput
                  en="Full Name"
                  hi="पूरा नाम"
                  mr="पूर्ण नाव"
                  required
                  value={fullName}
                  onChange={setFullName}
                  placeholderEn="e.g. Rahul Sharma"
                  placeholderHi="उदा. राहुल शर्मा"
                  placeholderMr="उदा. राहुल शर्मा"
                />
              </div>
              <div>
                <BiLabel en="Age (years)" hi="आयु (वर्ष)" mr="वय (वर्षे)" />
                <input
                  type="number"
                  className="input-field"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder={tr('Optional', 'वैकल्पिक', 'ऐच्छिक')}
                />
              </div>
              <div>
                <BiLabel en="Date of Birth" hi="जन्म तिथि" mr="जन्मतारीख" />
                <input
                  type="date"
                  className="input-field"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                />
              </div>
              <div>
                <BiLabel en="Gender" hi="लिंग" mr="लिंग" />
                <select className="input-field" value={gender} onChange={(e) => setGender(e.target.value)}>
                  <option value="male">Male / पुरुष</option>
                  <option value="female">Female / महिला / स्त्री</option>
                  <option value="other">Other / अन्य / इतर</option>
                </select>
              </div>
              <div>
                <BiLabel en="Phone" hi="फ़ोन नंबर" mr="फोन क्रमांक" />
                <input
                  className="input-field"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={tr('+91 or 10-digit', '+91 या 10 अंक', '+91 किंवा १०-अंकी')}
                />
              </div>
              <div>
                <BiInput
                  en="City"
                  hi="शहर"
                  mr="शहर"
                  value={city}
                  onChange={setCity}
                  placeholderEn="e.g. Pune"
                  placeholderHi="उदा. पुणे"
                  placeholderMr="उदा. पुणे"
                />
              </div>
              <div>
                <BiLabel en="Email" hi="ईमेल" mr="ईमेल" />
                <input
                  type="email"
                  className="input-field"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={tr('Optional', 'वैकल्पिक', 'ऐच्छिक')}
                />
              </div>
              <div>
                <BiInput
                  en="Occupation"
                  hi="व्यवसाय"
                  mr="व्यवसाय"
                  value={occupation}
                  onChange={setOccupation}
                  placeholderEn="Optional"
                  placeholderHi="वैकल्पिक"
                  placeholderMr="ऐच्छिक"
                />
              </div>
              <div>
                <BiLabel en="Patient Reply Language" hi="रोगी उत्तर भाषा" mr="रुग्णाची पसंतीची भाषा" />
                <select
                  className="input-field"
                  value={patientPreferredLang}
                  onChange={(e) => setPatientPreferredLang(e.target.value as 'en' | 'hi' | 'mr')}
                >
                  <option value="mr">Marathi (मराठी) + EN</option>
                  <option value="hi">Hindi (हिन्दी) + EN</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>

            <div style={{ marginTop: '10px' }}>
              <BiInput
                en="Address"
                hi="पता"
                mr="पत्ता"
                value={address}
                onChange={setAddress}
                placeholderEn="Optional street / locality"
                placeholderHi="वैकल्पिक गली / मोहल्ला"
                placeholderMr="ऐच्छिक पत्ता / परिसर"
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
                  <BiInput
                    en="Primary Chief Complaint"
                    hi="प्रमुख मुख्य शिकायत"
                    mr="मुख्य तक्रार"
                    value={chiefComplaint}
                    onChange={setChiefComplaint}
                    placeholderEn="e.g. Recurrent cervical lymphadenitis"
                    placeholderHi="उदा. बार-बार गले की ग्रंथियों में सूजन"
                    placeholderMr="उदा. वारंवार होणारी गाठ किंवा ताप"
                    quickChips={COMMON_COMPLAINT_CHIPS}
                  />
                </div>
                <div>
                  <BiInput
                    en="Known Conditions (comma-separated)"
                    hi="ज्ञात बीमारियां (कॉमा से अलग)"
                    mr="माहित असलेले आजार (स्वल्पविराम)"
                    value={conditionsText}
                    onChange={setConditionsText}
                    placeholderEn="e.g. Hypertension, Type 2 Diabetes"
                    placeholderHi="उदा. उच्च रक्तचाप, मधुमेह"
                    placeholderMr="उदा. उच्च रक्तदाब, मधुमेह"
                    quickChips={COMMON_CONDITION_CHIPS}
                  />
                </div>
                <div>
                  <BiInput
                    en="Known Allergies (comma-separated)"
                    hi="ज्ञात एलर्जी (कॉमा से अलग)"
                    mr="अ‍ॅलर्जी (स्वल्पविराम)"
                    value={allergiesText}
                    onChange={setAllergiesText}
                    placeholderEn="e.g. Penicillin, Sulfa drugs"
                    placeholderHi="उदा. पेनिसिलिन, सल्फा दवाएं"
                    placeholderMr="उदा. पेनिसिलिन, सल्फा औषधे"
                    quickChips={COMMON_ALLERGY_CHIPS}
                  />
                </div>
                <div>
                  <BiLabel en="Current Medications (comma-separated)" hi="वर्तमान दवाएं (कॉमा से अलग)" mr="सध्याची औषधे (स्वल्पविराम)" />
                  <input
                    className="input-field"
                    value={medicationsText}
                    onChange={(e) => setMedicationsText(e.target.value)}
                    placeholder="e.g. Metformin 500mg"
                  />
                </div>
                <div>
                  <BiInput
                    en="Family History (comma-separated)"
                    hi="पारिवारिक इतिहास"
                    mr="कौटुंबिक वैद्यकीय इतिहास"
                    value={familyHistoryText}
                    onChange={setFamilyHistoryText}
                    placeholderEn="e.g. Diabetes, CAD in father"
                    placeholderHi="उदा. पिता को मधुमेह या हृदय रोग"
                    placeholderMr="उदा. वडिलांना मधुमेह किंवा हृदयविकार"
                  />
                </div>
                <div>
                  <BiInput
                    en="Diet Notes"
                    hi="आहार विवरण"
                    mr="आहार सवयी"
                    value={diet}
                    onChange={setDiet}
                    placeholderEn="e.g. Vegetarian, low-salt diet"
                    placeholderHi="उदा. शाकाहारी, कम नमक आहार"
                    placeholderMr="उदा. शाकाहारी, कमी मिठाचा आहार"
                  />
                </div>
                <div>
                  <BiInput
                    en="Sleep Pattern"
                    hi="नींद की स्थिति"
                    mr="झोपेचे प्रमाण"
                    value={sleep}
                    onChange={setSleep}
                    placeholderEn="e.g. 7 hours/night, restful"
                    placeholderHi="उदा. 7 घंटे/रात, अच्छी नींद"
                    placeholderMr="उदा. ७ तास/रात्र, शांत झोप"
                  />
                </div>
                <div>
                  <BiInput
                    en="Physical Activity"
                    hi="शारीरिक गतिविधि"
                    mr="शारीरिक हालचाल"
                    value={physicalActivity}
                    onChange={setPhysicalActivity}
                    placeholderEn="e.g. 30 min daily walk"
                    placeholderHi="उदा. रोज़ 30 मिनट टहलना"
                    placeholderMr="उदा. दररोज ३० मिनिटे चालणे"
                  />
                </div>
                <div>
                  <BiInput
                    en="Stress Factors"
                    hi="तनाव के कारण"
                    mr="तणावाचे घटक"
                    value={stressFactors}
                    onChange={setStressFactors}
                    placeholderEn="e.g. Work pressure"
                    placeholderHi="उदा. कार्य दबाव"
                    placeholderMr="उदा. कामाचा ताण"
                  />
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <BiInput
                    en="Substance Use (optional)"
                    hi="नशे की आदत (वैकल्पिक)"
                    mr="व्यसन माहिती (ऐच्छिक)"
                    value={substanceUse}
                    onChange={setSubstanceUse}
                    placeholderEn="e.g. Non-smoker, no alcohol"
                    placeholderHi="उदा. धूम्रपान व मद्यपान रहित"
                    placeholderMr="उदा. धूम्रपान किंवा मद्यपान नाही"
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
                  <BiLabel en="BP Systolic (mmHg)" hi="सिस्टोलिक BP (mmHg)" mr="सिस्टोलिक BP (mmHg)" />
                  <input type="number" className="input-field" value={bpSys} onChange={(e) => setBpSys(e.target.value)} placeholder="120" />
                </div>
                <div>
                  <BiLabel en="BP Diastolic (mmHg)" hi="डायस्टोलिक BP (mmHg)" mr="डायस्टोलिक BP (mmHg)" />
                  <input type="number" className="input-field" value={bpDia} onChange={(e) => setBpDia(e.target.value)} placeholder="80" />
                </div>
                <div>
                  <BiLabel en="Heart Rate (bpm)" hi="हृदय गति (bpm)" mr="हृदयाचे ठोके (bpm)" />
                  <input type="number" className="input-field" value={heartRate} onChange={(e) => setHeartRate(e.target.value)} placeholder="72" />
                </div>
                <div>
                  <BiLabel en="Temp (°C)" hi="तापमान (°C)" mr="तापमान (°C)" />
                  <input type="number" step="0.1" className="input-field" value={temperatureC} onChange={(e) => setTemperatureC(e.target.value)} placeholder="37.0" />
                </div>
                <div>
                  <BiLabel en="SpO2 (%)" hi="ऑक्सीजन SpO2 (%)" mr="ऑक्सिजन SpO2 (%)" />
                  <input type="number" className="input-field" value={spo2} onChange={(e) => setSpo2(e.target.value)} placeholder="98" />
                </div>
                <div>
                  <BiLabel en="Height (cm)" hi="ऊंचाई (cm)" mr="उंची (cm)" />
                  <input type="number" step="0.1" className="input-field" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} placeholder="170" />
                </div>
                <div>
                  <BiLabel en="Weight (kg)" hi="वज़न (kg)" mr="वजन (kg)" />
                  <input type="number" step="0.1" className="input-field" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} placeholder="68" />
                </div>
                <div>
                  <BiLabel en="Computed BMI" hi="गणित BMI" mr="गणना केलेला BMI" />
                  <div style={{ padding: '8px 10px', background: 'var(--bg-elevated)', borderRadius: '8px', fontSize: '0.84rem', fontWeight: 700, color: 'var(--primary)' }}>
                    {computedBmi ? `${computedBmi} kg/m²` : '—'}
                  </div>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <BiInput
                    en="Additional Exam / Lab Notes"
                    hi="अतिरिक्त जांच / लैब नोट्स"
                    mr="अतिरिक्त तपासणी / लॅब नोंदी"
                    value={additionalFindings}
                    onChange={setAdditionalFindings}
                    placeholderEn="Optional physical exam or baseline lab summary"
                    placeholderHi="वैकल्पिक शारीरिक जांच या प्रारंभिक लैब सारांश"
                    placeholderMr="ऐच्छिक शारीरिक तपासणी किंवा लॅब सारांश"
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
              onClick={() => setStartIntakeAfterSave(false)}
              className="btn-secondary"
              style={{
                padding: '9px 16px',
                cursor: 'pointer',
                fontWeight: 600,
              }}
            >
              {tr('Save Only', 'केवल सहेजें', 'फक्त जतन करा')}
            </button>
            <button
              type="submit"
              disabled={submitting}
              onClick={() => setStartIntakeAfterSave(true)}
              className="btn-primary"
              style={{
                padding: '9px 20px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
              }}
            >
              {submitting ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
              <span>
                {submitting
                  ? tr('Registering...', 'पंजीकरण हो रहा है...', 'नोंदणी होत आहे...')
                  : tr('Save & Start AI Intake', 'सहेजें व AI इनटेक शुरू करें', 'जतन करा व AI इनटेक सुरू करा')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
