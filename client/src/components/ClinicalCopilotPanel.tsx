import React, { useState, useEffect, useRef } from 'react';
import { api } from '../services/api';
import { MarkdownMessage } from './MarkdownMessage';
import { FourBottleProtocolCard, OptimizedElectropathyProtocol } from './FourBottleProtocolCard';
import { useTranslation } from '../i18n/LanguageContext';
import {
  Brain,
  Send,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  BookOpen,
  Stethoscope,
  ShieldAlert,
  Sparkles,
  Copy,
  Check,
  RefreshCw,
  ThumbsUp,
  ThumbsDown,
  Square,
  Paperclip,
  Edit2,
  Flag,
} from 'lucide-react';

interface ClinicalCopilotPanelProps {
  mode: 'patient_consultation' | 'general_knowledge';
  consultationId?: string;
  patientLabel?: string;
  patientDocuments?: any[];
  generalConversationId?: string;
  onConversationCreated?: (convId: string) => void;
  onClinicalDataChanged?: () => Promise<void>;
  onAdoptProtocol?: (protocol: OptimizedElectropathyProtocol) => void;
  onOpenIntakeStep?: () => void;
  intakeIncomplete?: boolean;
}

function formatReadableExtraction(entityType: string, data: Record<string, any>): { label: string; summary: string } {
  const labels: Record<string, string> = {
    allergy: 'Allergy',
    symptom: 'Symptom',
    medical_history: 'Medical History',
    medication: 'Medication',
    vital_observation: 'Vital Sign',
  };
  const parts: string[] = [];
  if (data?.allergen) parts.push(`Allergen: ${data.allergen}`);
  if (data?.symptom) parts.push(`Symptom: ${data.symptom}`);
  if (data?.condition) parts.push(`Condition: ${data.condition}`);
  if (data?.medicationName || data?.name) parts.push(`Medication: ${data.medicationName || data.name}`);
  if (data?.bloodPressureSys || data?.bloodPressureDia) parts.push(`BP: ${data.bloodPressureSys || '?'}/${data.bloodPressureDia || '?'} mmHg`);
  if (data?.heartRate) parts.push(`HR: ${data.heartRate} bpm`);
  if (data?.temperatureC) parts.push(`Temp: ${data.temperatureC}°C`);
  if (data?.spo2) parts.push(`SpO2: ${data.spo2}%`);
  if (data?.severity) parts.push(`Severity: ${data.severity}`);
  if (data?.dosage) parts.push(`Dose: ${data.dosage}`);
  if (data?.duration) parts.push(`Duration: ${data.duration}`);
  return {
    label: labels[entityType] || 'Clinical Update',
    summary: parts.length > 0 ? parts.join(' • ') : Object.entries(data || {}).map(([k, v]) => `${k}: ${v}`).join(' • '),
  };
}

