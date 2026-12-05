import React, { useState } from 'react';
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
  const [saving, setSaving] = useState(false);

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

  // Investigation
  const [testName, setTestName] = useState('');
  const [testUrgency, setTestUrgency] = useState('routine');

  // Follow-up
  const [followUpDate, setFollowUpDate] = useState('');
  const [followUpPurpose, setFollowUpPurpose] = useState('');

  // Report Preview
  const [reportData, setReportData] = useState<any | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const latestVitals = consultation.clinicalObservations[0] || consultation.patient.clinicalObservations?.[0];

  const handleSaveConsultation = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.updateConsultation(consultation.id, {
        chiefComplaint,
        clinicalNotes,
        provisionalDiagnosis: provisionalDx,
        outcomeStatus,
        status,
      });
      if (res.success) {
        setFeedback('Consultation notes & status saved.');
        await onRefresh();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDiagnosis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmDxName.trim()) return;
    const res = await api.confirmDiagnosis(consultation.id, {
      diagnosisName: confirmDxName.trim(),
      clinicalJustification: confirmDxJustification.trim() || undefined,
    });
    if (res.success) {
      setConfirmDxName('');
      setConfirmDxJustification('');
      setFeedback('Immutable Confirmed Diagnosis recorded.');
      await onRefresh();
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
      setFeedback(`Adopted ${protocol.optionLabel} into Right Documentation Panel for review & approval.`);
    }
  };

  const handleSaveTreatmentPlan = async (approvalStatus: 'doctor_approved' | 'doctor_modified' | 'rejected') => {
    const validItems = planItems.filter((i) => i.itemName.trim());
    if (validItems.length === 0) return;

    const res = await api.saveTreatmentPlan(consultation.id, {
      approvalStatus,
      doctorModificationReason: modReason.trim() || undefined,
      monitoringNotes: monitoringNotes.trim() || undefined,
      items: validItems.map((i) => ({
        ...i,
        doctorAction: approvalStatus === 'rejected' ? 'rejected' : approvalStatus === 'doctor_modified' ? 'modified' : 'accepted',
      })),
    });
    if (res.success) {
      setFeedback(`Treatment plan saved (${approvalStatus}).`);
      await onRefresh();
    }
  };

  const handleAddInvestigation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testName.trim()) return;
    const res = await api.addInvestigation(consultation.id, { testName, urgency: testUrgency });
    if (res.success) {
      setTestName('');
      await onRefresh();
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
      setFeedback('Follow-up scheduled and notification reminder created.');
      await onRefresh();
    }
  };

  const handleGenerateReport = async () => {
    const res = await api.getConsultationReport(consultation.id);
    if (res.success) {
      setReportData(res.report);
    }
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
            onClick={onBack}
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
            <div style={{ fontWeight: 800, fontSize: '1rem' }}>
              {consultation.patient.fullName}{' '}
              <span style={{ color: '#0284C7', fontSize: '0.82rem' }}>({consultation.patient.patientCode})</span>
            </div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
              {[consultation.patient.age ? `${consultation.patient.age}y` : null, consultation.patient.gender, `Status: ${consultation.status}`]
                .filter(Boolean)
                .join(' • ')}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={toggleTheme}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-subtle)',
              color: 'var(--text-main)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.76rem',
            }}
          >
            {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          </button>
          <button
            type="button"
            onClick={handleGenerateReport}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-surface)',
              color: 'var(--text-main)',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: '0.78rem',
            }}
          >
            <Printer size={14} /> Report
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

      {feedback && (
        <div
          style={{
            backgroundColor: '#DEF7EC',
            border: '1px solid #84E1BC',
            color: '#03543F',
            padding: '9px 14px',
            borderRadius: '10px',
            marginBottom: '10px',
            fontSize: '0.78rem',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <CheckCircle2 size={14} />
          <span>{feedback}</span>
        </div>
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
        {/* LEFT PANEL (25%): Patient Summary, Allergies, Vitals, History, Meds */}
        <div
          className={`theme-card ${mobileTab !== 'patient' ? 'consultation-panel-hidden-mobile' : ''}`}
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '14px',
            border: '1px solid #E2E8F0',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
            maxHeight: '80vh',
            overflowY: 'auto',
          }}
        >
          <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#0F4C81' }}>Patient Clinical Context</div>

          {/* Allergies */}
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

          {/* Latest Vitals */}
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

          {/* Permanent History */}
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

          {/* Medications */}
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

        {/* CENTER PANEL (45%): Dual-Mode AI Clinical Copilot */}
        <div className={mobileTab !== 'copilot' ? 'consultation-panel-hidden-mobile' : ''}>
          <ClinicalCopilotPanel
            mode="patient_consultation"
            consultationId={consultation.id}
            patientLabel={`${consultation.patient.fullName} (${consultation.patient.patientCode})`}
            onClinicalDataChanged={onRefresh}
            onAdoptProtocol={handleAdoptProtocol}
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

          {/* Immutable Confirmed Diagnosis */}
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '14px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.86rem', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldCheck size={15} color="#059669" /> Confirmed Diagnoses ({consultation.confirmedDiagnoses.length})
            </div>
            {consultation.confirmedDiagnoses.map((dx) => (
              <div key={dx.id} style={{ padding: '7px 10px', borderRadius: '8px', background: '#ECFDF5', border: '1px solid #A7F3D0', marginBottom: '6px', fontSize: '0.76rem' }}>
                <strong style={{ color: '#065F46' }}>{dx.diagnosisName}</strong>
                <div style={{ color: '#64748B', fontSize: '0.68rem' }}>Immutable • {new Date(dx.confirmedAt).toLocaleDateString()}</div>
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

          {/* Approved Treatment Plan */}
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '14px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.86rem', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Pill size={15} color="#0F4C81" /> Treatment Plan ({consultation.treatmentPlans.length})
            </div>
            {consultation.treatmentPlans.map((plan) => (
              <div key={plan.id} style={{ padding: '8px', borderRadius: '8px', background: 'var(--bg-subtle)', marginBottom: '8px', fontSize: '0.74rem' }}>
                <div style={{ fontWeight: 800, color: '#0284C7', textTransform: 'uppercase' }}>{plan.approvalStatus}</div>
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
              <input className="input-field" placeholder="Modification reason (optional)" value={modReason} onChange={(e) => setModReason(e.target.value)} />
              <div style={{ display: 'flex', gap: '6px' }}>
                <button type="button" onClick={() => handleSaveTreatmentPlan('doctor_approved')} className="btn-primary" style={{ flex: 1, padding: '6px', fontSize: '0.75rem' }}>
                  Approve Plan
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveTreatmentPlan('doctor_modified')}
                  style={{ flex: 1, padding: '6px', borderRadius: '8px', border: '1px solid #0284C7', background: '#E0F2FE', color: '#0369A1', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}
                >
                  Save Modified
                </button>
              </div>
            </div>
          </div>

          {/* Investigations & Follow-Up */}
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '14px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.84rem', marginBottom: '6px', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <FlaskConical size={14} color="#7C3AED" /> Investigations ({consultation.investigations.length})
            </div>
            {consultation.investigations.map((inv) => (
              <div key={inv.id} style={{ fontSize: '0.74rem', marginBottom: '4px' }}>• {inv.testName} ({inv.urgency})</div>
            ))}
            <form onSubmit={handleAddInvestigation} style={{ display: 'flex', gap: '6px', marginBottom: '12px' }}>
              <input className="input-field" placeholder="Order lab/imaging" value={testName} onChange={(e) => setTestName(e.target.value)} required />
              <button type="submit" className="btn-primary" style={{ padding: '5px 10px', fontSize: '0.74rem' }}>Order</button>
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
            <h3 style={{ marginTop: 0 }}>{reportData.clinic.clinicName} — Consultation Summary</h3>
            <p style={{ fontSize: '0.82rem', color: '#475569' }}>
              <strong>Doctor:</strong> {reportData.clinic.doctorName} | <strong>Patient:</strong> {reportData.patient.fullName} ({reportData.patient.patientCode})
            </p>
            <hr />
            <p><strong>Chief Complaint:</strong> {reportData.consultation.chiefComplaint || '—'}</p>
            <p><strong>Confirmed Diagnoses:</strong> {reportData.confirmedDiagnoses.map((d: any) => d.diagnosisName).join(', ') || 'Pending'}</p>
            <div>
              <strong>Approved Treatment Plans:</strong>
              {reportData.treatmentPlans.map((tp: any) => (
                <ul key={tp.id}>
                  {tp.items.map((it: any) => (
                    <li key={it.id}>{it.itemName} — {it.dosage} {it.frequency}</li>
                  ))}
                </ul>
              ))}
            </div>
            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '16px' }}>
              <button type="button" onClick={() => setReportData(null)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#FFF' }}>Close</button>
              <button type="button" onClick={() => window.print()} className="btn-primary" style={{ padding: '8px 16px' }}>Print Report</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
