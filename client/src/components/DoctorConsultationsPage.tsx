import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { ConsultationDetail, DoctorPatientSummary } from '../types';
import { ConsultationDetailView } from './ConsultationDetailView';
import { Stethoscope, Plus, Search, Calendar, ChevronRight, Loader2, RefreshCw, Download } from 'lucide-react';

interface DoctorConsultationsPageProps {
  initialConsultationId?: string | null;
  onClearInitial?: () => void;
}

const STATUS_BADGE: Record<string, { label: string; bg: string; color: string }> = {
  draft: { label: 'Draft', bg: '#F1F5F9', color: '#475569' },
  in_progress: { label: 'In Progress', bg: '#E0F2FE', color: '#0369A1' },
  follow_up_required: { label: 'Follow-up Required', bg: '#FEF3C7', color: '#B45309' },
  completed: { label: 'Completed', bg: '#D1FAE5', color: '#047857' },
};

export const DoctorConsultationsPage: React.FC<DoctorConsultationsPageProps> = ({
  initialConsultationId,
  onClearInitial,
}) => {
  const [consultations, setConsultations] = useState<any[]>([]);
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [patientFilter, setPatientFilter] = useState('');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [activeConsultation, setActiveConsultation] = useState<ConsultationDetail | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [newPatId, setNewPatId] = useState('');
  const [newComplaint, setNewComplaint] = useState('');
  const [creating, setCreating] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [cRes, pRes] = await Promise.all([
        api.listDoctorConsultations({
          status: statusFilter,
          patientId: patientFilter || undefined,
          search: search || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          page,
          limit: 15,
        }),
        api.getDoctorPatients({ limit: 50 }),
      ]);
      if (cRes.success) {
        setConsultations(cRes.consultations || []);
        setTotalPages(cRes.pagination?.totalPages || 1);
      }
      if (pRes.success) {
        setPatients(pRes.patients || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter, patientFilter, page]);

  useEffect(() => {
    if (initialConsultationId) {
      openConsultation(initialConsultationId);
    }
  }, [initialConsultationId]);

  const openConsultation = async (id: string) => {
    const res = await api.getConsultation(id);
    if (res.success && res.consultation) {
      setActiveConsultation(res.consultation);
    }
  };

  const handleStartNew = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPatId) return;
    setCreating(true);
    try {
      const res = await api.startConsultation(newPatId, { chiefComplaint: newComplaint.trim() || undefined });
      if (res.success && res.consultation) {
        setShowNewModal(false);
        setNewComplaint('');
        setActiveConsultation(res.consultation);
      }
    } finally {
      setCreating(false);
    }
  };

  if (activeConsultation) {
    return (
      <ConsultationDetailView
        consultation={activeConsultation}
        onBack={() => {
          setActiveConsultation(null);
          if (onClearInitial) onClearInitial();
          loadData();
        }}
        onRefresh={() => openConsultation(activeConsultation.id)}
      />
    );
  }

  return (
    <div style={{ maxWidth: '1240px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Stethoscope size={22} color="#0D9488" />
            <span>Consultations</span>
          </h2>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Manage active visits, review completed records, record diagnoses and generate reports
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            onClick={loadData}
            className="theme-card"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 14px',
              borderRadius: '10px',
              border: '1px solid var(--border-medium)',
              cursor: 'pointer',
              fontSize: '0.82rem',
              fontWeight: 600,
            }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              borderRadius: '10px',
              border: 'none',
              background: '#0F766E',
              color: '#FFFFFF',
              cursor: 'pointer',
              fontSize: '0.84rem',
              fontWeight: 700,
            }}
          >
            <Plus size={16} /> Start New Consultation
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          loadData();
        }}
        className="theme-card"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '10px',
          padding: '12px',
          borderRadius: '14px',
          border: '1px solid var(--border-light)',
          background: '#FFFFFF',
        }}
      >
        <div style={{ flex: '1 1 200px', display: 'flex', alignItems: 'center', gap: '8px', padding: '0 10px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)' }}>
          <Search size={15} color="#64748B" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search patient, symptom, or diagnosis..."
            style={{ flex: 1, border: 'none', background: 'transparent', padding: '8px 0', fontSize: '0.84rem', color: 'var(--text-main)', outline: 'none' }}
          />
        </div>

        <select
          value={patientFilter}
          onChange={(e) => { setPatientFilter(e.target.value); setPage(1); }}
          className="input-field"
          style={{ padding: '8px 10px', borderRadius: '10px', fontSize: '0.82rem' }}
        >
          <option value="">All Patients</option>
          {patients.map((p) => (
            <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
          className="input-field"
          style={{ padding: '8px 10px', borderRadius: '10px', fontSize: '0.82rem' }}
        >
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="in_progress">In Progress</option>
          <option value="follow_up_required">Follow-up Required</option>
          <option value="completed">Completed</option>
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="input-field"
          style={{ padding: '8px 10px', borderRadius: '10px', fontSize: '0.8rem' }}
          title="From Date"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="input-field"
          style={{ padding: '8px 10px', borderRadius: '10px', fontSize: '0.8rem' }}
          title="To Date"
        />

        <button
          type="submit"
          style={{
            padding: '8px 14px',
            borderRadius: '10px',
            border: 'none',
            background: '#0F4C81',
            color: '#FFFFFF',
            fontWeight: 700,
            fontSize: '0.82rem',
            cursor: 'pointer',
          }}
        >
          Apply
        </button>
      </form>

      {/* Consultations List */}
      <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <Loader2 size={22} className="animate-spin" style={{ margin: '0 auto 8px' }} />
            Loading consultations...
          </div>
        ) : consultations.length === 0 ? (
          <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <Stethoscope size={32} style={{ opacity: 0.4, margin: '0 auto 10px' }} />
            <div style={{ fontWeight: 700, marginBottom: '6px' }}>No consultations match your filters</div>
            <div style={{ fontSize: '0.82rem', marginBottom: '14px' }}>
              Start a new consultation to record symptoms, consult the AI Assistant, confirm diagnoses, and prescribe treatment plans.
            </div>
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              style={{
                padding: '9px 16px',
                borderRadius: '10px',
                border: 'none',
                background: '#0F766E',
                color: '#FFFFFF',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              + Start First Consultation
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {consultations.map((c) => {
              const badge = STATUS_BADGE[c.status] || STATUS_BADGE.in_progress;
              return (
                <div
                  key={c.id}
                  onClick={() => openConsultation(c.id)}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '12px 14px',
                    borderRadius: '12px',
                    border: '1px solid var(--border-light)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ minWidth: '220px' }}>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-main)' }}>
                      {c.patient?.fullName || 'Patient'}{' '}
                      <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                        ({c.patient?.patientCode})
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {c.chiefComplaint || 'General clinical evaluation'}
                    </div>
                    {c.confirmedDiagnoses?.length > 0 && (
                      <div style={{ fontSize: '0.75rem', color: '#047857', fontWeight: 600, marginTop: '3px' }}>
                        Confirmed: {c.confirmedDiagnoses.map((d: any) => d.diagnosisName).join(', ')}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Calendar size={13} />
                      {new Date(c.visitDate).toLocaleDateString()}
                    </span>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '3px 9px', borderRadius: '999px', background: badge.bg, color: badge.color }}>
                      {badge.label}
                    </span>
                    <button
                      type="button"
                      title="Download Consultation PDF"
                      onClick={(e) => {
                        e.stopPropagation();
                        api.downloadConsultationReportPdf(c.id, `consultation-${c.patient?.patientCode || c.id.slice(0, 6)}.pdf`);
                      }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '7px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      <Download size={12} /> PDF
                    </button>
                    <ChevronRight size={16} color="#94A3B8" />
                  </div>
                </div>
              );
            })}

            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '12px' }}>
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', cursor: 'pointer' }}>
                  Previous
                </button>
                <span style={{ fontSize: '0.82rem', alignSelf: 'center', color: 'var(--text-muted)' }}>Page {page} of {totalPages}</span>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', cursor: 'pointer' }}>
                  Next
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Start New Consultation Modal */}
      {showNewModal && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
          onClick={() => setShowNewModal(false)}
        >
          <form
            onSubmit={handleStartNew}
            onClick={(e) => e.stopPropagation()}
            className="theme-card"
            style={{ background: '#FFFFFF', borderRadius: '16px', padding: '22px', width: '100%', maxWidth: '460px', display: 'flex', flexDirection: 'column', gap: '14px' }}
          >
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>Start New Consultation</h3>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '6px' }}>Select Patient *</label>
              <select
                value={newPatId}
                onChange={(e) => setNewPatId(e.target.value)}
                required
                className="input-field"
                style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
              >
                <option value="">Choose an authorized patient...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '6px' }}>Chief Complaint / Reason for Visit</label>
              <textarea
                value={newComplaint}
                onChange={(e) => setNewComplaint(e.target.value)}
                rows={3}
                placeholder="e.g., Persistent dry cough and evening low-grade fever for 5 days..."
                className="input-field"
                style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setShowNewModal(false)} style={{ padding: '9px 14px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'transparent', cursor: 'pointer', fontWeight: 600 }}>
                Cancel
              </button>
              <button type="submit" disabled={creating || !newPatId} style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}>
                {creating ? 'Starting...' : 'Begin Consultation'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
