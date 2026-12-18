import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { DoctorPatientProfile } from '../types';
import { ConsultationDetailView } from './ConsultationDetailView';
import { useTranslation } from '../i18n/LanguageContext';
import { BiLabel, BilingualFormBar } from './BiLabel';
import { BiInput } from './BiInput';
import { COMMON_ALLERGY_CHIPS, COMMON_CONDITION_CHIPS } from '../utils/transliteration';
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
  Edit2,
  Save,
  Stethoscope,
  MessageSquareHeart,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Archive,
  RotateCcw,
  Download,
  FlaskConical,
  Sparkles,
  Loader2,
  Camera,
} from 'lucide-react';
import { captureClinicalDocument } from '../native/camera';
import { isNative } from '../native/platform';
import { impactLight, notifySuccess } from '../native/haptics';

export type ProfileTab =
  | 'overview'
  | 'history'
  | 'consultations'
  | 'treatments'
  | 'vitals'
  | 'documents'
  | 'ai_conversations'
  | 'followups';

interface PatientClinicalProfileProps {
  patient: DoctorPatientProfile;
  initialTab?: ProfileTab;
  justRegistered?: boolean;
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onAskAiAboutPatient?: (patientId: string, consultationId?: string | null) => void;
}

// 8-Tab Longitudinal Patient Profile (merges Patient History & Diagnoses/Investigations cleanly)
const PROFILE_TABS: Array<{ id: ProfileTab; en: string; hi: string; mr: string }> = [
  { id: 'overview', en: 'Overview', hi: 'सारांश', mr: 'सारांश' },
  { id: 'history', en: 'Medical History', hi: 'चिकित्सा इतिहास', mr: 'वैद्यकीय इतिहास' },
  { id: 'consultations', en: 'Consultations', hi: 'परामर्श', mr: 'सल्लामसलत' },
  { id: 'treatments', en: 'Treatments & Medications', hi: 'उपचार एवं दवाएं', mr: 'उपचार व औषधे' },
  { id: 'vitals', en: 'Vitals & Investigations', hi: 'वाइटल्स एवं जांच', mr: 'वाइटल्स व तपासण्या' },
  { id: 'documents', en: 'Reports & Documents', hi: 'रिपोर्ट एवं दस्तावेज़', mr: 'अहवाल व कागदपत्रे' },
  { id: 'ai_conversations', en: 'AI Conversations', hi: 'एआई संवाद', mr: 'एआय संभाषणे' },
  { id: 'followups', en: 'Follow-ups', hi: 'फॉलो-अप', mr: 'फॉलो-अप' },
];

