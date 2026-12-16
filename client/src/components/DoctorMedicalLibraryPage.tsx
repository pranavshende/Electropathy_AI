import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { User } from '../types';
import { DoctorKnowledgeVerifyView } from './DoctorKnowledgeVerifyView';
import { FourBottleProtocolCard, DualProtocolOptimizationOutput } from './FourBottleProtocolCard';
import { KnowledgeGraphExplorer } from './KnowledgeGraphExplorer';
import { useTranslation } from '../i18n/LanguageContext';
import { BookOpen, Search, ShieldCheck, FlaskConical, Loader2, GitBranch } from 'lucide-react';

interface DoctorMedicalLibraryPageProps {
  user?: User;
}

const LIBRARY_CATEGORIES: Array<{ id: string; en: string; hi: string; mr: string }> = [
  { id: 'all', en: 'All References', hi: 'सभी संदर्भ', mr: 'सर्व संदर्भ' },
  { id: 'diseases_conditions', en: 'Diseases & Conditions', hi: 'रोग एवं स्थितियां', mr: 'आजार व स्थिती' },
  { id: 'symptoms_findings', en: 'Symptoms', hi: 'लक्षण', mr: 'लक्षणे' },
  { id: 'electropathy_literature', en: 'Electropathy Remedies', hi: 'इलेक्ट्रोपैथी औषधियां', mr: 'इलेक्ट्रोपॅथी औषधे' },
  { id: 'clinical_guidelines', en: 'Clinical Guidelines', hi: 'क्लिनिकल दिशानिर्देश', mr: 'क्लिनिकल मार्गदर्शक तत्त्वे' },
  { id: 'contraindications_interactions', en: 'Contraindications', hi: 'सावधानियां एवं अंतःक्रिया', mr: 'दक्षता व परस्परसंवाद' },
  { id: 'medical_investigations', en: 'Medical Investigations', hi: 'चिकित्सा जांच', mr: 'वैद्यकीय तपासण्या' },
  { id: 'diagnostic_criteria', en: 'Treatment References & Criteria', hi: 'उपचार संदर्भ एवं मानदंड', mr: 'उपचार संदर्भ व निकष' },
  { id: 'emergency_red_flags', en: 'Emergency Warning Signs', hi: 'आपातकालीन चेतावनी संकेत', mr: 'आणीबाणी चेतावणी लक्षणे' },
];

