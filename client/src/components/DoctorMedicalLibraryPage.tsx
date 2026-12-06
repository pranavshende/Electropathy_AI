import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { User } from '../types';
import { DoctorKnowledgeVerifyView } from './DoctorKnowledgeVerifyView';
import { FourBottleProtocolCard, DualProtocolOptimizationOutput } from './FourBottleProtocolCard';
import { BookOpen, Search, ShieldCheck, FlaskConical, Loader2 } from 'lucide-react';

interface DoctorMedicalLibraryPageProps {
  user?: User;
}

const LIBRARY_CATEGORIES = [
  { id: 'all', label: 'All References' },
  { id: 'diseases_conditions', label: 'Diseases & Conditions' },
  { id: 'symptoms_findings', label: 'Symptoms' },
  { id: 'electropathy_literature', label: 'Electropathy Remedies' },
  { id: 'clinical_guidelines', label: 'Clinical Guidelines' },
  { id: 'contraindications_interactions', label: 'Contraindications' },
  { id: 'medical_investigations', label: 'Medical Investigations' },
  { id: 'diagnostic_criteria', label: 'Treatment References & Criteria' },
  { id: 'emergency_red_flags', label: 'Emergency Warning Signs' },
];

const FRIENDLY_CATEGORY: Record<string, string> = Object.fromEntries(
  LIBRARY_CATEGORIES.map((c) => [c.id, c.label])
);

