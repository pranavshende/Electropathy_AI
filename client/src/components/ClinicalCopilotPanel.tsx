import React, { useState, useEffect } from 'react';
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
} from 'lucide-react';

interface ClinicalCopilotPanelProps {
  mode: 'patient_consultation' | 'general_knowledge';
  consultationId?: string;
  patientLabel?: string;
  generalConversationId?: string;
  onConversationCreated?: (convId: string) => void;
  onClinicalDataChanged?: () => Promise<void>;
  onAdoptProtocol?: (protocol: OptimizedElectropathyProtocol) => void;
}

export const ClinicalCopilotPanel: React.FC<ClinicalCopilotPanelProps> = ({
  mode,
  consultationId,
  patientLabel,
  generalConversationId,
  onConversationCreated,
  onClinicalDataChanged,
  onAdoptProtocol,
}) => {
  const { language, setLanguage } = useTranslation();
  const [activeMode, setActiveMode] = useState<'patient_consultation' | 'general_knowledge'>(mode);
  const [query, setQuery] = useState('');
  const [lastFailedQuery, setLastFailedQuery] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<any[]>([]);
  const [differentials, setDifferentials] = useState<any[]>([]);
  const [pendingExtractions, setPendingExtractions] = useState<any[]>([]);
  const [generalConvId, setGeneralConvId] = useState<string | undefined>(generalConversationId);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [feedbackGiven, setFeedbackGiven] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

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
      setMessages(res.messages || []);
      setDifferentials(res.differentials || []);
      setPendingExtractions(res.pendingExtractions || []);
    }
  };

  const sendMessageText = async (text: string) => {
    if (!text.trim() || loading) return;
    setError(null);
    setLastFailedQuery(null);
    setLoading(true);

    const tempId = `temp-${Date.now()}`;
    setMessages((prev) => [...prev, { id: tempId, role: 'user', content: text }]);

    try {
      if (activeMode === 'patient_consultation' && consultationId) {
        const res = await api.sendConsultationAiMessage(consultationId, text, language || 'en');
        if (res.success) {
          await loadConsultationHistory();
        } else {
          setLastFailedQuery(text);
          setError(res.message || 'Unable to generate clinical suggestions right now.');
        }
      } else {
        const res = await api.sendGeneralKnowledgeQuery(text, language || 'en', generalConvId);
        if (res.success && res.message) {
          if (!generalConvId && res.aiConversationId && onConversationCreated) {
            onConversationCreated(res.aiConversationId);
          }
          setGeneralConvId(res.aiConversationId);
          setMessages((prev) => [
            ...prev.filter((m) => m.id !== tempId),
            { id: `${tempId}-u`, role: 'user', content: text },
            res.message,
          ]);
        } else {
          setLastFailedQuery(text);
          setError(res.message || 'Unable to retrieve medical reference response.');
        }
      }
    } catch {
      setLastFailedQuery(text);
      setError('Connection to AI Assistant interrupted. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || loading) return;
    const text = query.trim();
    setQuery('');
    await sendMessageText(text);
  };

  const handleCopy = (id: string, content: string) => {
    navigator.clipboard?.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const handleReviewExtraction = async (extractionId: string, action: 'confirm' | 'reject') => {
    if (!consultationId) return;
    const res = await api.reviewPendingExtraction(consultationId, extractionId, action);
    if (res.success) {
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

  return (
    <div
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '16px',
        border: '1px solid #E2E8F0',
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
          padding: '14px 18px',
          backgroundColor: '#0B2D3E',
          color: '#FFFFFF',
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
                ? `${patientLabel || 'Active Patient Visit'} • Privacy-protected clinical support`
                : 'General clinical & Electropathy medical reference • Separate from patient records'}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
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
          <span
            style={{
              padding: '3px 10px',
              borderRadius: '999px',
              fontSize: '0.68rem',
              fontWeight: 700,
              backgroundColor: 'rgba(13, 148, 136, 0.25)',
              color: '#99F6E4',
            }}
          >
            Doctor Review Required
          </span>
        </div>
      </div>

      {/* Confirmation-Gated Suggested Record Updates Banner */}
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
            <span>Suggested Record Updates Awaiting Your Approval ({pendingExtractions.length})</span>
          </div>
          {pendingExtractions.map((ext) => (
            <div
              key={ext.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                background: '#FFFFFF',
                padding: '6px 10px',
                borderRadius: '8px',
                border: '1px solid #FCD34D',
                fontSize: '0.76rem',
              }}
            >
              <div>
                <strong style={{ textTransform: 'uppercase', color: '#B45309' }}>[{ext.entityType}]</strong>{' '}
                {JSON.stringify(ext.extractedData)}
              </div>
              <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={() => handleReviewExtraction(ext.id, 'confirm')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 8px',
                    borderRadius: '6px',
                    border: 'none',
                    background: '#059669',
                    color: '#FFF',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '0.72rem',
                  }}
                >
                  <CheckCircle2 size={12} /> Confirm
                </button>
                <button
                  type="button"
                  onClick={() => handleReviewExtraction(ext.id, 'reject')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 8px',
                    borderRadius: '6px',
                    border: '1px solid #FCA5A5',
                    background: '#FEF2F2',
                    color: '#991B1B',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '0.72rem',
                  }}
                >
                  <XCircle size={12} /> Dismiss
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Messages & Structured Output Stream */}
      <div style={{ flex: 1, overflowY: 'auto', padding: '16px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {messages.length === 0 && (
          <div style={{ textAlign: 'center', padding: '36px 16px', color: '#64748B', fontSize: '0.84rem' }}>
            <Brain size={32} color="#0284C7" style={{ margin: '0 auto 10px' }} />
            <div style={{ fontWeight: 700, color: '#0F172A', marginBottom: '4px' }}>
              {activeMode === 'patient_consultation'
                ? 'Enter patient symptoms, clinical findings, or diagnostic questions'
                : 'Ask general medical, symptom, or Electropathy literature questions'}
            </div>
            <div>
              {activeMode === 'patient_consultation'
                ? 'Generates possible differential diagnoses, investigations, red-flag warnings, and treatment suggestions for your clinical review.'
                : 'General conversations remain completely separate from patient charts.'}
            </div>
          </div>
        )}

        {messages.map((m) => {
          const payload = m.structuredPayload;
          return (
            <div
              key={m.id}
              style={{
                alignSelf: m.role === 'user' ? 'flex-end' : 'stretch',
                maxWidth: m.role === 'user' ? '82%' : '100%',
                backgroundColor: m.role === 'user' ? '#0F4C81' : '#F8FAFC',
                color: m.role === 'user' ? '#FFFFFF' : '#0F172A',
                border: m.role === 'user' ? 'none' : '1px solid #E2E8F0',
                borderRadius: '14px',
                padding: '12px 14px',
                fontSize: '0.84rem',
              }}
            >
              {m.role === 'user' ? (
                <div>{m.content}</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {/* Emergency Alerts */}
                  {payload?.emergencyAlerts?.length > 0 && (
                    <div
                      style={{
                        backgroundColor: '#FEE2E2',
                        border: '1px solid #F87171',
                        color: '#991B1B',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        fontWeight: 700,
                        fontSize: '0.8rem',
                      }}
                    >
                      {payload.emergencyAlerts.map((a: string, i: number) => (
                        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <ShieldAlert size={15} />
                          <span>{a}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <MarkdownMessage content={m.content} />

                  {/* Follow-up Questions */}
                  {payload?.followUpQuestions?.length > 0 && (
                    <div style={{ background: '#EFF6FF', borderRadius: '10px', padding: '10px', border: '1px solid #BFDBFE' }}>
                      <div style={{ fontWeight: 800, fontSize: '0.76rem', color: '#1E40AF', marginBottom: '4px' }}>
                        Targeted Follow-Up Questions:
                      </div>
                      <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.78rem', color: '#1E3A8A' }}>
                        {payload.followUpQuestions.map((q: string, idx: number) => (
                          <li key={idx}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* 10-Part Treatment Draft Summary */}
                  {payload?.treatmentDraft && (
                    <div style={{ background: '#FFFFFF', borderRadius: '10px', padding: '10px', border: '1px solid #CBD5E1' }}>
                      <div style={{ fontWeight: 800, fontSize: '0.78rem', color: '#0F4C81', marginBottom: '6px' }}>
                        10-Part Treatment Draft (Requires Doctor Approval)
                      </div>
                      {payload.treatmentDraft.evidenceBasedOptions?.length > 0 && (
                        <div style={{ fontSize: '0.76rem', marginBottom: '4px' }}>
                          <strong>Evidence-Based:</strong>{' '}
                          {payload.treatmentDraft.evidenceBasedOptions.map((o: any) => o.name).join(', ')}
                        </div>
                      )}
                      {payload.treatmentDraft.electropathyOptions?.length > 0 && (
                        <div style={{ fontSize: '0.76rem', marginBottom: '4px' }}>
                          <strong>Traditional Electropathy:</strong>{' '}
                          {payload.treatmentDraft.electropathyOptions
                            .map((o: any) => `${o.remedyCode} ${o.name} (${o.dilution || 'D3'})`)
                            .join(', ')}
                        </div>
                      )}
                      {payload.treatmentDraft.risksAndContraindications?.length > 0 && (
                        <div style={{ fontSize: '0.74rem', color: '#B45309' }}>
                          <strong>Contraindications / Precautions:</strong>{' '}
                          {payload.treatmentDraft.risksAndContraindications.join(' • ')}
                        </div>
                      )}
                    </div>
                  )}

                  {payload?.dualProtocol && (
                    <FourBottleProtocolCard dualProtocol={payload.dualProtocol} onAdoptProtocol={onAdoptProtocol} />
                  )}

                  {/* Source References */}
                  {payload?.citations?.length > 0 && (
                    <div style={{ fontSize: '0.74rem', color: '#475569', background: '#F1F5F9', padding: '8px 10px', borderRadius: '8px' }}>
                      <strong>Referenced Sources:</strong>{' '}
                      {payload.citations.map((c: any) => c.citation || c.category || 'Clinical Reference').join(' • ')}
                    </div>
                  )}

                  {/* Copy & Doctor Feedback Actions */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', paddingTop: '4px', borderTop: '1px dashed #E2E8F0' }}>
                    <span style={{ fontSize: '0.68rem', color: '#64748B' }}>
                      AI clinical suggestions require Doctor confirmation. Electropathy references are traditional literature pending clinical validation.
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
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
                        onClick={() => setFeedbackGiven((f) => ({ ...f, [m.id]: 'useful' }))}
                        title="Helpful"
                        style={{ padding: '3px 6px', borderRadius: '6px', border: '1px solid #CBD5E1', background: feedbackGiven[m.id] === 'useful' ? '#D1FAE5' : '#FFFFFF', cursor: 'pointer' }}
                      >
                        <ThumbsUp size={12} color="#047857" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setFeedbackGiven((f) => ({ ...f, [m.id]: 'needs_review' }))}
                        title="Needs Review"
                        style={{ padding: '3px 6px', borderRadius: '6px', border: '1px solid #CBD5E1', background: feedbackGiven[m.id] === 'needs_review' ? '#FEE2E2' : '#FFFFFF', cursor: 'pointer' }}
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

        {/* Persisted Structured Differential Diagnosis Cards */}
        {mode === 'patient_consultation' && differentials.length > 0 && (
          <div style={{ borderTop: '1px solid #E2E8F0', paddingTop: '12px' }}>
            <div style={{ fontWeight: 800, fontSize: '0.82rem', color: '#0F172A', marginBottom: '8px' }}>
              Structured Differential Diagnoses ({differentials.length})
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {differentials.map((ddx) => (
                <div
                  key={ddx.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid #CBD5E1',
                    backgroundColor: '#FFFFFF',
                    fontSize: '0.78rem',
                  }}
                >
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
                        style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          border: 'none',
                          background: '#0F4C81',
                          color: '#FFF',
                          fontWeight: 700,
                          fontSize: '0.72rem',
                          cursor: 'pointer',
                        }}
                      >
                        Promote to Confirmed Dx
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

      {/* Input Bar */}
      <form
        onSubmit={handleSend}
        style={{
          padding: '12px',
          borderTop: '1px solid #E2E8F0',
          background: '#F8FAFC',
          display: 'flex',
          gap: '8px',
        }}
      >
        <input
          className="input-field"
          placeholder={
            mode === 'patient_consultation'
              ? 'Enter clinical findings, vitals, or ask for DDx / workup...'
              : 'Ask general clinical or Electropathy literature question...'
          }
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          disabled={loading}
          style={{ flex: 1 }}
        />
        <button
          type="submit"
          disabled={loading}
          className="btn-primary"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px' }}
        >
          {loading ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          <span>{loading ? 'Analyzing...' : 'Ask Copilot'}</span>
        </button>
      </form>
    </div>
  );
};
