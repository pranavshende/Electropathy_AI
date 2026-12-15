import React, { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { ConsultationDetail, DoctorPatientSummary } from '../types';
import { ConsultationDetailView } from './ConsultationDetailView';
import { Stethoscope, Plus, Search, Calendar, ChevronRight, Loader2, RefreshCw, Download } from 'lucide-react';
import { useTranslation } from '../i18n/LanguageContext';

interface DoctorConsultationsPageProps {
  initialConsultationId?: string | null;
  onClearInitial?: () => void;
}

const STATUS_BADGE: Record<string, { bg: string; color: string }> = {
  draft: { bg: '#F1F5F9', color: '#475569' },
  in_progress: { bg: '#E0F2FE', color: '#0369A1' },
  follow_up_required: { bg: '#FEF3C7', color: '#B45309' },
  completed: { bg: '#D1FAE5', color: '#047857' },
};

export const DoctorConsultationsPage: React.FC<DoctorConsultationsPageProps> = ({
  initialConsultationId,
  onClearInitial,
}) => {
  const { tr, trStatus } = useTranslation();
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

  const loadData = useCallback(async () => {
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
  }, [statusFilter, patientFilter, search, dateFrom, dateTo, page]);

  const openConsultation = useCallback(async (id: string) => {
    const res = await api.getConsultation(id);
    if (res.success && res.consultation) {
      setActiveConsultation(res.consultation);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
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
    ]).then(([cRes, pRes]) => {
      if (cancelled) return;
      if (cRes.success) {
        setConsultations(cRes.consultations || []);
        setTotalPages(cRes.pagination?.totalPages || 1);
      }
      if (pRes.success) {
        setPatients(pRes.patients || []);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [statusFilter, patientFilter, page]);

  useEffect(() => {
    if (!initialConsultationId) return;
    let cancelled = false;
    api.getConsultation(initialConsultationId).then((res) => {
      if (!cancelled && res.success && res.consultation) {
        setActiveConsultation(res.consultation);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [initialConsultationId]);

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
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '12px', paddingBottom: '6px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div>
          <h2 className="font-editorial" style={{ margin: 0, fontSize: '1.55rem', fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Stethoscope size={20} color="#0F4C5C" />
            <span>{tr('Consultations', 'परामर्श', 'सल्लामसलती')}</span>
          </h2>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            {tr(
              'Manage active visits, review completed records, record diagnoses, and generate reports',
              'सक्रिय विज़िट प्रबंधित करें, पूर्ण रिकॉर्ड देखें, निदान दर्ज करें और रिपोर्ट तैयार करें',
              'सक्रिय भेटी व्यवस्थापित करा, पूर्ण नोंदी तपासा, निदान नोंदवा आणि अहवाल तयार करा'
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            onClick={loadData}
            className="btn-secondary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              fontSize: '0.82rem',
            }}
          >
            <RefreshCw size={14} /> {tr('Refresh', 'रीफ्रेश करें', 'रीफ्रेश करा')}
          </button>
          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="btn-primary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              fontSize: '0.84rem',
            }}
          >
            <Plus size={15} /> {tr('Start New Consultation', 'नया परामर्श शुरू करें', 'नवीन सल्लामसलत सुरू करा')}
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
          background: 'var(--bg-surface)',
        }}
      >
        <div style={{ flex: '1 1 200px', display: 'flex', alignItems: 'center', gap: '8px', padding: '0 10px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)' }}>
          <Search size={15} color="#64748B" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr('Search patient, symptom, or diagnosis...', 'रोगी, लक्षण या निदान खोजें...', 'रुग्ण, लक्षणे किंवा निदान शोधा...')}
            style={{ flex: 1, border: 'none', background: 'transparent', padding: '8px 0', fontSize: '0.84rem', color: 'var(--text-main)', outline: 'none' }}
          />
        </div>

        <select
          value={patientFilter}
          onChange={(e) => { setPatientFilter(e.target.value); setPage(1); }}
          className="input-field"
          style={{ padding: '8px 10px', borderRadius: '10px', fontSize: '0.82rem' }}
        >
          <option value="">{tr('All Patients', 'सभी रोगी', 'सर्व रुग्ण')}</option>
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
          <option value="all">{tr('All Statuses', 'सभी स्थितियाँ', 'सर्व स्थिती')}</option>
          <option value="draft">{trStatus('draft')}</option>
          <option value="in_progress">{trStatus('in_progress')}</option>
          <option value="follow_up_required">{trStatus('follow_up_required')}</option>
          <option value="completed">{trStatus('completed')}</option>
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="input-field"
          style={{ padding: '8px 10px', borderRadius: '10px', fontSize: '0.8rem' }}
          title={tr('From Date', 'प्रारंभ तिथि', 'पासून तारीख')}
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="input-field"
          style={{ padding: '8px 10px', borderRadius: '10px', fontSize: '0.8rem' }}
          title={tr('To Date', 'अंतिम तिथि', 'पर्यंत तारीख')}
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
          {tr('Apply', 'लागू करें', 'लागू करा')}
        </button>
      </form>

      {/* Consultations List */}
      <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <Loader2 size={22} className="animate-spin" style={{ margin: '0 auto 8px' }} />
            {tr('Loading consultations...', 'परामर्श लोड हो रहे हैं...', 'सल्लामसलती लोड होत आहेत...')}
          </div>
        ) : consultations.length === 0 ? (
          <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
            <Stethoscope size={32} style={{ opacity: 0.4, margin: '0 auto 10px' }} />
            <div style={{ fontWeight: 700, marginBottom: '6px' }}>
              {tr('No consultations match your filters', 'आपके फ़िल्टर से कोई परामर्श मेल नहीं खाता', 'तुमच्या फिल्टरशी कोणतीही सल्लामसलत जुळत नाही')}
            </div>
            <div style={{ fontSize: '0.82rem', marginBottom: '14px' }}>
              {tr(
                'Start a new consultation to record symptoms, consult the AI Assistant, confirm diagnoses, and prescribe treatment plans.',
                'लक्षण दर्ज करने, एआई सहायक से परामर्श लेने, निदान की पुष्टि करने और उपचार योजना निर्धारित करने के लिए नया परामर्श शुरू करें।',
                'लक्षणे नोंदवण्यासाठी, एआय सहाय्यकाचा सल्ला घेण्यासाठी, निदान निश्चित करण्यासाठी आणि उपचार योजना लिहिण्यासाठी नवीन सल्लामसलत सुरू करा.'
              )}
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
              {tr('+ Start First Consultation', '+ पहला परामर्श शुरू करें', '+ पहिली सल्लामसलत सुरू करा')}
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
                      {c.patient?.fullName || tr('Patient', 'रोगी', 'रुग्ण')}{' '}
                      <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                        ({c.patient?.patientCode})
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      {c.chiefComplaint || tr('General clinical evaluation', 'सामान्य क्लिनिकल मूल्यांकन', 'सामान्य क्लिनिकल तपासणी')}
                    </div>
                    {c.confirmedDiagnoses?.length > 0 && (
                      <div style={{ fontSize: '0.75rem', color: '#047857', fontWeight: 600, marginTop: '3px' }}>
                        {tr('Confirmed:', 'पुष्ट निदान:', 'निश्चित निदान:')} {c.confirmedDiagnoses.map((d: any) => d.diagnosisName).join(', ')}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Calendar size={13} />
                      {new Date(c.visitDate).toLocaleDateString()}
                    </span>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '3px 9px', borderRadius: '999px', background: badge.bg, color: badge.color }}>
                      {trStatus(c.status)}
                    </span>
                    <button
                      type="button"
                      title={tr('Download Consultation PDF', 'परामर्श पीडीएफ डाउनलोड करें', 'सल्लामसलत पीडीएफ डाउनलोड करा')}
                      onClick={(e) => {
                        e.stopPropagation();
                        api.downloadConsultationReportPdf(c.id, `consultation-${c.patient?.patientCode || c.id.slice(0, 6)}.pdf`);
                      }}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '7px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer' }}
                    >
                      <Download size={12} /> {tr('PDF', 'पीडीएफ', 'पीडीएफ')}
                    </button>
                    <ChevronRight size={16} color="#94A3B8" />
                  </div>
                </div>
              );
            })}

            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginTop: '12px' }}>
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', cursor: 'pointer' }}>
                  {tr('Previous', 'पिछला', 'मागील')}
                </button>
                <span style={{ fontSize: '0.82rem', alignSelf: 'center', color: 'var(--text-muted)' }}>
                  {tr(`Page ${page} of ${totalPages}`, `पृष्ठ ${page} / ${totalPages}`, `पान ${page} / ${totalPages}`)}
                </span>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', cursor: 'pointer' }}>
                  {tr('Next', 'अगला', 'पुढील')}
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
            style={{ background: 'var(--bg-surface)', borderRadius: '16px', padding: '22px', width: '100%', maxWidth: '460px', display: 'flex', flexDirection: 'column', gap: '14px' }}
          >
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-main)' }}>
              {tr('Start New Consultation', 'नया परामर्श शुरू करें', 'नवीन सल्लामसलत सुरू करा')}
            </h3>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                {tr('Select Patient *', 'रोगी चुनें *', 'रुग्ण निवडा *')}
              </label>
              <select
                value={newPatId}
                onChange={(e) => setNewPatId(e.target.value)}
                required
                className="input-field"
                style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
              >
                <option value="">{tr('Choose an authorized patient...', 'अधिकृत रोगी चुनें...', 'अधिकृत रुग्ण निवडा...')}</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
                {tr('Chief Complaint / Reason for Visit', 'मुख्य शिकायत / विज़िट का कारण', 'मुख्य तक्रार / भेटीचे कारण')}
              </label>
              <textarea
                value={newComplaint}
                onChange={(e) => setNewComplaint(e.target.value)}
                rows={3}
                placeholder={tr(
                  'e.g., Persistent dry cough and evening low-grade fever for 5 days...',
                  'उदा., पिछले 5 दिनों से लगातार सूखी खांसी और शाम को हल्का बुखार...',
                  'उदा., मागील ५ दिवसांपासून सतत कोरडा खोकला आणि संध्याकाळी सौम्य ताप...'
                )}
                className="input-field"
                style={{ width: '100%', padding: '10px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setShowNewModal(false)} style={{ padding: '9px 14px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', cursor: 'pointer', fontWeight: 600 }}>
                {tr('Cancel', 'रद्द करें', 'रद्द करा')}
              </button>
              <button type="submit" disabled={creating || !newPatId} style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}>
                {creating
                  ? tr('Starting...', 'शुरू हो रहा है...', 'सुरू करत आहे...')
                  : tr('Begin Consultation', 'परामर्श शुरू करें', 'सल्लामसलत सुरू करा')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
