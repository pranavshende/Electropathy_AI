import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { DoctorPatientSummary } from '../types';
import { ClinicalCopilotPanel } from './ClinicalCopilotPanel';
import { MessageSquareHeart, Plus, Search, Trash2, Edit2, User as UserIcon, BookOpen } from 'lucide-react';

interface DoctorAiAssistantPageProps {
  initialConversationId?: string | null;
  initialPatientId?: string | null;
  initialConsultationId?: string | null;
  onClearInitial?: () => void;
}

export const DoctorAiAssistantPage: React.FC<DoctorAiAssistantPageProps> = ({
  initialConversationId,
  initialPatientId,
  initialConsultationId,
  onClearInitial,
}) => {
  const [mode, setMode] = useState<'general_knowledge' | 'patient_consultation'>(
    initialPatientId || initialConsultationId ? 'patient_consultation' : 'general_knowledge'
  );
  const [conversations, setConversations] = useState<any[]>([]);
  const [convSearch, setConvSearch] = useState('');
  const [activeConvId, setActiveConvId] = useState<string | undefined>(initialConversationId || undefined);

  // Patient Consultation Selector
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState(initialPatientId || '');
  const [selectedPatientDocs, setSelectedPatientDocs] = useState<any[]>([]);
  const [consultations, setConsultations] = useState<any[]>([]);
  const [selectedConsultationId, setSelectedConsultationId] = useState(initialConsultationId || '');
  const [startingVisit, setStartingVisit] = useState(false);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const loadConversations = async () => {
    const res = await api.listAiConversations({ search: convSearch || undefined });
    if (res.success) {
      setConversations(res.conversations || []);
    }
  };

  useEffect(() => {
    loadConversations();
    api.getDoctorPatients({ limit: 50 }).then((res) => {
      if (res.success) setPatients(res.patients || []);
    });
  }, []);

  useEffect(() => {
    if (!selectedPatientId) {
      setConsultations([]);
      setSelectedConsultationId('');
      setSelectedPatientDocs([]);
      return;
    }
    Promise.all([
      api.listPatientConsultations(selectedPatientId),
      api.getDoctorPatientProfile(selectedPatientId),
    ]).then(([res, profRes]) => {
      if (res.success) {
        const list = res.consultations || [];
        setConsultations(list);
        if (!initialConsultationId && list.length > 0) {
          setSelectedConsultationId(list[0].id);
        }
      }
      if (profRes.success && profRes.patient) {
        setSelectedPatientDocs(profRes.patient.medicalDocuments || []);
      }
    });
  }, [selectedPatientId]);

  const handleSelectConversation = async (c: any) => {
    setActiveConvId(c.id);
    if (c.mode === 'patient_consultation' && c.consultationId && c.patientId) {
      setMode('patient_consultation');
      setSelectedPatientId(c.patientId);
      setSelectedConsultationId(c.consultationId);
    } else {
      setMode('general_knowledge');
    }
  };

  const handleNewChat = () => {
    setActiveConvId(undefined);
    if (onClearInitial) onClearInitial();
    if (mode === 'patient_consultation' && !selectedConsultationId && selectedPatientId) {
      // Doctor can start consultation right below
    }
  };

  const handleQuickStartVisit = async () => {
    if (!selectedPatientId) return;
    setStartingVisit(true);
    try {
      const res = await api.startConsultation(selectedPatientId, { chiefComplaint: 'AI Consultation Assessment' });
      if (res.success && res.consultation) {
        setConsultations((prev) => [res.consultation, ...prev]);
        setSelectedConsultationId(res.consultation.id);
      }
    } finally {
      setStartingVisit(false);
    }
  };

  const handleRenameSubmit = async (convId: string) => {
    if (!renameText.trim()) return;
    await api.renameAiConversation(convId, renameText.trim());
    setRenamingId(null);
    loadConversations();
  };

  const handleDelete = async (convId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await api.deleteAiConversation(convId);
    if (activeConvId === convId) setActiveConvId(undefined);
    loadConversations();
  };

  const selectedPatient = patients.find((p) => p.id === selectedPatientId);
  const selectedConsultation = consultations.find((c) => c.id === selectedConsultationId);

  return (
    <div style={{ maxWidth: '1320px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Top Mode & Patient Bar */}
      <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px 16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <MessageSquareHeart size={22} color="#0D9488" />
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>Clinical AI Assistant</h2>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              {mode === 'general_knowledge'
                ? 'General Medical Assistant — Zero patient details linked'
                : selectedPatient
                  ? `Patient Consultation Mode — ${selectedPatient.fullName} (${selectedPatient.patientCode})`
                  : 'Patient Consultation Assistant — Select an authorized patient & visit'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '6px', background: 'var(--bg-page)', padding: '4px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}>
          <button
            type="button"
            onClick={() => setMode('general_knowledge')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '8px',
              border: 'none',
              background: mode === 'general_knowledge' ? '#0B2D3E' : 'transparent',
              color: mode === 'general_knowledge' ? '#FFFFFF' : 'var(--text-main)',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            <BookOpen size={14} /> General Medical Assistant
          </button>
          <button
            type="button"
            onClick={() => setMode('patient_consultation')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '8px',
              border: 'none',
              background: mode === 'patient_consultation' ? '#0F766E' : 'transparent',
              color: mode === 'patient_consultation' ? '#FFFFFF' : 'var(--text-main)',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            <UserIcon size={14} /> Patient Consultation Assistant
          </button>
        </div>
      </div>

      {/* Patient + Consultation Picker Banner when Patient Mode active */}
      {mode === 'patient_consultation' && (
        <div className="theme-card" style={{ background: '#F0FDFA', border: '1px solid #99F6E4', borderRadius: '12px', padding: '12px 14px', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
          <select
            value={selectedPatientId}
            onChange={(e) => {
              setSelectedPatientId(e.target.value);
              setSelectedConsultationId('');
            }}
            className="input-field"
            style={{ flex: '1 1 220px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #5EEAD4', fontSize: '0.82rem' }}
          >
            <option value="">1. Select Authorized Patient...</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>
            ))}
          </select>

          <select
            value={selectedConsultationId}
            onChange={(e) => setSelectedConsultationId(e.target.value)}
            disabled={!selectedPatientId}
            className="input-field"
            style={{ flex: '1 1 240px', padding: '8px 10px', borderRadius: '8px', border: '1px solid #5EEAD4', fontSize: '0.82rem' }}
          >
            <option value="">2. Select Consultation Visit...</option>
            {consultations.map((c: any) => (
              <option key={c.id} value={c.id}>
                {new Date(c.visitDate).toLocaleDateString()} — {c.chiefComplaint || 'Visit'} ({c.status})
              </option>
            ))}
          </select>

          {selectedPatientId && (
            <button
              type="button"
              onClick={handleQuickStartVisit}
              disabled={startingVisit}
              style={{
                padding: '8px 12px',
                borderRadius: '8px',
                border: 'none',
                background: '#0F766E',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              {startingVisit ? 'Creating...' : '+ New Consultation Visit'}
            </button>
          )}
        </div>
      )}

      {/* Main Split: History Sidebar + Active Chat Workspace */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(240px, 280px) minmax(0, 1fr)', gap: '14px', alignItems: 'start' }} className="ai-split-layout">
        {/* Conversation History Sidebar */}
        <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '720px' }}>
          <button
            type="button"
            onClick={handleNewChat}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              padding: '9px',
              borderRadius: '10px',
              border: 'none',
              background: '#0F766E',
              color: '#FFFFFF',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            <Plus size={15} /> New Chat
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '0 8px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)' }}>
            <Search size={13} color="#64748B" />
            <input
              value={convSearch}
              onChange={(e) => setConvSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') loadConversations(); }}
              placeholder="Search chats..."
              style={{ flex: 1, border: 'none', background: 'transparent', padding: '7px 0', fontSize: '0.78rem', color: 'var(--text-main)', outline: 'none' }}
            />
          </div>

          <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {conversations.length === 0 ? (
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', textAlign: 'center', padding: '16px 6px' }}>
                No saved conversations yet. Start asking a clinical question.
              </div>
            ) : (
              conversations.map((c) => {
                const isSelected = activeConvId === c.id;
                return (
                  <div
                    key={c.id}
                    onClick={() => handleSelectConversation(c)}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '10px',
                      border: isSelected ? '1px solid #0D9488' : '1px solid var(--border-light)',
                      background: isSelected ? '#F0FDFA' : 'var(--bg-page)',
                      cursor: 'pointer',
                    }}
                  >
                    {renamingId === c.id ? (
                      <div style={{ display: 'flex', gap: '4px' }} onClick={(e) => e.stopPropagation()}>
                        <input
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') handleRenameSubmit(c.id); }}
                          style={{ flex: 1, fontSize: '0.75rem', padding: '3px 6px', borderRadius: '6px', border: '1px solid #0D9488' }}
                        />
                        <button type="button" onClick={() => handleRenameSubmit(c.id)} style={{ fontSize: '0.7rem', padding: '3px 6px', background: '#0D9488', color: '#FFFFFF', border: 'none', borderRadius: '6px' }}>
                          Save
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '4px' }}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '0.78rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#0F172A' }}>
                            {c.title || 'Clinical Conversation'}
                          </div>
                          <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                            {c.mode === 'patient_consultation' ? `Patient: ${c.patient?.fullName || 'Visit'}` : 'General Research'} • {new Date(c.updatedAt).toLocaleDateString()}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '3px', flexShrink: 0 }}>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setRenamingId(c.id); setRenameText(c.title || ''); }}
                            title="Rename"
                            style={{ background: 'none', border: 'none', padding: '2px', cursor: 'pointer', color: '#64748B' }}
                          >
                            <Edit2 size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleDelete(c.id, e)}
                            title="Delete"
                            style={{ background: 'none', border: 'none', padding: '2px', cursor: 'pointer', color: '#DC2626' }}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Active Copilot Panel */}
        <div>
          {mode === 'patient_consultation' && !selectedConsultationId ? (
            <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '48px 24px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <UserIcon size={32} style={{ opacity: 0.45, margin: '0 auto 10px' }} />
              <div style={{ fontWeight: 700, marginBottom: '6px' }}>Select a Patient & Consultation Above</div>
              <div style={{ fontSize: '0.82rem' }}>
                Or switch to <strong>General Medical Assistant</strong> to ask medical questions immediately without selecting a patient.
              </div>
            </div>
          ) : (
            <ClinicalCopilotPanel
              mode={mode}
              consultationId={mode === 'patient_consultation' ? selectedConsultationId : undefined}
              patientLabel={selectedPatient ? `${selectedPatient.fullName} (${selectedConsultation?.chiefComplaint || 'Active Visit'})` : undefined}
              patientDocuments={mode === 'patient_consultation' ? selectedPatientDocs : []}
              generalConversationId={mode === 'general_knowledge' ? activeConvId : undefined}
              onConversationCreated={(convId) => {
                setActiveConvId(convId);
                loadConversations();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
