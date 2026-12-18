import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { DoctorPatientSummary, FollowUpRecord } from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import { CalendarClock, Plus, Check, X, Calendar, List, Clock, AlertCircle, RefreshCw, Loader2 } from 'lucide-react';
import { notifySuccess } from '../native/haptics';

interface DoctorAppointmentsPageProps {
  onOpenConsultation?: (consultationId: string) => void;
}

export const DoctorAppointmentsPage: React.FC<DoctorAppointmentsPageProps> = ({ onOpenConsultation }) => {
  const { language, tr, trStatus } = useTranslation();
  const [items, setItems] = useState<FollowUpRecord[]>([]);
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'today' | 'upcoming' | 'pending' | 'overdue' | 'completed'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');

  // New Appointment Modal
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [form, setForm] = useState({
    patientId: '',
    scheduledDate: new Date().toISOString().slice(0, 10),
    scheduledTime: '10:30',
    appointmentType: 'appointment' as 'appointment' | 'follow_up',
    purpose: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Reschedule Modal
  const [rescheduleItem, setRescheduleItem] = useState<FollowUpRecord | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [fRes, pRes] = await Promise.all([
        api.listFollowUps('all'),
        api.getDoctorPatients({ limit: 50 }),
      ]);
      if (fRes.success) setItems(fRes.followUps || []);
      if (pRes.success) setPatients(pRes.patients || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);

  const filteredItems = items.filter((item) => {
    const d = new Date(item.scheduledDate);
    if (filter === 'today') return item.status === 'scheduled' && d >= startOfToday && d <= endOfToday;
    if (filter === 'upcoming') return item.status === 'scheduled' && d >= startOfToday;
    if (filter === 'pending') return item.status === 'scheduled';
    if (filter === 'overdue') return item.status === 'scheduled' && d < startOfToday;
    if (filter === 'completed') return item.status === 'completed';
    return true;
  });

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.patientId || !form.scheduledDate || !form.purpose.trim()) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await api.scheduleAppointment(form);
      if (res.success) {
        setShowScheduleModal(false);
        setForm({
          patientId: '',
          scheduledDate: new Date().toISOString().slice(0, 10),
          scheduledTime: '10:30',
          appointmentType: 'appointment',
          purpose: '',
          notes: '',
        });
        setFeedback('Appointment scheduled successfully.');
        await loadData();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    const res = await api.updateAppointment(id, { status });
    if (res.success) {
      void notifySuccess();
      setFeedback(`Appointment marked ${status}.`);
      await loadData();
    }
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleItem || !rescheduleDate) return;
    const res = await api.updateAppointment(rescheduleItem.id, {
      scheduledDate: rescheduleDate,
      scheduledTime: rescheduleTime || undefined,
      status: 'scheduled',
    });
    if (res.success) {
      setRescheduleItem(null);
      setFeedback('Appointment rescheduled.');
      await loadData();
    }
  };

  // Build simple current-month 7-col grid for Calendar view
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOffset = new Date(year, month, 1).getDay();

  return (
    <div style={{ maxWidth: '1240px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '12px', paddingBottom: '6px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div>
          <h2 className="font-editorial" style={{ margin: 0, fontSize: '1.55rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CalendarClock size={20} color="#0F4C5C" />
            <span>{tr('Appointments & Follow-ups', 'अपॉइंटमेंट और फॉलो-अप', 'अपॉइंटमेंट्स आणि फॉलो-अप')}</span>
          </h2>
          <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
            {tr('Manage clinic visits, follow-up reminders, rescheduling, and completion tracking', 'क्लिनिक विजिट, फॉलो-अप रिमाइंडर, पुनर्निर्धारण और स्थिति प्रबंधन', 'क्लिनिक भेटी, फॉलो-अप स्मरणपत्रे, वेळापत्रक बदल आणि पूर्णता ट्रॅक करा')}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', background: 'var(--bg-subtle)', borderRadius: '10px', border: '1px solid var(--border-light)', padding: '2px' }}>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '7px',
                border: 'none',
                background: viewMode === 'list' ? 'var(--primary)' : 'transparent',
                color: viewMode === 'list' ? '#FFFFFF' : 'var(--text-muted)',
                fontWeight: 600,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              <List size={14} /> {tr('List', 'सूची', 'यादी')}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '7px',
                border: 'none',
                background: viewMode === 'calendar' ? 'var(--primary)' : 'transparent',
                color: viewMode === 'calendar' ? '#FFFFFF' : 'var(--text-muted)',
                fontWeight: 600,
                fontSize: '0.78rem',
                cursor: 'pointer',
              }}
            >
              <Calendar size={14} /> {tr('Calendar', 'कैलेंडर', 'दिनदर्शिका')}
            </button>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="btn-secondary"
            style={{ padding: '8px 12px', display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.8rem' }}
          >
            <RefreshCw size={14} /> {tr('Refresh', 'रिफ्रेश', 'रिफ्रेश')}
          </button>
          <button
            type="button"
            onClick={() => setShowScheduleModal(true)}
            className="btn-primary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 16px',
              fontSize: '0.84rem',
            }}
          >
            <Plus size={15} /> {tr('Schedule Appointment', 'अपॉइंटमेंट शेड्यूल करें', 'अपॉइंटमेंट निश्चित करा')}
          </button>
        </div>
      </div>

      {feedback && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', fontSize: '0.82rem', fontWeight: 600 }}>
          {feedback}
        </div>
      )}

      {/* Filter Pills */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {([
          { id: 'all', label: tr(`All (${items.length})`, `सभी (${items.length})`, `सर्व (${items.length})`) },
          { id: 'today', label: tr("Today's Schedule", 'आज का कार्यक्रम', 'आजचे वेळापत्रक') },
          { id: 'upcoming', label: tr('Upcoming', 'आगामी', 'आगामी') },
          { id: 'pending', label: tr('Pending Follow-ups', 'लंबित फॉलो-अप', 'प्रलंबित फॉलो-अप') },
          { id: 'overdue', label: tr('Overdue', 'अतिदेय', 'मुदत संपलेले') },
          { id: 'completed', label: tr('Completed', 'पूर्ण', 'पूर्ण झालेले') },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            style={{
              padding: '6px 13px',
              borderRadius: '999px',
              border: `1px solid ${filter === tab.id ? 'var(--primary)' : 'var(--border-light)'}`,
              background: filter === tab.id ? 'var(--primary)' : 'var(--bg-surface)',
              color: filter === tab.id ? '#FFFFFF' : 'var(--text-main)',
              fontWeight: 600,
              fontSize: '0.78rem',
              cursor: 'pointer',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <Loader2 size={22} className="animate-spin" style={{ margin: '0 auto 8px' }} />
          {tr('Loading clinic schedule...', 'क्लिनिक शेड्यूल लोड हो रहा है...', 'क्लिनिक वेळापत्रक लोड होत आहे...')}
        </div>
      ) : viewMode === 'calendar' ? (
        <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: '1rem', fontWeight: 800 }}>
            {now.toLocaleString(language === 'hi' ? 'hi-IN' : language === 'mr' ? 'mr-IN' : 'en-US', { month: 'long', year: 'numeric' })}
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '6px' }}>
            {[
              tr('Sun', 'रवि', 'रवि'),
              tr('Mon', 'सोम', 'सोम'),
              tr('Tue', 'मंगल', 'मंगळ'),
              tr('Wed', 'बुध', 'बुध'),
              tr('Thu', 'गुरु', 'गुरु'),
              tr('Fri', 'शुक्र', 'शुक्र'),
              tr('Sat', 'शनि', 'शनि'),
            ].map((d, i) => (
              <div key={i} style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textAlign: 'center', padding: '4px 0' }}>{d}</div>
            ))}
            {Array.from({ length: firstDayOffset }).map((_, i) => (
              <div key={`pad-${i}`} style={{ minHeight: '76px', borderRadius: '8px', background: 'var(--bg-subtle)', opacity: 0.4 }} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const dayItems = filteredItems.filter((it) => {
                const dt = new Date(it.scheduledDate);
                return dt.getFullYear() === year && dt.getMonth() === month && dt.getDate() === dayNum;
              });
              const isToday = dayNum === now.getDate();
              return (
                <div
                  key={dayNum}
                  style={{
                    minHeight: '76px',
                    borderRadius: '10px',
                    border: isToday ? '2px solid #0D9488' : '1px solid var(--border-light)',
                    padding: '6px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    background: 'var(--bg-page)',
                  }}
                >
                  <div style={{ fontSize: '0.74rem', fontWeight: 800, color: isToday ? '#0D9488' : 'var(--text-main)' }}>{dayNum}</div>
                  {dayItems.slice(0, 2).map((it) => (
                    <div
                      key={it.id}
                      style={{
                        fontSize: '0.67rem',
                        fontWeight: 700,
                        padding: '2px 5px',
                        borderRadius: '5px',
                        background: it.status === 'completed' ? '#D1FAE5' : '#E0F2FE',
                        color: it.status === 'completed' ? '#047857' : '#0369A1',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                      title={`${it.patient?.fullName}: ${it.purpose}`}
                    >
                      {it.scheduledTime ? `${it.scheduledTime} ` : ''}{it.patient?.fullName}
                    </div>
                  ))}
                  {dayItems.length > 2 && (
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>+{dayItems.length - 2} {tr('more', 'अधिक', 'अधिक')}</div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '16px' }}>
          {filteredItems.length === 0 ? (
            <div style={{ padding: '44px 20px', textAlign: 'center', color: 'var(--text-muted)' }}>
              {tr('No scheduled appointments or follow-ups in this filter.', 'इस फ़िल्टर में कोई निर्धारित अपॉइंटमेंट या फॉलो-अप नहीं है।', 'या फिल्टरमध्ये कोणतीही नियोजित अपॉइंटमेंट किंवा फॉलो-अप नाही.')}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {filteredItems.map((item) => {
                const isOverdue = item.status === 'scheduled' && new Date(item.scheduledDate) < startOfToday;
                return (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '12px',
                      padding: '12px 14px',
                      borderRadius: '12px',
                      border: isOverdue ? '1px solid #FCA5A5' : '1px solid var(--border-light)',
                      background: isOverdue ? 'rgba(254, 226, 226, 0.25)' : 'var(--bg-page)',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>{item.patient?.fullName || tr('Patient', 'रोगी', 'रुग्ण')}</span>
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>({item.patient?.patientCode})</span>
                        <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', background: '#E0F2FE', color: '#0369A1' }}>
                          {item.appointmentType === 'appointment' ? tr('Clinic Appointment', 'क्लिनिक अपॉइंटमेंट', 'क्लिनिक अपॉइंटमेंट') : tr('Follow-up', 'फॉलो-अप', 'फॉलो-अप')}
                        </span>
                        {isOverdue && (
                          <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '2px 7px', borderRadius: '999px', background: '#FEE2E2', color: '#B91C1C', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <AlertCircle size={11} /> {tr('Overdue', 'अतिदेय', 'मुदत संपलेली')}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.82rem', marginTop: '3px', color: 'var(--text-main)' }}>{item.purpose}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Calendar size={12} /> {new Date(item.scheduledDate).toLocaleDateString()}
                        </span>
                        {item.scheduledTime && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Clock size={12} /> {item.scheduledTime}
                          </span>
                        )}
                        <span>{tr('Status:', 'स्थिति:', 'स्थिती:')} <strong>{trStatus(item.status)}</strong></span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      {item.consultationId && onOpenConsultation && (
                        <button
                          type="button"
                          onClick={() => onOpenConsultation(item.consultationId!)}
                          style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', cursor: 'pointer', fontSize: '0.74rem', fontWeight: 600 }}
                        >
                          {tr('Open Visit', 'विजिट खोलें', 'भेट उघडा')}
                        </button>
                      )}
                      {item.status !== 'completed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(item.id, 'completed')}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '8px', border: 'none', background: '#10B981', color: '#FFFFFF', cursor: 'pointer', fontSize: '0.74rem', fontWeight: 700 }}
                          >
                            <Check size={13} /> {tr('Complete', 'पूर्ण करें', 'पूर्ण करा')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleItem(item);
                              setRescheduleDate(new Date(item.scheduledDate).toISOString().slice(0, 10));
                              setRescheduleTime(item.scheduledTime || '10:30');
                            }}
                            style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', cursor: 'pointer', fontSize: '0.74rem', fontWeight: 600 }}
                          >
                            {tr('Reschedule', 'पुनर्निर्धारित करें', 'वेळ बदला')}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(item.id, 'cancelled')}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '6px 10px', borderRadius: '8px', border: '1px solid #FCA5A5', background: 'transparent', color: '#DC2626', cursor: 'pointer', fontSize: '0.74rem', fontWeight: 600 }}
                          >
                            <X size={13} /> {tr('Cancel', 'रद्द करें', 'रद्द करा')}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Schedule Modal */}
      {showScheduleModal && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
          onClick={() => setShowScheduleModal(false)}
        >
          <form
            onSubmit={handleSchedule}
            onClick={(e) => e.stopPropagation()}
            className="theme-card"
            style={{ background: 'var(--bg-surface)', borderRadius: '16px', padding: '22px', width: '100%', maxWidth: '480px', display: 'flex', flexDirection: 'column', gap: '12px' }}
          >
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800 }}>{tr('Schedule Appointment / Follow-up', 'अपॉइंटमेंट / फॉलो-अप निर्धारित करें', 'अपॉइंटमेंट / फॉलो-अप निश्चित करा')}</h3>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>{tr('Patient *', 'रोगी *', 'रुग्ण *')}</label>
              <select
                value={form.patientId}
                onChange={(e) => setForm({ ...form, patientId: e.target.value })}
                required
                className="input-field"
                style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
              >
                <option value="">{tr('Select authorized patient...', 'अधिकृत रोगी चुनें...', 'अधिकृत रुग्ण निवडा...')}</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>
                ))}
              </select>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>{tr('Date *', 'दिनांक *', 'दिनांक *')}</label>
                <input
                  type="date"
                  value={form.scheduledDate}
                  onChange={(e) => setForm({ ...form, scheduledDate: e.target.value })}
                  required
                  className="input-field"
                  style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>{tr('Time', 'समय', 'वेळ')}</label>
                <input
                  type="time"
                  value={form.scheduledTime}
                  onChange={(e) => setForm({ ...form, scheduledTime: e.target.value })}
                  className="input-field"
                  style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
                />
              </div>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>{tr('Type', 'प्रकार', 'प्रकार')}</label>
              <select
                value={form.appointmentType}
                onChange={(e) => setForm({ ...form, appointmentType: e.target.value as any })}
                className="input-field"
                style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
              >
                <option value="appointment">{tr('Clinic Appointment', 'क्लिनिक अपॉइंटमेंट', 'क्लिनिक अपॉइंटमेंट')}</option>
                <option value="follow_up">{tr('Clinical Follow-up', 'क्लिनिकल फॉलो-अप', 'क्लिनिकल फॉलो-अप')}</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>{tr('Purpose *', 'उद्देश्य *', 'हेतू *')}</label>
              <input
                value={form.purpose}
                onChange={(e) => setForm({ ...form, purpose: e.target.value })}
                placeholder={tr('e.g., Reassess fever & review lab findings', 'उदा. बुखार और लैब रिपोर्ट की पुनः समीक्षा', 'उदा. ताप आणि लॅब अहवालाची पुनर्तपासणी')}
                required
                className="input-field"
                style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>{tr('Notes', 'नोट्स', 'नोंदी')}</label>
              <textarea
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
                rows={2}
                placeholder={tr('Optional preparation notes', 'वैकल्पिक तैयारी नोट्स', 'ऐच्छिक पूर्वतयारी नोंदी')}
                className="input-field"
                style={{ width: '100%', padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setShowScheduleModal(false)} style={{ padding: '8px 14px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', cursor: 'pointer' }}>{tr('Cancel', 'रद्द करें', 'रद्द करा')}</button>
              <button type="submit" disabled={saving} className="btn-primary" style={{ padding: '8px 16px', fontWeight: 700, cursor: 'pointer' }}>
                {saving ? tr('Scheduling...', 'निर्धारित हो रहा है...', 'निश्चित करत आहे...') : tr('Save Appointment', 'अपॉइंटमेंट सहेजें', 'अपॉइंटमेंट जतन करा')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleItem && (
        <div
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 90, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px' }}
          onClick={() => setRescheduleItem(null)}
        >
          <form
            onSubmit={handleRescheduleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="theme-card"
            style={{ background: 'var(--bg-surface)', borderRadius: '16px', padding: '22px', width: '100%', maxWidth: '400px', display: 'flex', flexDirection: 'column', gap: '12px' }}
          >
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>{tr('Reschedule:', 'पुनर्निर्धारण:', 'वेळ बदला:')} {rescheduleItem.patient?.fullName}</h3>
            <input type="date" value={rescheduleDate} onChange={(e) => setRescheduleDate(e.target.value)} required className="input-field" style={{ padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
            <input type="time" value={rescheduleTime} onChange={(e) => setRescheduleTime(e.target.value)} className="input-field" style={{ padding: '9px', borderRadius: '10px', border: '1px solid var(--border-medium)' }} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setRescheduleItem(null)} style={{ padding: '8px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'transparent', color: 'var(--text-main)', cursor: 'pointer' }}>{tr('Cancel', 'रद्द करें', 'रद्द करा')}</button>
              <button type="submit" className="btn-primary" style={{ padding: '8px 14px', fontWeight: 700, cursor: 'pointer' }}>{tr('Update Schedule', 'समय अपडेट करें', 'वेळापत्रक अद्यतनित करा')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