export const PatientClinicalProfile: React.FC<PatientClinicalProfileProps> = ({
  patient,
  initialTab = 'overview',
  justRegistered = false,
  onBack,
  onRefresh,
  onAskAiAboutPatient,
}) => {
  const { tr, trStatus } = useTranslation();
  const [activeTab, setActiveTab] = useState<ProfileTab>(
    PROFILE_TABS.some((t) => t.id === initialTab) ? initialTab : 'overview'
  );
  const [consultations, setConsultations] = useState<any[]>(() => (patient as any).consultations || []);
  const [aiConversations, setAiConversations] = useState<any[]>([]);
  const [followUps, setFollowUps] = useState<any[]>([]);
  const [activeConsultation, setActiveConsultation] = useState<any | null>(null);

  // Demographics inline edit (audited amendment if needed, or quick update)
  const [editingDemo, setEditingDemo] = useState(false);
  const [demoForm, setDemoForm] = useState({
    fullName: patient.fullName,
    age: patient.age ? String(patient.age) : '',
    phone: patient.phone || '',
    city: patient.city || '',
  });

  // Archive / Restore Modal
  const [showArchiveModal, setShowArchiveModal] = useState(false);
  const [archiveReason, setArchiveReason] = useState('');
  const [archiving, setArchiving] = useState(false);

  // Audited Amendment Modal
  const [amendModal, setAmendModal] = useState<{
    entityType: string;
    entityId: string;
    label: string;
    fields: Record<string, string>;
  } | null>(null);
  const [amendReason, setAmendReason] = useState('');
  const [amending, setAmending] = useState(false);

  // Clinical sub-forms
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

  const currentLifestyle = patient.lifestyles?.[0];
  const [showLifestyleForm, setShowLifestyleForm] = useState(false);
  const [lifestyleForm, setLifestyleForm] = useState({
    diet: currentLifestyle?.diet || '',
    sleep: currentLifestyle?.sleep || '',
    physicalActivity: currentLifestyle?.physicalActivity || '',
    stressFactors: currentLifestyle?.stressFactors || '',
    substanceUse: currentLifestyle?.substanceUse || '',
  });

  // Follow-up quick scheduler
  const [showFollowUpModal, setShowFollowUpModal] = useState(false);
  const [followUpForm, setFollowUpForm] = useState({
    scheduledDate: new Date().toISOString().slice(0, 10),
    scheduledTime: '10:30',
    purpose: '',
  });

  // Document upload & AI analysis
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [analyzingDocId, setAnalyzingDocId] = useState<string | null>(null);
  const [docType, setDocType] = useState('lab_report');
  const [docNotes, setDocNotes] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const loadExtendedData = async () => {
    const [cRes, aiRes, fRes] = await Promise.all([
      api.listPatientConsultations(patient.id),
      api.listAiConversations({ patientId: patient.id, mode: 'patient_consultation' }),
      api.listFollowUps('all'),
    ]);
    if (cRes.success) setConsultations(cRes.consultations || []);
    if (aiRes.success) setAiConversations((aiRes.conversations || []).filter((c: any) => c.patientId === patient.id));
    if (fRes.success) {
      setFollowUps((fRes.followUps || []).filter((f: any) => f.patientId === patient.id));
    }
  };

  useEffect(() => {
    loadExtendedData();
  }, [patient.id]);

  const isArchived = Boolean(patient.isArchived);
  const latestVitals = patient.clinicalObservations?.[0];
  const prevVitals = patient.clinicalObservations?.[1];
  const allConfirmedDiagnoses = consultations.flatMap((c) => c.confirmedDiagnoses || []);
  const allTreatmentPlans = consultations.flatMap((c) => c.treatmentPlans || []);
  const patientInvestigations = (patient as any).investigations || consultations.flatMap((c) => c.investigations || []);

  const handleStartConsultation = async () => {
    setActionError(null);
    const res = await api.startConsultation(patient.id, { chiefComplaint: patient.symptoms?.[0]?.symptom || '' });
    if (res.success && res.consultation) {
      setActiveConsultation(res.consultation);
    } else {
      setActionError(res.message || 'Unable to start consultation.');
    }
  };

  const openConsultation = async (id: string) => {
    const res = await api.getConsultation(id);
    if (res.success && res.consultation) setActiveConsultation(res.consultation);
  };

  const handleSaveDemo = async () => {
    setActionError(null);
    const res = await api.amendPatientRecord(patient.id, {
      entityType: 'demographics',
      entityId: patient.id,
      reason: 'Clinician updated demographic contact record',
      newData: {
        fullName: demoForm.fullName,
        age: demoForm.age ? parseInt(demoForm.age, 10) : null,
        phone: demoForm.phone,
        city: demoForm.city,
      },
    });
    if (res.success) {
      setEditingDemo(false);
      setActionSuccess('Patient demographics amended with audit history.');
      await onRefresh();
    } else {
      setActionError(res.message || 'Failed to update patient details.');
    }
  };

  const handleArchiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!archiveReason.trim()) return;
    setArchiving(true);
    setActionError(null);
    try {
      const res = await api.archiveDoctorPatient(patient.id, archiveReason.trim());
      if (res.success) {
        setShowArchiveModal(false);
        setArchiveReason('');
        setActionSuccess('Patient archived from active directory. Historical records remain intact.');
        await onRefresh();
      } else {
        setActionError(res.message || 'Failed to archive patient.');
      }
    } finally {
      setArchiving(false);
    }
  };

  const handleRestorePatient = async () => {
    setActionError(null);
    const res = await api.restoreDoctorPatient(patient.id);
    if (res.success) {
      setActionSuccess(res.alreadyRestored ? 'Patient record is already active.' : 'Patient record restored to active clinic directory.');
      await onRefresh();
    } else {
      setActionError(res.message || 'Failed to restore patient.');
    }
  };

  const handleAmendSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amendModal || amendReason.trim().length < 3) {
      setActionError('Please enter a clinical reason (at least 3 characters) for the amendment.');
      return;
    }
    setAmending(true);
    setActionError(null);
    try {
      const res = await api.amendPatientRecord(patient.id, {
        entityType: amendModal.entityType,
        entityId: amendModal.entityId,
        newData: amendModal.fields,
        reason: amendReason.trim(),
      });
      if (res.success) {
        setAmendModal(null);
        setAmendReason('');
        setActionSuccess('Clinical record amended; original entry preserved in audit history.');
        await onRefresh();
        await loadExtendedData();
      } else {
        setActionError(res.message || 'Amendment failed.');
      }
    } finally {
      setAmending(false);
    }
  };

  const handleDownloadPatientPdf = async () => {
    setDownloadingPdf(true);
    setActionError(null);
    try {
      await api.downloadPatientReportPdf(patient.id, patient.patientCode);
      setActionSuccess('Authorized patient clinical summary PDF downloaded.');
    } catch (err: any) {
      setActionError(err.message || 'Failed to download patient PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleAddVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const res = await api.recordPatientVitals(patient.id, vitalsForm);
    if (res.success) {
      setShowVitalsForm(false);
      setVitalsForm({ bloodPressureSys: '', bloodPressureDia: '', heartRate: '', temperatureC: '', spo2: '', heightCm: '', weightKg: '', additionalFindings: '' });
      setActionSuccess('Vitals recorded and BMI calculated.');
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
    } else {
      setActionError(res.message || 'Failed to add allergy.');
    }
  };

  const handleAddHistory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.addPatientMedicalHistory(patient.id, newHistory);
    if (res.success) {
      setNewHistory({ condition: '', status: 'current', description: '' });
      setShowHistoryForm(false);
      await onRefresh();
    } else {
      setActionError(res.message || 'Failed to add medical history.');
    }
  };

  const handleSaveLifestyle = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.updatePatientLifestyle(patient.id, lifestyleForm);
    if (res.success) {
      setShowLifestyleForm(false);
      setActionSuccess('Lifestyle information saved.');
      await onRefresh();
    } else {
      setActionError(res.message || 'Failed to save lifestyle info.');
    }
  };

  const handleAddMed = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.addPatientMedication(patient.id, newMed);
    if (res.success) {
      setNewMed({ medicationName: '', dosage: '', frequency: '' });
      setShowMedForm(false);
      await onRefresh();
    } else {
      setActionError(res.message || 'Failed to add medication.');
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
        void notifySuccess();
        setDocNotes('');
        setActionSuccess('Medical report uploaded and encrypted securely.');
        await onRefresh();
      } else {
        setActionError(res.message || 'Document upload failed.');
      }
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const handleScanDocument = async () => {
    setActionError(null);
    try {
      const file = await captureClinicalDocument();
      if (!file) return;
      setUploadingDoc(true);
      const res = await api.uploadPatientDocument(patient.id, file, docType, docNotes);
      if (res.success) {
        void notifySuccess();
        setDocNotes('');
        setActionSuccess('Scanned report compressed, encrypted, and uploaded securely.');
        await onRefresh();
      } else {
        setActionError(res.message || 'Document upload failed.');
      }
    } catch {
      setActionError('Unable to capture or upload clinical document.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleOpenDocument = async (docId: string) => {
    setActionError(null);
    try {
      const url = await api.fetchDoctorDocumentBlobUrl(docId);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      setActionError(err.message || 'Unable to open document.');
    }
  };

  const handleAnalyzeDocument = async (docId: string) => {
    setAnalyzingDocId(docId);
    setActionError(null);
    try {
      const res = await api.analyzePatientDocument(docId);
      if (res.success) {
        setActionSuccess('Medical report analysis completed. Review findings below and confirm any items you wish to record.');
        await onRefresh();
      } else {
        setActionError(res.message || 'Unable to analyze report.');
      }
    } finally {
      setAnalyzingDocId(null);
    }
  };

  const handleScheduleFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpForm.scheduledDate || !followUpForm.purpose.trim()) return;
    const res = await api.scheduleAppointment({
      patientId: patient.id,
      scheduledDate: followUpForm.scheduledDate,
      scheduledTime: followUpForm.scheduledTime,
      appointmentType: 'follow_up',
      purpose: followUpForm.purpose,
    });
    if (res.success) {
      setShowFollowUpModal(false);
      setFollowUpForm({ scheduledDate: new Date().toISOString().slice(0, 10), scheduledTime: '10:30', purpose: '' });
      setActionSuccess('Follow-up appointment scheduled.');
      await loadExtendedData();
    } else {
      setActionError(res.message || 'Unable to schedule follow-up.');
    }
  };

  if (activeConsultation) {
    return (
      <ConsultationDetailView
        consultation={activeConsultation}
        onBack={() => {
          setActiveConsultation(null);
          loadExtendedData();
          onRefresh();
        }}
        onRefresh={() => openConsultation(activeConsultation.id)}
      />
    );
  }

  return (
    <div style={{ maxWidth: '1240px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Breadcrumb */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
        <button
          type="button"
          onClick={onBack}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', border: 'none', background: 'none', color: '#0D9488', fontWeight: 700, cursor: 'pointer', padding: 0 }}
        >
          <ArrowLeft size={14} /> {tr('Patients', 'रोगी', 'रुग्ण')}
        </button>
        <span>/</span>
        <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>{patient.fullName}</span>
      </div>

      {/* Archived Record Notice */}
      {isArchived && (
        <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#FEF3C7', border: '1px solid #F59E0B', color: '#92400E', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div style={{ fontSize: '0.84rem' }}>
            <strong>{tr('Archived Patient Record', 'संग्रहीत रोगी रिकॉर्ड', 'संग्रहित रुग्ण नोंद')}</strong> — {tr('New clinical updates are paused until restored.', 'पुनर्स्थापित होने तक नए क्लिनिकल अपडेट रोके गए हैं।', 'पुनर्संचयित करेपर्यंत नवीन क्लिनिकल बदल थांबवले आहेत.')}
            {patient.archiveReason && <span> {tr('Reason:', 'कारण:', 'कारण:')} {patient.archiveReason}</span>}
          </div>
          <button
            type="button"
            onClick={handleRestorePatient}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
          >
            <RotateCcw size={14} /> {tr('Restore Patient', 'रोगी पुनर्स्थापित करें', 'रुग्ण पुनर्संचयित करा')}
          </button>
        </div>
      )}

      {/* Post-Registration Banner */}
      {justRegistered && !isArchived && (
        <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#DEF7EC', border: '1px solid #84E1BC', color: '#03543F', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.86rem' }}>
            <CheckCircle2 size={18} />
            <span>{tr(`Patient registered (${patient.patientCode}). Ready to begin first clinical visit.`, `रोगी पंजीकृत (${patient.patientCode})। पहली क्लिनिकल विजिट शुरू करने के लिए तैयार।`, `रुग्ण नोंदणी झाली (${patient.patientCode}). पहिली क्लिनिकल भेट सुरू करण्यासाठी तयार.`)}</span>
          </div>
          <button
            type="button"
            onClick={handleStartConsultation}
            style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer', fontSize: '0.82rem' }}
          >
            {tr('+ Start Consultation Now', '+ अभी परामर्श शुरू करें', '+ आत्ता सल्लामसलत सुरू करा')}
          </button>
        </div>
      )}

      {/* Patient Header Card */}
      <div className="theme-card" style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '18px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div>
          {editingDemo ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', width: '100%' }}>
              <BilingualFormBar compact />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'flex-end' }}>
                <div style={{ minWidth: '210px', flex: '1 1 210px' }}>
                  <BiInput en="Full Name" hi="पूरा नाम" mr="पूर्ण नाव" compact value={demoForm.fullName} onChange={(val) => setDemoForm({ ...demoForm, fullName: val })} />
                </div>
                <div style={{ width: '110px' }}>
                  <BiLabel en="Age" hi="आयु" mr="वय" compact />
                  <input className="input-field" type="number" value={demoForm.age} onChange={(e) => setDemoForm({ ...demoForm, age: e.target.value })} />
                </div>
                <div style={{ width: '160px' }}>
                  <BiLabel en="Phone" hi="फ़ोन" mr="फोन" compact />
                  <input className="input-field" value={demoForm.phone} onChange={(e) => setDemoForm({ ...demoForm, phone: e.target.value })} />
                </div>
                <div style={{ minWidth: '150px', flex: '1 1 150px' }}>
                  <BiInput en="City" hi="शहर" mr="शहर" compact value={demoForm.city} onChange={(val) => setDemoForm({ ...demoForm, city: val })} />
                </div>
                <button type="button" onClick={handleSaveDemo} style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px', height: '36px' }}>
                  <Save size={14} /> {tr('Save Amendment', 'संशोधन सहेजें', 'सुधारणा जतन करा')}
                </button>
                <button type="button" onClick={() => setEditingDemo(false)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', cursor: 'pointer', height: '36px' }}>
                  {tr('Cancel', 'रद्द करें', 'रद्द करा')}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2 className="font-editorial" style={{ margin: 0, fontSize: '1.55rem', fontWeight: 600 }}>{patient.fullName}</h2>
                <span className="classic-badge font-mono-clinical" style={{ color: 'var(--primary)', fontWeight: 700 }}>
                  {patient.patientCode}
                </span>
                {!isArchived && (
                  <button type="button" onClick={() => setEditingDemo(true)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: 'var(--text-muted)' }} title={tr('Amend basic info', 'बुनियादी जानकारी संशोधित करें', 'प्राथमिक माहिती सुधारा')}>
                    <Edit2 size={14} />
                  </button>
                )}
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                {patient.age ? `${patient.age} ${tr('yrs', 'वर्ष', 'वर्षे')}` : tr('Age unspecified', 'आयु अनिर्दिष्ट', 'वय अनिर्दिष्ट')} • {patient.gender || tr('Unspecified', 'अनिर्दिष्ट', 'अनिर्दिष्ट')} • {patient.phone || tr('No phone', 'फ़ोन नहीं', 'फोन नाही')} • {patient.city || tr('Location N/A', 'स्थान उपलब्ध नहीं', 'ठिकाण उपलब्ध नाही')}
              </div>
            </>
          )}
        </div>

        {/* Header Actions */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {!isArchived && (
            <button
              type="button"
              onClick={handleStartConsultation}
              className="btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '0.82rem' }}
            >
              <Stethoscope size={15} /> {tr('Start Consultation', 'परामर्श शुरू करें', 'सल्लामसलत सुरू करा')}
            </button>
          )}
          {onAskAiAboutPatient && !isArchived && (
            <button
              type="button"
              onClick={() => onAskAiAboutPatient(patient.id, consultations[0]?.id || null)}
              className="btn-accent"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontSize: '0.82rem' }}
            >
              <MessageSquareHeart size={15} /> {tr('Ask AI About Patient', 'रोगी के बारे में एआई से पूछें', 'रुग्णाबद्दल एआयला विचारा')}
            </button>
          )}
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={handleDownloadPatientPdf}
            className="btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 12px', fontSize: '0.8rem' }}
          >
            <Download size={14} /> {downloadingPdf ? tr('Generating...', 'तैयार हो रहा है...', 'तयार होत आहे...') : tr('Download Summary PDF', 'सारांश PDF डाउनलोड करें', 'सारांश PDF डाउनलोड करा')}
          </button>
          {!isArchived && (
            <button
              type="button"
              onClick={() => setShowArchiveModal(true)}
              className="btn-danger-outline"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '8px 12px', fontSize: '0.8rem' }}
            >
              <Archive size={14} /> {tr('Archive', 'संग्रहीत करें', 'संग्रहित करा')}
            </button>
          )}
        </div>
      </div>

      {/* Allergy Critical Alert Banner */}
      {patient.allergies && patient.allergies.length > 0 && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', background: 'var(--danger-light)', border: '1px solid var(--danger-border)', color: 'var(--danger)', fontSize: '0.82rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertTriangle size={16} />
          <span>{tr('Known Allergies:', 'ज्ञात एलर्जी:', 'माहित असलेल्या अ‍ॅलर्जी:')} {patient.allergies.map((a) => `${a.allergen} (${a.severity || 'moderate'})`).join(' • ')}</span>
        </div>
      )}

      {actionError && <div style={{ padding: '10px 14px', borderRadius: '10px', background: 'var(--danger-light)', border: '1px solid var(--danger-border)', color: 'var(--danger)', fontSize: '0.82rem' }}>{actionError}</div>}
      {actionSuccess && <div style={{ padding: '10px 14px', borderRadius: '10px', background: 'var(--success-light)', color: 'var(--success)', fontSize: '0.82rem' }}>{actionSuccess}</div>}

      {/* 8-Tab Classic Underline Navigation Bar */}
      <div className="classic-tabs hide-scrollbar" style={{ overflowX: 'auto', flexWrap: 'nowrap', WebkitOverflowScrolling: 'touch' }}>
        {PROFILE_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              void impactLight();
              setActiveTab(tab.id);
            }}
            className={`classic-tab ${activeTab === tab.id ? 'active' : ''}`}
            style={{ whiteSpace: 'nowrap', flexShrink: 0 }}
          >
            {tr(tab.en, tab.hi, tab.mr)}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {!isArchived && (
            <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <button type="button" onClick={handleStartConsultation} className="btn-primary" style={{ padding: '8px 14px', fontSize: '0.78rem', cursor: 'pointer' }}>
                {tr('Start Consultation', 'परामर्श शुरू करें', 'सल्लामसलत सुरू करा')}
              </button>
              {onAskAiAboutPatient && (
                <button type="button" onClick={() => onAskAiAboutPatient(patient.id, consultations[0]?.id || null)} className="btn-accent" style={{ padding: '8px 14px', fontSize: '0.78rem', cursor: 'pointer' }}>
                  {tr('Ask AI About Patient', 'रोगी के बारे में एआई से पूछें', 'रुग्णाबद्दल एआयला विचारा')}
                </button>
              )}
              <button type="button" onClick={() => { setActiveTab('vitals'); setShowVitalsForm(true); }} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', color: 'var(--text-main)', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                {tr('Record Vitals', 'वाइटल्स दर्ज करें', 'वाइटल्स नोंदवा')}
              </button>
              <button type="button" onClick={() => { setActiveTab('history'); setShowHistoryForm(true); }} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', color: 'var(--text-main)', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                {tr('Update Medical History', 'चिकित्सा इतिहास अपडेट करें', 'वैद्यकीय इतिहास अद्यतनित करा')}
              </button>
              <button type="button" onClick={() => setActiveTab('documents')} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', color: 'var(--text-main)', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                {tr('Upload Report', 'रिपोर्ट अपलोड करें', 'अहवाल अपलोड करा')}
              </button>
              <button type="button" onClick={() => setShowFollowUpModal(true)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', color: 'var(--text-main)', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                {tr('Schedule Follow-up', 'फॉलो-अप निर्धारित करें', 'फॉलो-अप निश्चित करा')}
              </button>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
            <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <h4 style={{ margin: '0 0 8px', fontWeight: 800 }}>{tr('Clinical Snapshot', 'क्लिनिकल सारांश', 'क्लिनिकल सारांश')}</h4>
              <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div><strong>{tr('Allergies:', 'एलर्जी:', 'अ‍ॅलर्जी:')}</strong> {patient.allergies.length ? patient.allergies.map((a) => a.allergen).join(', ') : tr('None reported', 'कोई नहीं दर्ज', 'नोंदवलेली नाही')}</div>
                <div><strong>{tr('Active Conditions:', 'सक्रिय स्थितियां:', 'सक्रिय आजार:')}</strong> {patient.medicalHistory.length ? patient.medicalHistory.map((h) => h.condition).join(', ') : tr('None recorded', 'कोई दर्ज नहीं', 'नोंदवलेले नाही')}</div>
                <div><strong>{tr('Current Meds:', 'वर्तमान दवाएं:', 'सध्याची औषधे:')}</strong> {patient.medications.length ? patient.medications.map((m) => `${m.medicationName} ${m.dosage || ''}`).join(', ') : tr('None recorded', 'कोई दर्ज नहीं', 'नोंदवलेली नाहीत')}</div>
                <div>
                  <strong>{tr('Latest Vitals:', 'नवीनतम वाइटल्स:', 'नवीनतम वाइटल्स:')}</strong>{' '}
                  {latestVitals
                    ? `BP ${latestVitals.bloodPressureSys || '-'}/${latestVitals.bloodPressureDia || '-'}, HR ${latestVitals.heartRate || '-'}, Temp ${latestVitals.temperatureC || '-'}°C, SpO2 ${latestVitals.spo2 || '-'}%, BMI ${latestVitals.bmi || '-'}`
                    : tr('Not recorded yet', 'अभी दर्ज नहीं', 'अद्याप नोंदवलेले नाहीत')}
                </div>
              </div>
            </div>

            <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <h4 style={{ margin: '0 0 8px', fontWeight: 800 }}>{tr(`Recent Consultations (${consultations.length})`, `हाल के परामर्श (${consultations.length})`, `अलीकडील सल्लामसलत (${consultations.length})`)}</h4>
              {consultations.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{tr('No visits yet.', 'अभी तक कोई विजिट नहीं।', 'अद्याप कोणतीही भेट नाही.')}</div>
              ) : (
                consultations.slice(0, 4).map((c) => (
                  <div key={c.id} onClick={() => openConsultation(c.id)} style={{ padding: '7px 0', borderBottom: '1px solid var(--border-light)', cursor: 'pointer', fontSize: '0.8rem' }}>
                    <strong>{new Date(c.visitDate).toLocaleDateString()}</strong> — {c.chiefComplaint || tr('Visit', 'विजिट', 'भेट')} ({trStatus(c.status)})
                  </div>
                ))
              )}
            </div>

            <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <h4 style={{ margin: '0 0 8px', fontWeight: 800 }}>{tr(`Upcoming Follow-ups (${followUps.length})`, `आगामी फॉलो-अप (${followUps.length})`, `आगामी फॉलो-अप (${followUps.length})`)}</h4>
              {followUps.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{tr('No follow-ups scheduled.', 'कोई फॉलो-अप निर्धारित नहीं।', 'कोणतेही फॉलो-अप नियोजित नाही.')}</div>
              ) : (
                followUps.slice(0, 4).map((f) => (
                  <div key={f.id} style={{ padding: '7px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.8rem' }}>
                    <strong>{new Date(f.scheduledDate).toLocaleDateString()} {f.scheduledTime || ''}</strong> — {f.purpose} ({trStatus(f.status)})
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: MEDICAL HISTORY & MERGED LONGITUDINAL TIMELINE */}
      {activeTab === 'history' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
            <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h4 style={{ margin: 0, fontWeight: 800 }}>{tr(`Conditions & Family History (${patient.medicalHistory.length})`, `बीमारियां व पारिवारिक इतिहास (${patient.medicalHistory.length})`, `आजार व कौटुंबिक इतिहास (${patient.medicalHistory.length})`)}</h4>
                {!isArchived && (
                  <button type="button" onClick={() => setShowHistoryForm(!showHistoryForm)} style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer', color: 'var(--text-main)', background: 'var(--bg-elevated)' }}>
                    <Plus size={13} /> {tr('Add Condition', 'स्थिति जोड़ें', 'स्थिती जोडा')}
                  </button>
                )}
              </div>
              {showHistoryForm && (
                <form onSubmit={handleAddHistory} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', padding: '10px', background: 'var(--bg-page)', borderRadius: '10px' }}>
                  <BilingualFormBar compact />
                  <BiInput
                    en="Condition"
                    hi="स्थिति / रोग"
                    mr="आजार / स्थिती"
                    required
                    compact
                    value={newHistory.condition}
                    onChange={(val) => setNewHistory({ ...newHistory, condition: val })}
                    placeholderEn="e.g., Hypertension"
                    placeholderHi="उदा. उच्च रक्तचाप"
                    placeholderMr="उदा. उच्च रक्तदाब"
                    quickChips={COMMON_CONDITION_CHIPS}
                  />
                  <div>
                    <BiLabel en="Status" hi="स्थिति" mr="स्थिती" compact />
                    <select className="input-field" value={newHistory.status} onChange={(e) => setNewHistory({ ...newHistory, status: e.target.value })}>
                      <option value="current">Current / वर्तमान / सध्याचा</option>
                      <option value="historical">Historical / ऐतिहासिक / मागील</option>
                      <option value="family_history">Family History / पारिवारिक इतिहास / कौटुंबिक इतिहास</option>
                      <option value="resolved">Resolved / ठीक हो चुका / बरे झालेले</option>
                    </select>
                  </div>
                  <button type="submit" style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>{tr('Save Condition', 'स्थिति सहेजें', 'स्थिती जतन करा')}</button>
                </form>
              )}
              {patient.medicalHistory.length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{tr('No medical history recorded.', 'कोई चिकित्सा इतिहास दर्ज नहीं।', 'वैद्यकीय इतिहास नोंदवलेला नाही.')}</div>
              ) : (
                patient.medicalHistory.map((h) => (
                  <div key={h.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.82rem', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <div>
                      <strong>{h.condition}</strong> <span style={{ color: 'var(--text-muted)' }}>({h.status})</span>
                      {h.description && <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{h.description}</div>}
                    </div>
                    {!isArchived && (
                      <button
                        type="button"
                        onClick={() =>
                          setAmendModal({
                            entityType: 'medical_history',
                            entityId: h.id,
                            label: `${tr('Amend Condition:', 'स्थिति संशोधित करें:', 'स्थिती सुधारा:')} ${h.condition}`,
                            fields: { condition: h.condition, status: h.status, description: h.description || '' },
                          })
                        }
                        style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer', alignSelf: 'flex-start' }}
                      >
                        {tr('Amend', 'संशोधित करें', 'सुधारा')}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h4 style={{ margin: 0, fontWeight: 800 }}>{tr(`Known Allergies (${patient.allergies.length})`, `ज्ञात एलर्जी (${patient.allergies.length})`, `माहित अ‍ॅलर्जी (${patient.allergies.length})`)}</h4>
                {!isArchived && (
                  <button type="button" onClick={() => setShowAllergyForm(!showAllergyForm)} style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer', color: 'var(--text-main)', background: 'var(--bg-elevated)' }}>
                    <Plus size={13} /> {tr('Add Allergy', 'एलर्जी जोड़ें', 'अ‍ॅलर्जी जोडा')}
                  </button>
                )}
              </div>
              {showAllergyForm && (
                <form onSubmit={handleAddAllergy} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', padding: '10px', background: 'var(--bg-page)', borderRadius: '10px' }}>
                  <BiInput
                    en="Allergen"
                    hi="एलर्जी कारक"
                    mr="अ‍ॅलर्जी घटक"
                    required
                    compact
                    value={newAllergy.allergen}
                    onChange={(val) => setNewAllergy({ ...newAllergy, allergen: val })}
                    placeholderEn="e.g., Penicillin"
                    placeholderHi="उदा. पेनिसिलिन"
                    placeholderMr="उदा. पेनिसिलिन"
                    quickChips={COMMON_ALLERGY_CHIPS}
                  />
                  <div>
                    <BiLabel en="Severity" hi="गंभीरता" mr="तीव्रता" compact />
                    <select className="input-field" value={newAllergy.severity} onChange={(e) => setNewAllergy({ ...newAllergy, severity: e.target.value })}>
                      <option value="mild">Mild / हल्का / सौम्य</option>
                      <option value="moderate">Moderate / मध्यम / मध्यम</option>
                      <option value="severe">Severe / गंभीर / तीव्र</option>
                    </select>
                  </div>
                  <button type="submit" style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#DC2626', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>{tr('Save Allergy', 'एलर्जी सहेजें', 'अ‍ॅलर्जी जतन करा')}</button>
                </form>
              )}
              {patient.allergies.length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{tr('No known allergies recorded.', 'कोई ज्ञात एलर्जी दर्ज नहीं।', 'कोणतीही अ‍ॅलर्जी नोंदवलेली नाही.')}</div>
              ) : (
                patient.allergies.map((a) => (
                  <div key={a.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.82rem', display: 'flex', justifyContent: 'space-between' }}>
                    <div>
                      <strong style={{ color: '#991B1B' }}>{a.allergen}</strong> ({a.severity || 'moderate'})
                    </div>
                    {!isArchived && (
                      <button
                        type="button"
                        onClick={() =>
                          setAmendModal({
                            entityType: 'allergy',
                            entityId: a.id,
                            label: `${tr('Amend Allergy:', 'एलर्जी संशोधित करें:', 'अ‍ॅलर्जी सुधारा:')} ${a.allergen}`,
                            fields: { allergen: a.allergen, severity: a.severity || 'moderate', reaction: a.reaction || '' },
                          })
                        }
                        style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {tr('Amend', 'संशोधित करें', 'सुधारा')}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Lifestyle Information */}
            <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h4 style={{ margin: 0, fontWeight: 800 }}>{tr('Lifestyle Information', 'जीवनशैली जानकारी', 'जीवनशैली माहिती')}</h4>
                {!isArchived && (
                  <button type="button" onClick={() => setShowLifestyleForm(!showLifestyleForm)} style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer', color: 'var(--text-main)', background: 'var(--bg-elevated)' }}>
                    <Edit2 size={12} /> {tr('Update', 'अपडेट करें', 'अद्यतनित करा')}
                  </button>
                )}
              </div>
              {showLifestyleForm ? (
                <form onSubmit={handleSaveLifestyle} style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <input className="input-field" placeholder={tr('Diet', 'आहार', 'आहार')} value={lifestyleForm.diet} onChange={(e) => setLifestyleForm({ ...lifestyleForm, diet: e.target.value })} />
                  <input className="input-field" placeholder={tr('Sleep Pattern', 'नींद की स्थिति', 'झोपेचे प्रमाण')} value={lifestyleForm.sleep} onChange={(e) => setLifestyleForm({ ...lifestyleForm, sleep: e.target.value })} />
                  <input className="input-field" placeholder={tr('Physical Activity', 'शारीरिक गतिविधि', 'शारीरिक हालचाल')} value={lifestyleForm.physicalActivity} onChange={(e) => setLifestyleForm({ ...lifestyleForm, physicalActivity: e.target.value })} />
                  <input className="input-field" placeholder={tr('Stress Factors', 'तनाव के कारण', 'तणावाचे घटक')} value={lifestyleForm.stressFactors} onChange={(e) => setLifestyleForm({ ...lifestyleForm, stressFactors: e.target.value })} />
                  <input className="input-field" placeholder={tr('Substance Use', 'नशे की आदत', 'व्यसन माहिती')} value={lifestyleForm.substanceUse} onChange={(e) => setLifestyleForm({ ...lifestyleForm, substanceUse: e.target.value })} />
                  <button type="submit" style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>{tr('Save Lifestyle', 'जीवनशैली सहेजें', 'जीवनशैली जतन करा')}</button>
                </form>
              ) : (
                <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <div><strong>{tr('Diet:', 'आहार:', 'आहार:')}</strong> {currentLifestyle?.diet || tr('Not recorded', 'दर्ज नहीं', 'नोंदवलेले नाही')}</div>
                  <div><strong>{tr('Sleep:', 'नींद:', 'झोप:')}</strong> {currentLifestyle?.sleep || tr('Not recorded', 'दर्ज नहीं', 'नोंदवलेले नाही')}</div>
                  <div><strong>{tr('Physical Activity:', 'शारीरिक गतिविधि:', 'शारीरिक हालचाल:')}</strong> {currentLifestyle?.physicalActivity || tr('Not recorded', 'दर्ज नहीं', 'नोंदवलेले नाही')}</div>
                  <div><strong>{tr('Stress Factors:', 'तनाव के कारण:', 'तणावाचे घटक:')}</strong> {currentLifestyle?.stressFactors || tr('Not recorded', 'दर्ज नहीं', 'नोंदवलेले नाही')}</div>
                  <div><strong>{tr('Substance Use:', 'नशे की आदत:', 'व्यसन माहिती:')}</strong> {currentLifestyle?.substanceUse || tr('Not recorded', 'दर्ज नहीं', 'नोंदवलेले नाही')}</div>
                </div>
              )}
            </div>
          </div>

          {/* Merged Chronological Clinical History & Amendments Timeline */}
          <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
            <h4 style={{ margin: '0 0 10px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <History size={16} color="#0D9488" /> {tr(`Chronological Clinical Timeline (${patient.timelineEvents.length})`, `कालानुक्रमिक क्लिनिकल टाइमलाइन (${patient.timelineEvents.length})`, `कालक्रमानुसार क्लिनिकल नोंदी (${patient.timelineEvents.length})`)}
            </h4>
            {patient.timelineEvents.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{tr('No timeline events yet.', 'अभी तक कोई टाइमलाइन घटना नहीं।', 'अद्याप कोणतीही नोंद नाही.')}</div>
            ) : (
              patient.timelineEvents.map((ev) => (
                <div key={ev.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border-light)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px', fontSize: '0.82rem' }}>
                  <div>
                    <strong>{ev.title}</strong> — <span style={{ color: 'var(--text-muted)' }}>{ev.description}</span>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{new Date(ev.createdAt).toLocaleString()}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: CONSULTATIONS & CONFIRMED DIAGNOSES */}
      {activeTab === 'consultations' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h4 style={{ margin: 0, fontWeight: 800 }}>{tr(`Consultation Visits (${consultations.length})`, `परामर्श विजिट (${consultations.length})`, `सल्लामसलत भेटी (${consultations.length})`)}</h4>
              {!isArchived && (
                <button type="button" onClick={handleStartConsultation} className="btn-primary" style={{ padding: '8px 14px', fontSize: '0.8rem', cursor: 'pointer' }}>
                  {tr('+ New Consultation', '+ नया परामर्श', '+ नवीन सल्लामसलत')}
                </button>
              )}
            </div>
            {consultations.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{tr('No consultations recorded yet.', 'अभी तक कोई परामर्श दर्ज नहीं।', 'अद्याप कोणतीही सल्लामसलत नोंदवलेली नाही.')}</div>
            ) : (
              consultations.map((c) => (
                <div key={c.id} style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '8px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div onClick={() => openConsultation(c.id)} style={{ cursor: 'pointer', flex: 1 }}>
                    <div style={{ fontWeight: 700 }}>{c.chiefComplaint || tr('Clinical Consultation', 'क्लिनिकल परामर्श', 'क्लिनिकल सल्लामसलत')}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {new Date(c.visitDate).toLocaleString()} • {tr('Outcome:', 'परिणाम:', 'निष्कर्ष:')} {trStatus(c.outcomeStatus)}
                      {c.confirmedDiagnoses?.length ? ` • ${tr('Dx:', 'निदान:', 'निदान:')} ${c.confirmedDiagnoses.map((d: any) => d.diagnosisName).join(', ')}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ padding: '3px 9px', borderRadius: '999px', background: '#E0F2FE', color: '#0369A1', fontSize: '0.72rem', fontWeight: 700 }}>
                      {trStatus(c.status)}
                    </span>
                    <button
                      type="button"
                      onClick={() => api.downloadConsultationReportPdf(c.id, `consultation-${patient.patientCode}-${c.id.slice(0, 6)}.pdf`)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      <Download size={12} /> PDF
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <h4 style={{ margin: '0 0 12px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ClipboardCheck size={16} color="#0F766E" /> {tr(`Confirmed Diagnoses (${allConfirmedDiagnoses.length})`, `पुष्ट निदान (${allConfirmedDiagnoses.length})`, `निश्चित निदान (${allConfirmedDiagnoses.length})`)}
            </h4>
            {allConfirmedDiagnoses.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{tr('No confirmed diagnoses recorded across visits yet.', 'अभी तक कोई पुष्ट निदान दर्ज नहीं है।', 'अद्याप कोणतेही निश्चित निदान नोंदवलेले नाही.')}</div>
            ) : (
              allConfirmedDiagnoses.map((d: any) => (
                <div key={d.id} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '8px', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <div>
                    <div style={{ fontWeight: 800, color: '#047857' }}>{d.diagnosisName}</div>
                    {d.clinicalJustification && <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{d.clinicalJustification}</div>}
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{tr('Confirmed', 'पुष्ट:', 'निश्चित:')} {new Date(d.confirmedAt).toLocaleDateString()}</div>
                  </div>
                  {!isArchived && (
                    <button
                      type="button"
                      onClick={() =>
                        setAmendModal({
                          entityType: 'confirmed_diagnosis',
                          entityId: d.id,
                          label: tr('Formal Diagnosis Amendment', 'औपचारिक निदान संशोधन', 'औपचारिक निदान सुधारणा'),
                          fields: { diagnosisName: d.diagnosisName, clinicalJustification: d.clinicalJustification || '' },
                        })
                      }
                      style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer', alignSelf: 'flex-start' }}
                    >
                      {tr('Amend', 'संशोधित करें', 'सुधारा')}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 4: TREATMENTS & MEDICATIONS */}
      {activeTab === 'treatments' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px' }}>
          <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h4 style={{ margin: 0, fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Pill size={15} color="#0D9488" /> {tr(`Medications (${patient.medications.length})`, `दवाएं (${patient.medications.length})`, `औषधे (${patient.medications.length})`)}
              </h4>
              {!isArchived && (
                <button type="button" onClick={() => setShowMedForm(!showMedForm)} style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer', color: 'var(--text-main)', background: 'var(--bg-elevated)' }}>
                  <Plus size={13} /> {tr('Add Medication', 'दवा जोड़ें', 'औषध जोडा')}
                </button>
              )}
            </div>
            {showMedForm && (
              <form onSubmit={handleAddMed} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', padding: '10px', background: 'var(--bg-page)', borderRadius: '10px' }}>
                <BilingualFormBar compact />
                <BiInput
                  en="Medication / Remedy Name"
                  hi="दवा / औषधि का नाम"
                  mr="औषधाचे नाव"
                  required
                  compact
                  value={newMed.medicationName}
                  onChange={(val) => setNewMed({ ...newMed, medicationName: val })}
                  placeholderEn="e.g., S1 / Metformin"
                />
                <div>
                  <BiLabel en="Dosage" hi="खुराक" mr="मात्रा" compact />
                  <input className="input-field" placeholder={tr('e.g., 500mg / D3', 'उदा. 500mg / D3', 'उदा. 500mg / D3')} value={newMed.dosage} onChange={(e) => setNewMed({ ...newMed, dosage: e.target.value })} />
                </div>
                <div>
                  <BiLabel en="Frequency" hi="आवृत्ति" mr="वारंवारता" compact />
                  <input className="input-field" placeholder={tr('e.g., Twice daily (BID)', 'उदा. दिन में दो बार', 'उदा. दिवसातून दोनदा')} value={newMed.frequency} onChange={(e) => setNewMed({ ...newMed, frequency: e.target.value })} />
                </div>
                <button type="submit" style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>{tr('Save Medication', 'दवा सहेजें', 'औषध जतन करा')}</button>
              </form>
            )}
            {patient.medications.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{tr('No active medications logged.', 'कोई सक्रिय दवा दर्ज नहीं है।', 'कोणतीही सक्रिय औषधे नोंदवलेली नाहीत.')}</div>
            ) : (
              patient.medications.map((m) => (
                <div key={m.id} style={{ padding: '8px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.82rem', display: 'flex', justifyContent: 'space-between' }}>
                  <div>
                    <strong>{m.medicationName}</strong> {m.dosage} {m.frequency ? `• ${m.frequency}` : ''}{' '}
                    <span style={{ color: 'var(--text-muted)' }}>({m.medicationStatus})</span>
                  </div>
                  {!isArchived && (
                    <button
                      type="button"
                      onClick={() =>
                        setAmendModal({
                          entityType: 'medication',
                          entityId: m.id,
                          label: `${tr('Amend Medication:', 'दवा संशोधित करें:', 'औषध सुधारा:')} ${m.medicationName}`,
                          fields: {
                            medicationName: m.medicationName,
                            dosage: m.dosage || '',
                            frequency: m.frequency || '',
                            medicationStatus: m.medicationStatus || 'current',
                          },
                        })
                      }
                      style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      {tr('Amend', 'संशोधित करें', 'सुधारा')}
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
            <h4 style={{ margin: '0 0 10px', fontWeight: 800 }}>{tr(`Doctor-Reviewed Treatment Plans (${allTreatmentPlans.length})`, `चिकित्सक-स्वीकृत उपचार योजनाएं (${allTreatmentPlans.length})`, `डॉक्टरांनी मंजूर केलेल्या उपचार योजना (${allTreatmentPlans.length})`)}</h4>
            {allTreatmentPlans.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{tr('No saved treatment plans yet.', 'अभी तक कोई सहेजी गई उपचार योजना नहीं है।', 'अद्याप कोणतीही उपचार योजना जतन केलेली नाही.')}</div>
            ) : (
              allTreatmentPlans.map((tp: any) => (
                <div key={tp.id} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '8px', fontSize: '0.8rem' }}>
                  <div style={{ fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                    <span>{new Date(tp.createdAt).toLocaleDateString()} • {trStatus(tp.approvalStatus)}</span>
                    {tp.approvedAt && <span style={{ color: '#047857', fontSize: '0.72rem' }}>{tr('Reviewed', 'समीक्षित:', 'तपासलेले:')} {new Date(tp.approvedAt).toLocaleDateString()}</span>}
                  </div>
                  {tp.items?.map((it: any) => (
                    <div key={it.id} style={{ color: 'var(--text-muted)' }}>
                      • {it.itemName} {it.remedyCode ? `(${it.remedyCode} ${it.dilution || ''})` : ''} — {it.dosage} {it.frequency} {it.duration}
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 5: VITALS & INVESTIGATIONS */}
      {activeTab === 'vitals' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <h4 style={{ margin: 0, fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <HeartPulse size={16} color="#0D9488" /> {tr(`Vitals & Trend Summary (${patient.clinicalObservations.length})`, `वाइटल्स और ट्रेंड सारांश (${patient.clinicalObservations.length})`, `वाइटल्स व कल सारांश (${patient.clinicalObservations.length})`)}
                </h4>
                {latestVitals && prevVitals && (
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                    {tr('Trend vs prior:', 'पिछले से तुलना:', 'मागीलपेक्षा बदल:')} BP {prevVitals.bloodPressureSys || '-'}/{prevVitals.bloodPressureDia || '-'} → {latestVitals.bloodPressureSys || '-'}/{latestVitals.bloodPressureDia || '-'} • {tr('Weight', 'वज़न', 'वजन')} {prevVitals.weightKg || '-'}kg → {latestVitals.weightKg || '-'}kg
                  </div>
                )}
              </div>
              {!isArchived && (
                <button type="button" onClick={() => setShowVitalsForm(!showVitalsForm)} className="btn-primary" style={{ padding: '7px 14px', fontSize: '0.78rem', cursor: 'pointer' }}>
                  {tr('+ Record Vitals', '+ वाइटल्स दर्ज करें', '+ वाइटल्स नोंदवा')}
                </button>
              )}
            </div>

            {showVitalsForm && (
              <form onSubmit={handleAddVitals} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '8px', marginBottom: '14px', padding: '12px', background: 'var(--bg-page)', borderRadius: '10px' }}>
                <div style={{ gridColumn: '1 / -1' }}>
                  <BilingualFormBar compact />
                </div>
                <div>
                  <BiLabel en="BP Sys (mmHg)" hi="सिस्टोलिक बीपी" mr="सिस्टोलिक रक्तदाब" compact />
                  <input className="input-field" type="number" placeholder="120" value={vitalsForm.bloodPressureSys} onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressureSys: e.target.value })} />
                </div>
                <div>
                  <BiLabel en="BP Dia (mmHg)" hi="डायस्टोलिक बीपी" mr="डायस्टोलिक रक्तदाब" compact />
                  <input className="input-field" type="number" placeholder="80" value={vitalsForm.bloodPressureDia} onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressureDia: e.target.value })} />
                </div>
                <div>
                  <BiLabel en="Pulse (bpm)" hi="नाड़ी (bpm)" mr="नाडी (bpm)" compact />
                  <input className="input-field" type="number" placeholder="72" value={vitalsForm.heartRate} onChange={(e) => setVitalsForm({ ...vitalsForm, heartRate: e.target.value })} />
                </div>
                <div>
                  <BiLabel en="Temp (°C)" hi="तापमान (°C)" mr="तापमान (°C)" compact />
                  <input className="input-field" type="number" step="0.1" placeholder="37.0" value={vitalsForm.temperatureC} onChange={(e) => setVitalsForm({ ...vitalsForm, temperatureC: e.target.value })} />
                </div>
                <div>
                  <BiLabel en="SpO2 (%)" hi="ऑक्सीजन (%)" mr="ऑक्सिजन (%)" compact />
                  <input className="input-field" type="number" placeholder="98" value={vitalsForm.spo2} onChange={(e) => setVitalsForm({ ...vitalsForm, spo2: e.target.value })} />
                </div>
                <div>
                  <BiLabel en="Height (cm)" hi="ऊंचाई (cm)" mr="उंची (cm)" compact />
                  <input className="input-field" type="number" step="0.1" placeholder="170" value={vitalsForm.heightCm} onChange={(e) => setVitalsForm({ ...vitalsForm, heightCm: e.target.value })} />
                </div>
                <div>
                  <BiLabel en="Weight (kg)" hi="वज़न (kg)" mr="वजन (kg)" compact />
                  <input className="input-field" type="number" step="0.1" placeholder="68" value={vitalsForm.weightKg} onChange={(e) => setVitalsForm({ ...vitalsForm, weightKg: e.target.value })} />
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button type="submit" style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>{tr('Save Vitals', 'वाइटल्स सहेजें', 'वाइटल्स जतन करा')}</button>
                </div>
              </form>
            )}

            {patient.clinicalObservations.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{tr('No vitals recorded yet.', 'अभी तक कोई वाइटल्स दर्ज नहीं हैं।', 'अद्याप कोणतेही वाइटल्स नोंदवलेले नाहीत.')}</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {patient.clinicalObservations.map((v) => (
                  <div key={v.id} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-light)', fontSize: '0.82rem', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px' }}>
                    <div>
                      <strong>BP:</strong> {v.bloodPressureSys || '-'}/{v.bloodPressureDia || '-'} • <strong>{tr('Pulse:', 'नाड़ी:', 'नाडी:')}</strong> {v.heartRate || '-'} • <strong>{tr('Temp:', 'ताप:', 'तापमान:')}</strong> {v.temperatureC || '-'}°C • <strong>SpO2:</strong> {v.spo2 || '-'}% • <strong>BMI:</strong> {v.bmi || '-'}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{new Date(v.recordedAt).toLocaleString()}</span>
                      {!isArchived && (
                        <button
                          type="button"
                          onClick={() =>
                            setAmendModal({
                              entityType: 'vital_observation',
                              entityId: v.id,
                              label: tr('Amend Vital Measurement', 'वाइटल माप संशोधित करें', 'वाइटल मोजमाप सुधारा'),
                              fields: {
                                bloodPressureSys: v.bloodPressureSys ? String(v.bloodPressureSys) : '',
                                bloodPressureDia: v.bloodPressureDia ? String(v.bloodPressureDia) : '',
                                heartRate: v.heartRate ? String(v.heartRate) : '',
                                temperatureC: v.temperatureC ? String(v.temperatureC) : '',
                                spo2: v.spo2 ? String(v.spo2) : '',
                              },
                            })
                          }
                          style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                          {tr('Amend', 'संशोधित करें', 'सुधारा')}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <h4 style={{ margin: '0 0 10px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <FlaskConical size={16} color="var(--primary)" /> {tr(`Ordered & Completed Investigations (${patientInvestigations.length})`, `निर्देशित व पूर्ण जांचें (${patientInvestigations.length})`, `सुचवलेल्या व पूर्ण तपासण्या (${patientInvestigations.length})`)}
            </h4>
            {patientInvestigations.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{tr('No investigations ordered yet. Order tests inside any Consultation.', 'अभी तक कोई जांच निर्देशित नहीं की गई। किसी भी परामर्श के भीतर टेस्ट जोड़ें।', 'अद्याप कोणतीही तपासणी सुचवलेली नाही. कोणत्याही सल्लामसलतीमध्ये चाचण्या जोडा.')}</div>
            ) : (
              patientInvestigations.map((inv: any) => (
                <div key={inv.id} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '8px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px', fontSize: '0.82rem' }}>
                  <div>
                    <strong>{inv.testName}</strong> <span style={{ color: 'var(--text-muted)' }}>({trStatus(inv.urgency)} • {trStatus(inv.status)})</span>
                    {inv.resultSummary && (
                      <div style={{ marginTop: '3px', color: '#0F766E', fontWeight: 600 }}>
                        {tr('Result:', 'परिणाम:', 'निष्कर्ष:')} {inv.resultSummary} {inv.units || ''} {inv.referenceRange ? `(Ref: ${inv.referenceRange})` : ''}
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{new Date(inv.orderedAt).toLocaleDateString()}</span>
                    {!isArchived && (
                      <button
                        type="button"
                        onClick={() =>
                          setAmendModal({
                            entityType: 'investigation',
                            entityId: inv.id,
                            label: `${tr('Update / Amend Investigation:', 'जांच अपडेट/संशोधित करें:', 'तपासणी अद्यतनित करा:')} ${inv.testName}`,
                            fields: {
                              status: inv.status,
                              urgency: inv.urgency,
                              resultSummary: inv.resultSummary || '',
                              units: inv.units || '',
                              referenceRange: inv.referenceRange || '',
                            },
                          })
                        }
                        style={{ border: 'none', background: 'none', color: 'var(--primary)', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {tr('Update / Amend', 'अपडेट / संशोधित करें', 'अद्यतनित / सुधारा')}
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 6: REPORTS & DOCUMENTS */}
      {activeTab === 'documents' && (
        <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
          <h4 style={{ margin: '0 0 12px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <FileText size={16} color="var(--primary)" /> {tr(`Reports & Clinical Documents (${patient.medicalDocuments.length})`, `रिपोर्ट और क्लिनिकल दस्तावेज़ (${patient.medicalDocuments.length})`, `अहवाल आणि क्लिनिकल कागदपत्रे (${patient.medicalDocuments.length})`)}
          </h4>
          {!isArchived && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px', alignItems: 'center' }}>
              <select className="input-field" value={docType} onChange={(e) => setDocType(e.target.value)} style={{ width: '160px' }}>
                <option value="lab_report">{tr('Lab Report', 'लैब रिपोर्ट', 'लॅब अहवाल')}</option>
                <option value="prescription">{tr('Prior Prescription', 'पिछला पर्चा', 'पूर्वीची औषध चिठ्ठी')}</option>
                <option value="discharge_summary">{tr('Discharge Summary', 'डिस्चार्ज सारांश', 'डिस्चार्ज सारांश')}</option>
                <option value="other">{tr('Other Clinical Document', 'अन्य क्लिनिकल दस्तावेज़', 'इतर क्लिनिकल कागदपत्र')}</option>
              </select>
              <input className="input-field" placeholder={tr('Notes (optional)', 'नोट्स (वैकल्पिक)', 'नोंदी (ऐच्छिक)')} value={docNotes} onChange={(e) => setDocNotes(e.target.value)} style={{ flex: 1, minWidth: '160px' }} />
              {isNative() && (
                <button
                  type="button"
                  onClick={() => void handleScanDocument()}
                  disabled={uploadingDoc}
                  className="btn-primary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 14px', fontSize: '0.8rem', minHeight: '40px' }}
                >
                  <Camera size={15} /> {tr('Scan Report', 'रिपोर्ट स्कैन करें', 'अहवाल स्कॅन करा')}
                </button>
              )}
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 14px', borderRadius: '10px', background: '#157A8C', color: '#FFFFFF', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', minHeight: '40px' }}>
                <Upload size={14} /> {uploadingDoc ? tr('Uploading...', 'अपलोड हो रहा है...', 'अपलोड होत आहे...') : tr('Upload PDF / Image', 'PDF / इमेज अपलोड करें', 'PDF / इमेज अपलोड करा')}
                <input type="file" accept=".pdf,image/png,image/jpeg,image/webp" onChange={handleFileUpload} disabled={uploadingDoc} style={{ display: 'none' }} />
              </label>
            </div>
          )}
          {patient.medicalDocuments.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{tr('No reports uploaded yet.', 'अभी तक कोई रिपोर्ट अपलोड नहीं हुई है।', 'अद्याप कोणताही अहवाल अपलोड केलेला नाही.')}</div>
          ) : (
            patient.medicalDocuments.map((doc) => (
              <div key={doc.id} style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{doc.originalName}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                      {doc.documentType} • {Math.round(doc.fileSize / 1024)} KB • {new Date(doc.uploadedAt).toLocaleDateString()}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" onClick={() => handleOpenDocument(doc.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: '1px solid #BAE6FD', background: '#E0F2FE', color: '#0369A1', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}>
                      <Eye size={13} /> {tr('View / Download', 'देखें / डाउनलोड', 'पहा / डाउनलोड करा')}
                    </button>
                    {!isArchived && (
                      <button
                        type="button"
                        disabled={analyzingDocId === doc.id}
                        onClick={() => handleAnalyzeDocument(doc.id)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: 'none', background: '#0B2D3E', color: '#FFFFFF', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}
                      >
                        {analyzingDocId === doc.id ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                        <span>{analyzingDocId === doc.id ? tr('Analyzing...', 'विश्लेषण हो रहा है...', 'विश्लेषण सुरू आहे...') : tr('Analyze Report', 'रिपोर्ट विश्लेषण', 'अहवाल विश्लेषण करा')}</span>
                      </button>
                    )}
                  </div>
                </div>
                {doc.aiAnalysisResult && (
                  <div style={{ padding: '10px', borderRadius: '8px', background: 'var(--bg-elevated)', border: '1px solid var(--border-light)', fontSize: '0.78rem' }}>
                    <div style={{ fontWeight: 800, color: 'var(--primary)', marginBottom: '4px' }}>
                      {tr(`AI Report Analysis (${doc.aiAnalysisResult.reportType || doc.documentType}) — Clinician Review Required`, `एआई रिपोर्ट विश्लेषण (${doc.aiAnalysisResult.reportType || doc.documentType}) — चिकित्सक समीक्षा आवश्यक`, `एआय अहवाल विश्लेषण (${doc.aiAnalysisResult.reportType || doc.documentType}) — डॉक्टरांचे पुनरावलोकन आवश्यक`)}
                    </div>
                    {doc.aiAnalysisResult.summary && <div style={{ marginBottom: '4px' }}>{doc.aiAnalysisResult.summary}</div>}
                    {Array.isArray(doc.aiAnalysisResult.flaggedValues) && doc.aiAnalysisResult.flaggedValues.length > 0 && (
                      <div style={{ color: '#991B1B', fontWeight: 600 }}>
                        {tr('Flagged:', 'चिह्नित:', 'चिन्हांकित:')} {doc.aiAnalysisResult.flaggedValues.join('; ')}
                      </div>
                    )}
                    {doc.aiAnalysisResult.uncertaintyNotice && (
                      <div style={{ color: 'var(--text-muted)', marginTop: '3px' }}>{doc.aiAnalysisResult.uncertaintyNotice}</div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 7: PATIENT-SPECIFIC AI CONVERSATIONS */}
      {activeTab === 'ai_conversations' && (
        <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h4 style={{ margin: 0, fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <MessageSquareHeart size={16} color="#0D9488" /> {tr(`Patient AI Conversations (${aiConversations.length})`, `रोगी एआई संवाद (${aiConversations.length})`, `रुग्ण एआय संभाषणे (${aiConversations.length})`)}
            </h4>
            {onAskAiAboutPatient && !isArchived && (
              <button type="button" onClick={() => onAskAiAboutPatient(patient.id, consultations[0]?.id || null)} className="btn-primary" style={{ padding: '7px 14px', fontSize: '0.78rem', cursor: 'pointer' }}>
                {tr('+ New Patient Conversation', '+ नया रोगी संवाद', '+ नवीन रुग्ण संभाषण')}
              </button>
            )}
          </div>
          {aiConversations.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{tr('No patient-specific AI conversations yet.', 'अभी तक कोई रोगी-विशिष्ट एआई संवाद नहीं।', 'अद्याप कोणतेही रुग्ण-विशिष्ट एआय संभाषण नाही.')}</div>
          ) : (
            aiConversations.map((c) => (
              <div key={c.id} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{c.title || tr('Consultation AI Thread', 'परामर्श एआई थ्रेड', 'सल्लामसलत एआय संवाद')}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{new Date(c.updatedAt).toLocaleString()}</div>
                </div>
                {c.consultationId && (
                  <button type="button" onClick={() => openConsultation(c.consultationId)} style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-elevated)', color: 'var(--text-main)', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                    {tr('Resume Consultation', 'परामर्श फिर से शुरू करें', 'सल्लामसलत सुरू ठेवा')}
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 8: FOLLOW-UPS */}
      {activeTab === 'followups' && (
        <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h4 style={{ margin: 0, fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CalendarClock size={16} color="#0D9488" /> {tr(`Follow-ups & Appointments (${followUps.length})`, `फॉलो-अप व अपॉइंटमेंट (${followUps.length})`, `फॉलो-अप व अपॉइंटमेंट्स (${followUps.length})`)}
            </h4>
            {!isArchived && (
              <button type="button" onClick={() => setShowFollowUpModal(true)} className="btn-primary" style={{ padding: '7px 14px', fontSize: '0.78rem', cursor: 'pointer' }}>
                {tr('+ Schedule Follow-up', '+ फॉलो-अप निर्धारित करें', '+ फॉलो-अप निश्चित करा')}
              </button>
            )}
          </div>
          {followUps.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{tr('No follow-ups scheduled for this patient.', 'इस रोगी के लिए कोई फॉलो-अप निर्धारित नहीं है।', 'या रुग्णासाठी कोणताही फॉलो-अप नियोजित नाही.')}</div>
          ) : (
            followUps.map((f) => (
              <div key={f.id} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '8px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '0.82rem' }}>
                <div>
                  <strong>{new Date(f.scheduledDate).toLocaleDateString()} {f.scheduledTime || ''}</strong> — {f.purpose}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ padding: '3px 8px', borderRadius: '999px', background: '#E0F2FE', color: '#0369A1', fontSize: '0.72rem', fontWeight: 700 }}>
                    {trStatus(f.status)}
                  </span>
                  {f.status === 'scheduled' && !isArchived && (
                    <>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateAppointment(f.id, { status: 'completed' });
                          await loadExtendedData();
                        }}
                        style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #84E1BC', background: '#DEF7EC', color: '#03543F', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {tr('Complete', 'पूर्ण करें', 'पूर्ण करा')}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateAppointment(f.id, { status: 'cancelled' });
                          await loadExtendedData();
                        }}
                        style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #FECACA', background: '#FEE2E2', color: '#991B1B', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {tr('Cancel', 'रद्द करें', 'रद्द करा')}
                      </button>
                    </>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Archive Patient Modal */}
      {showArchiveModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 95, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setShowArchiveModal(false)}>
          <form onSubmit={handleArchiveSubmit} onClick={(e) => e.stopPropagation()} className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '16px', padding: '20px', width: '100%', maxWidth: '420px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#991B1B' }}>{tr('Archive Patient Record', 'रोगी रिकॉर्ड संग्रहीत करें', 'रुग्ण नोंद संग्रहित करा')}</h3>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {tr(
                `Archiving removes ${patient.fullName} from active patient searches while preserving all consultations, lab documents, and AI history.`,
                `संग्रहीत करने से ${patient.fullName} सक्रिय खोजों से हट जाएंगे लेकिन सभी परामर्श, लैब रिपोर्ट और एआई इतिहास सुरक्षित रहेंगे।`,
                `संग्रहित केल्यास ${patient.fullName} सक्रिय शोधांमधून काढले जातील, पण सर्व सल्लामसलत, लॅब कागदपत्रे आणि एआय इतिहास सुरक्षित राहतील.`
              )}
            </p>
            <input
              required
              minLength={3}
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              placeholder={tr('Reason for archive (e.g., Duplicate record, inactive patient)', 'संग्रहीत करने का कारण (उदा. डुप्लिकेट रिकॉर्ड)', 'संग्रहित करण्याचे कारण (उदा. दुबार नोंद)')}
              className="input-field"
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setShowArchiveModal(false)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', cursor: 'pointer' }}>{tr('Cancel', 'रद्द करें', 'रद्द करा')}</button>
              <button type="submit" disabled={archiving} style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#DC2626', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                {archiving ? tr('Archiving...', 'संग्रहीत हो रहा है...', 'संग्रहित होत आहे...') : tr('Confirm Archive', 'संग्रह पुष्टि करें', 'संग्रह निश्चित करा')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Audited Amendment Modal */}
      {amendModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 95, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setAmendModal(null)}>
          <form onSubmit={handleAmendSubmit} onClick={(e) => e.stopPropagation()} className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '16px', padding: '20px', width: '100%', maxWidth: '460px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800 }}>{amendModal.label}</h3>
            {Object.entries(amendModal.fields).map(([key, val]) => (
              <div key={key}>
                <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, marginBottom: '3px', textTransform: 'capitalize' }}>
                  {key.replace(/([A-Z])/g, ' $1')}
                </label>
                <input
                  className="input-field"
                  value={val}
                  onChange={(e) =>
                    setAmendModal((prev) =>
                      prev ? { ...prev, fields: { ...prev.fields, [key]: e.target.value } } : null
                    )
                  }
                />
              </div>
            ))}
            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, marginBottom: '3px' }}>{tr('Clinical Reason for Amendment *', 'संशोधन का क्लिनिकल कारण *', 'सुधारणेचे क्लिनिकल कारण *')}</label>
              <input
                required
                minLength={3}
                className="input-field"
                value={amendReason}
                onChange={(e) => setAmendReason(e.target.value)}
                placeholder={tr('Reason for correction (audit-logged)', 'सुधार का कारण (ऑडिट-लॉग्ड)', 'सुधारणेचे कारण (ऑडिट-लॉग्ड)')}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setAmendModal(null)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', cursor: 'pointer' }}>{tr('Cancel', 'रद्द करें', 'रद्द करा')}</button>
              <button type="submit" disabled={amending} className="btn-primary" style={{ padding: '7px 14px', fontWeight: 700, cursor: 'pointer' }}>
                {amending ? tr('Recording...', 'दर्ज हो रहा है...', 'नोंदवत आहे...') : tr('Save Amendment', 'संशोधन सहेजें', 'सुधारणा जतन करा')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Follow-Up Modal */}
      {showFollowUpModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setShowFollowUpModal(false)}>
          <form onSubmit={handleScheduleFollowUp} onClick={(e) => e.stopPropagation()} className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '16px', padding: '20px', width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>{tr('Schedule Follow-up:', 'फॉलो-अप निर्धारित करें:', 'फॉलो-अप निश्चित करा:')} {patient.fullName}</h3>
            <input type="date" value={followUpForm.scheduledDate} onChange={(e) => setFollowUpForm({ ...followUpForm, scheduledDate: e.target.value })} required className="input-field" />
            <input type="time" value={followUpForm.scheduledTime} onChange={(e) => setFollowUpForm({ ...followUpForm, scheduledTime: e.target.value })} className="input-field" />
            <input value={followUpForm.purpose} onChange={(e) => setFollowUpForm({ ...followUpForm, purpose: e.target.value })} placeholder={tr('Follow-up purpose', 'फॉलो-अप का उद्देश्य', 'फॉलो-अपचा हेतू')} required className="input-field" />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setShowFollowUpModal(false)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', cursor: 'pointer' }}>{tr('Cancel', 'रद्द करें', 'रद्द करा')}</button>
              <button type="submit" className="btn-primary" style={{ padding: '7px 14px', fontWeight: 700, cursor: 'pointer' }}>{tr('Save', 'सहेजें', 'जतन करा')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
