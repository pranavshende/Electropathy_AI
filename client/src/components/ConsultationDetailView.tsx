import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';
import { ConsultationDetail } from '../types';
import { ClinicalCopilotPanel } from './ClinicalCopilotPanel';
import { OptimizedElectropathyProtocol } from './FourBottleProtocolCard';
import { useTheme } from './ThemeContext';
import {
  ArrowLeft,
  Save,
  CheckCircle2,
  Printer,
  Download,
  Calendar,
  FlaskConical,
  Pill,
  Stethoscope,
  Plus,
  ShieldCheck,
  AlertTriangle,
  HeartPulse,
  Sun,
  Moon,
  Clock,
  RefreshCw,
} from 'lucide-react';

interface ConsultationDetailViewProps {
  consultation: ConsultationDetail;
  onBack: () => void;
  onRefresh: () => Promise<void>;
}

export const ConsultationDetailView: React.FC<ConsultationDetailViewProps> = ({
  consultation,
  onBack,
  onRefresh,
}) => {
  const { theme, toggleTheme } = useTheme();
  const [mobileTab, setMobileTab] = useState<'patient' | 'copilot' | 'docs'>('copilot');

  const [chiefComplaint, setChiefComplaint] = useState(consultation.chiefComplaint || '');
  const [clinicalNotes, setClinicalNotes] = useState(consultation.clinicalNotes || '');
  const [provisionalDx, setProvisionalDx] = useState(consultation.provisionalDiagnosis || '');
  const [outcomeStatus, setOutcomeStatus] = useState(consultation.outcomeStatus || 'ongoing');
  const [status, setStatus] = useState(consultation.status || 'in_progress');
  const [version, setVersion] = useState<number>(consultation.version || 1);
  const [saving, setSaving] = useState(false);

  const hasInitialIntake =
    Boolean(consultation.clinicalNotes?.trim()) ||
    Boolean(consultation.clinicalObservations?.[0] || consultation.patient.clinicalObservations?.[0]);
  const [showIntakeStep, setShowIntakeStep] = useState<boolean>(!hasInitialIntake);
  const [quickBpSys, setQuickBpSys] = useState('');
  const [quickBpDia, setQuickBpDia] = useState('');
  const [quickHr, setQuickHr] = useState('');
  const [quickTemp, setQuickTemp] = useState('');
  const [quickSpo2, setQuickSpo2] = useState('');
  const [savingIntake, setSavingIntake] = useState(false);

  // Autosave status tracking (in-memory only; never writes PHI to browser storage)
  const [autosaveState, setAutosaveState] = useState<'idle' | 'saving' | 'saved' | 'error' | 'conflict'>('idle');
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(
    consultation.lastAutosavedAt ? new Date(consultation.lastAutosavedAt).toLocaleTimeString() : null
  );
  const lastSavedSnapshotRef = useRef(
    JSON.stringify({
      chiefComplaint: consultation.chiefComplaint || '',
      clinicalNotes: consultation.clinicalNotes || '',
      provisionalDx: consultation.provisionalDiagnosis || '',
      outcomeStatus: consultation.outcomeStatus || 'ongoing',
    })
  );

  // Sync local state when parent consultation refreshes
  useEffect(() => {
    setVersion(consultation.version || 1);
  }, [consultation.version]);

  const currentSnapshot = JSON.stringify({ chiefComplaint, clinicalNotes, provisionalDx, outcomeStatus });
  const isDirty = currentSnapshot !== lastSavedSnapshotRef.current;

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  // Debounced automatic draft saving (never auto-completes status or approves AI drafts)
  useEffect(() => {
    if (!isDirty || saving) return;

    const timer = setTimeout(async () => {
      setAutosaveState('saving');
      let attempt = 0;
      while (attempt < 2) {
        try {
          const res = await api.updateConsultation(consultation.id, {
            chiefComplaint,
            clinicalNotes,
            provisionalDiagnosis: provisionalDx,
            outcomeStatus,
            expectedVersion: version,
            isAutosave: true,
          });
          if (res.success && res.consultation) {
            lastSavedSnapshotRef.current = currentSnapshot;
            setVersion(res.consultation.version || version + 1);
            setLastSavedAt(new Date().toLocaleTimeString());
            setAutosaveState('saved');
            return;
          }
          if (res.code === 'CONFLICT_VERSION_MISMATCH') {
            setAutosaveState('conflict');
            return;
          }
          break;
        } catch {
          attempt++;
          if (attempt < 2) await new Promise((r) => setTimeout(r, 800));
        }
      }
      setAutosaveState('error');
    }, 1500);

    return () => clearTimeout(timer);
  }, [chiefComplaint, clinicalNotes, provisionalDx, outcomeStatus, isDirty, saving, consultation.id, version, currentSnapshot]);

  // Confirmed Diagnosis
  const [confirmDxName, setConfirmDxName] = useState('');
  const [confirmDxJustification, setConfirmDxJustification] = useState('');

  // Treatment Plan Builder
  const [planItems, setPlanItems] = useState<
    { category: string; itemName: string; remedyCode: string; dilution: string; dosage: string; frequency: string; duration: string }[]
  >([
    { category: 'electropathy_remedy', itemName: '', remedyCode: '', dilution: 'D3', dosage: '5 drops', frequency: 'TID', duration: '7 days' },
  ]);
  const [modReason, setModReason] = useState('');
  const [monitoringNotes, setMonitoringNotes] = useState('');

  // Investigations
  const [testName, setTestName] = useState('');
  const [testRationale, setTestRationale] = useState('');
  const [testUrgency, setTestUrgency] = useState<'routine' | 'urgent' | 'immediate'>('routine');
  const [editingInvId, setEditingInvId] = useState<string | null>(null);
  const [invEditForm, setInvEditForm] = useState({
    status: 'completed',
    urgency: 'routine',
    resultSummary: '',
    units: '',
    referenceRange: '',
    amendmentReason: '',
  });

  // Follow-up
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpPurpose, setFollowUpPurpose] = useState('');

  // Report Preview & Feedback
  const [reportData, setReportData] = useState<any | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const latestVitals = consultation.clinicalObservations[0] || consultation.patient.clinicalObservations?.[0];

  const handleSaveConsultation = async () => {
    setSaving(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await api.updateConsultation(consultation.id, {
        chiefComplaint,
        clinicalNotes,
        provisionalDiagnosis: provisionalDx,
        outcomeStatus,
        status,
        expectedVersion: version,
      });
      if (res.success) {
        lastSavedSnapshotRef.current = currentSnapshot;
        setVersion(res.consultation?.version || version + 1);
        setLastSavedAt(new Date().toLocaleTimeString());
        setAutosaveState('saved');
        setFeedback('Consultation notes & status saved.');
        await onRefresh();
      } else if (res.code === 'CONFLICT_VERSION_MISMATCH') {
        setAutosaveState('conflict');
        setErrorMsg(res.message || 'Another tab updated this consultation. Click Reload Latest to sync.');
      } else {
        setErrorMsg(res.message || 'Failed to save consultation.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDiagnosis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmDxName.trim()) return;
    setErrorMsg(null);
    const res = await api.confirmDiagnosis(consultation.id, {
      diagnosisName: confirmDxName.trim(),
      clinicalJustification: confirmDxJustification.trim() || undefined,
    });
    if (res.success) {
      setConfirmDxName('');
      setConfirmDxJustification('');
      setFeedback('Confirmed diagnosis recorded.');
      await onRefresh();
    } else {
      setErrorMsg(res.message || 'Unable to confirm diagnosis.');
    }
  };

  const handleAdoptProtocol = (protocol: OptimizedElectropathyProtocol) => {
    const adopted = protocol.bottles.map((b) => ({
      category: 'electropathy_remedy',
      itemName: `${b.bottleName}: ${b.remedies.map((r) => `${r.code} (${r.name})`).join(' + ')}`,
      remedyCode: b.remedies.map((r) => r.code).join(','),
      dilution: b.recommendedDilution,
      dosage: b.dosageSchedule,
      frequency: b.electricity ? `w/ ${b.electricity.code}` : 'Per protocol',
      duration: '14 days',
    }));
    if (adopted.length > 0) {
      setPlanItems(adopted);
      setMobileTab('docs');
      setFeedback(`Loaded ${protocol.optionLabel} into Treatment Plan for clinical review & approval.`);
    }
  };

  const handleSaveTreatmentPlan = async (approvalStatus: 'doctor_approved' | 'doctor_modified' | 'rejected' | 'ai_draft') => {
    const validItems = planItems.filter((i) => i.itemName.trim());
    if (validItems.length === 0) {
      setErrorMsg('Add at least one treatment item before saving.');
      return;
    }
    if ((approvalStatus === 'rejected' || approvalStatus === 'doctor_modified') && !modReason.trim()) {
      setErrorMsg('Please enter a brief clinical reason for modifying or rejecting the treatment plan.');
      return;
    }

    setErrorMsg(null);
    const res = await api.saveTreatmentPlan(consultation.id, {
      approvalStatus,
      doctorModificationReason: modReason.trim() || undefined,
      monitoringNotes: monitoringNotes.trim() || undefined,
      items: validItems.map((i) => ({
        ...i,
        doctorAction:
          approvalStatus === 'rejected' ? 'rejected' : approvalStatus === 'doctor_modified' ? 'modified' : 'accepted',
      })),
    });
    if (res.success) {
      setModReason('');
      setFeedback(`Treatment plan saved as ${approvalStatus.replace(/_/g, ' ')}.`);
      await onRefresh();
    } else {
      setErrorMsg(res.message || 'Unable to save treatment plan.');
    }
  };

  const handleAddInvestigation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testName.trim()) return;
    setErrorMsg(null);
    const res = await api.addInvestigation(consultation.id, {
      testName: testName.trim(),
      rationale: testRationale.trim() || undefined,
      urgency: testUrgency,
    });
    if (res.success) {
      setTestName('');
      setTestRationale('');
      setTestUrgency('routine');
      setFeedback('Investigation ordered.');
      await onRefresh();
    } else {
      setErrorMsg(res.message || 'Unable to order investigation.');
    }
  };

  const handleSaveInvestigationResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvId) return;
    setErrorMsg(null);
    const res = await api.updateInvestigation(consultation.id, editingInvId, invEditForm);
    if (res.success) {
      setEditingInvId(null);
      setFeedback('Investigation status and results saved.');
      await onRefresh();
    } else {
      setErrorMsg(res.message || 'Unable to update investigation.');
    }
  };

  const handleScheduleFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!followUpDate || !followUpPurpose.trim()) return;
    const res = await api.scheduleFollowUp(consultation.id, {
      scheduledDate: followUpDate,
      purpose: followUpPurpose.trim(),
    });
    if (res.success) {
      setFollowUpDate('');
      setFollowUpPurpose('');
      setFeedback('Follow-up scheduled.');
      await onRefresh();
    }
  };

  const handleGenerateReport = async () => {
    const res = await api.getConsultationReport(consultation.id);
    if (res.success) {
      setReportData(res.report);
    }
  };

  const handleCompleteIntakeStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chiefComplaint.trim() && !clinicalNotes.trim()) {
      setErrorMsg('Please enter the primary complaint or symptoms & exam notes first.');
      return;
    }
    setSavingIntake(true);
    setErrorMsg(null);
    try {
      const updRes = await api.updateConsultation(consultation.id, {
        chiefComplaint: chiefComplaint.trim(),
        clinicalNotes: clinicalNotes.trim(),
        provisionalDiagnosis: provisionalDx.trim(),
        outcomeStatus,
        expectedVersion: version,
      });
      if (updRes.success && updRes.consultation) {
        lastSavedSnapshotRef.current = JSON.stringify({
          chiefComplaint: chiefComplaint.trim(),
          clinicalNotes: clinicalNotes.trim(),
          provisionalDx: provisionalDx.trim(),
          outcomeStatus,
        });
        setVersion(updRes.consultation.version || version + 1);
      }

      if (quickBpSys || quickBpDia || quickHr || quickTemp || quickSpo2) {
        await api.recordPatientVitals(consultation.patient.id, {
          consultationId: consultation.id,
          bloodPressureSys: quickBpSys ? Number(quickBpSys) : undefined,
          bloodPressureDia: quickBpDia ? Number(quickBpDia) : undefined,
          heartRate: quickHr ? Number(quickHr) : undefined,
          temperatureC: quickTemp ? Number(quickTemp) : undefined,
          spo2: quickSpo2 ? Number(quickSpo2) : undefined,
        });
        setQuickBpSys('');
        setQuickBpDia('');
        setQuickHr('');
        setQuickTemp('');
        setQuickSpo2('');
      }

      await onRefresh();
      setShowIntakeStep(false);
      setMobileTab('copilot');
      setFeedback('Step 1 Clinical Intake saved — ready for AI Differential Analysis.');
    } catch {
      setErrorMsg('Unable to save Step 1 intake details.');
    } finally {
      setSavingIntake(false);
    }
  };

  const handleBackClick = () => {
    if (isDirty && !window.confirm('You have unsaved draft changes. Leave consultation anyway?')) {
      return;
    }
    onBack();
  };

  return (
    <div style={{ width: '100%', maxWidth: '1540px', margin: '0 auto' }}>
      {/* Sticky Top Workspace Bar */}
      <div
        className="theme-card"
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '14px',
          border: '1px solid #E2E8F0',
          padding: '12px 16px',
          marginBottom: '12px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
          position: 'sticky',
          top: 8,
          zIndex: 20,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleBackClick}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '6px 11px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-subtle)',
              color: 'var(--text-main)',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '0.78rem',
            }}
          >
            <ArrowLeft size={14} /> Back
          </button>

          <div>
            <div className="font-editorial" style={{ fontWeight: 600, fontSize: '1.22rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span>{consultation.patient.fullName}</span>
              <span className="classic-badge font-mono-clinical" style={{ color: 'var(--primary)', fontWeight: 700 }}>
                {consultation.patient.patientCode}
              </span>
            </div>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginTop: '2px' }}>
              <span>
                {[consultation.patient.age ? `${consultation.patient.age}y` : null, consultation.patient.gender, `Status: ${consultation.status}`]
                  .filter(Boolean)
                  .join(' • ')}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                <Clock size={11} />
                {autosaveState === 'saving'
                  ? 'Saving draft...'
                  : autosaveState === 'conflict'
                    ? 'Conflict detected'
                    : autosaveState === 'error'
                      ? 'Unable to autosave'
                      : lastSavedAt
                        ? `Saved at ${lastSavedAt}`
                        : 'Draft synced'}
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          {autosaveState === 'conflict' && (
            <button
              type="button"
              onClick={() => onRefresh()}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '7px 11px', borderRadius: '8px', border: '1px solid #F59E0B', background: '#FEF3C7', color: '#92400E', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}
            >
              <RefreshCw size={13} /> Reload Latest
            </button>
          )}
          <button
            type="button"
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            onClick={toggleTheme}
            style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-subtle)', color: 'var(--text-main)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}
          >
            {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          </button>
          <button
            type="button"
            onClick={handleGenerateReport}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', cursor: 'pointer', fontWeight: 700, fontSize: '0.78rem' }}
          >
            <Printer size={14} /> Report
          </button>
          <button
            type="button"
            onClick={() => api.downloadConsultationReportPdf(consultation.id, `consultation-${consultation.patient.patientCode}.pdf`)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', cursor: 'pointer', fontWeight: 700, fontSize: '0.78rem' }}
          >
            <Download size={14} /> PDF
          </button>
          <button
            type="button"
            onClick={handleSaveConsultation}
            disabled={saving}
            className="btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '0.78rem' }}
          >
            <Save size={14} /> {saving ? 'Saving...' : 'Save Consultation'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div style={{ backgroundColor: '#FEE2E2', border: '1px solid #FCA5A5', color: '#991B1B', padding: '9px 14px', borderRadius: '10px', marginBottom: '10px', fontSize: '0.78rem' }}>
          {errorMsg}
        </div>
      )}

      {feedback && (
        <div style={{ backgroundColor: '#DEF7EC', border: '1px solid #84E1BC', color: '#03543F', padding: '9px 14px', borderRadius: '10px', marginBottom: '10px', fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <CheckCircle2 size={14} />
          <span>{feedback}</span>
        </div>
      )}

      {/* Guided 3-Step Clinical Flow Header */}
      {(() => {
        const step1Done = Boolean(clinicalNotes.trim() || latestVitals || consultation.patient.medicalHistory.length > 0);
        const step3Done = consultation.confirmedDiagnoses.length > 0 || consultation.treatmentPlans.length > 0;
        return (
          <div
            className="theme-card"
            style={{
              background: '#FFFFFF',
              borderRadius: '12px',
              border: '1px solid #E2E8F0',
              padding: '10px 14px',
              marginBottom: '12px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              fontSize: '0.76rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span className="classic-badge font-mono-clinical" style={{ color: step1Done ? 'var(--success)' : 'var(--warning)', borderColor: step1Done ? 'var(--success)' : 'var(--warning)', background: step1Done ? 'var(--success-light)' : 'var(--warning-light)', fontWeight: 600 }}>
                {step1Done ? '01 Clinical Intake ✓' : '01 Clinical Intake'}
              </span>
              <span style={{ color: 'var(--text-light)' }}>—</span>
              <span className="classic-badge font-mono-clinical" style={{ color: step1Done ? 'var(--primary)' : 'var(--text-muted)', fontWeight: 600 }}>
                02 Clinical Assessment
              </span>
              <span style={{ color: 'var(--text-light)' }}>—</span>
              <span className="classic-badge font-mono-clinical" style={{ color: step3Done ? 'var(--success)' : 'var(--text-muted)', background: step3Done ? 'var(--success-light)' : 'var(--bg-elevated)', fontWeight: 600 }}>
                {step3Done ? '03 Diagnosis & Plan ✓' : '03 Diagnosis & Plan'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowIntakeStep((v) => !v)}
              style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#F8FAFC', color: '#0F4C81', fontWeight: 700, fontSize: '0.72rem', cursor: 'pointer' }}
            >
              {showIntakeStep ? 'Hide Step 1 Form' : 'Update Step 1 Symptoms & Vitals'}
            </button>
          </div>
        );
      })()}

      {/* Prominent Step 1 Intake Gate Form */}
      {showIntakeStep && (
        <form
          onSubmit={handleCompleteIntakeStep}
          className="theme-card"
          style={{
            background: '#F0F9FF',
            border: '1px solid #7DD3FC',
            borderRadius: '14px',
            padding: '16px',
            marginBottom: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#0C4A6E' }}>
                Step 1: Patient Presenting Symptoms, History &amp; Baseline Vitals
              </div>
              <div style={{ fontSize: '0.76rem', color: '#0369A1' }}>
                Capture presenting complaints, onset/duration, and vitals first so clinical analysis is grounded in real patient data.
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#0C4A6E', marginBottom: '4px' }}>
                Chief Complaint *
              </label>
              <input
                className="input-field"
                placeholder="e.g., Frontal headache & low fever"
                value={chiefComplaint}
                onChange={(e) => setChiefComplaint(e.target.value)}
                required
                style={{ width: '100%' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#0C4A6E', marginBottom: '4px' }}>
                Symptoms, Onset/Duration &amp; Exam Findings *
              </label>
              <textarea
                className="input-field"
                rows={2}
                placeholder="e.g., Throbbing headache x 3 days, mild photophobia, evening fever 37.9°C, no vomiting"
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
                required
                style={{ width: '100%', height: 'auto', padding: '8px' }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '8px' }}>
            <input className="input-field" type="number" placeholder="BP Sys (mmHg)" value={quickBpSys} onChange={(e) => setQuickBpSys(e.target.value)} />
            <input className="input-field" type="number" placeholder="BP Dia (mmHg)" value={quickBpDia} onChange={(e) => setQuickBpDia(e.target.value)} />
            <input className="input-field" type="number" placeholder="Pulse (bpm)" value={quickHr} onChange={(e) => setQuickHr(e.target.value)} />
            <input className="input-field" type="number" step="0.1" placeholder="Temp (°C)" value={quickTemp} onChange={(e) => setQuickTemp(e.target.value)} />
            <input className="input-field" type="number" placeholder="SpO2 (%)" value={quickSpo2} onChange={(e) => setQuickSpo2(e.target.value)} />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setShowIntakeStep(false)}
              style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid #94A3B8', background: '#FFFFFF', color: '#334155', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}
            >
              Skip for Now
            </button>
            <button
              type="submit"
              disabled={savingIntake}
              className="btn-primary"
              style={{ padding: '7px 16px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 700 }}
            >
              {savingIntake ? 'Saving Details...' : 'Save Clinical Details & Proceed →'}
            </button>
          </div>
        </form>
      )}

      {/* Mobile (< 1024px) 3-Tab Switcher */}
      <div className="consultation-mobile-tabs">
        {[
          { id: 'patient', label: 'Patient Info' },
          { id: 'copilot', label: 'AI Assistant' },
          { id: 'docs', label: 'Docs & Plan' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMobileTab(t.id as any)}
            style={{
              flex: 1,
              padding: '8px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium)',
              background: mobileTab === t.id ? '#0F4C81' : 'var(--bg-surface)',
              color: mobileTab === t.id ? '#FFFFFF' : 'var(--text-main)',
              fontWeight: 700,
              fontSize: '0.76rem',
              cursor: 'pointer',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 3-PANEL DESKTOP WORKSPACE (25% | 45% | 30%) */}
      <div className="consultation-3panel">
        {/* LEFT PANEL (25%): Patient Summary */}
        <div
          className={`theme-card ${mobileTab !== 'patient' ? 'consultation-panel-hidden-mobile' : ''}`}
          style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '80vh', overflowY: 'auto' }}
        >
          <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#0F4C81' }}>Patient Clinical Context</div>

          <div style={{ padding: '10px', borderRadius: '10px', background: consultation.patient.allergies.length ? '#FEF2F2' : 'var(--bg-subtle)', border: '1px solid #FECACA' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 800, fontSize: '0.76rem', color: '#991B1B' }}>
              <AlertTriangle size={13} /> Allergies ({consultation.patient.allergies.length})
            </div>
            <div style={{ fontSize: '0.75rem', marginTop: '4px', color: '#7F1D1D' }}>
              {consultation.patient.allergies.length > 0
                ? consultation.patient.allergies.map((a) => `${a.allergen} (${a.severity || 'moderate'})`).join(', ')
                : 'No known allergies'}
            </div>
          </div>

          <div style={{ padding: '10px', borderRadius: '10px', background: 'var(--bg-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 800, fontSize: '0.76rem', marginBottom: '4px' }}>
              <HeartPulse size={13} color="#DC2626" /> Latest Vitals
            </div>
            {latestVitals ? (
              <div style={{ fontSize: '0.74rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px' }}>
                <div>BP: {latestVitals.bloodPressureSys || '—'}/{latestVitals.bloodPressureDia || '—'}</div>
                <div>HR: {latestVitals.heartRate || '—'} bpm</div>
                <div>Temp: {latestVitals.temperatureC || '—'}°C</div>
                <div>SpO2: {latestVitals.spo2 || '—'}%</div>
              </div>
            ) : (
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>No vitals recorded yet.</div>
            )}
          </div>

          <div>
            <div style={{ fontWeight: 800, fontSize: '0.76rem', marginBottom: '4px' }}>
              Medical History ({consultation.patient.medicalHistory.length})
            </div>
            {consultation.patient.medicalHistory.length === 0 ? (
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>None recorded.</div>
            ) : (
              consultation.patient.medicalHistory.map((h) => (
                <div key={h.id} style={{ fontSize: '0.74rem', padding: '5px 8px', borderRadius: '6px', background: 'var(--bg-subtle)', marginBottom: '4px' }}>
                  <strong>{h.condition}</strong> ({h.status})
                </div>
              ))
            )}
          </div>

          <div>
            <div style={{ fontWeight: 800, fontSize: '0.76rem', marginBottom: '4px' }}>
              Medications ({consultation.patient.medications.length})
            </div>
            {consultation.patient.medications.length === 0 ? (
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>None recorded.</div>
            ) : (
              consultation.patient.medications.map((m) => (
                <div key={m.id} style={{ fontSize: '0.74rem', padding: '5px 8px', borderRadius: '6px', background: 'var(--bg-subtle)', marginBottom: '4px' }}>
                  <strong>{m.medicationName}</strong> {m.dosage || ''}
                </div>
              ))
            )}
          </div>
        </div>

        {/* CENTER PANEL (45%): AI Assistant */}
        <div className={mobileTab !== 'copilot' ? 'consultation-panel-hidden-mobile' : ''}>
          <ClinicalCopilotPanel
            mode="patient_consultation"
            consultationId={consultation.id}
            patientLabel={`${consultation.patient.fullName} (${consultation.patient.patientCode})`}
            patientDocuments={consultation.patient.medicalDocuments}
            onClinicalDataChanged={onRefresh}
            onAdoptProtocol={handleAdoptProtocol}
            intakeIncomplete={!clinicalNotes.trim() && !latestVitals && consultation.patient.medicalHistory.length === 0}
            onOpenIntakeStep={() => setShowIntakeStep(true)}
          />
        </div>

        {/* RIGHT PANEL (30%): Clinical Notes, Confirmed Dx, Treatment Plan, Investigations, Follow-Up */}
        <div
          className={mobileTab !== 'docs' ? 'consultation-panel-hidden-mobile' : ''}
          style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '80vh', overflowY: 'auto' }}
        >
          {/* Clinical Notes */}
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '14px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.86rem', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Stethoscope size={15} color="#0284C7" /> Clinical Notes &amp; Outcome
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <input className="input-field" placeholder="Chief Complaint" value={chiefComplaint} onChange={(e) => setChiefComplaint(e.target.value)} />
              <textarea
                className="input-field"
                rows={3}
                placeholder="Clinical notes & exam findings"
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
                style={{ height: 'auto', padding: '8px' }}
              />
              <input className="input-field" placeholder="Provisional Diagnosis" value={provisionalDx} onChange={(e) => setProvisionalDx(e.target.value)} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                <select className="input-field" value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="draft">Draft</option>
                  <option value="in_progress">In Progress</option>
                  <option value="follow_up_required">Follow-up Required</option>
                  <option value="completed">Completed</option>
                </select>
                <select className="input-field" value={outcomeStatus} onChange={(e) => setOutcomeStatus(e.target.value)}>
                  <option value="ongoing">Ongoing</option>
                  <option value="improved">Improved</option>
                  <option value="resolved">Resolved</option>
                  <option value="unchanged">Unchanged</option>
                  <option value="worsened">Worsened</option>
                </select>
              </div>
            </div>
          </div>

          {/* Confirmed Diagnosis */}
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '14px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.86rem', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldCheck size={15} color="#059669" /> Confirmed Diagnoses ({consultation.confirmedDiagnoses.length})
            </div>
            {consultation.confirmedDiagnoses.map((dx) => (
              <div key={dx.id} style={{ padding: '7px 10px', borderRadius: '8px', background: '#ECFDF5', border: '1px solid #A7F3D0', marginBottom: '6px', fontSize: '0.76rem' }}>
                <strong style={{ color: '#065F46' }}>{dx.diagnosisName}</strong>
                <div style={{ color: '#64748B', fontSize: '0.68rem' }}>Clinician Confirmed • {new Date(dx.confirmedAt).toLocaleDateString()}</div>
              </div>
            ))}
            <form onSubmit={handleConfirmDiagnosis} style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
              <input className="input-field" placeholder="Final Confirmed Diagnosis" value={confirmDxName} onChange={(e) => setConfirmDxName(e.target.value)} required />
              <input className="input-field" placeholder="Clinical justification (optional)" value={confirmDxJustification} onChange={(e) => setConfirmDxJustification(e.target.value)} />
              <button type="submit" className="btn-primary" style={{ alignSelf: 'flex-start', padding: '6px 12px', fontSize: '0.76rem' }}>
                Confirm Diagnosis
              </button>
            </form>
          </div>

          {/* Treatment Plan Review (Approve / Modify / Reject / Save Draft) */}
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '14px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.86rem', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Pill size={15} color="#0F4C81" /> Treatment Plan ({consultation.treatmentPlans.length})
            </div>
            {consultation.treatmentPlans.map((plan) => (
              <div key={plan.id} style={{ padding: '8px', borderRadius: '8px', background: 'var(--bg-subtle)', marginBottom: '8px', fontSize: '0.74rem' }}>
                <div style={{ fontWeight: 800, color: plan.approvalStatus === 'rejected' ? '#DC2626' : '#0284C7', textTransform: 'uppercase' }}>
                  {plan.approvalStatus.replace(/_/g, ' ')}
                </div>
                {plan.doctorModificationReason && <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Note: {plan.doctorModificationReason}</div>}
                {plan.items.map((item) => (
                  <div key={item.id}>• {item.itemName} ({item.dilution || ''} {item.dosage || ''})</div>
                ))}
              </div>
            ))}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {planItems.map((item, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px', padding: '6px', background: 'var(--bg-subtle)', borderRadius: '8px' }}>
                  <input
                    className="input-field"
                    placeholder="Remedy / Med"
                    value={item.itemName}
                    onChange={(e) => {
                      const next = [...planItems];
                      next[idx]!.itemName = e.target.value;
                      setPlanItems(next);
                    }}
                  />
                  <input
                    className="input-field"
                    placeholder="Dilution & Dose"
                    value={item.dosage}
                    onChange={(e) => {
                      const next = [...planItems];
                      next[idx]!.dosage = e.target.value;
                      setPlanItems(next);
                    }}
                  />
                </div>
              ))}
              <button
                type="button"
                onClick={() => setPlanItems([...planItems, { category: 'electropathy_remedy', itemName: '', remedyCode: '', dilution: 'D3', dosage: '', frequency: '', duration: '' }])}
                style={{ alignSelf: 'flex-start', background: 'none', border: 'none', color: '#0284C7', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Plus size={13} /> Add Item
              </button>
              <input className="input-field" placeholder="Modification / rejection reason" value={modReason} onChange={(e) => setModReason(e.target.value)} />
              <input className="input-field" placeholder="Monitoring notes (optional)" value={monitoringNotes} onChange={(e) => setMonitoringNotes(e.target.value)} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                <button type="button" onClick={() => handleSaveTreatmentPlan('doctor_approved')} className="btn-primary" style={{ padding: '7px', fontSize: '0.74rem' }}>
                  Approve Plan
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveTreatmentPlan('doctor_modified')}
                  style={{ padding: '7px', borderRadius: '8px', border: '1px solid #0284C7', background: '#E0F2FE', color: '#0369A1', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
                >
                  Modify Plan
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveTreatmentPlan('rejected')}
                  style={{ padding: '7px', borderRadius: '8px', border: '1px solid #FECACA', background: '#FEE2E2', color: '#991B1B', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
                >
                  Reject Plan
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveTreatmentPlan('ai_draft')}
                  style={{ padding: '7px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-subtle)', color: 'var(--text-main)', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
                >
                  Save Draft
                </button>
              </div>
            </div>
          </div>

          {/* Investigations with Urgency, Results & Ranges */}
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '14px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.84rem', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <FlaskConical size={14} color="#7C3AED" /> Investigations ({consultation.investigations.length})
            </div>
            {consultation.investigations.map((inv) => (
              <div key={inv.id} style={{ padding: '6px 8px', borderRadius: '8px', background: 'var(--bg-subtle)', marginBottom: '6px', fontSize: '0.74rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                  <span>
                    <strong>{inv.testName}</strong> ({inv.urgency} • {inv.status})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingInvId(inv.id);
                      setInvEditForm({
                        status: inv.status === 'ordered' ? 'completed' : inv.status,
                        urgency: inv.urgency || 'routine',
                        resultSummary: inv.resultSummary || '',
                        units: inv.units || '',
                        referenceRange: inv.referenceRange || '',
                        amendmentReason: '',
                      });
                    }}
                    style={{ border: 'none', background: 'none', color: '#0F4C81', fontWeight: 700, fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    {inv.resultSummary ? 'Amend Result' : 'Enter Result'}
                  </button>
                </div>
                {inv.resultSummary && (
                  <div style={{ color: '#0F766E', marginTop: '2px', fontWeight: 600 }}>
                    {inv.resultSummary} {inv.units || ''} {inv.referenceRange ? `(Ref: ${inv.referenceRange})` : ''}
                  </div>
                )}
              </div>
            ))}

            {editingInvId && (
              <form onSubmit={handleSaveInvestigationResult} style={{ padding: '8px', borderRadius: '8px', background: '#F8FAFC', border: '1px solid #CBD5E1', display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 700 }}>Update Investigation Result</div>
                <select className="input-field" value={invEditForm.status} onChange={(e) => setInvEditForm({ ...invEditForm, status: e.target.value })}>
                  <option value="ordered">Ordered</option>
                  <option value="pending">Pending</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
                <input className="input-field" placeholder="Result value / summary" value={invEditForm.resultSummary} onChange={(e) => setInvEditForm({ ...invEditForm, resultSummary: e.target.value })} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' }}>
                  <input className="input-field" placeholder="Units (e.g., mg/dL)" value={invEditForm.units} onChange={(e) => setInvEditForm({ ...invEditForm, units: e.target.value })} />
                  <input className="input-field" placeholder="Lab Ref Range" value={invEditForm.referenceRange} onChange={(e) => setInvEditForm({ ...invEditForm, referenceRange: e.target.value })} />
                </div>
                <input className="input-field" placeholder="Amendment reason (if updating completed result)" value={invEditForm.amendmentReason} onChange={(e) => setInvEditForm({ ...invEditForm, amendmentReason: e.target.value })} />
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="submit" className="btn-primary" style={{ flex: 1, padding: '5px', fontSize: '0.74rem' }}>Save Result</button>
                  <button type="button" onClick={() => setEditingInvId(null)} style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', fontSize: '0.74rem' }}>Cancel</button>
                </div>
              </form>
            )}

            <form onSubmit={handleAddInvestigation} style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
              <input className="input-field" placeholder="Order lab / diagnostic test" value={testName} onChange={(e) => setTestName(e.target.value)} required />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '6px' }}>
                <select className="input-field" value={testUrgency} onChange={(e) => setTestUrgency(e.target.value as any)}>
                  <option value="routine">Routine</option>
                  <option value="urgent">Urgent</option>
                  <option value="immediate">Immediate</option>
                </select>
                <button type="submit" className="btn-primary" style={{ padding: '5px 12px', fontSize: '0.74rem' }}>Order Test</button>
              </div>
              <input className="input-field" placeholder="Clinical reason (optional)" value={testRationale} onChange={(e) => setTestRationale(e.target.value)} />
            </form>

            <div style={{ fontWeight: 800, fontSize: '0.84rem', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Calendar size={14} color="#059669" /> Follow-Up ({consultation.followUps.length})
            </div>
            {consultation.followUps.map((f) => (
              <div key={f.id} style={{ fontSize: '0.74rem', marginBottom: '4px' }}>
                • {new Date(f.scheduledDate).toLocaleDateString()}: {f.purpose}
              </div>
            ))}
            <form onSubmit={handleScheduleFollowUp} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <input type="date" className="input-field" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} required />
              <input className="input-field" placeholder="Follow-up purpose" value={followUpPurpose} onChange={(e) => setFollowUpPurpose(e.target.value)} required />
              <button type="submit" className="btn-primary" style={{ padding: '6px 12px', fontSize: '0.74rem' }}>Schedule Follow-Up</button>
            </form>
          </div>
        </div>
      </div>

      {/* Printable Report Modal */}
      {reportData && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000, padding: '16px' }}>
          <div style={{ background: '#FFFFFF', color: '#0F172A', borderRadius: '16px', maxWidth: '680px', width: '100%', padding: '24px', maxHeight: '88vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
              <img src="/logo-mark.png" alt="Electropathy AI" style={{ width: '30px', height: '30px', borderRadius: '7px', objectFit: 'cover', backgroundColor: '#08142E' }} />
              <h3 style={{ margin: 0 }}>{reportData.clinic.clinicName} — Consultation Summary</h3>
            </div>
            <p style={{ fontSize: '0.82rem', color: '#475569' }}>
              <strong>Doctor:</strong> {reportData.clinic.doctorName} | <strong>Patient:</strong> {reportData.patient.fullName} ({reportData.patient.patientCode})
            </p>
            <hr />
            <p><strong>Chief Complaint:</strong> {reportData.consultation.chiefComplaint || '—'}</p>
            <p><strong>Confirmed Diagnoses (Doctor Approved):</strong> {reportData.confirmedDiagnoses.map((d: any) => d.diagnosisName).join(', ') || 'Pending'}</p>
            <div>
              <strong>Doctor-Approved Treatment Plans:</strong>
              {reportData.treatmentPlans.length === 0 ? (
                <p style={{ fontSize: '0.82rem', color: '#64748B' }}>No approved treatment plan saved yet.</p>
              ) : (
                reportData.treatmentPlans.map((tp: any) => (
                  <ul key={tp.id}>
                    {tp.items.map((it: any) => (
                      <li key={it.id}>{it.itemName} — {it.dosage} {it.frequency}</li>
                    ))}
                  </ul>
                ))
              )}
            </div>
            {reportData.aiDraftPlans && reportData.aiDraftPlans.length > 0 && (
              <div style={{ padding: '8px', borderRadius: '8px', background: '#FFFBEB', border: '1px solid #FDE68A', fontSize: '0.8rem', marginTop: '8px' }}>
                <strong>AI Advisory Drafts (Not Yet Clinician Approved):</strong> {reportData.aiDraftPlans.length} draft(s)
              </div>
            )}
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '16px' }}>
              <button type="button" onClick={() => setReportData(null)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#FFF' }}>Close</button>
              <button
                type="button"
                onClick={() => api.downloadConsultationReportPdf(consultation.id, `consultation-${consultation.patient.patientCode}.pdf`)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', border: '1px solid #0F766E', background: '#F0FDFA', color: '#0F766E', fontWeight: 700, cursor: 'pointer' }}
              >
                <Download size={14} /> Download PDF
              </button>
              <button type="button" onClick={() => window.print()} className="btn-primary" style={{ padding: '8px 16px' }}>Print Report</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
