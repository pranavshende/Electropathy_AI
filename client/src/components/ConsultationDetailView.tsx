import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';
import { ConsultationDetail } from '../types';
import { ClinicalCopilotPanel } from './ClinicalCopilotPanel';
import { OptimizedElectropathyProtocol } from './FourBottleProtocolCard';
import { useTheme } from './ThemeContext';
import { useTranslation } from '../i18n/LanguageContext';
import { BiLabel, BilingualFormBar } from './BiLabel';
import { BiInput } from './BiInput';
import { COMMON_COMPLAINT_CHIPS } from '../utils/transliteration';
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
  Copy,
  Check,
  Share2,
} from 'lucide-react';
import { impactLight } from '../native/haptics';
import { shareTextContent, shareHtmlDocument } from '../native/share';
import { isNative } from '../native/platform';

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
  const { tr, trStatus } = useTranslation();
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
  const [reportView, setReportView] = useState<'clinical' | 'patient_copy'>('clinical');
  const [patientCopyLang, setPatientCopyLang] = useState<'en' | 'hi' | 'mr'>(() => {
    try {
      const saved = localStorage.getItem(`electropathy_patient_lang_${consultation.patient.id}`);
      if (saved === 'en' || saved === 'hi' || saved === 'mr') return saved;
    } catch {
      // Ignore storage read error
    }
    return 'mr';
  });
  const [copiedPatientText, setCopiedPatientText] = useState(false);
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
        setFeedback(tr('Consultation notes & status saved.', 'परामर्श नोट्स और स्थिति सहेजी गई।', 'सल्लामसलत नोंदी व स्थिती जतन केली.'));
        await onRefresh();
      } else if (res.code === 'CONFLICT_VERSION_MISMATCH') {
        setAutosaveState('conflict');
        setErrorMsg(
          res.message ||
            tr(
              'Another tab updated this consultation. Click Reload Latest to sync.',
              'किसी अन्य टैब ने इस परामर्श को अपडेट किया है। सिंक करने के लिए नवीनतम लोड करें पर क्लिक करें।',
              'दुसऱ्या टॅबने ही सल्लामसलत अद्यतनित केली आहे. सिंक करण्यासाठी नवीनतम लोड करा वर क्लिक करा.'
            )
        );
      } else {
        setErrorMsg(res.message || tr('Failed to save consultation.', 'परामर्श सहेजने में विफल।', 'सल्लामसलत जतन करण्यात अयशस्वी.'));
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
      setFeedback(tr('Confirmed diagnosis recorded.', 'पुष्ट निदान दर्ज किया गया।', 'निश्चित निदान नोंदवले.'));
      await onRefresh();
    } else {
      setErrorMsg(res.message || tr('Unable to confirm diagnosis.', 'निदान की पुष्टि करने में असमर्थ।', 'निदान निश्चित करता आले नाही.'));
    }
  };

  const handleAdoptProtocol = (protocol: OptimizedElectropathyProtocol) => {
    const adopted = protocol.bottles.map((b) => ({
      category: 'electropathy_remedy',
      itemName: `${b.bottleName}: ${b.remedies.map((r) => `${r.code} (${r.name})`).join(' + ')}`,
      remedyCode: b.remedies.map((r) => r.code).join(','),
      dilution: b.recommendedDilution,
      dosage: b.dosageSchedule,
      frequency: b.electricity ? `w/ ${b.electricity.code}` : tr('Per protocol', 'प्रोटोकॉल के अनुसार', 'प्रोटोकॉलनुसार'),
      duration: '14 days',
    }));
    if (adopted.length > 0) {
      setPlanItems(adopted);
      setMobileTab('docs');
      setFeedback(
        tr(
          `Loaded ${protocol.optionLabel} into Treatment Plan for clinical review & approval.`,
          `क्लिनिकल समीक्षा और अनुमोदन के लिए ${protocol.optionLabel} उपचार योजना में लोड किया गया।`,
          `क्लिनिकल तपासणी व मान्यतेसाठी ${protocol.optionLabel} उपचार योजनेत लोड केले.`
        )
      );
    }
  };

  const handleSaveTreatmentPlan = async (approvalStatus: 'doctor_approved' | 'doctor_modified' | 'rejected' | 'ai_draft') => {
    const validItems = planItems.filter((i) => i.itemName.trim());
    if (validItems.length === 0) {
      setErrorMsg(tr('Add at least one treatment item before saving.', 'सहेजने से पहले कम से कम एक उपचार आइटम जोड़ें।', 'जतन करण्यापूर्वी किमान एक उपचार घटक जोडा.'));
      return;
    }
    if ((approvalStatus === 'rejected' || approvalStatus === 'doctor_modified') && !modReason.trim()) {
      setErrorMsg(
        tr(
          'Please enter a brief clinical reason for modifying or rejecting the treatment plan.',
          'कृपया उपचार योजना को संशोधित या अस्वीकार करने का संक्षिप्त क्लिनिकल कारण दर्ज करें।',
          'कृपया उपचार योजना बदलण्याचे किंवा नाकारण्याचे थोडक्यात क्लिनिकल कारण नोंदवा.'
        )
      );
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
      setFeedback(
        tr(
          `Treatment plan saved (${trStatus(approvalStatus)}).`,
          `उपचार योजना सहेजी गई (${trStatus(approvalStatus)})।`,
          `उपचार योजना जतन केली (${trStatus(approvalStatus)}).`
        )
      );
      await onRefresh();
    } else {
      setErrorMsg(res.message || tr('Unable to save treatment plan.', 'उपचार योजना सहेजने में असमर्थ।', 'उपचार योजना जतन करता आली नाही.'));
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
      setFeedback(tr('Investigation ordered.', 'जांच का आदेश दिया गया।', 'तपासणीची नोंद केली.'));
      await onRefresh();
    } else {
      setErrorMsg(res.message || tr('Unable to order investigation.', 'जांच का आदेश देने में असमर्थ।', 'तपासणी नोंदवता आली नाही.'));
    }
  };

  const handleSaveInvestigationResult = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvId) return;
    setErrorMsg(null);
    const res = await api.updateInvestigation(consultation.id, editingInvId, invEditForm);
    if (res.success) {
      setEditingInvId(null);
      setFeedback(tr('Investigation status and results saved.', 'जांच की स्थिति और परिणाम सहेजे गए।', 'तपासणीची स्थिती आणि निकाल जतन केले.'));
      await onRefresh();
    } else {
      setErrorMsg(res.message || tr('Unable to update investigation.', 'जांच अपडेट करने में असमर्थ।', 'तपासणी अद्यतनित करता आली नाही.'));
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
      setFeedback(tr('Follow-up scheduled.', 'फ़ॉलो-अप शेड्यूल किया गया।', 'पाठपुरावा नियोजित केला.'));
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
      setErrorMsg(
        tr(
          'Please enter the primary complaint or symptoms & exam notes first.',
          'कृपया पहले मुख्य शिकायत या लक्षण व जांच नोट्स दर्ज करें।',
          'कृपया प्रथम मुख्य तक्रार किंवा लक्षणे व तपासणी नोंदी भरा.'
        )
      );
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
      setFeedback(
        tr(
          'Step 1 Clinical Intake saved — ready for AI Differential Analysis.',
          'चरण 1 क्लिनिकल इनटेक सहेजा गया — एआई विश्लेषण के लिए तैयार।',
          'पायरी १ क्लिनिकल माहिती जतन केली — एआय विश्लेषणासाठी तयार.'
        )
      );
    } catch {
      setErrorMsg(tr('Unable to save Step 1 intake details.', 'चरण 1 इनटेक विवरण सहेजने में असमर्थ।', 'पायरी १ माहिती जतन करता आली नाही.'));
    } finally {
      setSavingIntake(false);
    }
  };

  const handleBackClick = () => {
    if (
      isDirty &&
      !window.confirm(
        tr(
          'You have unsaved draft changes. Leave consultation anyway?',
          'आपके पास सहेजे न गए ड्राफ्ट परिवर्तन हैं। फिर भी परामर्श छोड़ें?',
          'तुमचे न जतन केलेले मसुदा बदल आहेत. तरीही सल्लामसलत सोडायची का?'
        )
      )
    ) {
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
          backgroundColor: 'var(--bg-surface)',
          borderRadius: '14px',
          border: '1px solid var(--border-light)',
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
            <ArrowLeft size={14} /> {tr('Back', 'वापस', 'मागे')}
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
                {[
                  consultation.patient.age ? `${consultation.patient.age}${tr('y', 'व', 'व')}` : null,
                  consultation.patient.gender ? trStatus(consultation.patient.gender) : null,
                  `${tr('Status:', 'स्थिति:', 'स्थिती:')} ${trStatus(status)}`,
                ]
                  .filter(Boolean)
                  .join(' • ')}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 600 }}>
                <Clock size={11} />
                {autosaveState === 'saving'
                  ? tr('Saving draft...', 'ड्राफ्ट सहेजा जा रहा है...', 'मसुदा जतन करत आहे...')
                  : autosaveState === 'conflict'
                    ? tr('Conflict detected', 'संस्करण टकराव पाया गया', 'आवृत्ती संघर्ष आढळला')
                    : autosaveState === 'error'
                      ? tr('Unable to autosave', 'ऑटो-सेव असमर्थ', 'स्वयं-जतन असमर्थ')
                      : lastSavedAt
                        ? tr(`Saved at ${lastSavedAt}`, `${lastSavedAt} पर सहेजा गया`, `${lastSavedAt} वाजता जतन केले`)
                        : tr('Draft synced', 'ड्राफ्ट सिंक है', 'मसुदा सिंक आहे')}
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
              <RefreshCw size={13} /> {tr('Reload Latest', 'नवीनतम लोड करें', 'नवीनतम लोड करा')}
            </button>
          )}
          <button
            type="button"
            aria-label={theme === 'light' ? tr('Switch to dark mode', 'डार्क मोड पर स्विच करें', 'गडद मोडवर स्विच करा') : tr('Switch to light mode', 'लाइट मोड पर स्विच करें', 'प्रकाश मोडवर स्विच करा')}
            title={theme === 'light' ? tr('Switch to dark mode', 'डार्क मोड पर स्विच करें', 'गडद मोडवर स्विच करा') : tr('Switch to light mode', 'लाइट मोड पर स्विच करें', 'प्रकाश मोडवर स्विच करा')}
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
            <Printer size={14} /> {tr('Report', 'रिपोर्ट', 'अहवाल')}
          </button>
          <button
            type="button"
            onClick={() => api.downloadConsultationReportPdf(consultation.id, `consultation-${consultation.patient.patientCode}.pdf`)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', cursor: 'pointer', fontWeight: 700, fontSize: '0.78rem' }}
          >
            <Download size={14} /> {tr('PDF', 'पीडीएफ', 'पीडीएफ')}
          </button>
          <button
            type="button"
            onClick={handleSaveConsultation}
            disabled={saving}
            className="btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '7px 14px', fontSize: '0.78rem' }}
          >
            <Save size={14} /> {saving ? tr('Saving...', 'सहेजा जा रहा है...', 'जतन करत आहे...') : tr('Save Consultation', 'परामर्श सहेजें', 'सल्लामसलत जतन करा')}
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
              background: 'var(--bg-surface)',
              borderRadius: '12px',
              border: '1px solid var(--border-light)',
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
                {step1Done
                  ? tr('01 Clinical Intake ✓', '01 क्लिनिकल इनटेक ✓', '०१ क्लिनिकल माहिती ✓')
                  : tr('01 Clinical Intake', '01 क्लिनिकल इनटेक', '०१ क्लिनिकल माहिती')}
              </span>
              <span style={{ color: 'var(--text-light)' }}>—</span>
              <span className="classic-badge font-mono-clinical" style={{ color: step1Done ? 'var(--primary)' : 'var(--text-muted)', fontWeight: 600 }}>
                {tr('02 Clinical Assessment', '02 क्लिनिकल मूल्यांकन', '०२ क्लिनिकल तपासणी')}
              </span>
              <span style={{ color: 'var(--text-light)' }}>—</span>
              <span className="classic-badge font-mono-clinical" style={{ color: step3Done ? 'var(--success)' : 'var(--text-muted)', background: step3Done ? 'var(--success-light)' : 'var(--bg-elevated)', fontWeight: 600 }}>
                {step3Done
                  ? tr('03 Diagnosis & Plan ✓', '03 निदान और योजना ✓', '०३ निदान व योजना ✓')
                  : tr('03 Diagnosis & Plan', '03 निदान और योजना', '०३ निदान व योजना')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowIntakeStep((v) => !v)}
              style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-elevated)', color: 'var(--primary)', fontWeight: 700, fontSize: '0.72rem', cursor: 'pointer' }}
            >
              {showIntakeStep
                ? tr('Hide Step 1 Form', 'चरण 1 फॉर्म छिपाएं', 'पायरी १ फॉर्म लपवा')
                : tr('Update Step 1 Symptoms & Vitals', 'चरण 1 लक्षण व वाइटल्स अपडेट करें', 'पायरी १ लक्षणे व वाइटल्स अद्यतनित करा')}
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
            background: 'var(--bg-elevated)',
            border: '1px solid var(--primary)',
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
              <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-main)' }}>
                {tr(
                  'Step 1: Patient Presenting Symptoms, History & Baseline Vitals',
                  'चरण 1: रोगी के वर्तमान लक्षण, इतिहास और आधारभूत वाइटल्स',
                  'पायरी १: रुग्णाची सद्य लक्षणे, इतिहास आणि प्राथमिक वाइटल्स'
                )}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                {tr(
                  'Capture presenting complaints, onset/duration, and vitals first so clinical analysis is grounded in real patient data.',
                  'पहले मुख्य शिकायतें, अवधि और वाइटल्स दर्ज करें ताकि क्लिनिकल विश्लेषण वास्तविक रोगी डेटा पर आधारित रहे।',
                  'प्रथम तक्रारी, कालावधी आणि वाइटल्स नोंदवा जेणेकरून क्लिनिकल विश्लेषण खऱ्या रुग्ण डेटावर आधारित राहील.'
                )}
              </div>
            </div>
          </div>

          <BilingualFormBar compact />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
            <div>
              <BiInput
                en="Chief Complaint"
                hi="मुख्य शिकायत"
                mr="मुख्य तक्रार"
                required
                compact
                value={chiefComplaint}
                onChange={setChiefComplaint}
                placeholderEn="e.g., Frontal headache & low fever"
                placeholderHi="उदा., सिरदर्द और हल्का बुखार"
                placeholderMr="उदा., डोकेदुखी आणि सौम्य ताप"
                quickChips={COMMON_COMPLAINT_CHIPS}
              />
            </div>
            <div>
              <BiInput
                en="Symptoms, Onset/Duration & Exam Findings"
                hi="लक्षण, शुरुआत/अवधि और जांच निष्कर्ष"
                mr="लक्षणे, सुरुवात/कालावधी व तपासणी निष्कर्ष"
                required
                multiline
                rows={2}
                compact
                value={clinicalNotes}
                onChange={setClinicalNotes}
                placeholderEn="e.g., Throbbing headache x 3 days, evening fever 37.9°C"
                placeholderHi="उदा., 3 दिनों से धड़कन वाला सिरदर्द, शाम को 37.9°C बुखार"
                placeholderMr="उदा., ३ दिवसांपासून डोकेदुखी, संध्याकाळी ३७.९°C ताप"
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: '8px' }}>
            <div>
              <BiLabel en="BP Sys (mmHg)" hi="सिस्टोलिक बीपी" mr="सिस्टोलिक रक्तदाब" compact />
              <input className="input-field" type="number" placeholder="120" value={quickBpSys} onChange={(e) => setQuickBpSys(e.target.value)} />
            </div>
            <div>
              <BiLabel en="BP Dia (mmHg)" hi="डायस्टोलिक बीपी" mr="डायस्टोलिक रक्तदाब" compact />
              <input className="input-field" type="number" placeholder="80" value={quickBpDia} onChange={(e) => setQuickBpDia(e.target.value)} />
            </div>
            <div>
              <BiLabel en="Pulse (bpm)" hi="नाड़ी (bpm)" mr="नाडी (bpm)" compact />
              <input className="input-field" type="number" placeholder="72" value={quickHr} onChange={(e) => setQuickHr(e.target.value)} />
            </div>
            <div>
              <BiLabel en="Temp (°C)" hi="तापमान (°C)" mr="तापमान (°C)" compact />
              <input className="input-field" type="number" step="0.1" placeholder="37.0" value={quickTemp} onChange={(e) => setQuickTemp(e.target.value)} />
            </div>
            <div>
              <BiLabel en="SpO2 (%)" hi="ऑक्सीजन (%)" mr="ऑक्सिजन (%)" compact />
              <input className="input-field" type="number" placeholder="98" value={quickSpo2} onChange={(e) => setQuickSpo2(e.target.value)} />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button
              type="button"
              onClick={() => setShowIntakeStep(false)}
              style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}
            >
              {tr('Skip for Now', 'अभी छोड़ें', 'सध्या वगळा')}
            </button>
            <button
              type="submit"
              disabled={savingIntake}
              className="btn-primary"
              style={{ padding: '7px 16px', borderRadius: '8px', fontSize: '0.78rem', fontWeight: 700 }}
            >
              {savingIntake
                ? tr('Saving Details...', 'विवरण सहेजा जा रहा है...', 'तपशील जतन करत आहे...')
                : tr('Save Clinical Details & Proceed →', 'क्लिनिकल विवरण सहेजें और आगे बढ़ें →', 'क्लिनिकल तपशील जतन करा आणि पुढे जा →')}
            </button>
          </div>
        </form>
      )}

      {/* Mobile (< 1024px) 3-Tab Switcher */}
      <div className="consultation-mobile-tabs">
        {[
          { id: 'patient', label: tr('Patient Info', 'रोगी जानकारी', 'रुग्ण माहिती') },
          { id: 'copilot', label: tr('AI Assistant', 'एआई सहायक', 'एआय सहाय्यक') },
          { id: 'docs', label: tr('Docs & Plan', 'दस्तावेज़ व योजना', 'दस्तऐवज व योजना') },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              void impactLight();
              setMobileTab(tab.id as any);
            }}
            style={{
              flex: 1,
              minHeight: '42px',
              padding: '8px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium)',
              background: mobileTab === tab.id ? '#0F4C81' : 'var(--bg-surface)',
              color: mobileTab === tab.id ? '#FFFFFF' : 'var(--text-main)',
              fontWeight: 700,
              fontSize: '0.76rem',
              cursor: 'pointer',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 3-PANEL DESKTOP WORKSPACE (25% | 45% | 30%) */}
      <div className="consultation-3panel">
        {/* LEFT PANEL (25%): Patient Summary */}
        <div
          className={`theme-card ${mobileTab !== 'patient' ? 'consultation-panel-hidden-mobile' : ''}`}
          style={{ backgroundColor: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '80vh', overflowY: 'auto' }}
        >
          <div style={{ fontWeight: 800, fontSize: '0.86rem', color: 'var(--primary)' }}>
            {tr('Patient Clinical Context', 'रोगी क्लिनिकल संदर्भ', 'रुग्ण क्लिनिकल संदर्भ')}
          </div>

          <div style={{ padding: '10px', borderRadius: '10px', background: consultation.patient.allergies.length ? 'var(--danger-light)' : 'var(--bg-subtle)', border: '1px solid #FECACA' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 800, fontSize: '0.76rem', color: 'var(--danger)' }}>
              <AlertTriangle size={13} /> {tr('Allergies', 'एलर्जी', 'अ‍ॅलर्जी')} ({consultation.patient.allergies.length})
            </div>
            <div style={{ fontSize: '0.75rem', marginTop: '4px', color: 'var(--text-main)' }}>
              {consultation.patient.allergies.length > 0
                ? consultation.patient.allergies.map((a) => `${a.allergen} (${a.severity ? trStatus(a.severity) : trStatus('moderate')})`).join(', ')
                : tr('No known allergies', 'कोई ज्ञात एलर्जी नहीं', 'कोणतीही ज्ञात अ‍ॅलर्जी नाही')}
            </div>
          </div>

          <div style={{ padding: '10px', borderRadius: '10px', background: 'var(--bg-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 800, fontSize: '0.76rem', marginBottom: '4px', color: 'var(--text-main)' }}>
              <HeartPulse size={13} color="#DC2626" /> {tr('Latest Vitals', 'नवीनतम वाइटल्स', 'ताज्या वाइटल नोंदी')}
            </div>
            {latestVitals ? (
              <div style={{ fontSize: '0.74rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', color: 'var(--text-main)' }}>
                <div>{tr('BP:', 'बीपी:', 'रक्तदाब:')} {latestVitals.bloodPressureSys || '—'}/{latestVitals.bloodPressureDia || '—'}</div>
                <div>{tr('HR:', 'हृदय गति:', 'हृदय गती:')} {latestVitals.heartRate || '—'} bpm</div>
                <div>{tr('Temp:', 'तापमान:', 'तापमान:')} {latestVitals.temperatureC || '—'}°C</div>
                <div>SpO2: {latestVitals.spo2 || '—'}%</div>
              </div>
            ) : (
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                {tr('No vitals recorded yet.', 'अभी तक कोई वाइटल्स दर्ज नहीं है।', 'अद्याप वाइटल्स नोंदवलेले नाहीत.')}
              </div>
            )}
          </div>

          <div>
            <div style={{ fontWeight: 800, fontSize: '0.76rem', marginBottom: '4px', color: 'var(--text-main)' }}>
              {tr('Medical History', 'चिकित्सा इतिहास', 'वैद्यकीय इतिहास')} ({consultation.patient.medicalHistory.length})
            </div>
            {consultation.patient.medicalHistory.length === 0 ? (
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{tr('None recorded.', 'कोई दर्ज नहीं।', 'कोणतीही नोंद नाही.')}</div>
            ) : (
              consultation.patient.medicalHistory.map((h) => (
                <div key={h.id} style={{ fontSize: '0.74rem', padding: '5px 8px', borderRadius: '6px', background: 'var(--bg-subtle)', marginBottom: '4px', color: 'var(--text-main)' }}>
                  <strong>{h.condition}</strong> ({trStatus(h.status)})
                </div>
              ))
            )}
          </div>

          <div>
            <div style={{ fontWeight: 800, fontSize: '0.76rem', marginBottom: '4px', color: 'var(--text-main)' }}>
              {tr('Medications', 'दवाइयाँ', 'औषधे')} ({consultation.patient.medications.length})
            </div>
            {consultation.patient.medications.length === 0 ? (
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>{tr('None recorded.', 'कोई दर्ज नहीं।', 'कोणतीही नोंद नाही.')}</div>
            ) : (
              consultation.patient.medications.map((m) => (
                <div key={m.id} style={{ fontSize: '0.74rem', padding: '5px 8px', borderRadius: '6px', background: 'var(--bg-subtle)', marginBottom: '4px', color: 'var(--text-main)' }}>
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
          <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.86rem', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-main)' }}>
              <Stethoscope size={15} color="#0284C7" /> {tr('Clinical Notes & Outcome', 'क्लिनिकल नोट्स और परिणाम', 'क्लिनिकल नोंदी व परिणाम')}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <BilingualFormBar compact />
              <BiInput
                en="Chief Complaint"
                hi="मुख्य शिकायत"
                mr="मुख्य तक्रार"
                compact
                value={chiefComplaint}
                onChange={setChiefComplaint}
                placeholderEn="Chief Complaint"
                placeholderHi="मुख्य शिकायत"
                placeholderMr="मुख्य तक्रार"
              />
              <BiInput
                en="Clinical Notes & Exam Findings"
                hi="क्लिनिकल नोट्स और जांच निष्कर्ष"
                mr="क्लिनिकल नोंदी व तपासणी निष्कर्ष"
                multiline
                rows={3}
                compact
                value={clinicalNotes}
                onChange={setClinicalNotes}
                placeholderEn="Clinical notes & exam findings"
                placeholderHi="क्लिनिकल नोट्स और जांच निष्कर्ष"
                placeholderMr="क्लिनिकल नोंदी व तपासणी निष्कर्ष"
              />
              <BiInput
                en="Provisional Diagnosis"
                hi="अनंतिम निदान"
                mr="तात्पुरते निदान"
                compact
                value={provisionalDx}
                onChange={setProvisionalDx}
                placeholderEn="Provisional Diagnosis"
                placeholderHi="अनंतिम निदान"
                placeholderMr="तात्पुरते निदान"
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                <div>
                  <BiLabel en="Visit Status" hi="स्थिति" mr="स्थिती" compact />
                  <select className="input-field" value={status} onChange={(e) => setStatus(e.target.value)}>
                    <option value="draft">{trStatus('draft')}</option>
                    <option value="in_progress">{trStatus('in_progress')}</option>
                    <option value="follow_up_required">{trStatus('follow_up_required')}</option>
                    <option value="completed">{trStatus('completed')}</option>
                  </select>
                </div>
                <div>
                  <BiLabel en="Outcome" hi="परिणाम" mr="परिणाम" compact />
                  <select className="input-field" value={outcomeStatus} onChange={(e) => setOutcomeStatus(e.target.value)}>
                    <option value="ongoing">{trStatus('ongoing')}</option>
                    <option value="improved">{trStatus('improved')}</option>
                    <option value="resolved">{trStatus('resolved')}</option>
                    <option value="unchanged">{trStatus('unchanged')}</option>
                    <option value="worsened">{trStatus('worsened')}</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Confirmed Diagnosis */}
          <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.86rem', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-main)' }}>
              <ShieldCheck size={15} color="#059669" /> {tr('Confirmed Diagnoses', 'पुष्ट निदान', 'निश्चित निदान')} ({consultation.confirmedDiagnoses.length})
            </div>
            {consultation.confirmedDiagnoses.map((dx) => (
              <div key={dx.id} style={{ padding: '7px 10px', borderRadius: '8px', background: 'var(--success-light)', border: '1px solid var(--success)', marginBottom: '6px', fontSize: '0.76rem' }}>
                <strong style={{ color: 'var(--success)' }}>{dx.diagnosisName}</strong>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>
                  {tr('Clinician Confirmed', 'चिकित्सक द्वारा पुष्ट', 'डॉक्टरांनी निश्चित केलेले')} • {new Date(dx.confirmedAt).toLocaleDateString()}
                </div>
              </div>
            ))}
            <form onSubmit={handleConfirmDiagnosis} style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '6px' }}>
              <BiInput
                en="Final Confirmed Diagnosis"
                hi="अंतिम पुष्ट निदान"
                mr="अंतिम निश्चित निदान"
                required
                compact
                value={confirmDxName}
                onChange={setConfirmDxName}
                placeholderEn="Final Confirmed Diagnosis"
              />
              <BiInput
                en="Clinical Justification (Optional)"
                hi="क्लिनिकल औचित्य (वैकल्पिक)"
                mr="क्लिनिकल स्पष्टीकरण (पर्यायी)"
                compact
                value={confirmDxJustification}
                onChange={setConfirmDxJustification}
                placeholderEn="Clinical justification (optional)"
              />
              <button type="submit" className="btn-primary" style={{ alignSelf: 'flex-start', padding: '6px 12px', fontSize: '0.76rem' }}>
                {tr('Confirm Diagnosis', 'निदान की पुष्टि करें', 'निदान निश्चित करा')}
              </button>
            </form>
          </div>

          {/* Treatment Plan Review (Approve / Modify / Reject / Save Draft) */}
          <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.86rem', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-main)' }}>
              <Pill size={15} color="var(--primary)" /> {tr('Treatment Plan', 'उपचार योजना', 'उपचार योजना')} ({consultation.treatmentPlans.length})
            </div>
            {consultation.treatmentPlans.map((plan) => (
              <div key={plan.id} style={{ padding: '8px', borderRadius: '8px', background: 'var(--bg-subtle)', marginBottom: '8px', fontSize: '0.74rem', color: 'var(--text-main)' }}>
                <div style={{ fontWeight: 800, color: plan.approvalStatus === 'rejected' ? '#DC2626' : 'var(--primary)', textTransform: 'uppercase' }}>
                  {trStatus(plan.approvalStatus)}
                </div>
                {plan.doctorModificationReason && (
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    {tr('Note:', 'नोट:', 'टीप:')} {plan.doctorModificationReason}
                  </div>
                )}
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
                    placeholder={tr('Remedy / Med', 'औषधि / दवा', 'औषध')}
                    value={item.itemName}
                    onChange={(e) => {
                      const next = [...planItems];
                      next[idx]!.itemName = e.target.value;
                      setPlanItems(next);
                    }}
                  />
                  <input
                    className="input-field"
                    placeholder={tr('Dilution & Dose', 'डाइल्यूशन और खुराक', 'डायल्युशन व मात्रा')}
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
                style={{ alignSelf: 'flex-start', background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Plus size={13} /> {tr('Add Item', 'आइटम जोड़ें', 'घटक जोडा')}
              </button>
              <input className="input-field" placeholder={tr('Modification / rejection reason', 'संशोधन / अस्वीकृति का कारण', 'बदल / नकारण्याचे कारण')} value={modReason} onChange={(e) => setModReason(e.target.value)} />
              <input className="input-field" placeholder={tr('Monitoring notes (optional)', 'निगरानी नोट्स (वैकल्पिक)', 'निरीक्षण नोंदी (पर्यायी)')} value={monitoringNotes} onChange={(e) => setMonitoringNotes(e.target.value)} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                <button type="button" onClick={() => handleSaveTreatmentPlan('doctor_approved')} className="btn-primary" style={{ padding: '7px', fontSize: '0.74rem' }}>
                  {tr('Approve Plan', 'योजना स्वीकृत करें', 'योजना मंजूर करा')}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveTreatmentPlan('doctor_modified')}
                  style={{ padding: '7px', borderRadius: '8px', border: '1px solid #0284C7', background: '#E0F2FE', color: '#0369A1', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
                >
                  {tr('Modify Plan', 'योजना संशोधित करें', 'योजना बदला')}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveTreatmentPlan('rejected')}
                  style={{ padding: '7px', borderRadius: '8px', border: '1px solid #FECACA', background: '#FEE2E2', color: '#991B1B', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
                >
                  {tr('Reject Plan', 'योजना अस्वीकार करें', 'योजना नाकारा')}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveTreatmentPlan('ai_draft')}
                  style={{ padding: '7px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-subtle)', color: 'var(--text-main)', fontWeight: 700, fontSize: '0.74rem', cursor: 'pointer' }}
                >
                  {tr('Save Draft', 'ड्राफ्ट सहेजें', 'मसुदा जतन करा')}
                </button>
              </div>
            </div>
          </div>

          {/* Investigations with Urgency, Results & Ranges */}
          <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.84rem', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-main)' }}>
              <FlaskConical size={14} color="#7C3AED" /> {tr('Investigations', 'जांच', 'तपासण्या')} ({consultation.investigations.length})
            </div>
            {consultation.investigations.map((inv) => (
              <div key={inv.id} style={{ padding: '6px 8px', borderRadius: '8px', background: 'var(--bg-subtle)', marginBottom: '6px', fontSize: '0.74rem', color: 'var(--text-main)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                  <span>
                    <strong>{inv.testName}</strong> ({trStatus(inv.urgency)} • {trStatus(inv.status)})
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
                    style={{ border: 'none', background: 'none', color: 'var(--primary)', fontWeight: 700, fontSize: '0.72rem', cursor: 'pointer' }}
                  >
                    {inv.resultSummary
                      ? tr('Amend Result', 'परिणाम संशोधित करें', 'निकाल सुधारा')
                      : tr('Enter Result', 'परिणाम दर्ज करें', 'निकाल नोंदवा')}
                  </button>
                </div>
                {inv.resultSummary && (
                  <div style={{ color: '#0F766E', marginTop: '2px', fontWeight: 600 }}>
                    {inv.resultSummary} {inv.units || ''} {inv.referenceRange ? `(${tr('Ref:', 'संदर्भ:', 'संदर्भ:')} ${inv.referenceRange})` : ''}
                  </div>
                )}
              </div>
            ))}

            {editingInvId && (
              <form onSubmit={handleSaveInvestigationResult} style={{ padding: '8px', borderRadius: '8px', background: 'var(--bg-elevated)', border: '1px solid var(--border-medium)', display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '10px' }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-main)' }}>
                  {tr('Update Investigation Result', 'जांच परिणाम अपडेट करें', 'तपासणी निकाल अद्यतनित करा')}
                </div>
                <select className="input-field" value={invEditForm.status} onChange={(e) => setInvEditForm({ ...invEditForm, status: e.target.value })}>
                  <option value="ordered">{trStatus('ordered')}</option>
                  <option value="pending">{trStatus('pending')}</option>
                  <option value="completed">{trStatus('completed')}</option>
                  <option value="cancelled">{trStatus('cancelled')}</option>
                </select>
                <input className="input-field" placeholder={tr('Result value / summary', 'परिणाम मान / सारांश', 'निकाल मूल्य / सारांश')} value={invEditForm.resultSummary} onChange={(e) => setInvEditForm({ ...invEditForm, resultSummary: e.target.value })} />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' }}>
                  <input className="input-field" placeholder={tr('Units (e.g., mg/dL)', 'इकाई (उदा., mg/dL)', 'एकक (उदा., mg/dL)')} value={invEditForm.units} onChange={(e) => setInvEditForm({ ...invEditForm, units: e.target.value })} />
                  <input className="input-field" placeholder={tr('Lab Ref Range', 'लैब संदर्भ सीमा', 'प्रयोगशाळा संदर्भ मर्यादा')} value={invEditForm.referenceRange} onChange={(e) => setInvEditForm({ ...invEditForm, referenceRange: e.target.value })} />
                </div>
                <input className="input-field" placeholder={tr('Amendment reason (if updating completed result)', 'संशोधन कारण (यदि पूर्ण परिणाम बदल रहे हों)', 'दुरुस्तीचे कारण (पूर्ण निकाल बदलत असल्यास)')} value={invEditForm.amendmentReason} onChange={(e) => setInvEditForm({ ...invEditForm, amendmentReason: e.target.value })} />
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="submit" className="btn-primary" style={{ flex: 1, padding: '5px', fontSize: '0.74rem' }}>
                    {tr('Save Result', 'परिणाम सहेजें', 'निकाल जतन करा')}
                  </button>
                  <button type="button" onClick={() => setEditingInvId(null)} style={{ padding: '5px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', fontSize: '0.74rem' }}>
                    {tr('Cancel', 'रद्द करें', 'रद्द करा')}
                  </button>
                </div>
              </form>
            )}

            <form onSubmit={handleAddInvestigation} style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
              <input className="input-field" placeholder={tr('Order lab / diagnostic test', 'लैब / डायग्नोस्टिक टेस्ट लिखें', 'प्रयोगशाळा / निदान चाचणी लिहा')} value={testName} onChange={(e) => setTestName(e.target.value)} required />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: '6px' }}>
                <select className="input-field" value={testUrgency} onChange={(e) => setTestUrgency(e.target.value as any)}>
                  <option value="routine">{trStatus('routine')}</option>
                  <option value="urgent">{trStatus('urgent')}</option>
                  <option value="immediate">{trStatus('immediate')}</option>
                </select>
                <button type="submit" className="btn-primary" style={{ padding: '5px 12px', fontSize: '0.74rem' }}>
                  {tr('Order Test', 'टेस्ट लिखें', 'चाचणी नोंदवा')}
                </button>
              </div>
              <input className="input-field" placeholder={tr('Clinical reason (optional)', 'क्लिनिकल कारण (वैकल्पिक)', 'क्लिनिकल कारण (पर्यायी)')} value={testRationale} onChange={(e) => setTestRationale(e.target.value)} />
            </form>

            <div style={{ fontWeight: 800, fontSize: '0.84rem', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px', color: 'var(--text-main)' }}>
              <Calendar size={14} color="#059669" /> {tr('Follow-Up', 'फ़ॉलो-अप', 'पाठपुरावा')} ({consultation.followUps.length})
            </div>
            {consultation.followUps.map((f) => (
              <div key={f.id} style={{ fontSize: '0.74rem', marginBottom: '4px', color: 'var(--text-main)' }}>
                • {new Date(f.scheduledDate).toLocaleDateString()}: {f.purpose}
              </div>
            ))}
            <form onSubmit={handleScheduleFollowUp} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <input type="date" className="input-field" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} required />
              <input className="input-field" placeholder={tr('Follow-up purpose', 'फ़ॉलो-अप का उद्देश्य', 'पाठपुराव्याचा उद्देश')} value={followUpPurpose} onChange={(e) => setFollowUpPurpose(e.target.value)} required />
              <button type="submit" className="btn-primary" style={{ padding: '6px 12px', fontSize: '0.74rem' }}>
                {tr('Schedule Follow-Up', 'फ़ॉलो-अप शेड्यूल करें', 'पाठपुरावा नियोजित करा')}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* Printable Report & Patient Copy Modal */}
      {reportData && (() => {
        const labels = {
          en: {
            title: 'Patient Care & Medicine Instructions',
            clinic: 'Clinic',
            doctor: 'Treating Doctor',
            patient: 'Patient',
            complaint: 'Presenting Complaint',
            diagnosis: 'Confirmed Diagnosis',
            plan: 'Prescribed Electropathy / Treatment Schedule',
            noPlan: 'No approved treatment plan saved yet.',
            followUp: 'Next Follow-Up',
            noFollowUp: 'As advised by your doctor',
            notice: 'Take medicines strictly in the recommended dilution and drop schedule. Contact your doctor if any new symptoms occur.',
          },
          hi: {
            title: 'रोगी उपचार एवं दवा निर्देश पत्र',
            clinic: 'क्लिनिक',
            doctor: 'चिकित्सक',
            patient: 'रोगी',
            complaint: 'मुख्य समस्या',
            diagnosis: 'पुष्ट निदान',
            plan: 'निर्धारित इलेक्ट्रोपैथी / उपचार अनुसूची',
            noPlan: 'अभी तक कोई अनुमोदित उपचार योजना सहेजी नहीं गई है।',
            followUp: 'अगली जांच (फ़ॉलो-अप)',
            noFollowUp: 'चिकित्सक की सलाह के अनुसार',
            notice: 'दवाएं बताए गए डायल्यूशन और बूंदों की मात्रा के अनुसार ही लें। किसी भी नए लक्षण पर तुरंत चिकित्सक से संपर्क करें।',
          },
          mr: {
            title: 'रुग्ण उपचार व औषध सूचना पत्र',
            clinic: 'क्लिनिक',
            doctor: 'डॉक्टर',
            patient: 'रुग्ण',
            complaint: 'मुख्य तक्रार',
            diagnosis: 'निश्चित निदान',
            plan: 'शिफारस केलेली इलेक्ट्रोपॅथी / उपचार योजना',
            noPlan: 'अद्याप कोणतीही मंजूर उपचार योजना जतन केलेली नाही.',
            followUp: 'पुढील तपासणी (फॉलो-अप)',
            noFollowUp: 'डॉक्टरांच्या सल्ल्यानुसार',
            notice: 'औषधे दिलेल्या डायल्यूशन आणि थेंबांच्या वेळापत्रकानुसारच घ्या. कोणताही नवीन त्रास झाल्यास डॉक्टरांशी संपर्क साधा.',
          },
        }[patientCopyLang];

        const approvedItems = (reportData.treatmentPlans || []).flatMap((tp: any) => tp.items || []);
        const nextFollowUpText = reportData.followUps?.[0]
          ? `${new Date(reportData.followUps[0].scheduledDate).toLocaleDateString()} — ${reportData.followUps[0].purpose}`
          : labels.noFollowUp;

        const patientPlainText = [
          `${reportData.clinic.clinicName} — ${labels.title}`,
          `${labels.doctor}: ${reportData.clinic.doctorName}`,
          `${labels.patient}: ${reportData.patient.fullName} (${reportData.patient.patientCode})`,
          `${labels.complaint}: ${reportData.consultation.chiefComplaint || '—'}`,
          `${labels.diagnosis}: ${reportData.confirmedDiagnoses.map((d: any) => d.diagnosisName).join(', ') || '—'}`,
          ``,
          `${labels.plan}:`,
          ...(approvedItems.length > 0
            ? approvedItems.map((it: any, i: number) => `${i + 1}. ${it.itemName} (${it.dilution || 'D2/D3'}) — ${it.dosage || ''} ${it.frequency || ''}`.trim())
            : [`- ${labels.noPlan}`]),
          ``,
          `${labels.followUp}: ${nextFollowUpText}`,
          `Note: ${labels.notice}`,
        ].join('\n');

        const buildRegionalHtml = (withAutoPrint: boolean) => {
          const esc = (s: string) =>
            String(s || '')
              .replace(/&/g, '&amp;')
              .replace(/</g, '&lt;')
              .replace(/>/g, '&gt;');
          return `<!doctype html>
<html lang="${patientCopyLang}">
<head>
  <meta charset="utf-8" />
  <title>${esc(labels.title)} - ${esc(reportData.patient.fullName)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Noto+Sans+Devanagari:wght@400;600;700&display=swap" rel="stylesheet" />
  <style>
    body { font-family: 'Noto Sans Devanagari', 'Inter', sans-serif; color: #0F172A; margin: 28px; line-height: 1.55; }
    .header { border-bottom: 2px solid #0B2D3E; padding-bottom: 12px; margin-bottom: 16px; }
    h1 { margin: 0; font-size: 20px; color: #0B2D3E; }
    .meta { font-size: 13px; color: #475569; margin-top: 4px; }
    .box { background: #F8FAFC; border: 1px solid #CBD5E1; border-radius: 10px; padding: 12px 16px; margin-bottom: 14px; }
    ul { padding-left: 18px; margin: 6px 0; }
    li { margin-bottom: 6px; font-size: 14px; }
    .notice { font-size: 12px; color: #0F766E; border-top: 1px dashed #94A3B8; padding-top: 10px; margin-top: 16px; }
  </style>
</head>
<body>
  <div class="header">
    <h1>${esc(reportData.clinic.clinicName)} — ${esc(labels.title)}</h1>
    <div class="meta"><strong>${esc(labels.doctor)}:</strong> ${esc(reportData.clinic.doctorName)} &nbsp;|&nbsp; <strong>${esc(labels.patient)}:</strong> ${esc(reportData.patient.fullName)} (${esc(reportData.patient.patientCode)})</div>
  </div>
  <div class="box">
    <div><strong>${esc(labels.complaint)}:</strong> ${esc(reportData.consultation.chiefComplaint || '—')}</div>
    <div><strong>${esc(labels.diagnosis)}:</strong> ${esc(reportData.confirmedDiagnoses.map((d: any) => d.diagnosisName).join(', ') || '—')}</div>
  </div>
  <div class="box">
    <strong>${esc(labels.plan)}:</strong>
    ${
      approvedItems.length > 0
        ? `<ul>${approvedItems.map((it: any) => `<li><strong>${esc(it.itemName)}</strong> (${esc(it.dilution || '')}) — ${esc(it.dosage || '')} ${esc(it.frequency || '')}</li>`).join('')}</ul>`
        : `<p>${esc(labels.noPlan)}</p>`
    }
  </div>
  <div class="box"><strong>${esc(labels.followUp)}:</strong> ${esc(nextFollowUpText)}</div>
  <div class="notice">${esc(labels.notice)}</div>
  ${withAutoPrint ? '<script>window.onload = () => { setTimeout(() => window.print(), 300); };</script>' : ''}
</body>
</html>`;
        };

        const openRegionalPrintView = async () => {
          if (isNative()) {
            const shared = await shareHtmlDocument({
              filename: `patient-copy-${reportData.patient.patientCode || 'visit'}.html`,
              title: `${labels.title} - ${reportData.patient.fullName}`,
              html: buildRegionalHtml(false),
            });
            if (shared) return;
          }
          const w = window.open('', '_blank', 'width=820,height=920');
          if (!w) {
            window.print();
            return;
          }
          w.document.write(buildRegionalHtml(true));
          w.document.close();
        };

        return (
          <div className="mobile-sheet-backdrop" style={{ zIndex: 1000 }} onClick={() => setReportData(null)}>
            <div className="mobile-sheet-panel theme-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '720px', padding: '24px', overflowY: 'auto' }}>
              <div className="mobile-sheet-handle" aria-hidden="true" />
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <img src="/logo-mark.png" alt="ElectropathyAI" style={{ width: '30px', height: '30px', borderRadius: '7px', objectFit: 'cover', backgroundColor: '#08142E' }} />
                  <h3 style={{ margin: 0 }}>{reportData.clinic.clinicName} — {reportView === 'patient_copy' ? labels.title : tr('Consultation Summary', 'परामर्श सारांश', 'सल्लामसलत सारांश')}</h3>
                </div>
                <div style={{ display: 'inline-flex', gap: '4px', background: 'var(--bg-subtle)', padding: '3px', borderRadius: '8px', border: '1px solid var(--border-light)' }}>
                  <button
                    type="button"
                    onClick={() => setReportView('clinical')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '6px',
                      border: 'none',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: reportView === 'clinical' ? 'var(--primary)' : 'transparent',
                      color: reportView === 'clinical' ? '#FFFFFF' : 'var(--text-muted)',
                    }}
                  >
                    {tr('Clinician Report', 'चिकित्सक रिपोर्ट', 'डॉक्टर अहवाल')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportView('patient_copy')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '6px',
                      border: 'none',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: reportView === 'patient_copy' ? 'var(--primary)' : 'transparent',
                      color: reportView === 'patient_copy' ? '#FFFFFF' : 'var(--text-muted)',
                    }}
                  >
                    {tr('Patient Copy (Regional)', 'रोगी प्रति (क्षेत्रीय)', 'रुग्ण प्रत (प्रादेशिक)')}
                  </button>
                </div>
              </div>

              {reportView === 'patient_copy' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', padding: '8px 12px', borderRadius: '10px', background: 'var(--bg-subtle)' }}>
                    <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>
                      {tr('Patient Instruction Language:', 'रोगी निर्देश भाषा:', 'रुग्ण सूचना भाषा:')}
                    </span>
                    <div style={{ display: 'inline-flex', gap: '4px' }}>
                      {(['en', 'hi', 'mr'] as const).map((lng) => (
                        <button
                          key={lng}
                          type="button"
                          onClick={() => {
                            setPatientCopyLang(lng);
                            try {
                              localStorage.setItem(`electropathy_patient_lang_${consultation.patient.id}`, lng);
                            } catch {
                              // Ignore storage error
                            }
                          }}
                          style={{
                            padding: '4px 10px',
                            borderRadius: '6px',
                            border: '1px solid var(--border-light)',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            background: patientCopyLang === lng ? '#0F766E' : 'var(--bg-surface)',
                            color: patientCopyLang === lng ? '#FFFFFF' : 'var(--text-main)',
                          }}
                        >
                          {lng === 'en' ? 'English' : lng === 'hi' ? 'हिन्दी (Hindi)' : 'मराठी (Marathi)'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ border: '1px solid var(--border-light)', borderRadius: '12px', padding: '16px', background: 'var(--bg-elevated)' }}>
                    <p style={{ margin: '0 0 8px', fontSize: '0.84rem' }}>
                      <strong>{labels.doctor}:</strong> {reportData.clinic.doctorName} | <strong>{labels.patient}:</strong> {reportData.patient.fullName} ({reportData.patient.patientCode})
                    </p>
                    <p style={{ margin: '0 0 6px', fontSize: '0.84rem' }}>
                      <strong>{labels.complaint}:</strong> {reportData.consultation.chiefComplaint || '—'}
                    </p>
                    <p style={{ margin: '0 0 10px', fontSize: '0.84rem' }}>
                      <strong>{labels.diagnosis}:</strong> {reportData.confirmedDiagnoses.map((d: any) => d.diagnosisName).join(', ') || '—'}
                    </p>
                    <div>
                      <strong>{labels.plan}:</strong>
                      {approvedItems.length === 0 ? (
                        <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>{labels.noPlan}</p>
                      ) : (
                        <ul style={{ margin: '6px 0 10px', paddingLeft: '18px', fontSize: '0.84rem' }}>
                          {approvedItems.map((it: any) => (
                            <li key={it.id} style={{ marginBottom: '4px' }}>
                              <strong>{it.itemName}</strong> {it.dilution ? `(${it.dilution})` : ''} — {it.dosage} {it.frequency}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <p style={{ margin: '6px 0 0', fontSize: '0.82rem' }}>
                      <strong>{labels.followUp}:</strong> {nextFollowUpText}
                    </p>
                    <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed var(--border-medium)', fontSize: '0.78rem', color: '#0F766E' }}>
                      {labels.notice}
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', justifyContent: 'flex-end', marginTop: '6px' }}>
                    <button type="button" onClick={() => setReportData(null)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)' }}>
                      {tr('Close', 'बंद करें', 'बंद करा')}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const result = await shareTextContent({
                          title: `${labels.title} - ${reportData.patient.fullName}`,
                          text: patientPlainText,
                        });
                        if (result === 'copied' || result === 'shared') {
                          setCopiedPatientText(true);
                          setTimeout(() => setCopiedPatientText(false), 2000);
                        }
                      }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-elevated)', color: 'var(--text-main)', fontWeight: 700, cursor: 'pointer' }}
                    >
                      {copiedPatientText ? <Check size={14} color="#059669" /> : <Share2 size={14} />}
                      {copiedPatientText ? tr('Shared / Copied!', 'साझा / कॉपी!', 'शेअर / कॉपी!') : tr('Share / Copy', 'साझा / कॉपी करें', 'शेअर / कॉपी करा')}
                    </button>
                    <button type="button" onClick={() => void openRegionalPrintView()} className="btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px' }}>
                      <Printer size={14} /> {tr('Print / Save Regional PDF', 'प्रिंट / क्षेत्रीय PDF सहेजें', 'प्रिंट / प्रादेशिक PDF जतन करा')}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    <strong>{tr('Doctor:', 'चिकित्सक:', 'डॉक्टर:')}</strong> {reportData.clinic.doctorName} | <strong>{tr('Patient:', 'रोगी:', 'रुग्ण:')}</strong> {reportData.patient.fullName} ({reportData.patient.patientCode})
                  </p>
                  <hr />
                  <p><strong>{tr('Chief Complaint:', 'मुख्य शिकायत:', 'मुख्य तक्रार:')}</strong> {reportData.consultation.chiefComplaint || '—'}</p>
                  <p><strong>{tr('Confirmed Diagnoses (Doctor Approved):', 'पुष्ट निदान (चिकित्सक अनुमोदित):', 'निश्चित निदान (डॉक्टर मान्यताप्राप्त):')}</strong> {reportData.confirmedDiagnoses.map((d: any) => d.diagnosisName).join(', ') || trStatus('pending')}</p>
                  <div>
                    <strong>{tr('Doctor-Approved Treatment Plans:', 'चिकित्सक-अनुमोदित उपचार योजनाएँ:', 'डॉक्टर-मंजूर उपचार योजना:')}</strong>
                    {reportData.treatmentPlans.length === 0 ? (
                      <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                        {tr('No approved treatment plan saved yet.', 'अभी तक कोई अनुमोदित उपचार योजना सहेजी नहीं गई है।', 'अद्याप कोणतीही मंजूर उपचार योजना जतन केलेली नाही.')}
                      </p>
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
                    <div style={{ padding: '8px', borderRadius: '8px', background: 'var(--warning-light)', border: '1px solid #FDE68A', color: 'var(--warning)', fontSize: '0.8rem', marginTop: '8px' }}>
                      <strong>{tr('AI Advisory Drafts (Not Yet Clinician Approved):', 'एआई सलाहकार ड्राफ्ट (अभी तक चिकित्सक द्वारा अनुमोदित नहीं):', 'एआय सल्लागार मसुदे (अद्याप डॉक्टरांची मान्यता नाही):')}</strong> {reportData.aiDraftPlans.length}
                    </div>
                  )}
                  <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '16px', flexWrap: 'wrap' }}>
                    <button type="button" onClick={() => setReportData(null)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)' }}>
                      {tr('Close', 'बंद करें', 'बंद करा')}
                    </button>
                    <button
                      type="button"
                      onClick={() => api.downloadConsultationReportPdf(consultation.id, `consultation-${consultation.patient.patientCode}.pdf`)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', border: '1px solid #0F766E', background: '#F0FDFA', color: '#0F766E', fontWeight: 700, cursor: 'pointer' }}
                    >
                      <Download size={14} /> {tr('Download PDF', 'पीडीएफ डाउनलोड करें', 'पीडीएफ डाउनलोड करा')}
                    </button>
                    <button type="button" onClick={() => window.print()} className="btn-primary" style={{ padding: '8px 16px' }}>
                      {tr('Print Report', 'रिपोर्ट प्रिंट करें', 'अहवाल प्रिंट करा')}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
};
