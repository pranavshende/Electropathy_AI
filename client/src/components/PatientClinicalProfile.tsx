import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { DoctorPatientProfile } from '../types';
import { ConsultationDetailView } from './ConsultationDetailView';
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
} from 'lucide-react';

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
const PROFILE_TABS: Array<{ id: ProfileTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'history', label: 'Medical History' },
  { id: 'consultations', label: 'Consultations' },
  { id: 'treatments', label: 'Treatments & Medications' },
  { id: 'vitals', label: 'Vitals & Investigations' },
  { id: 'documents', label: 'Reports & Documents' },
  { id: 'ai_conversations', label: 'AI Conversations' },
  { id: 'followups', label: 'Follow-ups' },
];

export const PatientClinicalProfile: React.FC<PatientClinicalProfileProps> = ({
  patient,
  initialTab = 'overview',
  justRegistered = false,
  onBack,
  onRefresh,
  onAskAiAboutPatient,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileTab>(
    PROFILE_TABS.some((t) => t.id === initialTab) ? initialTab : 'overview'
  );
  const [consultations, setConsultations] = useState<any[]>([]);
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
          <ArrowLeft size={14} /> Patients
        </button>
        <span>/</span>
        <span style={{ fontWeight: 700, color: 'var(--text-main)' }}>{patient.fullName}</span>
      </div>

      {/* Archived Record Notice */}
      {isArchived && (
        <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#FEF3C7', border: '1px solid #F59E0B', color: '#92400E', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div style={{ fontSize: '0.84rem' }}>
            <strong>Archived Patient Record</strong> — New clinical updates are paused until restored.
            {patient.archiveReason && <span> Reason: {patient.archiveReason}</span>}
          </div>
          <button
            type="button"
            onClick={handleRestorePatient}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
          >
            <RotateCcw size={14} /> Restore Patient
          </button>
        </div>
      )}

      {/* Post-Registration Banner */}
      {justRegistered && !isArchived && (
        <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#DEF7EC', border: '1px solid #84E1BC', color: '#03543F', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.86rem' }}>
            <CheckCircle2 size={18} />
            <span>Patient registered ({patient.patientCode}). Ready to begin first clinical visit.</span>
          </div>
          <button
            type="button"
            onClick={handleStartConsultation}
            style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer', fontSize: '0.82rem' }}
          >
            + Start Consultation Now
          </button>
        </div>
      )}

      {/* Patient Header Card */}
      <div className="theme-card" style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '18px 20px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div>
          {editingDemo ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <input className="input-field" value={demoForm.fullName} onChange={(e) => setDemoForm({ ...demoForm, fullName: e.target.value })} placeholder="Full Name" style={{ width: '180px' }} />
              <input className="input-field" type="number" value={demoForm.age} onChange={(e) => setDemoForm({ ...demoForm, age: e.target.value })} placeholder="Age" style={{ width: '80px' }} />
              <input className="input-field" value={demoForm.phone} onChange={(e) => setDemoForm({ ...demoForm, phone: e.target.value })} placeholder="Phone" style={{ width: '140px' }} />
              <input className="input-field" value={demoForm.city} onChange={(e) => setDemoForm({ ...demoForm, city: e.target.value })} placeholder="City" style={{ width: '120px' }} />
              <button type="button" onClick={handleSaveDemo} style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Save size={14} /> Save Amendment
              </button>
              <button type="button" onClick={() => setEditingDemo(false)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', cursor: 'pointer' }}>
                Cancel
              </button>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800 }}>{patient.fullName}</h2>
                <span style={{ padding: '3px 10px', borderRadius: '999px', background: '#E6F4F1', color: '#0F766E', fontSize: '0.74rem', fontWeight: 800 }}>
                  {patient.patientCode}
                </span>
                {!isArchived && (
                  <button type="button" onClick={() => setEditingDemo(true)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748B' }} title="Amend basic info">
                    <Edit2 size={14} />
                  </button>
                )}
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                {patient.age ? `${patient.age} yrs` : 'Age unspecified'} • {patient.gender || 'Unspecified'} • {patient.phone || 'No phone'} • {patient.city || 'Location N/A'}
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
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 14px', borderRadius: '10px', border: 'none', background: '#157A8C', color: '#FFFFFF', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
            >
              <Stethoscope size={15} /> Start Consultation
            </button>
          )}
          {onAskAiAboutPatient && !isArchived && (
            <button
              type="button"
              onClick={() => onAskAiAboutPatient(patient.id, consultations[0]?.id || null)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 14px', borderRadius: '10px', border: 'none', background: '#0B2D3E', color: '#FFFFFF', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
            >
              <MessageSquareHeart size={15} /> Ask AI About Patient
            </button>
          )}
          <button
            type="button"
            disabled={downloadingPdf}
            onClick={handleDownloadPatientPdf}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 12px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
          >
            <Download size={14} /> {downloadingPdf ? 'Generating...' : 'Download Summary PDF'}
          </button>
          {!isArchived && (
            <button
              type="button"
              onClick={() => setShowArchiveModal(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '9px 12px', borderRadius: '10px', border: '1px solid #FECACA', background: '#FEF2F2', color: '#991B1B', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}
            >
              <Archive size={14} /> Archive
            </button>
          )}
        </div>
      </div>

      {/* Allergy Critical Alert Banner */}
      {patient.allergies && patient.allergies.length > 0 && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#FEF2F2', border: '1px solid #FECACA', color: '#991B1B', fontSize: '0.82rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertTriangle size={16} />
          <span>Known Allergies: {patient.allergies.map((a) => `${a.allergen} (${a.severity || 'moderate'})`).join(' • ')}</span>
        </div>
      )}

      {actionError && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#FEE2E2', color: '#991B1B', fontSize: '0.82rem' }}>{actionError}</div>}
      {actionSuccess && <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem' }}>{actionSuccess}</div>}

      {/* 8-Tab Horizontal Navigation Bar */}
      <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px' }}>
        {PROFILE_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            style={{
              padding: '8px 14px',
              borderRadius: '10px',
              border: '1px solid var(--border-medium)',
              background: activeTab === t.id ? '#0B2D3E' : 'var(--bg-surface)',
              color: activeTab === t.id ? '#FFFFFF' : 'var(--text-main)',
              fontWeight: 700,
              fontSize: '0.8rem',
              whiteSpace: 'nowrap',
              cursor: 'pointer',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {!isArchived && (
            <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <button type="button" onClick={handleStartConsultation} style={{ padding: '8px 14px', borderRadius: '8px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                Start Consultation
              </button>
              {onAskAiAboutPatient && (
                <button type="button" onClick={() => onAskAiAboutPatient(patient.id, consultations[0]?.id || null)} style={{ padding: '8px 14px', borderRadius: '8px', border: 'none', background: '#0B2D3E', color: '#FFF', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                  Ask AI About Patient
                </button>
              )}
              <button type="button" onClick={() => { setActiveTab('vitals'); setShowVitalsForm(true); }} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                Record Vitals
              </button>
              <button type="button" onClick={() => { setActiveTab('history'); setShowHistoryForm(true); }} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                Update Medical History
              </button>
              <button type="button" onClick={() => setActiveTab('documents')} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                Upload Report
              </button>
              <button type="button" onClick={() => setShowFollowUpModal(true)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                Schedule Follow-up
              </button>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
            <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <h4 style={{ margin: '0 0 8px', fontWeight: 800 }}>Clinical Snapshot</h4>
              <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div><strong>Allergies:</strong> {patient.allergies.length ? patient.allergies.map((a) => a.allergen).join(', ') : 'None reported'}</div>
                <div><strong>Active Conditions:</strong> {patient.medicalHistory.length ? patient.medicalHistory.map((h) => h.condition).join(', ') : 'None recorded'}</div>
                <div><strong>Current Meds:</strong> {patient.medications.length ? patient.medications.map((m) => `${m.medicationName} ${m.dosage || ''}`).join(', ') : 'None recorded'}</div>
                <div>
                  <strong>Latest Vitals:</strong>{' '}
                  {latestVitals
                    ? `BP ${latestVitals.bloodPressureSys || '-'}/${latestVitals.bloodPressureDia || '-'}, HR ${latestVitals.heartRate || '-'}, Temp ${latestVitals.temperatureC || '-'}°C, SpO2 ${latestVitals.spo2 || '-'}%, BMI ${latestVitals.bmi || '-'}`
                    : 'Not recorded yet'}
                </div>
              </div>
            </div>

            <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <h4 style={{ margin: '0 0 8px', fontWeight: 800 }}>Recent Consultations ({consultations.length})</h4>
              {consultations.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No visits yet.</div>
              ) : (
                consultations.slice(0, 4).map((c) => (
                  <div key={c.id} onClick={() => openConsultation(c.id)} style={{ padding: '7px 0', borderBottom: '1px solid var(--border-light)', cursor: 'pointer', fontSize: '0.8rem' }}>
                    <strong>{new Date(c.visitDate).toLocaleDateString()}</strong> — {c.chiefComplaint || 'Visit'} ({c.status})
                  </div>
                ))
              )}
            </div>

            <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <h4 style={{ margin: '0 0 8px', fontWeight: 800 }}>Upcoming Follow-ups ({followUps.length})</h4>
              {followUps.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No follow-ups scheduled.</div>
              ) : (
                followUps.slice(0, 4).map((f) => (
                  <div key={f.id} style={{ padding: '7px 0', borderBottom: '1px solid var(--border-light)', fontSize: '0.8rem' }}>
                    <strong>{new Date(f.scheduledDate).toLocaleDateString()} {f.scheduledTime || ''}</strong> — {f.purpose} ({f.status})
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
            <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h4 style={{ margin: 0, fontWeight: 800 }}>Conditions &amp; Family History ({patient.medicalHistory.length})</h4>
                {!isArchived && (
                  <button type="button" onClick={() => setShowHistoryForm(!showHistoryForm)} style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                    <Plus size={13} /> Add Condition
                  </button>
                )}
              </div>
              {showHistoryForm && (
                <form onSubmit={handleAddHistory} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', padding: '10px', background: 'var(--bg-page)', borderRadius: '10px' }}>
                  <input className="input-field" placeholder="Condition (e.g., Hypertension)" value={newHistory.condition} onChange={(e) => setNewHistory({ ...newHistory, condition: e.target.value })} required />
                  <select className="input-field" value={newHistory.status} onChange={(e) => setNewHistory({ ...newHistory, status: e.target.value })}>
                    <option value="current">Current</option>
                    <option value="historical">Historical</option>
                    <option value="family_history">Family History</option>
                    <option value="resolved">Resolved</option>
                  </select>
                  <button type="submit" style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>Save Condition</button>
                </form>
              )}
              {patient.medicalHistory.length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No medical history recorded.</div>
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
                            label: `Amend Condition: ${h.condition}`,
                            fields: { condition: h.condition, status: h.status, description: h.description || '' },
                          })
                        }
                        style={{ border: 'none', background: 'none', color: '#0F4C81', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer', alignSelf: 'flex-start' }}
                      >
                        Amend
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h4 style={{ margin: 0, fontWeight: 800 }}>Known Allergies ({patient.allergies.length})</h4>
                {!isArchived && (
                  <button type="button" onClick={() => setShowAllergyForm(!showAllergyForm)} style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                    <Plus size={13} /> Add Allergy
                  </button>
                )}
              </div>
              {showAllergyForm && (
                <form onSubmit={handleAddAllergy} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', padding: '10px', background: 'var(--bg-page)', borderRadius: '10px' }}>
                  <input className="input-field" placeholder="Allergen (e.g., Penicillin)" value={newAllergy.allergen} onChange={(e) => setNewAllergy({ ...newAllergy, allergen: e.target.value })} required />
                  <select className="input-field" value={newAllergy.severity} onChange={(e) => setNewAllergy({ ...newAllergy, severity: e.target.value })}>
                    <option value="mild">Mild</option>
                    <option value="moderate">Moderate</option>
                    <option value="severe">Severe</option>
                  </select>
                  <button type="submit" style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#DC2626', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>Save Allergy</button>
                </form>
              )}
              {patient.allergies.length === 0 ? (
                <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No known allergies recorded.</div>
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
                            label: `Amend Allergy: ${a.allergen}`,
                            fields: { allergen: a.allergen, severity: a.severity || 'moderate', reaction: a.reaction || '' },
                          })
                        }
                        style={{ border: 'none', background: 'none', color: '#0F4C81', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Amend
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Lifestyle Information */}
            <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <h4 style={{ margin: 0, fontWeight: 800 }}>Lifestyle Information</h4>
                {!isArchived && (
                  <button type="button" onClick={() => setShowLifestyleForm(!showLifestyleForm)} style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                    <Edit2 size={12} /> Update
                  </button>
                )}
              </div>
              {showLifestyleForm ? (
                <form onSubmit={handleSaveLifestyle} style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                  <input className="input-field" placeholder="Diet" value={lifestyleForm.diet} onChange={(e) => setLifestyleForm({ ...lifestyleForm, diet: e.target.value })} />
                  <input className="input-field" placeholder="Sleep Pattern" value={lifestyleForm.sleep} onChange={(e) => setLifestyleForm({ ...lifestyleForm, sleep: e.target.value })} />
                  <input className="input-field" placeholder="Physical Activity" value={lifestyleForm.physicalActivity} onChange={(e) => setLifestyleForm({ ...lifestyleForm, physicalActivity: e.target.value })} />
                  <input className="input-field" placeholder="Stress Factors" value={lifestyleForm.stressFactors} onChange={(e) => setLifestyleForm({ ...lifestyleForm, stressFactors: e.target.value })} />
                  <input className="input-field" placeholder="Substance Use" value={lifestyleForm.substanceUse} onChange={(e) => setLifestyleForm({ ...lifestyleForm, substanceUse: e.target.value })} />
                  <button type="submit" style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>Save Lifestyle</button>
                </form>
              ) : (
                <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <div><strong>Diet:</strong> {currentLifestyle?.diet || 'Not recorded'}</div>
                  <div><strong>Sleep:</strong> {currentLifestyle?.sleep || 'Not recorded'}</div>
                  <div><strong>Physical Activity:</strong> {currentLifestyle?.physicalActivity || 'Not recorded'}</div>
                  <div><strong>Stress Factors:</strong> {currentLifestyle?.stressFactors || 'Not recorded'}</div>
                  <div><strong>Substance Use:</strong> {currentLifestyle?.substanceUse || 'Not recorded'}</div>
                </div>
              )}
            </div>
          </div>

          {/* Merged Chronological Clinical History & Amendments Timeline */}
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
            <h4 style={{ margin: '0 0 10px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <History size={16} color="#0D9488" /> Chronological Clinical Timeline ({patient.timelineEvents.length})
            </h4>
            {patient.timelineEvents.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No timeline events yet.</div>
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
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <h4 style={{ margin: 0, fontWeight: 800 }}>Consultation Visits ({consultations.length})</h4>
              {!isArchived && (
                <button type="button" onClick={handleStartConsultation} style={{ padding: '8px 14px', borderRadius: '8px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}>
                  + New Consultation
                </button>
              )}
            </div>
            {consultations.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No consultations recorded yet.</div>
            ) : (
              consultations.map((c) => (
                <div key={c.id} style={{ padding: '12px', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '8px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div onClick={() => openConsultation(c.id)} style={{ cursor: 'pointer', flex: 1 }}>
                    <div style={{ fontWeight: 700 }}>{c.chiefComplaint || 'Clinical Consultation'}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {new Date(c.visitDate).toLocaleString()} • Outcome: {c.outcomeStatus}
                      {c.confirmedDiagnoses?.length ? ` • Dx: ${c.confirmedDiagnoses.map((d: any) => d.diagnosisName).join(', ')}` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ padding: '3px 9px', borderRadius: '999px', background: '#E0F2FE', color: '#0369A1', fontSize: '0.72rem', fontWeight: 700 }}>
                      {c.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => api.downloadConsultationReportPdf(c.id, `consultation-${patient.patientCode}-${c.id.slice(0, 6)}.pdf`)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      <Download size={12} /> PDF
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <h4 style={{ margin: '0 0 12px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ClipboardCheck size={16} color="#0F766E" /> Confirmed Diagnoses ({allConfirmedDiagnoses.length})
            </h4>
            {allConfirmedDiagnoses.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No confirmed diagnoses recorded across visits yet.</div>
            ) : (
              allConfirmedDiagnoses.map((d: any) => (
                <div key={d.id} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '8px', display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                  <div>
                    <div style={{ fontWeight: 800, color: '#047857' }}>{d.diagnosisName}</div>
                    {d.clinicalJustification && <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{d.clinicalJustification}</div>}
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Confirmed {new Date(d.confirmedAt).toLocaleDateString()}</div>
                  </div>
                  {!isArchived && (
                    <button
                      type="button"
                      onClick={() =>
                        setAmendModal({
                          entityType: 'confirmed_diagnosis',
                          entityId: d.id,
                          label: `Formal Diagnosis Amendment`,
                          fields: { diagnosisName: d.diagnosisName, clinicalJustification: d.clinicalJustification || '' },
                        })
                      }
                      style={{ border: 'none', background: 'none', color: '#0F4C81', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer', alignSelf: 'flex-start' }}
                    >
                      Amend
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
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
              <h4 style={{ margin: 0, fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Pill size={15} color="#0D9488" /> Medications ({patient.medications.length})
              </h4>
              {!isArchived && (
                <button type="button" onClick={() => setShowMedForm(!showMedForm)} style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                  <Plus size={13} /> Add Medication
                </button>
              )}
            </div>
            {showMedForm && (
              <form onSubmit={handleAddMed} style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px', padding: '10px', background: 'var(--bg-page)', borderRadius: '10px' }}>
                <input className="input-field" placeholder="Medication / Remedy Name" value={newMed.medicationName} onChange={(e) => setNewMed({ ...newMed, medicationName: e.target.value })} required />
                <input className="input-field" placeholder="Dosage (e.g., 500mg / D3)" value={newMed.dosage} onChange={(e) => setNewMed({ ...newMed, dosage: e.target.value })} />
                <input className="input-field" placeholder="Frequency (e.g., BID)" value={newMed.frequency} onChange={(e) => setNewMed({ ...newMed, frequency: e.target.value })} />
                <button type="submit" style={{ padding: '7px 12px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>Save Medication</button>
              </form>
            )}
            {patient.medications.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No active medications logged.</div>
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
                          label: `Amend Medication: ${m.medicationName}`,
                          fields: {
                            medicationName: m.medicationName,
                            dosage: m.dosage || '',
                            frequency: m.frequency || '',
                            medicationStatus: m.medicationStatus || 'current',
                          },
                        })
                      }
                      style={{ border: 'none', background: 'none', color: '#0F4C81', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      Amend
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
            <h4 style={{ margin: '0 0 10px', fontWeight: 800 }}>Doctor-Reviewed Treatment Plans ({allTreatmentPlans.length})</h4>
            {allTreatmentPlans.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No saved treatment plans yet.</div>
            ) : (
              allTreatmentPlans.map((tp: any) => (
                <div key={tp.id} style={{ padding: '10px', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '8px', fontSize: '0.8rem' }}>
                  <div style={{ fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                    <span>{new Date(tp.createdAt).toLocaleDateString()} • {tp.approvalStatus}</span>
                    {tp.approvedAt && <span style={{ color: '#047857', fontSize: '0.72rem' }}>Reviewed {new Date(tp.approvedAt).toLocaleDateString()}</span>}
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
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                <h4 style={{ margin: 0, fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <HeartPulse size={16} color="#0D9488" /> Vitals &amp; Trend Summary ({patient.clinicalObservations.length})
                </h4>
                {latestVitals && prevVitals && (
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '3px' }}>
                    Trend vs prior: BP {prevVitals.bloodPressureSys || '-'}/{prevVitals.bloodPressureDia || '-'} → {latestVitals.bloodPressureSys || '-'}/{latestVitals.bloodPressureDia || '-'} • Weight {prevVitals.weightKg || '-'}kg → {latestVitals.weightKg || '-'}kg
                  </div>
                )}
              </div>
              {!isArchived && (
                <button type="button" onClick={() => setShowVitalsForm(!showVitalsForm)} style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                  + Record Vitals
                </button>
              )}
            </div>

            {showVitalsForm && (
              <form onSubmit={handleAddVitals} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px', marginBottom: '14px', padding: '12px', background: 'var(--bg-page)', borderRadius: '10px' }}>
                <input className="input-field" type="number" placeholder="BP Sys" value={vitalsForm.bloodPressureSys} onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressureSys: e.target.value })} />
                <input className="input-field" type="number" placeholder="BP Dia" value={vitalsForm.bloodPressureDia} onChange={(e) => setVitalsForm({ ...vitalsForm, bloodPressureDia: e.target.value })} />
                <input className="input-field" type="number" placeholder="Pulse (bpm)" value={vitalsForm.heartRate} onChange={(e) => setVitalsForm({ ...vitalsForm, heartRate: e.target.value })} />
                <input className="input-field" type="number" step="0.1" placeholder="Temp (°C)" value={vitalsForm.temperatureC} onChange={(e) => setVitalsForm({ ...vitalsForm, temperatureC: e.target.value })} />
                <input className="input-field" type="number" placeholder="SpO2 (%)" value={vitalsForm.spo2} onChange={(e) => setVitalsForm({ ...vitalsForm, spo2: e.target.value })} />
                <input className="input-field" type="number" step="0.1" placeholder="Height (cm)" value={vitalsForm.heightCm} onChange={(e) => setVitalsForm({ ...vitalsForm, heightCm: e.target.value })} />
                <input className="input-field" type="number" step="0.1" placeholder="Weight (kg)" value={vitalsForm.weightKg} onChange={(e) => setVitalsForm({ ...vitalsForm, weightKg: e.target.value })} />
                <button type="submit" style={{ padding: '8px 12px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>Save Vitals</button>
              </form>
            )}

            {patient.clinicalObservations.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No vitals recorded yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {patient.clinicalObservations.map((v) => (
                  <div key={v.id} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-light)', fontSize: '0.82rem', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px' }}>
                    <div>
                      <strong>BP:</strong> {v.bloodPressureSys || '-'}/{v.bloodPressureDia || '-'} • <strong>Pulse:</strong> {v.heartRate || '-'} • <strong>Temp:</strong> {v.temperatureC || '-'}°C • <strong>SpO2:</strong> {v.spo2 || '-'}% • <strong>BMI:</strong> {v.bmi || '-'}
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
                              label: 'Amend Vital Measurement',
                              fields: {
                                bloodPressureSys: v.bloodPressureSys ? String(v.bloodPressureSys) : '',
                                bloodPressureDia: v.bloodPressureDia ? String(v.bloodPressureDia) : '',
                                heartRate: v.heartRate ? String(v.heartRate) : '',
                                temperatureC: v.temperatureC ? String(v.temperatureC) : '',
                                spo2: v.spo2 ? String(v.spo2) : '',
                              },
                            })
                          }
                          style={{ border: 'none', background: 'none', color: '#0F4C81', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                        >
                          Amend
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <h4 style={{ margin: '0 0 10px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <FlaskConical size={16} color="#0F4C81" /> Ordered &amp; Completed Investigations ({patientInvestigations.length})
            </h4>
            {patientInvestigations.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No investigations ordered yet. Order tests inside any Consultation.</div>
            ) : (
              patientInvestigations.map((inv: any) => (
                <div key={inv.id} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '8px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '8px', fontSize: '0.82rem' }}>
                  <div>
                    <strong>{inv.testName}</strong> <span style={{ color: 'var(--text-muted)' }}>({inv.urgency} • {inv.status})</span>
                    {inv.resultSummary && (
                      <div style={{ marginTop: '3px', color: '#0F766E', fontWeight: 600 }}>
                        Result: {inv.resultSummary} {inv.units || ''} {inv.referenceRange ? `(Ref: ${inv.referenceRange})` : ''}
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
                            label: `Update / Amend Investigation: ${inv.testName}`,
                            fields: {
                              status: inv.status,
                              urgency: inv.urgency,
                              resultSummary: inv.resultSummary || '',
                              units: inv.units || '',
                              referenceRange: inv.referenceRange || '',
                            },
                          })
                        }
                        style={{ border: 'none', background: 'none', color: '#0F4C81', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Update / Amend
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
        <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
          <h4 style={{ margin: '0 0 12px', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <FileText size={16} color="#0F4C81" /> Reports &amp; Clinical Documents ({patient.medicalDocuments.length})
          </h4>
          {!isArchived && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '14px', alignItems: 'center' }}>
              <select className="input-field" value={docType} onChange={(e) => setDocType(e.target.value)} style={{ width: '160px' }}>
                <option value="lab_report">Lab Report</option>
                <option value="prescription">Prior Prescription</option>
                <option value="discharge_summary">Discharge Summary</option>
                <option value="other">Other Clinical Document</option>
              </select>
              <input className="input-field" placeholder="Notes (optional)" value={docNotes} onChange={(e) => setDocNotes(e.target.value)} style={{ flex: 1, minWidth: '160px' }} />
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 14px', borderRadius: '10px', background: '#157A8C', color: '#FFFFFF', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer' }}>
                <Upload size={14} /> {uploadingDoc ? 'Uploading...' : 'Upload PDF / Image'}
                <input type="file" accept=".pdf,image/png,image/jpeg,image/webp" onChange={handleFileUpload} disabled={uploadingDoc} style={{ display: 'none' }} />
              </label>
            </div>
          )}
          {patient.medicalDocuments.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No reports uploaded yet.</div>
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
                      <Eye size={13} /> View / Download
                    </button>
                    {!isArchived && (
                      <button
                        type="button"
                        disabled={analyzingDocId === doc.id}
                        onClick={() => handleAnalyzeDocument(doc.id)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 12px', borderRadius: '8px', border: 'none', background: '#0B2D3E', color: '#FFFFFF', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}
                      >
                        {analyzingDocId === doc.id ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                        <span>{analyzingDocId === doc.id ? 'Analyzing...' : 'Analyze Report'}</span>
                      </button>
                    )}
                  </div>
                </div>
                {doc.aiAnalysisResult && (
                  <div style={{ padding: '10px', borderRadius: '8px', background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: '0.78rem' }}>
                    <div style={{ fontWeight: 800, color: '#0F4C81', marginBottom: '4px' }}>
                      AI Report Analysis ({doc.aiAnalysisResult.reportType || doc.documentType}) — Clinician Review Required
                    </div>
                    {doc.aiAnalysisResult.summary && <div style={{ marginBottom: '4px' }}>{doc.aiAnalysisResult.summary}</div>}
                    {Array.isArray(doc.aiAnalysisResult.flaggedValues) && doc.aiAnalysisResult.flaggedValues.length > 0 && (
                      <div style={{ color: '#991B1B', fontWeight: 600 }}>
                        Flagged: {doc.aiAnalysisResult.flaggedValues.join('; ')}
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
        <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h4 style={{ margin: 0, fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <MessageSquareHeart size={16} color="#0D9488" /> Patient AI Conversations ({aiConversations.length})
            </h4>
            {onAskAiAboutPatient && !isArchived && (
              <button type="button" onClick={() => onAskAiAboutPatient(patient.id, consultations[0]?.id || null)} style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#0B2D3E', color: '#FFF', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                + New Patient Conversation
              </button>
            )}
          </div>
          {aiConversations.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No patient-specific AI conversations yet.</div>
          ) : (
            aiConversations.map((c) => (
              <div key={c.id} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>{c.title || 'Consultation AI Thread'}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{new Date(c.updatedAt).toLocaleString()}</div>
                </div>
                {c.consultationId && (
                  <button type="button" onClick={() => openConsultation(c.consultationId)} style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}>
                    Resume Consultation
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 8: FOLLOW-UPS */}
      {activeTab === 'followups' && (
        <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h4 style={{ margin: 0, fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <CalendarClock size={16} color="#0D9488" /> Follow-ups &amp; Appointments ({followUps.length})
            </h4>
            {!isArchived && (
              <button type="button" onClick={() => setShowFollowUpModal(true)} style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#157A8C', color: '#FFF', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}>
                + Schedule Follow-up
              </button>
            )}
          </div>
          {followUps.length === 0 ? (
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No follow-ups scheduled for this patient.</div>
          ) : (
            followUps.map((f) => (
              <div key={f.id} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-light)', marginBottom: '8px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '0.82rem' }}>
                <div>
                  <strong>{new Date(f.scheduledDate).toLocaleDateString()} {f.scheduledTime || ''}</strong> — {f.purpose}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ padding: '3px 8px', borderRadius: '999px', background: '#E0F2FE', color: '#0369A1', fontSize: '0.72rem', fontWeight: 700 }}>
                    {f.status}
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
                        Complete
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.updateAppointment(f.id, { status: 'cancelled' });
                          await loadExtendedData();
                        }}
                        style={{ padding: '4px 8px', borderRadius: '6px', border: '1px solid #FECACA', background: '#FEE2E2', color: '#991B1B', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        Cancel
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
          <form onSubmit={handleArchiveSubmit} onClick={(e) => e.stopPropagation()} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '16px', padding: '20px', width: '100%', maxWidth: '420px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#991B1B' }}>Archive Patient Record</h3>
            <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              Archiving removes {patient.fullName} from active patient searches while preserving all consultations, lab documents, and AI history.
            </p>
            <input
              required
              minLength={3}
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              placeholder="Reason for archive (e.g., Duplicate record, inactive patient)"
              className="input-field"
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setShowArchiveModal(false)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', cursor: 'pointer' }}>Cancel</button>
              <button type="submit" disabled={archiving} style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#DC2626', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                {archiving ? 'Archiving...' : 'Confirm Archive'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Audited Amendment Modal */}
      {amendModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 95, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setAmendModal(null)}>
          <form onSubmit={handleAmendSubmit} onClick={(e) => e.stopPropagation()} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '16px', padding: '20px', width: '100%', maxWidth: '460px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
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
              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, marginBottom: '3px' }}>Clinical Reason for Amendment *</label>
              <input
                required
                minLength={3}
                className="input-field"
                value={amendReason}
                onChange={(e) => setAmendReason(e.target.value)}
                placeholder="Reason for correction (audit-logged)"
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setAmendModal(null)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', cursor: 'pointer' }}>Cancel</button>
              <button type="submit" disabled={amending} style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#0F4C81', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>
                {amending ? 'Recording...' : 'Save Amendment'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Follow-Up Modal */}
      {showFollowUpModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setShowFollowUpModal(false)}>
          <form onSubmit={handleScheduleFollowUp} onClick={(e) => e.stopPropagation()} className="theme-card" style={{ background: '#FFFFFF', borderRadius: '16px', padding: '20px', width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>Schedule Follow-up: {patient.fullName}</h3>
            <input type="date" value={followUpForm.scheduledDate} onChange={(e) => setFollowUpForm({ ...followUpForm, scheduledDate: e.target.value })} required className="input-field" />
            <input type="time" value={followUpForm.scheduledTime} onChange={(e) => setFollowUpForm({ ...followUpForm, scheduledTime: e.target.value })} className="input-field" />
            <input value={followUpForm.purpose} onChange={(e) => setFollowUpForm({ ...followUpForm, purpose: e.target.value })} placeholder="Follow-up purpose" required className="input-field" />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setShowFollowUpModal(false)} style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', cursor: 'pointer' }}>Cancel</button>
              <button type="submit" style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, cursor: 'pointer' }}>Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
