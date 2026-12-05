import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { DoctorPatientSummary, DoctorPatientProfile } from '../types';
import { History, ArrowLeftRight, Calendar, Stethoscope, Pill, AlertTriangle, HeartPulse, FileText, Loader2 } from 'lucide-react';

interface DoctorPatientHistoryPageProps {
  initialPatientId?: string | null;
  onOpenPatientProfile?: (patientId: string) => void;
  onOpenConsultation?: (consultationId: string) => void;
}

export const DoctorPatientHistoryPage: React.FC<DoctorPatientHistoryPageProps> = ({
  initialPatientId,
  onOpenPatientProfile,
  onOpenConsultation,
}) => {
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([]);
  const [selectedPatientId, setSelectedPatientId] = useState(initialPatientId || '');
  const [profile, setProfile] = useState<DoctorPatientProfile | null>(null);
  const [timeline, setTimeline] = useState<any[]>([]);
  const [consultations, setConsultations] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  // Filters & Comparison
  const [eventFilter, setEventFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [compareA, setCompareA] = useState('');
  const [compareB, setCompareB] = useState('');
  const [comparison, setComparison] = useState<any | null>(null);

  useEffect(() => {
    api.getDoctorPatients({ limit: 50 }).then((res) => {
      if (res.success) {
        const list = res.patients || [];
        setPatients(list);
        if (!selectedPatientId && list.length > 0) {
          setSelectedPatientId(list[0].id);
        }
      }
    });
  }, []);

  useEffect(() => {
    if (!selectedPatientId) return;
    setLoading(true);
    setComparison(null);
    Promise.all([
      api.getDoctorPatientProfile(selectedPatientId),
      api.getPatientTimeline(selectedPatientId),
      api.listPatientConsultations(selectedPatientId),
    ])
      .then(([pRes, tRes, cRes]) => {
        if (pRes.success) setProfile(pRes.patient);
        if (tRes.success) setTimeline(tRes.timeline || []);
        if (cRes.success) {
          const cs = cRes.consultations || [];
          setConsultations(cs);
          if (cs.length >= 2) {
            setCompareA(cs[1].id);
            setCompareB(cs[0].id);
          } else {
            setCompareA('');
            setCompareB('');
          }
        }
      })
      .finally(() => setLoading(false));
  }, [selectedPatientId]);

  const handleCompare = async () => {
    if (!selectedPatientId || !compareA || !compareB || compareA === compareB) return;
    const res = await api.compareConsultations(selectedPatientId, compareA, compareB);
    if (res.success) {
      setComparison(res);
    }
  };

  // Merge timelineEvents + consultations + observations + investigations for comprehensive chronological feed
  const unifiedFeed = [
    ...timeline.map((t) => ({
      id: `tl-${t.id}`,
      date: t.createdAt || t.recordedAt,
      category: t.eventType || 'record',
      title: t.title,
      detail: t.description,
    })),
    ...(consultations || []).map((c: any) => ({
      id: `con-${c.id}`,
      date: c.visitDate,
      category: 'consultation',
      title: `Visit: ${c.chiefComplaint || 'Clinical Consultation'} (${c.status})`,
      detail: c.confirmedDiagnoses?.length
        ? `Confirmed: ${c.confirmedDiagnoses.map((d: any) => d.diagnosisName).join(', ')}`
        : c.provisionalDiagnosis || 'Recorded visit',
      consultationId: c.id,
    })),
    ...(profile?.clinicalObservations || []).map((v) => ({
      id: `vit-${v.id}`,
      date: v.recordedAt,
      category: 'vitals',
      title: `Vitals: BP ${v.bloodPressureSys || '-'}/${v.bloodPressureDia || '-'}, HR ${v.heartRate || '-'}, Temp ${v.temperatureC || '-'}°C, SpO2 ${v.spo2 || '-'}%`,
      detail: v.bmi ? `BMI: ${v.bmi}` : v.additionalFindings || '',
    })),
    ...(profile?.medicalDocuments || []).map((d) => ({
      id: `doc-${d.id}`,
      date: d.uploadedAt,
      category: 'report',
      title: `Uploaded Report: ${d.originalName}`,
      detail: d.notes || d.documentType,
    })),
  ]
    .filter((ev) => {
      if (eventFilter !== 'all' && !ev.category.toLowerCase().includes(eventFilter)) return false;
      const dt = new Date(ev.date);
      if (dateFrom && dt < new Date(dateFrom)) return false;
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        if (dt > end) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <div style={{ maxWidth: '1240px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.35rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <History size={22} color="#0D9488" />
            <span>Patient Medical History</span>
          </h2>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Chronological clinical timeline, diagnosis tracking, medications, vitals, reports & visit comparison
          </div>
        </div>
        {profile && onOpenPatientProfile && (
          <button
            type="button"
            onClick={() => onOpenPatientProfile(profile.id)}
            style={{
              padding: '9px 15px',
              borderRadius: '10px',
              border: '1px solid #0F766E',
              background: '#F0FDFA',
              color: '#0F766E',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            Open Full Patient Profile
          </button>
        )}
      </div>

      {/* Patient Picker & Filters */}
      <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px', display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
        <div style={{ flex: '1 1 260px' }}>
          <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>Select Authorized Patient</label>
          <select
            value={selectedPatientId}
            onChange={(e) => setSelectedPatientId(e.target.value)}
            className="input-field"
            style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: '1px solid var(--border-medium)', fontSize: '0.84rem' }}
          >
            <option value="">Choose a patient...</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>{p.fullName} ({p.patientCode})</option>
            ))}
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>Category</label>
          <select value={eventFilter} onChange={(e) => setEventFilter(e.target.value)} className="input-field" style={{ padding: '9px 10px', borderRadius: '10px', fontSize: '0.82rem' }}>
            <option value="all">All Timeline Events</option>
            <option value="consultation">Consultations</option>
            <option value="vitals">Vitals</option>
            <option value="report">Reports & Documents</option>
            <option value="diagnosis">Diagnoses & Updates</option>
          </select>
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>From</label>
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="input-field" style={{ padding: '8px 10px', borderRadius: '10px', fontSize: '0.82rem' }} />
        </div>

        <div>
          <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '4px' }}>To</label>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="input-field" style={{ padding: '8px 10px', borderRadius: '10px', fontSize: '0.82rem' }} />
        </div>
      </div>

      {loading ? (
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
          <Loader2 size={22} className="animate-spin" style={{ margin: '0 auto 8px' }} />
          Loading medical history...
        </div>
      ) : !profile ? (
        <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '44px', textAlign: 'center', color: 'var(--text-muted)' }}>
          Select a patient above to inspect their longitudinal history and compare visits.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '16px', alignItems: 'start' }}>
          {/* Clinical Summary Snapshot */}
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{profile.fullName}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                {profile.patientCode} • {profile.age ? `${profile.age} yrs` : 'Age N/A'} • {profile.gender || 'Unspecified'}
              </div>
            </div>

            <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#FEF2F2', border: '1px solid #FECACA' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 800, color: '#991B1B', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertTriangle size={14} /> Allergies ({profile.allergies?.length || 0})
              </div>
              <div style={{ fontSize: '0.8rem', color: '#7F1D1D', marginTop: '4px' }}>
                {profile.allergies?.length ? profile.allergies.map((a) => `${a.allergen} (${a.severity || 'mod'})`).join(', ') : 'None recorded'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                <Pill size={13} /> Active & Past Medications ({profile.medications?.length || 0})
              </div>
              <div style={{ fontSize: '0.8rem' }}>
                {profile.medications?.length ? profile.medications.map((m) => `${m.medicationName} ${m.dosage || ''}`).join(' • ') : 'None recorded'}
              </div>
            </div>

            <div>
              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px', marginBottom: '4px' }}>
                <HeartPulse size={13} /> Conditions & History ({profile.medicalHistory?.length || 0})
              </div>
              <div style={{ fontSize: '0.8rem' }}>
                {profile.medicalHistory?.length ? profile.medicalHistory.map((h) => `${h.condition} (${h.status})`).join(' • ') : 'None recorded'}
              </div>
            </div>

            {/* Visit Comparison Tool */}
            {consultations.length >= 2 && (
              <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '12px' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '8px' }}>
                  <ArrowLeftRight size={14} color="#0F4C81" /> Compare Two Visits
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <select value={compareA} onChange={(e) => setCompareA(e.target.value)} className="input-field" style={{ padding: '7px', borderRadius: '8px', fontSize: '0.78rem' }}>
                    {consultations.map((c: any) => (
                      <option key={c.id} value={c.id}>{new Date(c.visitDate).toLocaleDateString()} — {c.chiefComplaint || 'Visit'}</option>
                    ))}
                  </select>
                  <select value={compareB} onChange={(e) => setCompareB(e.target.value)} className="input-field" style={{ padding: '7px', borderRadius: '8px', fontSize: '0.78rem' }}>
                    {consultations.map((c: any) => (
                      <option key={c.id} value={c.id}>{new Date(c.visitDate).toLocaleDateString()} — {c.chiefComplaint || 'Visit'}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleCompare}
                    style={{ padding: '8px', borderRadius: '8px', border: 'none', background: '#0F4C81', color: '#FFFFFF', fontWeight: 700, fontSize: '0.78rem', cursor: 'pointer' }}
                  >
                    Compare Selected Visits
                  </button>
                </div>

                {comparison && (
                  <div style={{ marginTop: '10px', padding: '10px', borderRadius: '10px', background: 'var(--bg-page)', border: '1px solid var(--border-light)', fontSize: '0.76rem', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    {[comparison.visitA, comparison.visitB].map((v: any, idx: number) => (
                      <div key={idx}>
                        <div style={{ fontWeight: 800 }}>{new Date(v?.visitDate).toLocaleDateString()}</div>
                        <div style={{ color: 'var(--text-muted)' }}>{v?.chiefComplaint || 'Visit'}</div>
                        <div>Outcome: <strong>{v?.outcomeStatus}</strong></div>
                        <div>Dx: {v?.confirmedDiagnoses?.map((d: any) => d.diagnosisName).join(', ') || 'Pending'}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Chronological Timeline */}
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <h3 style={{ margin: '0 0 12px', fontSize: '1rem', fontWeight: 800 }}>Chronological Medical Timeline ({unifiedFeed.length})</h3>
            {unifiedFeed.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                No recorded events in this date or category filter.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', borderLeft: '2px solid #0D9488', paddingLeft: '14px' }}>
                {unifiedFeed.map((ev) => (
                  <div key={ev.id} style={{ padding: '10px 12px', borderRadius: '10px', background: 'var(--bg-page)', border: '1px solid var(--border-light)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0F766E', textTransform: 'uppercase', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        {ev.category === 'consultation' ? <Stethoscope size={12} /> : ev.category === 'report' ? <FileText size={12} /> : <Calendar size={12} />}
                        {ev.category.replace(/_/g, ' ')}
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {new Date(ev.date).toLocaleString()}
                      </span>
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem', marginTop: '3px' }}>{ev.title}</div>
                    {ev.detail && <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '2px' }}>{ev.detail}</div>}
                    {(ev as any).consultationId && onOpenConsultation && (
                      <button
                        type="button"
                        onClick={() => onOpenConsultation((ev as any).consultationId)}
                        style={{ marginTop: '6px', background: 'none', border: 'none', padding: 0, color: '#0F4C81', fontWeight: 700, fontSize: '0.76rem', cursor: 'pointer' }}
                      >
                        Open Consultation Record →
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