export const ClinicalCopilotPanel: React.FC<ClinicalCopilotPanelProps> = ({
  mode,
  consultationId,
  patientLabel,
  patientDocuments = [],
  generalConversationId,
  onConversationCreated,
  onClinicalDataChanged,
  onAdoptProtocol,
  onOpenIntakeStep,
  intakeIncomplete = false,
}) => {
  const { language, setLanguage } = useTranslation();
  const [activeMode, setActiveMode] = useState<'patient_consultation' | 'general_knowledge'>(mode);
  const [query, setQuery] = useState('');
  const [lastFailedQuery, setLastFailedQuery] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [messages, setMessages] = useState<any[]>([]);
  const [differentials, setDifferentials] = useState<any[]>([]);
  const [pendingExtractions, setPendingExtractions] = useState<any[]>([]);
  const [generalConvId, setGeneralConvId] = useState<string | undefined>(generalConversationId);
  const [activeConsultConvId, setActiveConsultConvId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedbackGiven, setFeedbackGiven] = useState<Record<string, string>>({});
  const [feedbackModalMsg, setFeedbackModalMsg] = useState<{ msgId: string; recId?: string } | null>(null);
  const [feedbackCategory, setFeedbackCategory] = useState('not_helpful');
  const [feedbackReason, setFeedbackReason] = useState('');

  // Editable extraction state
  const [editingExtId, setEditingExtId] = useState<string | null>(null);
  const [editingExtFields, setEditingExtFields] = useState<Record<string, string>>({});

  // Attached patient report state (Phase 6)
  const [attachedDocId, setAttachedDocId] = useState('');

  // Knowledge improvement request modal
  const [showKnowReqModal, setShowKnowReqModal] = useState(false);
  const [knowReqForm, setKnowReqForm] = useState({ category: 'missing_topic', topic: '', details: '' });
  const [knowReqStatus, setKnowReqStatus] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setActiveMode(mode);
  }, [mode]);

  useEffect(() => {
    setGeneralConvId(generalConversationId);
  }, [generalConversationId]);

  useEffect(() => {
    if (activeMode === 'patient_consultation' && consultationId) {
      loadConsultationHistory();
    } else if (activeMode === 'general_knowledge') {
      setDifferentials([]);
      setPendingExtractions([]);
      if (generalConversationId) {
        api.getAiConversationById(generalConversationId).then((res) => {
          if (res.success && res.conversation) {
            setMessages(res.conversation.messages || []);
          }
        });
      } else {
        setMessages([]);
      }
    }
  }, [activeMode, consultationId, generalConversationId]);

  const loadConsultationHistory = async () => {
    if (!consultationId) return;
    const res = await api.getConsultationAiHistory(consultationId);
    if (res.success) {
      setActiveConsultConvId(res.aiConversationId || null);
      setMessages(res.messages || []);
      setDifferentials(res.differentials || []);
      setPendingExtractions(res.pendingExtractions || []);
    }
  };

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
  };

  const sendMessageText = async (text: string) => {
    if ((!text.trim() && !attachedDocId) || loading) return;
    setError(null);
    setLastFailedQuery(null);
    setLoading(true);
    setStreamingText('');

    const displayPrompt = text.trim() || 'Analyze attached clinical report';
    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [...prev, { id: tempId, role: 'user', content: displayPrompt }]);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      if (activeMode === 'patient_consultation' && consultationId) {
        let completedPayload: any = null;
        let wasCancelled = false;
        await api.streamConsultationAiMessage(
          consultationId,
          displayPrompt,
          language || 'en',
          {
            signal: controller.signal,
            onEvent: (evt, data) => {
              if (evt === 'content' && data?.chunk) {
                setStreamingText((prev) => prev + data.chunk);
              } else if (evt === 'completed') {
                completedPayload = data;
              } else if (evt === 'cancelled') {
                wasCancelled = true;
              } else if (evt === 'error') {
                throw new Error(data?.message || 'Unable to generate clinical suggestions.');
              }
            },
          },
          attachedDocId || undefined
        );
        setAttachedDocId('');
        if (completedPayload) {
          await loadConsultationHistory();
          if (completedPayload.reportAnalysis && onClinicalDataChanged) {
            await onClinicalDataChanged();
          }
        } else if (wasCancelled) {
          setMessages((prev) => [
            ...prev,
            { id: `stopped-${Date.now()}`, role: 'assistant', content: `${streamingText || 'Response generation stopped.'}\n\n*(Stopped by clinician)*` },
          ]);
        }
      } else {
        let completedConvId = generalConvId;
        let completedMsg: any = null;
        let wasCancelled = false;

        await api.streamGeneralKnowledgeQuery(displayPrompt, language || 'en', generalConvId, {
          signal: controller.signal,
          onEvent: (evt, data) => {
            if (evt === 'started' && data?.aiConversationId) {
              completedConvId = data.aiConversationId;
            } else if (evt === 'content' && data?.chunk) {
              setStreamingText((prev) => prev + data.chunk);
            } else if (evt === 'completed') {
              completedConvId = data.aiConversationId;
              completedMsg = data.message;
            } else if (evt === 'cancelled') {
              wasCancelled = true;
              completedConvId = data?.aiConversationId || completedConvId;
            } else if (evt === 'error') {
              throw new Error(data?.message || 'Unable to retrieve reference response.');
            }
          },
        });

        if (completedConvId && !generalConvId && onConversationCreated) {
          onConversationCreated(completedConvId);
        }
        if (completedConvId) setGeneralConvId(completedConvId);

        if (completedMsg) {
          setMessages((prev) => [
            ...prev.filter((m) => m.id !== tempId),
            { id: `${tempId}-u`, role: 'user', content: displayPrompt },
            completedMsg,
          ]);
        } else if (wasCancelled && completedConvId) {
          const convRes = await api.getAiConversationById(completedConvId);
          if (convRes.success && convRes.conversation) {
            setMessages(convRes.conversation.messages || []);
          }
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setLastFailedQuery(displayPrompt);
        setError(err?.message || 'The AI Assistant is temporarily unavailable. You can continue managing patients and consultations.');
      }
    } finally {
      abortControllerRef.current = null;
      setStreamingText('');
      setLoading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!query.trim() && !attachedDocId) || loading) return;
    const text = query.trim();
    setQuery('');
    await sendMessageText(text);
  };

  const handleRegenerateLast = () => {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUser?.content) {
      sendMessageText(lastUser.content);
    }
  };

  const handleCopy = (id: string, content: string) => {
    navigator.clipboard?.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const persistFeedback = async (msgId: string, recId: string | undefined, category: string, reason?: string) => {
    const convId = activeMode === 'patient_consultation' ? activeConsultConvId : generalConvId;
    if (!convId) return;
    const res = await api.submitMessageFeedback({
      aiConversationId: convId,
      messageId: msgId,
      recommendationId: recId,
      category,
      reason,
    });
    if (res.success) {
      setFeedbackGiven((f) => ({ ...f, [msgId]: category }));
    }
  };

  const handleReviewExtraction = async (extractionId: string, action: 'confirm' | 'reject', editedData?: Record<string, any>) => {
    if (!consultationId) return;
    const res = await api.reviewPendingExtraction(consultationId, extractionId, action, editedData);
    if (res.success) {
      setEditingExtId(null);
      await loadConsultationHistory();
      if (action === 'confirm' && onClinicalDataChanged) {
        await onClinicalDataChanged();
      }
    }
  };

  const handlePromoteDdx = async (ddxId: string) => {
    if (!consultationId) return;
    const res = await api.promoteDifferentialToConfirmed(consultationId, ddxId);
    if (res.success) {
      await loadConsultationHistory();
      if (onClinicalDataChanged) {
        await onClinicalDataChanged();
      }
    }
  };

  const handleSubmitKnowReq = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.createDoctorImprovementRequest(knowReqForm);
    if (res.success) {
      setKnowReqForm({ category: 'missing_topic', topic: '', details: '' });
      setKnowReqStatus('Submitted to editorial team cleanly.');
      setTimeout(() => {
        setShowKnowReqModal(false);
        setKnowReqStatus(null);
      }, 1200);
    }
  };

  return (
    <div
      className="theme-card"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderRadius: '12px',
        border: '1px solid var(--border-light)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        minHeight: '540px',
        maxHeight: '78vh',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '12px 16px',
          backgroundColor: '#111C26',
          color: '#FFFFFF',
          borderBottom: '1px solid rgba(255,255,255,0.08)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {activeMode === 'patient_consultation' ? <Stethoscope size={18} color="#5EEAD4" /> : <BookOpen size={18} color="#5EEAD4" />}
          <div>
            <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>
              {activeMode === 'patient_consultation' ? 'Patient Consultation Assistant' : 'General Medical Assistant'}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#CBD5E1' }}>
              {activeMode === 'patient_consultation'
                ? `${patientLabel || 'Active Patient Visit'} • Context isolated strictly to this patient`
                : 'General clinical & Electropathy reference • Separate from patient records'}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <button
            type="button"
            onClick={() => setShowKnowReqModal(true)}
            title="Request missing topic or correction"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              background: 'rgba(255,255,255,0.12)',
              color: '#E2E8F0',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: '8px',
              padding: '4px 8px',
              fontSize: '0.7rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Flag size={11} /> Request Knowledge Update
          </button>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as any)}
            aria-label="Response language"
            style={{
              background: 'rgba(255,255,255,0.12)',
              color: '#FFFFFF',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: '8px',
              padding: '4px 8px',
              fontSize: '0.72rem',
              fontWeight: 700,
            }}
          >
            <option value="en" style={{ color: '#0F172A' }}>English</option>
            <option value="hi" style={{ color: '#0F172A' }}>Hindi</option>
            <option value="mr" style={{ color: '#0F172A' }}>Marathi</option>
          </select>
        </div>
      </div>

      {/* Readable & Editable Suggested Record Updates Banner (Zero Raw JSON) */}
      {activeMode === 'patient_consultation' && pendingExtractions.length > 0 && (
        <div
          style={{
            backgroundColor: '#FFFBEB',
            borderBottom: '1px solid #FDE68A',
            padding: '10px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ fontSize: '0.76rem', fontWeight: 800, color: '#92400E', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Sparkles size={14} />
            <span>Suggested Medical Record Updates ({pendingExtractions.length})</span>
          </div>
          {pendingExtractions.map((ext) => {
            const readable = formatReadableExtraction(ext.entityType, ext.extractedData || {});
            const isEditing = editingExtId === ext.id;
            return (
              <div
                key={ext.id}
                style={{
                  background: '#FFFFFF',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: '1px solid #FCD34D',
                  fontSize: '0.76rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div>
                    <strong style={{ color: '#B45309' }}>Type: {readable.label}</strong> — {readable.summary}
                    {ext.originalStatement && (
                      <div style={{ fontSize: '0.7rem', color: '#64748B', marginTop: '2px' }}>
                        Source: &ldquo;{ext.originalStatement}&rdquo;
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => handleReviewExtraction(ext.id, 'confirm')}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '6px', border: 'none', background: '#059669', color: '#FFF', fontWeight: 700, cursor: 'pointer', fontSize: '0.72rem' }}
                    >
                      <CheckCircle2 size={12} /> Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingExtId(ext.id);
                        const initial: Record<string, string> = {};
                        Object.entries(ext.extractedData || {}).forEach(([k, v]) => {
                          initial[k] = String(v ?? '');
                        });
                        setEditingExtFields(initial);
                      }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '6px', border: '1px solid #CBD5E1', background: '#F8FAFC', color: '#0F4C81', fontWeight: 700, cursor: 'pointer', fontSize: '0.72rem' }}
                    >
                      <Edit2 size={11} /> Edit &amp; Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewExtraction(ext.id, 'reject')}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '6px', border: '1px solid #FCA5A5', background: '#FEF2F2', color: '#991B1B', fontWeight: 700, cursor: 'pointer', fontSize: '0.72rem' }}
                    >
                      <XCircle size={12} /> Dismiss
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid #E2E8F0', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                    {Object.entries(editingExtFields).map(([k, v]) => (
                      <input
                        key={k}
                        className="input-field"
                        value={v}
                        placeholder={k}
                        onChange={(e) => setEditingExtFields((prev) => ({ ...prev, [k]: e.target.value }))}
                        style={{ flex: '1 1 130px', padding: '4px 8px', fontSize: '0.74rem' }}
                      />
                    ))}
                    <button
                      type="button"
                      onClick={() => handleReviewExtraction(ext.id, 'confirm', editingExtFields)}
                      style={{ padding: '4px 10px', borderRadius: '6px', border: 'none', background: '#0F766E', color: '#FFF', fontWeight: 700, fontSize: '0.72rem', cursor: 'pointer' }}
                    >
                      Save Confirmed
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Messages & Streaming Output */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {messages.length === 0 && !streamingText && (
          <div style={{ textAlign: 'center', padding: '32px 16px', color: '#64748B', fontSize: '0.84rem' }}>
            <Brain size={32} color="#0284C7" style={{ margin: '0 auto 10px' }} />
            <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: '4px' }}>
              {activeMode === 'patient_consultation' && intakeIncomplete
                ? 'Step 1 First: Enter Patient Symptoms, Exam Notes & Vitals'
                : activeMode === 'patient_consultation'
                  ? 'Clinical details ready — ask for differential diagnosis or review'
                  : 'Ask general medical, symptom, or Electropathy literature questions'}
            </div>
            <div>
              {activeMode === 'patient_consultation' && intakeIncomplete
                ? 'Record presenting symptoms, duration, and vitals in Step 1 above (or type detailed symptoms below) before running clinical analysis.'
                : activeMode === 'patient_consultation'
                  ? 'Generates possible differential diagnoses, investigations, warning signs, and treatment options for clinician review.'
                  : 'General conversations remain completely separate from patient charts.'}
            </div>
            {activeMode === 'patient_consultation' && intakeIncomplete && onOpenIntakeStep && (
              <div style={{ marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={onOpenIntakeStep}
                  style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#0F4C81', color: '#FFFFFF', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
                >
                  Open Step 1 Clinical Intake →
                </button>
              </div>
            )}
          </div>
        )}

        {messages.map((m, msgIdx) => {
          const payload = m.structuredPayload;
          const isLastAssistant = m.role === 'assistant' && msgIdx === messages.length - 1;
          return (
            <div
              key={m.id}
              style={{
                alignSelf: m.role === 'user' ? 'flex-end' : 'stretch',
                maxWidth: m.role === 'user' ? '82%' : '100%',
                backgroundColor: m.role === 'user' ? '#0F4C5C' : 'var(--bg-elevated)',
                color: m.role === 'user' ? '#FFFFFF' : 'var(--text-main)',
                border: m.role === 'user' ? 'none' : '1px solid var(--border-light)',
                borderRadius: '12px',
                padding: '12px 14px',
                fontSize: '0.84rem',
              }}
            >
              {m.role === 'user' ? (
                <div>{m.content}</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {payload?.emergencyAlerts?.length > 0 && (
                    <div style={{ backgroundColor: '#FEE2E2', border: '1px solid #F87171', color: '#991B1B', padding: '10px 12px', borderRadius: '10px', fontWeight: 700, fontSize: '0.8rem' }}>
                      {payload.emergencyAlerts.map((a: string, i: number) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <ShieldAlert size={15} />
                          <span>{a}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <MarkdownMessage content={m.content} />

                  {payload?.needsMoreInfo && (!payload?.differentials || payload.differentials.length === 0) && (
                    <div style={{ background: '#FFFBEB', borderRadius: '10px', padding: '12px', border: '1px solid #FCD34D', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ fontWeight: 800, fontSize: '0.8rem', color: '#92400E' }}>
                        Step 1 Required: Complete Clinical Details Before Analysis
                      </div>
                      {Array.isArray(payload.missingDetails) && payload.missingDetails.length > 0 && (
                        <div style={{ fontSize: '0.75rem', color: '#78350F' }}>
                          <strong>Missing on chart:</strong> {payload.missingDetails.join(' • ')}
                        </div>
                      )}
                      {onOpenIntakeStep && (
                        <div>
                          <button
                            type="button"
                            onClick={onOpenIntakeStep}
                            style={{ padding: '6px 12px', borderRadius: '8px', border: 'none', background: '#0F4C81', color: '#FFFFFF', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                          >
                            Fill Clinical Details &amp; Vitals First →
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {payload?.followUpQuestions?.length > 0 && (
                    <div style={{ background: '#EFF6FF', borderRadius: '10px', padding: '10px', border: '1px solid #BFDBFE' }}>
                      <div style={{ fontWeight: 800, fontSize: '0.76rem', color: '#1E40AF', marginBottom: '4px' }}>
                        {payload?.needsMoreInfo ? 'Details Needed to Proceed:' : 'Targeted Follow-Up Questions:'}
                      </div>
                      <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.78rem', color: '#1E3A8A' }}>
                        {payload.followUpQuestions.map((q: string, idx: number) => (
                          <li key={idx}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {payload?.treatmentDraft && (
                    <div style={{ background: '#FFFFFF', borderRadius: '10px', padding: '10px', border: '1px solid #CBD5E1' }}>
                      <div style={{ fontWeight: 800, fontSize: '0.78rem', color: '#0F4C81', marginBottom: '6px' }}>
                        Suggested Treatment Options (Requires Clinician Approval)
                      </div>
                      {payload.treatmentDraft.evidenceBasedOptions?.length > 0 && (
                        <div style={{ fontSize: '0.76rem', marginBottom: '4px' }}>
                          <strong>Evidence-Based Medical Options:</strong>{' '}
                          {payload.treatmentDraft.evidenceBasedOptions.map((o: any) => o.name).join(', ')}
                        </div>
                      )}
                      {payload.treatmentDraft.electropathyOptions?.length > 0 && (
                        <div style={{ fontSize: '0.76rem', marginBottom: '4px' }}>
                          <strong>Electropathy Reference Options:</strong>{' '}
                          {payload.treatmentDraft.electropathyOptions
                            .map((o: any) => `${o.remedyCode} ${o.name} (${o.dilution || 'D3'})`)
                            .join(', ')}
                        </div>
                      )}
                      {payload.treatmentDraft.risksAndContraindications?.length > 0 && (
                        <div style={{ fontSize: '0.74rem', color: '#B45309' }}>
                          <strong>Contraindications &amp; Precautions:</strong>{' '}
                          {payload.treatmentDraft.risksAndContraindications.join(' • ')}
                        </div>
                      )}
                    </div>
                  )}

                  {payload?.dualProtocol && (
                    <FourBottleProtocolCard dualProtocol={payload.dualProtocol} onAdoptProtocol={onAdoptProtocol} />
                  )}

                  {payload?.citations?.length > 0 && (
                    <div style={{ fontSize: '0.74rem', color: '#475569', background: '#F1F5F9', padding: '8px 10px', borderRadius: '8px' }}>
                      <strong>Referenced Sources:</strong>{' '}
                      {payload.citations.map((c: any) => c.citation || c.category || 'Clinical Reference').join(' • ')}
                    </div>
                  )}

                  {/* Copy, Regenerate & Persistent Feedback Actions */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', paddingTop: '4px', borderTop: '1px dashed #E2E8F0' }}>
                    <span style={{ fontSize: '0.68rem', color: '#64748B' }}>
                      Clinical review required. Electropathy material reflects reference literature and not validated efficacy.
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      {isLastAssistant && !loading && (
                        <button
                          type="button"
                          onClick={handleRegenerateLast}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '6px', border: '1px solid #CBD5E1', background: '#FFFFFF', fontSize: '0.7rem', cursor: 'pointer', color: '#334155' }}
                        >
                          <RefreshCw size={11} /> Regenerate
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(m.id, m.content)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '6px', border: '1px solid #CBD5E1', background: '#FFFFFF', fontSize: '0.7rem', cursor: 'pointer', color: '#334155' }}
                      >
                        {copiedId === m.id ? <Check size={12} color="#10B981" /> : <Copy size={12} />}
                        <span>{copiedId === m.id ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => persistFeedback(m.id, payload?.recommendationId, 'useful')}
                        title="Useful"
                        style={{ padding: '3px 7px', borderRadius: '6px', border: '1px solid #CBD5E1', background: feedbackGiven[m.id] === 'useful' ? '#D1FAE5' : '#FFFFFF', cursor: 'pointer' }}
                      >
                        <ThumbsUp size={12} color="#047857" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setFeedbackModalMsg({ msgId: m.id, recId: payload?.recommendationId })}
                        title="Report Issue / Needs Review"
                        style={{ padding: '3px 7px', borderRadius: '6px', border: '1px solid #CBD5E1', background: feedbackGiven[m.id] && feedbackGiven[m.id] !== 'useful' ? '#FEE2E2' : '#FFFFFF', cursor: 'pointer' }}
                      >
                        <ThumbsDown size={12} color="#B91C1C" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Progressive Live Streaming Bubble */}
        {loading && (
          <div style={{ backgroundColor: '#F8FAFC', border: '1px solid #BAE6FD', borderRadius: '14px', padding: '12px 14px', fontSize: '0.84rem' }}>
            {streamingText ? (
              <MarkdownMessage content={streamingText} />
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#0369A1', fontWeight: 600 }}>
                <Loader2 size={15} className="animate-spin" />
                <span>Preparing response...</span>
              </div>
            )}
          </div>
        )}

        {/* Structured Differential Diagnosis Cards (deduplicated by condition name) */}
        {activeMode === 'patient_consultation' && differentials.length > 0 && (
          <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '12px' }}>
            {(() => {
              const seen = new Set<string>();
              const uniqueDdx = differentials.filter((d) => {
                const key = (d.conditionName || '').trim().toLowerCase();
                if (seen.has(key)) return false;
                seen.add(key);
                return true;
              });
              return (
                <>
                  <div style={{ fontWeight: 800, fontSize: '0.82rem', color: '#0F172A', marginBottom: '8px' }}>
                    Possible Differential Diagnoses ({uniqueDdx.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {uniqueDdx.map((ddx) => (
                <div key={ddx.id} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', backgroundColor: '#FFFFFF', fontSize: '0.78rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <div style={{ fontWeight: 800, color: '#0F172A' }}>
                      {ddx.conditionName}{' '}
                      <span style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: '999px', background: '#FEF3C7', color: '#92400E' }}>
                        {ddx.clinicalUrgency}
                      </span>
                    </div>
                    {ddx.doctorStatus !== 'promoted_to_confirmed' ? (
                      <button
                        type="button"
                        onClick={() => handlePromoteDdx(ddx.id)}
                        style={{ padding: '4px 10px', borderRadius: '6px', border: 'none', background: '#0F4C81', color: '#FFF', fontWeight: 700, fontSize: '0.72rem', cursor: 'pointer' }}
                      >
                        Confirm Diagnosis
                      </button>
                    ) : (
                      <span style={{ color: '#059669', fontWeight: 700, fontSize: '0.72rem' }}>✓ Confirmed</span>
                    )}
                  </div>
                  {Array.isArray(ddx.supportingFindings) && ddx.supportingFindings.length > 0 && (
                    <div style={{ color: '#475569', marginTop: '4px' }}>
                      <strong>Supporting:</strong> {ddx.supportingFindings.join(', ')}
                    </div>
                  )}
                  {Array.isArray(ddx.suggestedInvestigations) && ddx.suggestedInvestigations.length > 0 && (
                    <div style={{ color: '#0369A1', marginTop: '2px' }}>
                      <strong>Suggested Workup:</strong> {ddx.suggestedInvestigations.join(', ')}
                    </div>
                  )}
                </div>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </div>

      {error && (
        <div style={{ padding: '8px 14px', background: '#FEE2E2', color: '#991B1B', fontSize: '0.78rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <AlertTriangle size={14} /> {error}
          </span>
          {lastFailedQuery && (
            <button
              type="button"
              onClick={() => sendMessageText(lastFailedQuery)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '6px', border: 'none', background: '#991B1B', color: '#FFFFFF', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
            >
              <RefreshCw size={12} /> Retry
            </button>
          )}
        </div>
      )}

      {/* Input Bar with Optional Report Attachment & Stop Generating */}
      <form
        onSubmit={handleSend}
        style={{ padding: '12px', borderTop: '1px solid #E2E8F0', background: '#F8FAFC', display: 'flex', flexDirection: 'column', gap: '8px' }}
      >
        {activeMode === 'patient_consultation' && patientDocuments.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem' }}>
            <Paperclip size={13} color="#0F4C81" />
            <select
              value={attachedDocId}
              onChange={(e) => setAttachedDocId(e.target.value)}
              className="input-field"
              style={{ flex: 1, padding: '4px 8px', fontSize: '0.74rem' }}
            >
              <option value="">Attach an uploaded patient medical report (optional)...</option>
              {patientDocuments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.originalName} ({d.documentType})
                </option>
              ))}
            </select>
          </div>
        )}
        <div style={{ display: 'flex', gap: '8px' }}>
          <input
            className="input-field"
            placeholder={
              activeMode === 'patient_consultation'
                ? 'Enter clinical findings, vitals, or ask to review attached report...'
                : 'Ask general medical or Electropathy reference question...'
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={loading}
            style={{ flex: 1 }}
          />
          {loading ? (
            <button
              type="button"
              onClick={handleStopStreaming}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '10px', border: 'none', background: '#DC2626', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}
            >
              <Square size={14} /> Stop
            </button>
          ) : (
            <button
              type="submit"
              className="btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px' }}
            >
              <Send size={15} /> Ask Assistant
            </button>
          )}
        </div>
      </form>

      {/* Detailed Feedback Modal */}
      {feedbackModalMsg && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setFeedbackModalMsg(null)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              await persistFeedback(feedbackModalMsg.msgId, feedbackModalMsg.recId, feedbackCategory, feedbackReason);
              setFeedbackReason('');
              setFeedbackModalMsg(null);
            }}
            style={{ background: '#FFFFFF', borderRadius: '14px', padding: '18px', width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '10px' }}
          >
            <h4 style={{ margin: 0, fontWeight: 800 }}>Submit AI Quality Feedback</h4>
            <select className="input-field" value={feedbackCategory} onChange={(e) => setFeedbackCategory(e.target.value)}>
              <option value="not_helpful">Not Useful</option>
              <option value="incorrect_information">Incorrect Information</option>
              <option value="missing_reference">Missing Reference</option>
              <option value="incomplete_response">Incomplete Response</option>
              <option value="safety_concern">Potential Safety Concern</option>
              <option value="other">Other Feedback</option>
            </select>
            <textarea
              className="input-field"
              rows={3}
              placeholder="Optional non-identifying note for reviewers (avoid patient names)"
              value={feedbackReason}
              onChange={(e) => setFeedbackReason(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setFeedbackModalMsg(null)} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #CBD5E1' }}>Cancel</button>
              <button type="submit" className="btn-primary" style={{ padding: '6px 14px' }}>Submit Feedback</button>
            </div>
          </form>
        </div>
      )}

      {/* Knowledge Improvement Request Modal */}
      {showKnowReqModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }} onClick={() => setShowKnowReqModal(false)}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitKnowReq}
            style={{ background: '#FFFFFF', borderRadius: '14px', padding: '18px', width: '100%', maxWidth: '420px', display: 'flex', flexDirection: 'column', gap: '10px' }}
          >
            <h4 style={{ margin: 0, fontWeight: 800 }}>Request Medical Library Update</h4>
            <select className="input-field" value={knowReqForm.category} onChange={(e) => setKnowReqForm({ ...knowReqForm, category: e.target.value })}>
              <option value="missing_topic">Missing Medical Topic</option>
              <option value="missing_reference">Missing Electropathy Reference</option>
              <option value="outdated_info">Outdated Information</option>
              <option value="incorrect_content">Incorrect Reference Content</option>
              <option value="clinical_guideline">Additional Clinical Guideline</option>
            </select>
            <input required className="input-field" placeholder="Topic / Reference Name" value={knowReqForm.topic} onChange={(e) => setKnowReqForm({ ...knowReqForm, topic: e.target.value })} />
            <textarea required className="input-field" rows={3} placeholder="Describe what should be added or updated..." value={knowReqForm.details} onChange={(e) => setKnowReqForm({ ...knowReqForm, details: e.target.value })} />
            {knowReqStatus && <div style={{ color: '#03543F', fontSize: '0.8rem', fontWeight: 700 }}>{knowReqStatus}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setShowKnowReqModal(false)} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid #CBD5E1' }}>Close</button>
              <button type="submit" className="btn-primary" style={{ padding: '6px 14px' }}>Submit Request</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
