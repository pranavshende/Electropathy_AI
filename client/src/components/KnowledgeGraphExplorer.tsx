import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { api } from '../services/api';
import {
  GraphEdgeDto,
  GraphEntityDetailResponse,
  GraphNodeDto,
  GraphPathDto,
} from '../types';
import { useTranslation } from '../i18n/LanguageContext';
import {
  GitBranch,
  Search,
  Loader2,
  ArrowRight,
  Layers,
  BookOpen,
  ShieldCheck,
  Focus,
} from 'lucide-react';

const ENTITY_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  DISEASE: { bg: '#FEE2E2', border: '#DC2626', text: '#991B1B' },
  SYMPTOM: { bg: '#FEF3C7', border: '#D97706', text: '#92400E' },
  ORGAN_SYSTEM: { bg: '#E0F2FE', border: '#0284C7', text: '#075985' },
  PHYSIOLOGICAL_STATE: { bg: '#EDE9FE', border: '#7C3AED', text: '#5B21B6' },
  PHYSIOLOGICAL_REQ: { bg: '#F3E8FF', border: '#9333EA', text: '#6B21A8' },
  REMEDY: { bg: '#D1FAE5', border: '#059669', text: '#065F46' },
  ELECTRICITY: { bg: '#CCFBF1', border: '#0D9488', text: '#115E59' },
  CONTRAINDICATION: { bg: '#FFE4E6', border: '#E11D48', text: '#9F1239' },
  RED_FLAG: { bg: '#FECACA', border: '#B91C1C', text: '#7F1D1D' },
  INVESTIGATION: { bg: '#DBEAFE', border: '#2563EB', text: '#1E40AF' },
  GUIDELINE: { bg: '#E2E8F0', border: '#475569', text: '#1E293B' },
  MEDICATION_CLASS: { bg: '#FCE7F3', border: '#DB2777', text: '#9D174D' },
};

const QUICK_TOPICS = [
  'burning urination',
  'S1',
  'hypertension',
  'red electricity',
  'bronchial asthma',
  'liver congestion',
];

function computeNodePositions(
  nodes: GraphNodeDto[]
): Map<string, { x: number; y: number }> {
  const width = 760;
  const height = 430;
  const cx = width / 2;
  const cy = height / 2;
  const positions = new Map<string, { x: number; y: number }>();

  const ring0 = nodes.filter((n) => (n.hopDistance ?? 0) === 0);
  const ring1 = nodes.filter((n) => (n.hopDistance ?? 1) === 1);
  const ring2 = nodes.filter((n) => (n.hopDistance ?? 1) >= 2);

  // If no explicit hopDistances (e.g., default top-30 hub view), group top nodes in center ring and rest in outer ring
  const seeds = ring0.length > 0 ? ring0 : nodes.slice(0, Math.min(6, nodes.length));
  const inner = ring0.length > 0 ? ring1 : nodes.slice(seeds.length, Math.min(18, nodes.length));
  const outer = ring0.length > 0 ? ring2 : nodes.slice(seeds.length + inner.length);

  const placeCircle = (arr: GraphNodeDto[], rx: number, ry: number, phaseOffset = 0) => {
    const count = arr.length;
    arr.forEach((node, idx) => {
      if (count === 1 && rx < 80) {
        positions.set(node.id, { x: cx, y: cy });
      } else {
        const angle = (2 * Math.PI * idx) / Math.max(1, count) + phaseOffset;
        positions.set(node.id, {
          x: cx + rx * Math.cos(angle),
          y: cy + ry * Math.sin(angle),
        });
      }
    });
  };

  placeCircle(seeds, seeds.length <= 1 ? 0 : 78, seeds.length <= 1 ? 0 : 58, -Math.PI / 2);
  placeCircle(inner, 200, 132, -Math.PI / 3);
  placeCircle(outer, 315, 178, 0.25);

  return positions;
}

