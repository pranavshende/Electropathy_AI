import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { CheckCircle2, XCircle, Database, RefreshCw, Loader2 } from 'lucide-react';

export const DoctorKnowledgeVerifyView: React.FC = () => {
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
            ? 'Medical reference approved and published to the live clinical library.'
            : 'Medical reference rejected with review comment recorded.'
        );
        await loadPending();
      } else {
        setErrorMsg(res.message || 'Verification action failed.');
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
            <span>References Awaiting Review ({documents.length})</span>
          </h2>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Newly uploaded clinical references remain staged until an authorized Doctor approves them for live use.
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
          <RefreshCw size={14} /> Refresh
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
        <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading submitted references...</div>
      ) : documents.length === 0 ? (
        <div className="theme-card" style={{ background: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
          All submitted medical references have been reviewed.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="theme-card"
              style={{
                background: '#FFFFFF',
                borderRadius: '14px',
                border: '1px solid #E2E8F0',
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
                  Category: <strong style={{ textTransform: 'capitalize' }}>{String(doc.collectionType || '').replace(/_/g, ' ')}</strong> •{' '}
                  {doc.totalChunks} sections • Source: {doc.sourceName || 'Clinical Reference'}
                  {doc.publicationDate ? ` • Published: ${doc.publicationDate}` : ''}
                </div>
                <input
                  value={commentsMap[doc.id] || ''}
                  onChange={(e) => setCommentsMap((prev) => ({ ...prev, [doc.id]: e.target.value }))}
                  placeholder="Optional reviewer comments (rationale or correction requested)"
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
                  <span>Verify &amp; Publish</span>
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
                  <span>Reject</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
