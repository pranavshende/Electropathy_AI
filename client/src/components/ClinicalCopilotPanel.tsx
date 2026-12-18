import React, { useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../services/api';
import { GraphPathDto, GraphRagModeOption } from '../types';
import { MarkdownMessage } from './MarkdownMessage';
import { FourBottleProtocolCard, OptimizedElectropathyProtocol } from './FourBottleProtocolCard';
import { useTranslation } from '../i18n/LanguageContext';
import { useVoiceInput } from '../utils/useVoiceInput';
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
  Mic,
  MicOff,
  GitBranch,
  ArrowRight,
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

function formatReadableExtraction(
  entityType: string,
  data: Record<string, any>,
  tr: (en: string, hi: string, mr: string) => string
): { label: string; summary: string } {
  const labels: Record<string, string> = {
    allergy: tr('Allergy', 'एलर्जी', 'अ‍ॅलर्जी'),
    symptom: tr('Symptom', 'लक्षण', 'लक्षण'),
    medical_history: tr('Medical History', 'चिकित्सा इतिहास', 'वैद्यकीय इतिहास'),
    medication: tr('Medication', 'दवा', 'औषध'),
    vital_observation: tr('Vital Sign', 'वाइटल संकेत', 'वाइटल नोंद'),
  };
  const parts: string[] = [];
  if (data?.allergen) parts.push(`${tr('Allergen:', 'एलर्जेन:', 'अ‍ॅलर्जी घटक:')} ${data.allergen}`);
  if (data?.symptom) parts.push(`${tr('Symptom:', 'लक्षण:', 'लक्षण:')} ${data.symptom}`);
  if (data?.condition) parts.push(`${tr('Condition:', 'स्थिति:', 'स्थिती:')} ${data.condition}`);
  if (data?.medicationName || data?.name) parts.push(`${tr('Medication:', 'दवा:', 'औषध:')} ${data.medicationName || data.name}`);
  if (data?.bloodPressureSys || data?.bloodPressureDia) parts.push(`${tr('BP:', 'बीपी:', 'रक्तदाब:')} ${data.bloodPressureSys || '?'}/${data.bloodPressureDia || '?'} mmHg`);
  if (data?.heartRate) parts.push(`${tr('HR:', 'हृदय गति:', 'हृदय गती:')} ${data.heartRate} bpm`);
  if (data?.temperatureC) parts.push(`${tr('Temp:', 'तापमान:', 'तापमान:')} ${data.temperatureC}°C`);
  if (data?.spo2) parts.push(`SpO2: ${data.spo2}%`);
  if (data?.severity) parts.push(`${tr('Severity:', 'गंभीरता:', 'तीव्रता:')} ${data.severity}`);
  if (data?.dosage) parts.push(`${tr('Dose:', 'खुराक:', 'मात्रा:')} ${data.dosage}`);
  if (data?.duration) parts.push(`${tr('Duration:', 'अवधि:', 'कालावधी:')} ${data.duration}`);
  return {
    label: labels[entityType] || tr('Clinical Update', 'क्लिनिकल अपडेट', 'क्लिनिकल अपडेट'),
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
  const { language, setLanguage, tr, trStatus } = useTranslation();
  const [activeMode, setActiveMode] = useState<'patient_consultation' | 'general_knowledge'>(mode);
  const [query, setQuery] = useState('');
  const [lastFailedQuery, setLastFailedQuery] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [ragMode, setRagMode] = useState<GraphRagModeOption>('auto');
  const [liveRagMeta, setLiveRagMeta] = useState<{ ragModeUsed?: string; graphPaths?: GraphPathDto[] } | null>(null);
  const [expandedGraphMsgs, setExpandedGraphMsgs] = useState<Record<string, boolean>>({});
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

  const { isSupported: voiceSupported, listening, toggleListening } = useVoiceInput(language, (spoken) => {
    setQuery((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
  });

  const loadConsultationHistory = useCallback(async () => {
    if (!consultationId) return;
    const res = await api.getConsultationAiHistory(consultationId);
    if (res.success) {
      setActiveConsultConvId(res.aiConversationId || null);
      setMessages(res.messages || []);
      setDifferentials(res.differentials || []);
      setPendingExtractions(res.pendingExtractions || []);
    }
  }, [consultationId]);

  useEffect(() => {
    let cancelled = false;
    setActiveMode(mode);
    setGeneralConvId(generalConversationId);

    if (mode === 'patient_consultation' && consultationId) {
      void api.getConsultationAiHistory(consultationId).then((res) => {
        if (!cancelled && res.success) {
          setActiveConsultConvId(res.aiConversationId || null);
          setMessages(res.messages || []);
          setDifferentials(res.differentials || []);
          setPendingExtractions(res.pendingExtractions || []);
        }
      });
    } else if (mode === 'general_knowledge') {
      if (generalConversationId) {
        void api.getAiConversationById(generalConversationId).then((res) => {
          if (!cancelled && res.success && res.conversation) {
            setDifferentials([]);
            setPendingExtractions([]);
            setMessages(res.conversation.messages || []);
          }
        });
      }
    }
    return () => {
      cancelled = true;
    };
  }, [mode, consultationId, generalConversationId]);

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
  };

  const sendMessageText = async (text: string) => {
    if ((!text.trim() && !attachedDocId) || loading) return;
    setError(null);
    setLastFailedQuery(null);
    setLoading(true);
    setStreamingText('');
    setLiveRagMeta(null);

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
              if (evt === 'reference' && (data?.ragModeUsed || data?.graphPaths)) {
                setLiveRagMeta({ ragModeUsed: data.ragModeUsed, graphPaths: data.graphPaths || [] });
              } else if (evt === 'content' && data?.chunk) {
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
          attachedDocId || undefined,
          ragMode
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

        await api.streamGeneralKnowledgeQuery(
          displayPrompt,
          language || 'en',
          generalConvId,
          {
            signal: controller.signal,
            onEvent: (evt, data) => {
              if (evt === 'started' && data?.aiConversationId) {
                completedConvId = data.aiConversationId;
              } else if (evt === 'reference' && (data?.ragModeUsed || data?.graphPaths)) {
                setLiveRagMeta({ ragModeUsed: data.ragModeUsed, graphPaths: data.graphPaths || [] });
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
          },
          ragMode
        );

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
      setLiveRagMeta(null);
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
      setKnowReqStatus(
        tr('Submitted to editorial team cleanly.', 'संपादकीय टीम को सफलतापूर्वक भेजा गया।', 'संपादकीय टीमकडे यशस्वीरित्या पाठवले.')
      );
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
              {activeMode === 'patient_consultation'
                ? tr('Patient Consultation Assistant', 'रोगी परामर्श सहायक', 'रुग्ण सल्लामसलत सहाय्यक')
                : tr('General Medical Assistant', 'सामान्य चिकित्सा सहायक', 'सामान्य वैद्यकीय सहाय्यक')}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#CBD5E1' }}>
              {activeMode === 'patient_consultation'
                ? `${patientLabel || tr('Active Patient Visit', 'सक्रिय रोगी विज़िट', 'सक्रिय रुग्ण भेट')} • ${tr('Context isolated strictly to this patient', 'संदर्भ केवल इसी रोगी तक सीमित है', 'संदर्भ केवळ या रुग्णापुरता मर्यादित आहे')}`
                : tr('General clinical & Electropathy reference • Separate from patient records', 'सामान्य क्लिनिकल और इलेक्ट्रोपैथी संदर्भ • रोगी रिकॉर्ड से अलग', 'सामान्य क्लिनिकल व इलेक्ट्रोपॅथी संदर्भ • रुग्ण नोंदींपासून वेगळे')}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <select
            value={ragMode}
            onChange={(e) => setRagMode(e.target.value as GraphRagModeOption)}
            aria-label={tr('GraphRAG retrieval mode', 'GraphRAG खोज मोड', 'GraphRAG शोध पद्धती')}
            title={tr(
              'Select GraphRAG retrieval strategy: Auto Router, Local Multi-Hop, Global Corpus, or DRIFT Hybrid',
              'GraphRAG खोज मोड चुनें: ऑटो, लोकल, ग्लोबल या DRIFT',
              'GraphRAG शोध पद्धती निवडा: ऑटो, लोकल, ग्लोबल किंवा DRIFT'
            )}
            style={{
              background: 'rgba(94, 234, 212, 0.14)',
              color: '#99F6E4',
              border: '1px solid rgba(94, 234, 212, 0.35)',
              borderRadius: '8px',
              padding: '4px 8px',
              fontSize: '0.7rem',
              fontWeight: 700,
            }}
          >
            <option value="auto" style={{ color: '#0F172A' }}>GraphRAG: Auto</option>
            <option value="local" style={{ color: '#0F172A' }}>GraphRAG: Local</option>
            <option value="global" style={{ color: '#0F172A' }}>GraphRAG: Global</option>
            <option value="drift" style={{ color: '#0F172A' }}>GraphRAG: DRIFT</option>
          </select>
          <button
            type="button"
            onClick={() => setShowKnowReqModal(true)}
            title={tr('Request missing topic or correction', 'छूटा हुआ विषय या सुधार का अनुरोध करें', 'गहाळ विषय किंवा दुरुस्तीची विनंती करा')}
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
            <Flag size={11} /> {tr('Request Knowledge Update', 'ज्ञान अपडेट अनुरोध', 'माहिती अद्यतन विनंती')}
          </button>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value as any)}
            aria-label={tr('Response language', 'उत्तर की भाषा', 'उत्तराची भाषा')}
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
            <option value="hi" style={{ color: '#0F172A' }}>हिन्दी (Hindi)</option>
            <option value="mr" style={{ color: '#0F172A' }}>मराठी (Marathi)</option>
          </select>
        </div>
      </div>

      {/* Readable & Editable Suggested Record Updates Banner (Zero Raw JSON) */}
      {activeMode === 'patient_consultation' && pendingExtractions.length > 0 && (
        <div
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderBottom: '1px solid var(--border-medium)',
            padding: '10px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Sparkles size={14} />
            <span>
              {tr(
                `Suggested Medical Record Updates (${pendingExtractions.length})`,
                `सुझाए गए मेडिकल रिकॉर्ड अपडेट (${pendingExtractions.length})`,
                `सुचवलेले वैद्यकीय नोंद बदल (${pendingExtractions.length})`
              )}
            </span>
          </div>
          {pendingExtractions.map((ext) => {
            const readable = formatReadableExtraction(ext.entityType, ext.extractedData || {}, tr);
            const isEditing = editingExtId === ext.id;
            return (
              <div
                key={ext.id}
                style={{
                  background: 'var(--bg-surface)',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-medium)',
                  fontSize: '0.76rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <div style={{ color: 'var(--text-main)' }}>
                    <strong style={{ color: 'var(--accent)' }}>
                      {tr('Type:', 'प्रकार:', 'प्रकार:')} {readable.label}
                    </strong>{' '}
                    — {readable.summary}
                    {ext.originalStatement && (
                      <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        {tr('Source:', 'स्रोत:', 'स्रोत:')} &ldquo;{ext.originalStatement}&rdquo;
                      </div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                    <button
                      type="button"
                      onClick={() => handleReviewExtraction(ext.id, 'confirm')}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '6px', border: 'none', background: '#059669', color: '#FFF', fontWeight: 700, cursor: 'pointer', fontSize: '0.72rem' }}
                    >
                      <CheckCircle2 size={12} /> {tr('Confirm', 'पुष्टि करें', 'निश्चित करा')}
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
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '6px', border: '1px solid var(--border-medium)', background: 'var(--bg-elevated)', color: 'var(--primary)', fontWeight: 700, cursor: 'pointer', fontSize: '0.72rem' }}
                    >
                      <Edit2 size={11} /> {tr('Edit & Confirm', 'संपादित कर पुष्टि करें', 'संपादित करून निश्चित करा')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewExtraction(ext.id, 'reject')}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '6px', border: '1px solid #FCA5A5', background: '#FEF2F2', color: '#991B1B', fontWeight: 700, cursor: 'pointer', fontSize: '0.72rem' }}
                    >
                      <XCircle size={12} /> {tr('Dismiss', 'खारिज करें', 'नाकारा')}
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-light)', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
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
                      {tr('Save Confirmed', 'पुष्ट कर सहेजें', 'निश्चित करून जतन करा')}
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
          <div style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
            <Brain size={32} color="var(--primary)" style={{ margin: '0 auto 10px' }} />
            <div style={{ fontWeight: 700, color: 'var(--text-main)', marginBottom: '4px' }}>
              {activeMode === 'patient_consultation' && intakeIncomplete
                ? tr(
                    'Step 1 First: Enter Patient Symptoms, Exam Notes & Vitals',
                    'चरण 1 पहले: रोगी के लक्षण, जांच नोट्स और वाइटल्स दर्ज करें',
                    'पायरी १ प्रथम: रुग्णाची लक्षणे, तपासणी नोंदी आणि वाइटल्स भरा'
                  )
                : activeMode === 'patient_consultation'
                  ? tr(
                      'Clinical details ready — ask for differential diagnosis or review',
                      'क्लिनिकल विवरण तैयार हैं — संभावित निदान या समीक्षा पूछें',
                      'क्लिनिकल तपशील तयार आहेत — संभाव्य निदान किंवा पुनरावलोकन विचारा'
                    )
                  : tr(
                      'Ask general medical, symptom, or Electropathy literature questions',
                      'सामान्य चिकित्सा, लक्षण या इलेक्ट्रोपैथी साहित्य के प्रश्न पूछें',
                      'सामान्य वैद्यकीय, लक्षणे किंवा इलेक्ट्रोपॅथी साहित्याचे प्रश्न विचारा'
                    )}
            </div>
            <div>
              {activeMode === 'patient_consultation' && intakeIncomplete
                ? tr(
                    'Record presenting symptoms, duration, and vitals in Step 1 above (or type detailed symptoms below) before running clinical analysis.',
                    'क्लिनिकल विश्लेषण चलाने से पहले ऊपर चरण 1 में वर्तमान लक्षण, अवधि और वाइटल्स दर्ज करें (या नीचे विस्तृत लक्षण लिखें)।',
                    'क्लिनिकल विश्लेषण सुरू करण्यापूर्वी वर पायरी १ मध्ये सद्य लक्षणे, कालावधी आणि वाइटल्स नोंदवा (किंवा खाली सविस्तर लक्षणे लिहा).'
                  )
                : activeMode === 'patient_consultation'
                  ? tr(
                      'Generates possible differential diagnoses, investigations, warning signs, and treatment options for clinician review.',
                      'चिकित्सक की समीक्षा के लिए संभावित विभेदक निदान, जांच, चेतावनी संकेत और उपचार विकल्प तैयार करता है।',
                      'डॉक्टरांच्या तपासणीसाठी संभाव्य निदान, तपासण्या, धोक्याची चिन्हे आणि उपचार पर्याय तयार करते.'
                    )
                  : tr(
                      'General conversations remain completely separate from patient charts.',
                      'सामान्य बातचीत रोगी के चार्ट से पूरी तरह अलग रहती है।',
                      'सामान्य संभाषणे रुग्णांच्या नोंदींपासून पूर्णपणे वेगळी राहतात.'
                    )}
            </div>
            {activeMode === 'patient_consultation' && intakeIncomplete && onOpenIntakeStep && (
              <div style={{ marginTop: '12px' }}>
                <button
                  type="button"
                  onClick={onOpenIntakeStep}
                  style={{ padding: '7px 14px', borderRadius: '8px', border: 'none', background: '#0F4C81', color: '#FFFFFF', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
                >
                  {tr('Open Step 1 Clinical Intake →', 'चरण 1 क्लिनिकल इनटेक खोलें →', 'पायरी १ क्लिनिकल माहिती उघडा →')}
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
                    <div style={{ background: 'var(--bg-surface)', borderRadius: '10px', padding: '12px', border: '1px solid #F59E0B', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div style={{ fontWeight: 800, fontSize: '0.8rem', color: 'var(--accent)' }}>
                        {tr(
                          'Step 1 Required: Complete Clinical Details Before Analysis',
                          'चरण 1 आवश्यक: विश्लेषण से पहले क्लिनिकल विवरण पूरा करें',
                          'पायरी १ आवश्यक: विश्लेषणापूर्वी क्लिनिकल तपशील पूर्ण करा'
                        )}
                      </div>
                      {Array.isArray(payload.missingDetails) && payload.missingDetails.length > 0 && (
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-main)' }}>
                          <strong>{tr('Missing on chart:', 'चार्ट में अधूरी जानकारी:', 'चार्टवर गहाळ माहिती:')}</strong> {payload.missingDetails.join(' • ')}
                        </div>
                      )}
                      {onOpenIntakeStep && (
                        <div>
                          <button
                            type="button"
                            onClick={onOpenIntakeStep}
                            style={{ padding: '6px 12px', borderRadius: '8px', border: 'none', background: '#0F4C81', color: '#FFFFFF', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
                          >
                            {tr('Fill Clinical Details & Vitals First →', 'पहले क्लिनिकल विवरण और वाइटल्स भरें →', 'प्रथम क्लिनिकल तपशील व वाइटल्स भरा →')}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {payload?.followUpQuestions?.length > 0 && (
                    <div style={{ background: 'var(--bg-surface)', borderRadius: '10px', padding: '10px', border: '1px solid var(--border-medium)' }}>
                      <div style={{ fontWeight: 800, fontSize: '0.76rem', color: 'var(--primary)', marginBottom: '4px' }}>
                        {payload?.needsMoreInfo
                          ? tr('Details Needed to Proceed:', 'आगे बढ़ने के लिए आवश्यक विवरण:', 'पुढे जाण्यासाठी आवश्यक तपशील:')
                          : tr('Targeted Follow-Up Questions:', 'लक्षित अनुवर्ती प्रश्न:', 'संबंधित पाठपुरावा प्रश्न:')}
                      </div>
                      <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.78rem', color: 'var(--text-main)' }}>
                        {payload.followUpQuestions.map((q: string, idx: number) => (
                          <li key={idx}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {payload?.treatmentDraft && (
                    <div style={{ background: 'var(--bg-surface)', borderRadius: '10px', padding: '10px', border: '1px solid var(--border-medium)' }}>
                      <div style={{ fontWeight: 800, fontSize: '0.78rem', color: 'var(--primary)', marginBottom: '6px' }}>
                        {tr(
                          'Suggested Treatment Options (Requires Clinician Approval)',
                          'सुझाए गए उपचार विकल्प (चिकित्सक अनुमोदन आवश्यक)',
                          'सुचवलेले उपचार पर्याय (डॉक्टरांची मान्यता आवश्यक)'
                        )}
                      </div>
                      {payload.treatmentDraft.evidenceBasedOptions?.length > 0 && (
                        <div style={{ fontSize: '0.76rem', marginBottom: '4px' }}>
                          <strong>{tr('Evidence-Based Medical Options:', 'साक्ष्य-आधारित चिकित्सा विकल्प:', 'पुराव्यावर आधारित वैद्यकीय पर्याय:')}</strong>{' '}
                          {payload.treatmentDraft.evidenceBasedOptions.map((o: any) => o.name).join(', ')}
                        </div>
                      )}
                      {payload.treatmentDraft.electropathyOptions?.length > 0 && (
                        <div style={{ fontSize: '0.76rem', marginBottom: '4px' }}>
                          <strong>{tr('Electropathy Reference Options:', 'इलेक्ट्रोपैथी संदर्भ विकल्प:', 'इलेक्ट्रोपॅथी संदर्भ पर्याय:')}</strong>{' '}
                          {payload.treatmentDraft.electropathyOptions
                            .map((o: any) => `${o.remedyCode} ${o.name} (${o.dilution || 'D3'})`)
                            .join(', ')}
                        </div>
                      )}
                      {payload.treatmentDraft.risksAndContraindications?.length > 0 && (
                        <div style={{ fontSize: '0.74rem', color: '#B45309' }}>
                          <strong>{tr('Contraindications & Precautions:', 'सावधानियाँ और निषेध:', 'काळजी आणि निर्बंध:')}</strong>{' '}
                          {payload.treatmentDraft.risksAndContraindications.join(' • ')}
                        </div>
                      )}
                    </div>
                  )}

                  {payload?.dualProtocol && (
                    <FourBottleProtocolCard dualProtocol={payload.dualProtocol} onAdoptProtocol={onAdoptProtocol} />
                  )}

                  {(payload?.ragModeUsed || (Array.isArray(payload?.graphPaths) && payload.graphPaths.length > 0)) && (
                    <div style={{ fontSize: '0.73rem', background: 'var(--bg-surface)', border: '1px solid var(--border-light)', padding: '7px 10px', borderRadius: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700, color: 'var(--primary)' }}>
                          <GitBranch size={12} />
                          {tr('Retrieval:', 'खोज पद्धति:', 'शोध पद्धती:')} {String(payload.ragModeUsed || 'graph').replace(/_/g, ' ')}
                          {Array.isArray(payload.graphPaths) && payload.graphPaths.length > 0 && ` • ${payload.graphPaths.length} ${tr('verified graph paths', 'सत्यापित ग्राफ पथ', 'प्रमाणित ग्राफ मार्ग')}`}
                        </span>
                        {Array.isArray(payload.graphPaths) && payload.graphPaths.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setExpandedGraphMsgs((prev) => ({ ...prev, [m.id]: !prev[m.id] }))}
                            style={{ border: 'none', background: 'transparent', color: 'var(--primary)', fontWeight: 700, fontSize: '0.71rem', cursor: 'pointer', padding: 0 }}
                          >
                            {expandedGraphMsgs[m.id] ? tr('Hide Paths', 'पथ छिपाएं', 'मार्ग लपवा') : tr('Inspect Graph Paths', 'ग्राफ पथ देखें', 'ग्राफ मार्ग पहा')}
                          </button>
                        )}
                      </div>
                      {expandedGraphMsgs[m.id] && Array.isArray(payload.graphPaths) && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', paddingTop: '4px', borderTop: '1px dashed var(--border-light)' }}>
                          {payload.graphPaths.slice(0, 5).map((gp: GraphPathDto, pIdx: number) => (
                            <div key={pIdx} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px', fontSize: '0.71rem', color: 'var(--text-main)' }}>
                              {gp.nodes.map((step, sIdx) => (
                                <React.Fragment key={sIdx}>
                                  <span style={{ padding: '1px 6px', borderRadius: '5px', background: 'var(--bg-page)', border: '1px solid var(--border-light)', fontWeight: 600 }}>
                                    {step.entityName}
                                  </span>
                                  {step.relationToNext && (
                                    <span style={{ color: 'var(--primary)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                                      <ArrowRight size={10} /> {step.relationToNext}
                                    </span>
                                  )}
                                </React.Fragment>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {payload?.citations?.length > 0 && (
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', background: 'var(--bg-surface)', border: '1px solid var(--border-light)', padding: '8px 10px', borderRadius: '8px' }}>
                      <strong>{tr('Referenced Sources:', 'संदर्भित स्रोत:', 'संदर्भित स्रोत:')}</strong>{' '}
                      {payload.citations.map((c: any) => c.citation || c.category || tr('Clinical Reference', 'क्लिनिकल संदर्भ', 'क्लिनिकल संदर्भ')).join(' • ')}
                    </div>
                  )}

                  {/* Copy, Regenerate & Persistent Feedback Actions */}
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px', paddingTop: '4px', borderTop: '1px dashed var(--border-medium)' }}>
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                      {tr(
                        'Clinical review required. Electropathy material reflects reference literature and not validated efficacy.',
                        'क्लिनिकल समीक्षा आवश्यक है। इलेक्ट्रोपैथी सामग्री संदर्भ साहित्य को दर्शाती है, प्रमाणित प्रभावशीलता को नहीं।',
                        'क्लिनिकल तपासणी आवश्यक आहे. इलेक्ट्रोपॅथी माहिती संदर्भ साहित्यावर आधारित आहे, प्रमाणित परिणामांवर नाही.'
                      )}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                      {isLastAssistant && !loading && (
                        <button
                          type="button"
                          onClick={handleRegenerateLast}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', fontSize: '0.7rem', cursor: 'pointer', color: 'var(--text-main)' }}
                        >
                          <RefreshCw size={11} /> {tr('Regenerate', 'पुनः उत्पन्न करें', 'पुन्हा तयार करा')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy(m.id, m.content)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 8px', borderRadius: '6px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', fontSize: '0.7rem', cursor: 'pointer', color: 'var(--text-main)' }}
                      >
                        {copiedId === m.id ? <Check size={12} color="#10B981" /> : <Copy size={12} />}
                        <span>{copiedId === m.id ? tr('Copied', 'कॉपी किया गया', 'कॉपी झाले') : tr('Copy', 'कॉपी', 'कॉपी')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => persistFeedback(m.id, payload?.recommendationId, 'useful')}
                        title={tr('Useful', 'उपयोगी', 'उपयुक्त')}
                        style={{ padding: '3px 7px', borderRadius: '6px', border: '1px solid var(--border-medium)', background: feedbackGiven[m.id] === 'useful' ? '#D1FAE5' : 'var(--bg-surface)', cursor: 'pointer' }}
                      >
                        <ThumbsUp size={12} color="#047857" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setFeedbackModalMsg({ msgId: m.id, recId: payload?.recommendationId })}
                        title={tr('Report Issue / Needs Review', 'समस्या रिपोर्ट करें / समीक्षा आवश्यक', 'समस्या नोंदवा / तपासणी आवश्यक')}
                        style={{ padding: '3px 7px', borderRadius: '6px', border: '1px solid var(--border-medium)', background: feedbackGiven[m.id] && feedbackGiven[m.id] !== 'useful' ? '#FEE2E2' : 'var(--bg-surface)', cursor: 'pointer' }}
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
          <div style={{ backgroundColor: 'var(--bg-elevated)', border: '1px solid var(--border-medium)', borderRadius: '14px', padding: '12px 14px', fontSize: '0.84rem', color: 'var(--text-main)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {liveRagMeta?.ragModeUsed && (
              <div style={{ fontSize: '0.71rem', color: 'var(--primary)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <GitBranch size={12} /> {String(liveRagMeta.ragModeUsed).replace(/_/g, ' ')}
                {liveRagMeta.graphPaths && liveRagMeta.graphPaths.length > 0 ? ` • ${liveRagMeta.graphPaths.length} paths` : ''}
              </div>
            )}
            {streamingText ? (
              <MarkdownMessage content={streamingText} />
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)', fontWeight: 600 }}>
                <Loader2 size={15} className="animate-spin" />
                <span>{tr('Preparing response...', 'उत्तर तैयार किया जा रहा है...', 'उत्तर तयार करत आहे...')}</span>
              </div>
            )}
          </div>
        )}

        {/* Structured Differential Diagnosis Cards (deduplicated by condition name) */}
        {activeMode === 'patient_consultation' && differentials.length > 0 && (
          <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '12px' }}>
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
                  <div style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--text-main)', marginBottom: '8px' }}>
                    {tr(
                      `Possible Differential Diagnoses (${uniqueDdx.length})`,
                      `संभावित विभेदक निदान (${uniqueDdx.length})`,
                      `संभाव्य विभेदक निदान (${uniqueDdx.length})`
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {uniqueDdx.map((ddx) => (
                <div key={ddx.id} style={{ padding: '10px 12px', borderRadius: '10px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-surface)', fontSize: '0.78rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <div style={{ fontWeight: 800, color: 'var(--text-main)' }}>
                      {ddx.conditionName}{' '}
                      <span style={{ fontSize: '0.68rem', padding: '2px 7px', borderRadius: '999px', background: '#FEF3C7', color: '#92400E' }}>
                        {trStatus(ddx.clinicalUrgency)}
                      </span>
                    </div>
                    {ddx.doctorStatus !== 'promoted_to_confirmed' ? (
                      <button
                        type="button"
                        onClick={() => handlePromoteDdx(ddx.id)}
                        style={{ padding: '4px 10px', borderRadius: '6px', border: 'none', background: '#0F4C81', color: '#FFF', fontWeight: 700, fontSize: '0.72rem', cursor: 'pointer' }}
                      >
                        {tr('Confirm Diagnosis', 'निदान की पुष्टि करें', 'निदान निश्चित करा')}
                      </button>
                    ) : (
                      <span style={{ color: '#059669', fontWeight: 700, fontSize: '0.72rem' }}>
                        {tr('✓ Confirmed', '✓ पुष्ट', '✓ निश्चित')}
                      </span>
                    )}
                  </div>
                  {Array.isArray(ddx.supportingFindings) && ddx.supportingFindings.length > 0 && (
                    <div style={{ color: 'var(--text-muted)', marginTop: '4px' }}>
                      <strong>{tr('Supporting:', 'सहायक लक्षण:', 'सहाय्यक लक्षणे:')}</strong> {ddx.supportingFindings.join(', ')}
                    </div>
                  )}
                  {Array.isArray(ddx.suggestedInvestigations) && ddx.suggestedInvestigations.length > 0 && (
                    <div style={{ color: 'var(--primary)', marginTop: '2px' }}>
                      <strong>{tr('Suggested Workup:', 'सुझाई गई जांच:', 'सुचवलेल्या तपासण्या:')}</strong> {ddx.suggestedInvestigations.join(', ')}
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
              <RefreshCw size={12} /> {tr('Retry', 'पुनः प्रयास करें', 'पुन्हा प्रयत्न करा')}
            </button>
          )}
        </div>
      )}

      {/* Input Bar with Optional Report Attachment & Stop Generating */}
      <form
        onSubmit={handleSend}
        style={{ padding: '12px', borderTop: '1px solid var(--border-light)', background: 'var(--bg-elevated)', display: 'flex', flexDirection: 'column', gap: '8px' }}
      >
        {activeMode === 'patient_consultation' && patientDocuments.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem' }}>
            <Paperclip size={13} color="var(--primary)" />
            <select
              value={attachedDocId}
              onChange={(e) => setAttachedDocId(e.target.value)}
              className="input-field"
              style={{ flex: 1, padding: '4px 8px', fontSize: '0.74rem' }}
            >
              <option value="">
                {tr('Attach an uploaded patient medical report (optional)...', 'अपलोड की गई रोगी मेडिकल रिपोर्ट संलग्न करें (वैकल्पिक)...', 'अपलोड केलेला रुग्ण वैद्यकीय अहवाल जोडा (पर्यायी)...')}
              </option>
              {patientDocuments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.originalName} ({d.documentType})
                </option>
              ))}
            </select>
          </div>
        )}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <input
            className="input-field"
            placeholder={
              activeMode === 'patient_consultation'
                ? tr(
                    'Enter clinical findings, vitals, or ask to review attached report...',
                    'क्लिनिकल निष्कर्ष, वाइटल्स दर्ज करें या संलग्न रिपोर्ट की समीक्षा करने को कहें...',
                    'क्लिनिकल निष्कर्ष, वाइटल्स नोंदवा किंवा जोडलेला अहवाल तपासण्यास सांगा...'
                  )
                : tr(
                    'Ask general medical or Electropathy reference question...',
                    'सामान्य चिकित्सा या इलेक्ट्रोपैथी संदर्भ प्रश्न पूछें...',
                    'सामान्य वैद्यकीय किंवा इलेक्ट्रोपॅथी संदर्भ प्रश्न विचारा...'
                  )
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={loading}
            style={{ flex: 1, minWidth: 0 }}
          />
          {voiceSupported && !loading && (
            <button
              type="button"
              onClick={toggleListening}
              className={listening ? 'mic-listening-pulse' : undefined}
              aria-label={listening ? tr('Stop voice input', 'आवाज़ रोकें', 'आवाज थांबवा') : tr('Voice input', 'आवाज़ से लिखें', 'आवाजाने लिहा')}
              title={listening ? tr('Listening... tap to stop', 'सुन रहा है... रोकने के लिए टैप करें', 'ऐकत आहे... थांबवण्यासाठी टॅप करा') : tr('Dictate in EN / HI / MR', 'अंग्रेजी / हिंदी / मराठी में बोलें', 'इंग्रजी / हिंदी / मराठीत बोला')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '44px',
                height: '44px',
                borderRadius: '10px',
                border: listening ? '1px solid #DC2626' : '1px solid var(--border-medium)',
                background: listening ? '#FEE2E2' : 'var(--bg-surface)',
                color: listening ? '#DC2626' : 'var(--primary)',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              {listening ? <MicOff size={16} /> : <Mic size={16} />}
            </button>
          )}
          {loading ? (
            <button
              type="button"
              onClick={handleStopStreaming}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '10px', border: 'none', background: '#DC2626', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer', flexShrink: 0 }}
            >
              <Square size={14} /> {tr('Stop', 'रोकें', 'थांबवा')}
            </button>
          ) : (
            <button
              type="submit"
              className="btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', flexShrink: 0 }}
            >
              <Send size={15} /> <span className="hide-on-mobile">{tr('Ask Assistant', 'सहायक से पूछें', 'सहाय्यकाला विचारा')}</span>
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
            style={{ background: 'var(--bg-surface)', color: 'var(--text-main)', borderRadius: '14px', padding: '18px', width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '10px' }}
          >
            <h4 style={{ margin: 0, fontWeight: 800 }}>
              {tr('Submit AI Quality Feedback', 'एआई गुणवत्ता प्रतिक्रिया सबमिट करें', 'एआय गुणवत्ता अभिप्राय सबमिट करा')}
            </h4>
            <select className="input-field" value={feedbackCategory} onChange={(e) => setFeedbackCategory(e.target.value)}>
              <option value="not_helpful">{tr('Not Useful', 'उपयोगी नहीं', 'उपयुक्त नाही')}</option>
              <option value="incorrect_information">{tr('Incorrect Information', 'गलत जानकारी', 'चुकीची माहिती')}</option>
              <option value="missing_reference">{tr('Missing Reference', 'संदर्भ गायब', 'संदर्भ उपलब्ध नाही')}</option>
              <option value="incomplete_response">{tr('Incomplete Response', 'अधूरा उत्तर', 'अपूर्ण उत्तर')}</option>
              <option value="safety_concern">{tr('Potential Safety Concern', 'संभावित सुरक्षा चिंता', 'संभाव्य सुरक्षिततेची चिंता')}</option>
              <option value="other">{tr('Other Feedback', 'अन्य प्रतिक्रिया', 'इतर अभिप्राय')}</option>
            </select>
            <textarea
              className="input-field"
              rows={3}
              placeholder={tr('Optional non-identifying note for reviewers (avoid patient names)', 'समीक्षकों के लिए वैकल्पिक नोट (रोगी के नाम से बचें)', 'तपासनीसांसाठी पर्यायी टीप (रुग्णाचे नाव टाळा)')}
              value={feedbackReason}
              onChange={(e) => setFeedbackReason(e.target.value)}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setFeedbackModalMsg(null)} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)' }}>
                {tr('Cancel', 'रद्द करें', 'रद्द करा')}
              </button>
              <button type="submit" className="btn-primary" style={{ padding: '6px 14px' }}>
                {tr('Submit Feedback', 'प्रतिक्रिया भेजें', 'अभिप्राय पाठवा')}
              </button>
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
            style={{ background: 'var(--bg-surface)', color: 'var(--text-main)', borderRadius: '14px', padding: '18px', width: '100%', maxWidth: '420px', display: 'flex', flexDirection: 'column', gap: '10px' }}
          >
            <h4 style={{ margin: 0, fontWeight: 800 }}>
              {tr('Request Medical Library Update', 'चिकित्सा पुस्तकालय अपडेट का अनुरोध करें', 'वैद्यकीय ग्रंथालय अद्यतनाची विनंती करा')}
            </h4>
            <select className="input-field" value={knowReqForm.category} onChange={(e) => setKnowReqForm({ ...knowReqForm, category: e.target.value })}>
              <option value="missing_topic">{tr('Missing Medical Topic', 'छूटा हुआ चिकित्सा विषय', 'गहाळ वैद्यकीय विषय')}</option>
              <option value="missing_reference">{tr('Missing Electropathy Reference', 'इलेक्ट्रोपैथी संदर्भ गायब', 'गहाळ इलेक्ट्रोपॅथी संदर्भ')}</option>
              <option value="outdated_info">{tr('Outdated Information', 'पुरानी जानकारी', 'जुनी माहिती')}</option>
              <option value="incorrect_content">{tr('Incorrect Reference Content', 'गलत संदर्भ सामग्री', 'चुकीची संदर्भ माहिती')}</option>
              <option value="clinical_guideline">{tr('Additional Clinical Guideline', 'अतिरिक्त क्लिनिकल दिशानिर्देश', 'अतिरिक्त क्लिनिकल मार्गदर्शक तत्त्वे')}</option>
            </select>
            <input required className="input-field" placeholder={tr('Topic / Reference Name', 'विषय / संदर्भ का नाम', 'विषय / संदर्भाचे नाव')} value={knowReqForm.topic} onChange={(e) => setKnowReqForm({ ...knowReqForm, topic: e.target.value })} />
            <textarea required className="input-field" rows={3} placeholder={tr('Describe what should be added or updated...', 'बताएं कि क्या जोड़ा या अपडेट किया जाना चाहिए...', 'काय जोडले किंवा अद्यतनित केले पाहिजे ते सांगा...')} value={knowReqForm.details} onChange={(e) => setKnowReqForm({ ...knowReqForm, details: e.target.value })} />
            {knowReqStatus && <div style={{ color: '#059669', fontSize: '0.8rem', fontWeight: 700 }}>{knowReqStatus}</div>}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setShowKnowReqModal(false)} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)' }}>
                {tr('Close', 'बंद करें', 'बंद करा')}
              </button>
              <button type="submit" className="btn-primary" style={{ padding: '6px 14px' }}>
                {tr('Submit Request', 'अनुरोध भेजें', 'विनंती पाठवा')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