export const DoctorMedicalLibraryPage: React.FC<DoctorMedicalLibraryPageProps> = ({ user }) => {
  const canVerify = Boolean(user?.doctorProfile?.canVerifyReferences);
  const [subTab, setSubTab] = useState<'library' | 'electropathy' | 'review'>('library');
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  // Electropathy Treatment Reference State
  const [protocolQuery, setProtocolQuery] = useState('');
  const [protocolResult, setProtocolResult] = useState<DualProtocolOptimizationOutput | null>(null);
  const [evaluating, setEvaluating] = useState(false);

  const loadLibrary = async () => {
    setLoading(true);
    try {
      const res = await api.searchMedicalLibrary({ q: query, category, page, limit: 15 });
      if (res.success) {
        setItems(res.items || []);
        setTotal(res.total || 0);
        setTotalPages(res.pagination?.totalPages || Math.max(1, Math.ceil((res.total || 0) / 15)));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === 'library') {
      loadLibrary();
    }
  }, [category, page, subTab]);

  const handleEvaluateReference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!protocolQuery.trim()) return;
    setEvaluating(true);
    try {
      const res = await api.evaluateProtocol({ freeTextQuery: protocolQuery.trim() });
      if (res.success && res.protocol) {
        setProtocolResult(res.protocol);
      }
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div style={{ maxWidth: '1240px', margin: '0 auto', width: '100%', display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '12px', paddingBottom: '6px', borderBottom: '1px solid var(--border-subtle)' }}>
        <div>
          <h2 className="font-editorial" style={{ margin: 0, fontSize: '1.55rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BookOpen size={20} color="#0F4C5C" />
            <span>Medical Reference Library</span>
          </h2>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Search doctor-approved clinical literature, explore Electropathy Treatment References, and review submitted references
          </div>
        </div>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setSubTab('library')}
            style={{
              padding: '8px 14px',
              borderRadius: '10px',
              border: '1px solid var(--border-medium)',
              background: subTab === 'library' ? '#0B2D3E' : 'var(--bg-surface)',
              color: subTab === 'library' ? '#FFFFFF' : 'var(--text-main)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            Browse References ({total})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('electropathy')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '8px 14px',
              borderRadius: '10px',
              border: '1px solid var(--border-medium)',
              background: subTab === 'electropathy' ? '#0F766E' : 'var(--bg-surface)',
              color: subTab === 'electropathy' ? '#FFFFFF' : 'var(--text-main)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            <FlaskConical size={14} /> Electropathy Treatment Reference
          </button>
          {canVerify && (
            <button
              type="button"
              onClick={() => setSubTab('review')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '8px 14px',
                borderRadius: '10px',
                border: '1px solid var(--border-medium)',
                background: subTab === 'review' ? '#0F4C81' : 'var(--bg-surface)',
                color: subTab === 'review' ? '#FFFFFF' : 'var(--text-main)',
                fontWeight: 700,
                fontSize: '0.82rem',
                cursor: 'pointer',
              }}
            >
              <ShieldCheck size={14} /> Review Medical References
            </button>
          )}
        </div>
      </div>

      {subTab === 'review' && canVerify ? (
        <DoctorKnowledgeVerifyView />
      ) : subTab === 'electropathy' ? (
        <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>Electropathy Treatment Reference Lookup</h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Enter symptoms, organ system, or condition to inspect Count Cesare Mattei remedy guidance (reference guide requiring qualified clinician judgment).
            </p>
          </div>
          <form onSubmit={handleEvaluateReference} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <input
              value={protocolQuery}
              onChange={(e) => setProtocolQuery(e.target.value)}
              placeholder="e.g., Chronic cervical lymphadenitis, gastric hyperacidity, intermittent fever..."
              className="input-field"
              style={{ flex: 1, minWidth: '240px', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-medium)', fontSize: '0.86rem' }}
            />
            <button
              type="submit"
              disabled={evaluating || !protocolQuery.trim()}
              style={{ padding: '10px 18px', borderRadius: '10px', border: 'none', background: '#0F766E', color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}
            >
              {evaluating ? 'Looking up...' : 'View Reference'}
            </button>
          </form>

          {protocolResult ? (
            <FourBottleProtocolCard dualProtocol={protocolResult} />
          ) : (
            <div style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-page)', borderRadius: '12px', fontSize: '0.84rem' }}>
              Enter a clinical condition or symptom cluster above to review Electropathy Treatment Reference options.
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Category Chips & Search */}
          <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                loadLibrary();
              }}
              style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}
            >
              <div style={{ flex: 1, minWidth: '220px', display: 'flex', alignItems: 'center', gap: '8px', padding: '0 12px', borderRadius: '10px', border: '1px solid var(--border-medium)', background: 'var(--bg-page)' }}>
                <Search size={15} color="#64748B" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search remedies, symptoms, diseases, contraindications, guidelines..."
                  style={{ flex: 1, border: 'none', background: 'transparent', padding: '9px 0', fontSize: '0.84rem', color: 'var(--text-main)', outline: 'none' }}
                />
              </div>
              <button
                type="submit"
                style={{ padding: '9px 16px', borderRadius: '10px', border: 'none', background: '#0F4C81', color: '#FFFFFF', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
              >
                Search Library
              </button>
            </form>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {LIBRARY_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat.id);
                    setPage(1);
                  }}
                  className={category === cat.id ? 'classic-badge' : ''}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '999px',
                    border: category === cat.id ? '1px solid var(--primary)' : '1px solid var(--border-medium)',
                    background: category === cat.id ? 'var(--primary)' : 'var(--bg-surface)',
                    color: category === cat.id ? '#FFFFFF' : 'var(--text-main)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Results */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {loading ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <Loader2 size={22} className="animate-spin" style={{ margin: '0 auto 8px' }} />
                Searching verified medical references...
              </div>
            ) : items.length === 0 ? (
              <div className="theme-card" style={{ borderRadius: '10px', padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                No approved medical references matched your search.
              </div>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className="theme-card"
                  style={{ borderRadius: '10px', padding: '14px 16px' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span className="classic-badge" style={{ background: 'var(--primary-subtle)', color: 'var(--primary)', borderColor: 'var(--border-medium)' }}>
                        {FRIENDLY_CATEGORY[item.collectionType] || item.category || 'Medical Reference'}
                      </span>
                      {item.document?.title && (
                        <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)' }}>
                          {item.document.title}
                        </span>
                      )}
                      {item.evidenceClass && (
                        <span className="classic-badge">
                          {String(item.evidenceClass).replace(/_/g, ' ')}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                      {item.document?.sourceName ? `Source: ${item.document.sourceName}` : ''}
                      {item.document?.publicationDate ? ` (${item.document.publicationDate})` : ''}
                    </div>
                  </div>
                  <div style={{ fontSize: '0.84rem', lineHeight: 1.55, color: 'var(--text-main)', whiteSpace: 'pre-wrap' }}>
                    {item.content}
                  </div>
                </div>
              ))
            )}

            {totalPages > 1 && (
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '10px', marginTop: '10px' }}>
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', cursor: page <= 1 ? 'default' : 'pointer', fontWeight: 700, fontSize: '0.8rem' }}
                >
                  Previous
                </button>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  Page {page} of {totalPages} ({total} references)
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', cursor: page >= totalPages ? 'default' : 'pointer', fontWeight: 700, fontSize: '0.8rem' }}
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