export const KnowledgeGraphExplorer: React.FC = () => {
  const { tr } = useTranslation();
  const [searchInput, setSearchInput] = useState('');
  const [hops, setHops] = useState<number>(2);
  const [evidenceFilter, setEvidenceFilter] = useState<'all' | 'Class_I' | 'Class_II_A'>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeGraphVersion, setActiveGraphVersion] = useState<number>(1);
  const [sourceTag, setSourceTag] = useState<string>('');
  const [nodes, setNodes] = useState<GraphNodeDto[]>([]);
  const [edges, setEdges] = useState<GraphEdgeDto[]>([]);
  const [graphPaths, setGraphPaths] = useState<GraphPathDto[]>([]);

  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [entityDetail, setEntityDetail] = useState<GraphEntityDetailResponse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const loadSubgraph = useCallback(
    async (opts?: { q?: string; entityId?: string; hopCount?: number }) => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.getRagSubgraph({
          q: opts?.q,
          entityId: opts?.entityId,
          hops: opts?.hopCount ?? hops,
        });
        if (!res.success) {
          throw new Error('Failed to load knowledge graph subgraph');
        }
        setActiveGraphVersion(res.activeGraphVersion || 1);
        setSourceTag(res.source || '');
        const loadedNodes = res.nodes || [];
        setNodes(loadedNodes);
        setEdges(res.edges || []);
        setGraphPaths(res.graphPaths || []);
        if (opts?.entityId) {
          setSelectedEntityId(opts.entityId);
        } else if (loadedNodes.length > 0 && !loadedNodes.some((n) => n.id === selectedEntityId)) {
          setSelectedEntityId(loadedNodes[0].id);
        }
      } catch (err: any) {
        setError(err?.message || tr('Unable to load knowledge graph.', 'नॉलेज ग्राफ लोड करने में असमर्थ।', 'नॉलेज ग्राफ लोड करता आला नाही.'));
      } finally {
        setLoading(false);
      }
    },
    [hops, selectedEntityId, tr]
  );

  useEffect(() => {
    void loadSubgraph({});
  }, []);

  useEffect(() => {
    if (!selectedEntityId) {
      setEntityDetail(null);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    api
      .getRagEntityDetail(selectedEntityId)
      .then((res) => {
        if (!cancelled && res.success) setEntityDetail(res);
      })
      .catch(() => {
        if (!cancelled) setEntityDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedEntityId]);

  const filteredNodes = useMemo(() => {
    if (evidenceFilter === 'all') return nodes.slice(0, 32);
    return nodes
      .filter((n) => {
        if (evidenceFilter === 'Class_I') return n.evidenceClass.includes('Class_I') && !n.evidenceClass.includes('Class_II');
        return n.evidenceClass.includes('Class_II');
      })
      .slice(0, 32);
  }, [nodes, evidenceFilter]);

  const visibleNodeIds = useMemo(() => new Set(filteredNodes.map((n) => n.id)), [filteredNodes]);

  const filteredEdges = useMemo(
    () =>
      edges
        .filter((e) => visibleNodeIds.has(e.sourceEntityId) && visibleNodeIds.has(e.targetEntityId))
        .slice(0, 48),
    [edges, visibleNodeIds]
  );

  const positions = useMemo(() => computeNodePositions(filteredNodes), [filteredNodes]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    void loadSubgraph({ q: searchInput.trim() || undefined, hopCount: hops });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      {/* Search & Controls */}
      <div
        className="theme-card"
        style={{
          background: 'var(--bg-surface)',
          borderRadius: '14px',
          border: '1px solid var(--border-light)',
          padding: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <GitBranch size={17} color="var(--primary)" />
            <span style={{ fontWeight: 800, fontSize: '0.94rem' }}>
              {tr('Verified Clinical & Electropathy Knowledge Graph', 'सत्यापित क्लिनिकल एवं इलेक्ट्रोपैथी नॉलेज ग्राफ', 'प्रमाणित क्लिनिकल आणि इलेक्ट्रोपॅथी नॉलेज ग्राफ')}
            </span>
            <span className="classic-badge" style={{ fontSize: '0.7rem' }}>
              v{activeGraphVersion} {sourceTag ? `• ${sourceTag}` : ''}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center', fontSize: '0.74rem' }}>
            <label style={{ fontWeight: 700, color: 'var(--text-muted)' }}>
              {tr('Hops:', 'हॉप्स:', 'हॉप्स:')}
            </label>
            {[1, 2, 3].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => {
                  setHops(h);
                  void loadSubgraph({ q: searchInput.trim() || undefined, hopCount: h });
                }}
                style={{
                  padding: '4px 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-medium)',
                  background: hops === h ? 'var(--primary)' : 'var(--bg-page)',
                  color: hops === h ? '#FFF' : 'var(--text-main)',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {h}
              </button>
            ))}
            <select
              value={evidenceFilter}
              onChange={(e) => setEvidenceFilter(e.target.value as any)}
              className="input-field"
              style={{ padding: '4px 8px', fontSize: '0.74rem', borderRadius: '8px' }}
              aria-label={tr('Evidence class filter', 'साक्ष्य वर्ग फ़िल्टर', 'पुरावा वर्ग गाळणी')}
            >
              <option value="all">{tr('All Verified Evidence', 'सभी सत्यापित साक्ष्य', 'सर्व प्रमाणित पुरावे')}</option>
              <option value="Class_I">{tr('Class I (Standard Clinical)', 'Class I (मानक चिकित्सा)', 'Class I (मानक वैद्यकीय)')}</option>
              <option value="Class_II_A">{tr('Class II-A (Electropathy)', 'Class II-A (इलेक्ट्रोपैथी)', 'Class II-A (इलेक्ट्रोपॅथी)')}</option>
            </select>
          </div>
        </div>

        <form onSubmit={handleSearch} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <div
            style={{
              flex: 1,
              minWidth: '220px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '0 12px',
              borderRadius: '10px',
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-page)',
            }}
          >
            <Search size={15} color="#64748B" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={tr(
                'Query symptom, remedy (S1, RE), disease, or organ...',
                'लक्षण, औषधि (S1, RE), रोग या अंग खोजें...',
                'लक्षण, औषध (S1, RE), आजार किंवा अवयव शोधा...'
              )}
              style={{
                flex: 1,
                border: 'none',
                background: 'transparent',
                padding: '9px 0',
                fontSize: '0.84rem',
                color: 'var(--text-main)',
                outline: 'none',
              }}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="btn-primary"
            style={{ padding: '9px 16px', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
          >
            {loading ? tr('Traversing...', 'खोज रहे हैं...', 'शोधत आहे...') : tr('Explore Graph', 'ग्राफ देखें', 'ग्राफ पहा')}
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchInput('');
              void loadSubgraph({ q: undefined, hopCount: hops });
            }}
            style={{
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1px solid var(--border-medium)',
              background: 'var(--bg-surface)',
              color: 'var(--text-main)',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {tr('Top Hubs', 'मुख्य केंद्र', 'मुख्य केंद्रे')}
          </button>
        </form>

        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>
            {tr('Quick queries:', 'त्वरित विषय:', 'झटपट विषय:')}
          </span>
          {QUICK_TOPICS.map((topic) => (
            <button
              key={topic}
              type="button"
              onClick={() => {
                setSearchInput(topic);
                void loadSubgraph({ q: topic, hopCount: hops });
              }}
              style={{
                padding: '3px 10px',
                borderRadius: '999px',
                border: '1px solid var(--border-light)',
                background: 'var(--bg-page)',
                color: 'var(--text-main)',
                fontSize: '0.72rem',
                cursor: 'pointer',
              }}
            >
              {topic}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#FEE2E2', color: '#991B1B', fontSize: '0.82rem', fontWeight: 600 }}>
          {error}
        </div>
      )}

      {/* Main Split: Interactive SVG Canvas + Entity Detail Inspector */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '14px', alignItems: 'start' }}>
        {/* SVG Canvas */}
        <div
          className="theme-card"
          style={{
            background: 'var(--bg-surface)',
            borderRadius: '14px',
            border: '1px solid var(--border-light)',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            <span>
              {tr(
                `${filteredNodes.length} verified entities • ${filteredEdges.length} relations shown (click a node to inspect)`,
                `${filteredNodes.length} सत्यापित इकाइयाँ • ${filteredEdges.length} संबंध (विवरण के लिए नोड चुनें)`,
                `${filteredNodes.length} प्रमाणित घटक • ${filteredEdges.length} संबंध (तपशीलासाठी नोड निवडा)`
              )}
            </span>
          </div>

          {loading ? (
            <div style={{ height: '380px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', gap: '8px' }}>
              <Loader2 size={20} className="animate-spin" />
              <span>{tr('Traversing verified knowledge graph...', 'सत्यापित नॉलेज ग्राफ खोज रहे हैं...', 'प्रमाणित नॉलेज ग्राफ शोधत आहोत...')}</span>
            </div>
          ) : filteredNodes.length === 0 ? (
            <div style={{ height: '300px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', textAlign: 'center', padding: '20px', fontSize: '0.84rem' }}>
              {tr('No verified graph nodes matched this query. Try another symptom, disease, or remedy code.', 'इस खोज के लिए कोई सत्यापित ग्राफ नोड नहीं मिला।', 'या शोधासाठी कोणतेही प्रमाणित ग्राफ घटक सापडले नाहीत.')}
            </div>
          ) : (
            <div style={{ width: '100%', overflowX: 'auto', borderRadius: '10px', background: 'var(--bg-page)', border: '1px solid var(--border-light)' }}>
              <svg viewBox="0 0 760 430" style={{ width: '100%', minWidth: '520px', height: '400px', display: 'block' }}>
                <defs>
                  <marker id="graph-arrow" viewBox="0 0 10 10" refX="18" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
                  </marker>
                </defs>

                {/* Edges */}
                {filteredEdges.map((edge) => {
                  const s = positions.get(edge.sourceEntityId);
                  const t = positions.get(edge.targetEntityId);
                  if (!s || !t) return null;
                  const isHighlighted = edge.sourceEntityId === selectedEntityId || edge.targetEntityId === selectedEntityId;
                  const mx = (s.x + t.x) / 2;
                  const my = (s.y + t.y) / 2;
                  return (
                    <g key={edge.id}>
                      <line
                        x1={s.x}
                        y1={s.y}
                        x2={t.x}
                        y2={t.y}
                        stroke={isHighlighted ? '#0F766E' : '#CBD5E1'}
                        strokeWidth={isHighlighted ? 2.2 : 1.15}
                        strokeOpacity={isHighlighted ? 0.95 : 0.7}
                        markerEnd="url(#graph-arrow)"
                      />
                      {isHighlighted && (
                        <text
                          x={mx}
                          y={my - 4}
                          textAnchor="middle"
                          fontSize="8.5"
                          fontWeight="700"
                          fill="#0F766E"
                        >
                          {edge.relationType}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* Nodes */}
                {filteredNodes.map((node) => {
                  const pos = positions.get(node.id);
                  if (!pos) return null;
                  const palette = ENTITY_COLORS[node.entityType] || { bg: '#F1F5F9', border: '#64748B', text: '#0F172A' };
                  const isSelected = node.id === selectedEntityId;
                  const radius = (node.hopDistance ?? 1) === 0 ? 18 : 13;
                  const shortName =
                    node.canonicalName.length > 22 ? `${node.canonicalName.slice(0, 20)}...` : node.canonicalName;

                  return (
                    <g
                      key={node.id}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedEntityId(node.id)}
                    >
                      <circle
                        cx={pos.x}
                        cy={pos.y}
                        r={isSelected ? radius + 3 : radius}
                        fill={palette.bg}
                        stroke={isSelected ? '#0F172A' : palette.border}
                        strokeWidth={isSelected ? 3 : 1.8}
                      />
                      <text
                        x={pos.x}
                        y={pos.y + radius + 11}
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight={isSelected ? '800' : '600'}
                        fill="var(--text-main)"
                      >
                        {shortName}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}

          {/* Verified Multi-Hop Reasoning Paths */}
          {graphPaths.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '4px' }}>
              <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ShieldCheck size={14} />
                <span>{tr(`Verified Reasoning Paths (${graphPaths.length})`, `सत्यापित तर्क पथ (${graphPaths.length})`, `प्रमाणित तर्क मार्ग (${graphPaths.length})`)}</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '190px', overflowY: 'auto' }}>
                {graphPaths.slice(0, 6).map((path, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '8px 10px',
                      borderRadius: '8px',
                      background: 'var(--bg-page)',
                      border: '1px solid var(--border-light)',
                      fontSize: '0.75rem',
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    {path.nodes.map((step, sIdx) => (
                      <React.Fragment key={sIdx}>
                        <button
                          type="button"
                          onClick={() => step.entityId && setSelectedEntityId(step.entityId)}
                          style={{
                            border: '1px solid var(--border-medium)',
                            background: 'var(--bg-surface)',
                            color: 'var(--text-main)',
                            borderRadius: '6px',
                            padding: '2px 7px',
                            fontWeight: 700,
                            fontSize: '0.72rem',
                            cursor: step.entityId ? 'pointer' : 'default',
                          }}
                        >
                          {step.entityName}
                        </button>
                        {step.relationToNext && (
                          <span style={{ fontSize: '0.67rem', color: 'var(--primary)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                            <ArrowRight size={10} /> {step.relationToNext}
                          </span>
                        )}
                      </React.Fragment>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Entity Detail Inspector */}
        <div
          className="theme-card"
          style={{
            background: 'var(--bg-surface)',
            borderRadius: '14px',
            border: '1px solid var(--border-light)',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            minHeight: '340px',
          }}
        >
          <div style={{ fontWeight: 800, fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Layers size={16} color="var(--primary)" />
            <span>{tr('Entity Provenance Inspector', 'इकाई प्रमाण निरीक्षक', 'घटक पुरावा तपासणी')}</span>
          </div>

          {loadingDetail ? (
            <div style={{ padding: '40px 10px', textAlign: 'center', color: 'var(--text-muted)' }}>
              <Loader2 size={18} className="animate-spin" style={{ margin: '0 auto 6px' }} />
              {tr('Loading entity details...', 'इकाई विवरण लोड हो रहा है...', 'घटक तपशील लोड होत आहे...')}
            </div>
          ) : !entityDetail ? (
            <div style={{ padding: '30px 10px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
              {tr('Select any node in the graph to inspect aliases, verified relations, claims, and literature chunks.', 'उपनाम, सत्यापित संबंध और साहित्य स्रोत देखने के लिए ग्राफ में कोई नोड चुनें।', 'पर्यायवाची नावे, प्रमाणित संबंध आणि संदर्भ पाहण्यासाठी ग्राफमधील कोणताही घटक निवडा.')}
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.78rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', flexWrap: 'wrap' }}>
                <div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--text-main)' }}>
                    {entityDetail.entity.canonicalName}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '4px' }}>
                    <span className="classic-badge">{entityDetail.entity.entityType}</span>
                    <span className="classic-badge">{String(entityDetail.entity.evidenceClass).replace(/_/g, ' ')}</span>
                    <span className="classic-badge">Degree: {entityDetail.entity.degree}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void loadSubgraph({ entityId: entityDetail.entity.id, hopCount: hops })}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '5px 10px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-medium)',
                    background: 'var(--primary)',
                    color: '#FFF',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Focus size={12} /> {tr('Expand Subgraph', 'सबग्राफ फैलाएं', 'सबग्राफ विस्तार करा')}
                </button>
              </div>

              {entityDetail.entity.description && (
                <div style={{ color: 'var(--text-main)', lineHeight: 1.5, background: 'var(--bg-page)', padding: '8px 10px', borderRadius: '8px' }}>
                  {entityDetail.entity.description}
                </div>
              )}

              {Array.isArray(entityDetail.entity.aliases) && entityDetail.entity.aliases.length > 0 && (
                <div>
                  <strong style={{ color: 'var(--text-muted)' }}>{tr('Aliases (EN/HI/MR):', 'उपनाम:', 'पर्यायवाची नावे:')}</strong>{' '}
                  {entityDetail.entity.aliases.join(', ')}
                </div>
              )}

              {(entityDetail.outgoingRelations.length > 0 || entityDetail.incomingRelations.length > 0) && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <strong>{tr('Connected Relations:', 'जुड़े हुए संबंध:', 'जोडलेले संबंध:')}</strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', maxHeight: '165px', overflowY: 'auto' }}>
                    {entityDetail.outgoingRelations.slice(0, 12).map((rel) => {
                      const targetId = rel.targetEntity?.id || rel.targetEntityId;
                      const targetLabel = rel.targetEntity?.canonicalName || rel.targetName || targetId;
                      return (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => setSelectedEntityId(targetId)}
                          style={{
                            textAlign: 'left',
                            padding: '5px 8px',
                            borderRadius: '6px',
                            border: '1px solid var(--border-light)',
                            background: 'var(--bg-page)',
                            color: 'var(--text-main)',
                            fontSize: '0.74rem',
                            cursor: 'pointer',
                          }}
                        >
                          <span style={{ color: 'var(--primary)', fontWeight: 700 }}>--{rel.relationType}→</span> {targetLabel}
                        </button>
                      );
                    })}
                    {entityDetail.incomingRelations.slice(0, 12).map((rel) => {
                      const srcId = rel.sourceEntity?.id || rel.sourceEntityId;
                      const srcLabel = rel.sourceEntity?.canonicalName || rel.sourceName || srcId;
                      return (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => setSelectedEntityId(srcId)}
                          style={{
                            textAlign: 'left',
                            padding: '5px 8px',
                            borderRadius: '6px',
                            border: '1px solid var(--border-light)',
                            background: 'var(--bg-page)',
                            color: 'var(--text-main)',
                            fontSize: '0.74rem',
                            cursor: 'pointer',
                          }}
                        >
                          {srcLabel} <span style={{ color: '#0284C7', fontWeight: 700 }}>--{rel.relationType}→</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {entityDetail.linkedChunks.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <strong style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <BookOpen size={13} /> {tr(`Grounded Literature Chunks (${entityDetail.linkedChunks.length})`, `साहित्य संदर्भ (${entityDetail.linkedChunks.length})`, `प्रमाणित संदर्भ (${entityDetail.linkedChunks.length})`)}
                  </strong>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', maxHeight: '140px', overflowY: 'auto' }}>
                    {entityDetail.linkedChunks.slice(0, 5).map((chunk) => (
                      <div key={chunk.id} style={{ padding: '6px 8px', borderRadius: '6px', background: 'var(--bg-page)', border: '1px solid var(--border-light)', fontSize: '0.72rem' }}>
                        <div style={{ fontWeight: 700, color: 'var(--primary)' }}>{chunk.citation}</div>
                        <div style={{ color: 'var(--text-muted)', marginTop: '2px' }}>{chunk.snippet}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {entityDetail.communities.length > 0 && (
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  <strong>{tr('Leiden Communities:', 'कम्युनिटी क्लस्टर:', 'कम्युनिटी गट:')}</strong>{' '}
                  {entityDetail.communities.map((c) => `L${c.level}:${c.communityKey}`).join(' • ')}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