export const DoctorMedicalLibraryPage: React.FC<DoctorMedicalLibraryPageProps> = ({ user }) => {
  const { tr } = useTranslation();
  const canVerify = Boolean(user?.doctorProfile?.canVerifyReferences);
  const categoryLabel = (id: string) => {
    const found = LIBRARY_CATEGORIES.find((c) => c.id === id);
    return found ? tr(found.en, found.hi, found.mr) : tr('Medical Reference', 'चिकित्सा संदर्भ', 'वैद्यकीय संदर्भ');
  };
  const [subTab, setSubTab] = useState<'library' | 'electropathy' | 'graph' | 'review'>('library');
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
            <span>{tr('Medical Reference Library', 'चिकित्सा संदर्भ पुस्तकालय', 'वैद्यकीय संदर्भ ग्रंथालय')}</span>
          </h2>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            {tr(
              'Search doctor-approved clinical literature, explore Electropathy Treatment References, and review submitted references',
              'डॉक्टर द्वारा अनुमोदित क्लिनिकल साहित्य खोजें, इलेक्ट्रोपैथी उपचार संदर्भ देखें और प्रस्तुत संदर्भों की समीक्षा करें',
              'डॉक्टरांनी मंजूर केलेले वैद्यकीय साहित्य शोधा, इलेक्ट्रोपॅथी उपचार संदर्भ पहा आणि सादर केलेल्या संदर्भांचे पुनरावलोकन करा'
            )}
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
              background: subTab === 'library' ? 'var(--primary)' : 'var(--bg-surface)',
              color: subTab === 'library' ? '#FFFFFF' : 'var(--text-main)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            {tr(`Browse References (${total})`, `संदर्भ देखें (${total})`, `संदर्भ पहा (${total})`)}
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
            <FlaskConical size={14} /> {tr('Electropathy Treatment Reference', 'इलेक्ट्रोपैथी उपचार संदर्भ', 'इलेक्ट्रोपॅथी उपचार संदर्भ')}
          </button>
          <button
            type="button"
            onClick={() => setSubTab('graph')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '8px 14px',
              borderRadius: '10px',
              border: '1px solid var(--border-medium)',
              background: subTab === 'graph' ? '#0B4F6C' : 'var(--bg-surface)',
              color: subTab === 'graph' ? '#FFFFFF' : 'var(--text-main)',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            <GitBranch size={14} /> {tr('Knowledge Graph', 'नॉलेज ग्राफ', 'नॉलेज ग्राफ')}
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
              <ShieldCheck size={14} /> {tr('Review Medical References', 'चिकित्सा संदर्भ समीक्षा', 'वैद्यकीय संदर्भ पुनरावलोकन')}
            </button>
          )}
        </div>
      </div>

      {subTab === 'review' && canVerify ? (
        <DoctorKnowledgeVerifyView />
      ) : subTab === 'graph' ? (
        <KnowledgeGraphExplorer />
      ) : subTab === 'electropathy' ? (
        <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
              {tr('Electropathy Treatment Reference Lookup', 'इलेक्ट्रोपैथी उपचार संदर्भ खोज', 'इलेक्ट्रोपॅथी उपचार संदर्भ शोध')}
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {tr(
                'Enter symptoms, organ system, or condition to inspect Count Cesare Mattei remedy guidance (reference guide requiring qualified clinician judgment).',
                'काउंट सीज़र मैटी के औषधि मार्गदर्शन देखने के लिए लक्षण, अंग प्रणाली या स्थिति दर्ज करें।',
                'काउंट सिझर मॅटेई यांचे औषध मार्गदर्शन पाहण्यासाठी लक्षणे, अवयव प्रणाली किंवा तक्रार प्रविष्ट करा.'
              )}
            </p>
          </div>
          <form onSubmit={handleEvaluateReference} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <input
              value={protocolQuery}
              onChange={(e) => setProtocolQuery(e.target.value)}
              placeholder={tr('e.g., Chronic cervical lymphadenitis, gastric hyperacidity, intermittent fever...', 'उदा. गले की ग्रंथियों में सूजन, अम्लता, बुखार...', 'उदा. गाठीची सूज, आम्लपित्त, अधूनमधून येणारा ताप...')}
              className="input-field"
              style={{ flex: 1, minWidth: '240px', padding: '10px 14px', borderRadius: '10px', border: '1px solid var(--border-medium)', fontSize: '0.86rem' }}
            />
            <button
              type="submit"
              disabled={evaluating || !protocolQuery.trim()}
              className="btn-primary"
              style={{ padding: '10px 18px', fontWeight: 700, cursor: 'pointer' }}
            >
              {evaluating ? tr('Looking up...', 'खोजा जा रहा है...', 'शोधत आहे...') : tr('View Reference', 'संदर्भ देखें', 'संदर्भ पहा')}
            </button>
          </form>

          {protocolResult ? (
            <FourBottleProtocolCard dualProtocol={protocolResult} />
          ) : (
            <div style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)', background: 'var(--bg-page)', borderRadius: '12px', fontSize: '0.84rem' }}>
              {tr('Enter a clinical condition or symptom cluster above to review Electropathy Treatment Reference options.', 'इलेक्ट्रोपैथी उपचार संदर्भ विकल्प देखने के लिए ऊपर लक्षण या रोग दर्ज करें।', 'इलेक्ट्रोपॅथी उपचार संदर्भ पर्याय पाहण्यासाठी वर लक्षणे किंवा आजार नोंदवा.')}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Category Chips & Search */}
          <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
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
                  placeholder={tr('Search remedies, symptoms, diseases, contraindications, guidelines...', 'औषधियां, लक्षण, रोग या दिशानिर्देश खोजें...', 'औषधे, लक्षणे, आजार किंवा मार्गदर्शक तत्त्वे शोधा...')}
                  style={{ flex: 1, border: 'none', background: 'transparent', padding: '9px 0', fontSize: '0.84rem', color: 'var(--text-main)', outline: 'none' }}
                />
              </div>
              <button
                type="submit"
                className="btn-primary"
                style={{ padding: '9px 16px', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
              >
                {tr('Search Library', 'लाइब्रेरी खोजें', 'ग्रंथालय शोधा')}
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
                  {tr(cat.en, cat.hi, cat.mr)}
                </button>
              ))}
            </div>
          </div>

          {/* Results */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {loading ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                <Loader2 size={22} className="animate-spin" style={{ margin: '0 auto 8px' }} />
                {tr('Searching verified medical references...', 'सत्यापित चिकित्सा संदर्भ खोजे जा रहे हैं...', 'प्रमाणित वैद्यकीय संदर्भ शोधत आहोत...')}
              </div>
            ) : items.length === 0 ? (
              <div className="theme-card" style={{ borderRadius: '10px', padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                {tr('No approved medical references matched your search.', 'आपकी खोज से कोई स्वीकृत चिकित्सा संदर्भ नहीं मिला।', 'तुमच्या शोधाशी कोणताही मंजूर वैद्यकीय संदर्भ जुळला नाही.')}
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
                        {categoryLabel(item.collectionType)}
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
                      {item.document?.sourceName ? `${tr('Source:', 'स्रोत:', 'स्रोत:')} ${item.document.sourceName}` : ''}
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
                  style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', cursor: page <= 1 ? 'default' : 'pointer', fontWeight: 700, fontSize: '0.8rem' }}
                >
                  {tr('Previous', 'पिछला', 'मागील')}
                </button>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {tr(`Page ${page} of ${totalPages} (${total} references)`, `पृष्ठ ${page} / ${totalPages} (${total} संदर्भ)`, `पान ${page} / ${totalPages} (${total} संदर्भ)`)}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid var(--border-medium)', background: 'var(--bg-surface)', color: 'var(--text-main)', cursor: page >= totalPages ? 'default' : 'pointer', fontWeight: 700, fontSize: '0.8rem' }}
                >
                  {tr('Next', 'अगला', 'पुढील')}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
