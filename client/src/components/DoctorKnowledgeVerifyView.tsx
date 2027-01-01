import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { useTranslation } from '../i18n/LanguageContext';
import { LoadingSpinner } from './LoadingSpinner';
import { CheckCircle2, XCircle, Database, RefreshCw, Loader2 } from 'lucide-react';

export const DoctorKnowledgeVerifyView: React.FC = () => {
  const { tr } = useTranslation();
  const [documents, setDocuments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [commentsMap, setCommentsMap] = useState<Record<string, string>>({});

  const loadPending = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.doctorListPendingDatasets();
      if (res.success) {
        setDocuments(res.documents || []);
      } else {
        setErrorMsg(res.message || 'Unable to load reference queue.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPending();
  }, []);

  const handleAction = async (docId: string, action: 'verify' | 'reject') => {
    setProcessingId(docId);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await api.doctorVerifyDataset(docId, action, commentsMap[docId]);
      if (res.success) {
        setFeedback(
          action === 'verify'
            ? tr('Medical reference approved and published to the live clinical library.', 'चिकित्सा संदर्भ स्वीकृत किया गया और लाइव क्लिनिकल लाइब्रेरी में प्रकाशित किया गया।', 'वैद्यकीय संदर्भ मंजूर करून थेट क्लिनिकल लायब्ररीमध्ये प्रकाशित केला आहे.')
            : tr('Medical reference rejected with review comment recorded.', 'चिकित्सा संदर्भ अस्वीकृत किया गया और समीक्षा टिप्पणी दर्ज की गई।', 'वैद्यकीय संदर्भ पुनरावलोकन टिपणीसह नाकारला आहे.')
        );
        await loadPending();
      } else {
        setErrorMsg(res.message || tr('Verification action failed.', 'सत्यापन कार्रवाई विफल रही।', 'पडताळणी प्रक्रिया अयशस्वी झाली.'));
      }
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div style={{ maxWidth: '1100px', margin: '0 auto', width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Database size={20} color="#0284C7" />
            <span>{tr(`References Awaiting Review (${documents.length})`, `समीक्षा के लिए प्रतीक्षारत संदर्भ (${documents.length})`, `पुनरावलोकनाच्या प्रतीक्षेत संदर्भ (${documents.length})`)}</span>
          </h2>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            {tr(
              'Newly uploaded clinical references remain staged until an authorized Doctor approves them for live use.',
              'नए अपलोड किए गए क्लिनिकल संदर्भ तब तक प्रतीक्षारत रहते हैं जब तक अधिकृत डॉक्टर उन्हें अनुमोदित नहीं करते।',
              'नवीन अपलोड केलेले क्लिनिकल संदर्भ अधिकृत डॉक्टर मंजूर करेपर्यंत प्रलंबित राहतात.'
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={loadPending}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            borderRadius: '10px',
            border: '1px solid var(--border-medium)',
            background: 'var(--bg-surface)',
            cursor: 'pointer',
            fontSize: '0.8rem',
            fontWeight: 600,
          }}
        >
          <RefreshCw size={14} /> {tr('Refresh', 'रिफ्रेश', 'रिफ्रेश')}
        </button>
      </div>

      {errorMsg && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#FEE2E2', color: '#991B1B', marginBottom: '14px', fontSize: '0.82rem' }}>
          {errorMsg}
        </div>
      )}

      {feedback && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#DEF7EC', color: '#03543F', marginBottom: '14px', fontSize: '0.82rem' }}>
          {feedback}
        </div>
      )}

      {loading ? (
        <LoadingSpinner
          centered
          size={28}
          label={tr('Loading submitted references...', 'प्रस्तुत संदर्भ लोड हो रहे हैं...', 'सादर केलेले संदर्भ लोड होत आहेत...')}
        />
      ) : documents.length === 0 ? (
        <div className="theme-card" style={{ background: 'var(--bg-surface)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
          {tr('All submitted medical references have been reviewed.', 'सभी प्रस्तुत चिकित्सा संदर्भों की समीक्षा पूरी हो चुकी है।', 'सर्व सादर केलेल्या वैद्यकीय संदर्भांचे पुनरावलोकन पूर्ण झाले आहे.')}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="theme-card"
              style={{
                background: 'var(--bg-surface)',
                borderRadius: '14px',
                border: '1px solid var(--border-light)',
                padding: '16px',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px',
              }}
            >
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>{doc.title || doc.fileName}</div>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {tr('Category:', 'श्रेणी:', 'प्रकार:')} <strong style={{ textTransform: 'capitalize' }}>{String(doc.collectionType || '').replace(/_/g, ' ')}</strong> •{' '}
                  {doc.totalChunks} {tr('sections', 'खंड', 'विभाग')} • {tr('Source:', 'स्रोत:', 'स्रोत:')} {doc.sourceName || 'Clinical Reference'}
                  {doc.publicationDate ? ` • ${tr('Published:', 'प्रकाशित:', 'प्रकाशन:')} ${doc.publicationDate}` : ''}
                </div>
                <input
                  value={commentsMap[doc.id] || ''}
                  onChange={(e) => setCommentsMap((prev) => ({ ...prev, [doc.id]: e.target.value }))}
                  placeholder={tr('Optional reviewer comments (rationale or correction requested)', 'वैकल्पिक समीक्षक टिप्पणी (कारण या सुधार अनुरोध)', 'ऐच्छिक समीक्षक टिप्पणी (कारण किंवा दुरुस्ती विनंती)')}
                  className="input-field"
                  style={{ marginTop: '8px', fontSize: '0.76rem', padding: '5px 8px', width: '100%', minWidth: '240px' }}
                />
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  disabled={processingId === doc.id}
                  onClick={() => handleAction(doc.id, 'verify')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#059669',
                    color: '#FFF',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '0.78rem',
                  }}
                >
                  {processingId === doc.id ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                  <span>{tr('Verify & Publish', 'सत्यापित करें व प्रकाशित करें', 'पडताळा व प्रकाशित करा')}</span>
                </button>
                <button
                  type="button"
                  disabled={processingId === doc.id}
                  onClick={() => handleAction(doc.id, 'reject')}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: '1px solid #FCA5A5',
                    background: '#FEE2E2',
                    color: '#991B1B',
                    fontWeight: 700,
                    cursor: 'pointer',
                    fontSize: '0.78rem',
                  }}
                >
                  <XCircle size={14} />
                  <span>{tr('Reject', 'अस्वीकार करें', 'नाकारा')}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
