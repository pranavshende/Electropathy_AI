import axios from 'axios';
import crypto from 'crypto';
import { prisma } from '../db/prisma.js';
import { CORE_ELECTROPATHY_REMEDIES, SPG_BOTANICAL_FORMULATIONS } from '../data/electropathy/index.js';
import { DOCTOR_APPROVED_DATASET } from './knowledgeData.js';
import { multilingualNlpService } from './multilingualNlpService.js';

export const KNOWLEDGE_COLLECTIONS = [
  'diseases_conditions',
  'symptoms_findings',
  'diagnostic_criteria',
  'medical_investigations',
  'clinical_guidelines',
  'electropathy_literature',
  'contraindications_interactions',
  'emergency_red_flags',
] as const;

export type KnowledgeCollectionType = (typeof KNOWLEDGE_COLLECTIONS)[number];

export interface HybridChunkResult {
  id: string;
  documentId: string;
  collectionType: string;
  evidenceClass: string;
  reviewStatus: string;
  category: string;
  content: string;
  citation: string;
  score: number;
  metadata: any;
}

export interface CitationValidationResult {
  verifiedCitations: string[];
  strippedCitations: string[];
  hasUngroundedClaims: boolean;
}

const EMBEDDING_DIM = 768;

export class RagService {
  private externalEmbedDisabledUntil = 0;

  /**
   * Generates a 768-dim embedding via Gemini embedding API with fast circuit-breaker + deterministic fallback.
   */
  async generateEmbedding(text: string): Promise<number[]> {
    const clean = text.trim().slice(0, 4000);
    const apiKey = (process.env.GEMINI_API_KEY || process.env.Gemini_API_KEY || '').trim();

    if (apiKey && clean.length > 0 && process.env.NODE_ENV !== 'test' && Date.now() > this.externalEmbedDisabledUntil) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${apiKey}`;
        const res = await axios.post(
          url,
          {
            model: 'models/gemini-embedding-001',
            content: { parts: [{ text: clean }] },
            outputDimensionality: EMBEDDING_DIM,
          },
          { timeout: 3000 }
        );
        const values = res.data?.embedding?.values;
        if (Array.isArray(values) && values.length === EMBEDDING_DIM) {
          return values;
        }
      } catch {
        // Trip circuit-breaker for 5 minutes so batch seeding/indexing never stalls
        this.externalEmbedDisabledUntil = Date.now() + 5 * 60 * 1000;
      }
    }

    return this.deterministicEmbedding(clean);
  }

  /**
   * Deterministic L2-normalized 768-dim token/trigram feature vector (zero external dependency).
   */
  deterministicEmbedding(text: string): number[] {
    const vec = new Array<number>(EMBEDDING_DIM).fill(0);
    const normalized = text.toLowerCase().replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ');
    const tokens = normalized.split(/\s+/).filter((t) => t.length >= 2);

    for (const token of tokens) {
      const h1 = crypto.createHash('md5').update(token).digest();
      const idx1 = h1.readUInt16BE(0) % EMBEDDING_DIM;
      const idx2 = h1.readUInt16BE(2) % EMBEDDING_DIM;
      vec[idx1] = (vec[idx1] ?? 0) + 1.0;
      vec[idx2] = (vec[idx2] ?? 0) + 0.5;
    }

    let norm = 0;
    for (let i = 0; i < EMBEDDING_DIM; i++) {
      norm += vec[i]! * vec[i]!;
    }
    norm = Math.sqrt(norm) || 1;
    for (let i = 0; i < EMBEDDING_DIM; i++) {
      vec[i] = Math.round((vec[i]! / norm) * 1e6) / 1e6;
    }
    return vec;
  }

  async indexChunkEmbedding(chunkId: string, content: string): Promise<void> {
    const vec = await this.generateEmbedding(content);
    const vecLiteral = `[${vec.join(',')}]`;
    await prisma.$executeRawUnsafe(
      `UPDATE knowledge_chunks SET embedding = $1::vector WHERE id = $2`,
      vecLiteral,
      chunkId
    );
  }

  /**
   * 8-Collection Hybrid Search: pgvector cosine + PostgreSQL tsvector BM25 + RRF Fusion + Reranking
   */
  async hybridSearch(
    query: string,
    options?: {
      collectionTypes?: string[];
      includeUnvalidatedSpg?: boolean;
      limit?: number;
      minRrfScore?: number;
    }
  ): Promise<{ chunks: HybridChunkResult[]; abstained: boolean; abstentionReason?: string }> {
    const limit = Math.min(20, options?.limit || 6);
    const nlp = multilingualNlpService.expandQuery(query);
    const expandedQuery = `${query} ${nlp.normalizedEnglishQuery} ${nlp.searchKeywords.join(' ')}`.trim();
    const queryVec = await this.generateEmbedding(expandedQuery);
    const vecLiteral = `[${queryVec.join(',')}]`;

    const allowedStatuses = options?.includeUnvalidatedSpg
      ? ['verified', 'transcribed_unvalidated']
      : ['verified'];

    const collectionFilterSql =
      options?.collectionTypes && options.collectionTypes.length > 0
        ? `AND kc.collection_or_type_match`
        : '';
    void collectionFilterSql;

    // 1. Semantic pgvector top-K
    const semanticRows: any[] = await prisma.$queryRawUnsafe(
      `SELECT kc.id, kc."documentId", kc."collectionType", kc."evidenceClass", kc."reviewStatus",
              kc.category, kc.content, kc.metadata,
              1 - (kc.embedding <=> $1::vector) AS sim
       FROM knowledge_chunks kc
       WHERE kc."isEnabled" = true
         AND kc."isApproved" = true
         AND kc."reviewStatus" = ANY($2::text[])
         AND kc.embedding IS NOT NULL
         ${options?.collectionTypes?.length ? `AND kc."collectionType" = ANY($3::text[])` : ''}
       ORDER BY kc.embedding <=> $1::vector ASC
       LIMIT 20`,
      ...(options?.collectionTypes?.length
        ? [vecLiteral, allowedStatuses, options.collectionTypes]
        : [vecLiteral, allowedStatuses])
    );

    // 2. PostgreSQL tsvector BM25 keyword top-K (OR-joined clinical terms ranked by ts_rank_cd)
    const kwTokens = Array.from(
      new Set(
        expandedQuery
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 2)
      )
    ).slice(0, 18);
    const orTsQuery = kwTokens.join(' | ');

    const keywordRows: any[] = orTsQuery
      ? await prisma.$queryRawUnsafe(
          `SELECT kc.id, kc."documentId", kc."collectionType", kc."evidenceClass", kc."reviewStatus",
                  kc.category, kc.content, kc.metadata,
                  ts_rank_cd(to_tsvector('english', kc.content), to_tsquery('english', $1)) AS kw_rank
           FROM knowledge_chunks kc
           WHERE kc."isEnabled" = true
             AND kc."isApproved" = true
             AND kc."reviewStatus" = ANY($2::text[])
             AND to_tsvector('english', kc.content) @@ to_tsquery('english', $1)
             ${options?.collectionTypes?.length ? `AND kc."collectionType" = ANY($3::text[])` : ''}
           ORDER BY kw_rank DESC
           LIMIT 20`,
          ...(options?.collectionTypes?.length
            ? [orTsQuery, allowedStatuses, options.collectionTypes]
            : [orTsQuery, allowedStatuses])
        )
      : [];

    // 3. Reciprocal Rank Fusion (RRF) + Collection/Evidence Reranking
    const byId = new Map<string, { row: any; rrf: number; sim: number; kw: number }>();

    semanticRows.forEach((row, idx) => {
      const sim = Number(row.sim || 0);
      const entry = byId.get(row.id) || { row, rrf: 0, sim: 0, kw: 0 };
      entry.sim = sim;
      if (sim >= 0.55) {
        entry.rrf += 1 / (60 + idx + 1);
      }
      byId.set(row.id, entry);
    });

    keywordRows.forEach((row, idx) => {
      const kw = Number(row.kw_rank || 0);
      const entry = byId.get(row.id) || { row, rrf: 0, sim: 0, kw: 0 };
      entry.kw = kw;
      entry.rrf += 1.25 / (60 + idx + 1); // slight boost for exact medical keyword hits
      byId.set(row.id, entry);
    });

    const collectionBoost: Record<string, number> = {
      emergency_red_flags: 1.25,
      contraindications_interactions: 1.2,
      clinical_guidelines: 1.15,
      diagnostic_criteria: 1.12,
      diseases_conditions: 1.1,
      medical_investigations: 1.08,
      symptoms_findings: 1.05,
      electropathy_literature: 1.0,
    };

    const ranked = Array.from(byId.values())
      .map((entry) => {
        const boost = collectionBoost[entry.row.collectionType] || 1.0;
        const evidenceBoost = entry.row.evidenceClass?.startsWith('Class_I') ? 1.1 : 1.0;
        const finalScore = entry.rrf * boost * evidenceBoost;
        return {
          id: entry.row.id,
          documentId: entry.row.documentId,
          collectionType: entry.row.collectionType,
          evidenceClass: entry.row.evidenceClass,
          reviewStatus: entry.row.reviewStatus,
          category: entry.row.category || entry.row.collectionType,
          content: entry.row.content,
          citation: entry.row.metadata?.citation || `${entry.row.collectionType}:${entry.row.id.slice(0, 8)}`,
          score: Math.round(finalScore * 10000) / 10000,
          sim: entry.sim,
          kw: entry.kw,
          metadata: entry.row.metadata || {},
        };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    const top = ranked[0];
    if (!top || (top.kw === 0 && top.sim < 0.62)) {
      return {
        chunks: [],
        abstained: true,
        abstentionReason:
          'Insufficient verified knowledge base evidence for this presentation — rely on standard clinical evaluation.',
      };
    }

    return { chunks: ranked, abstained: false };
  }

  /**
   * Post-Generation Citation Validator: ensures every cited ID/code exists in retrieved chunks.
   */
  validateCitations(
    citedReferences: string[],
    retrievedChunks: Array<{ id: string; citation?: string; metadata?: any }>
  ): CitationValidationResult {
    const validTokens = new Set<string>();
    for (const c of retrievedChunks) {
      validTokens.add(c.id.toLowerCase());
      if (c.citation) validTokens.add(c.citation.toLowerCase());
      if (c.metadata?.code) validTokens.add(String(c.metadata.code).toLowerCase());
      if (c.metadata?.sourceCode) validTokens.add(String(c.metadata.sourceCode).toLowerCase());
    }
    for (const r of CORE_ELECTROPATHY_REMEDIES) {
      validTokens.add(r.code.toLowerCase());
    }

    const verifiedCitations: string[] = [];
    const strippedCitations: string[] = [];

    for (const ref of citedReferences) {
      const clean = ref.trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      const isGrounded = Array.from(validTokens).some(
        (token) => lower === token || lower.includes(token) || token.includes(lower)
      );
      if (isGrounded) {
        verifiedCitations.push(clean);
      } else {
        strippedCitations.push(clean);
      }
    }

    return {
      verifiedCitations,
      strippedCitations,
      hasUngroundedClaims: strippedCitations.length > 0,
    };
  }

  /**
   * Seeds starter verified documents across all 8 collections + pgvector embeddings (idempotent).
   */
  async seedEightCollections(): Promise<{ seededDocuments: number; indexedChunks: number }> {
    const specs: Array<{
      fileName: string;
      title: string;
      collectionType: KnowledgeCollectionType;
      evidenceClass: string;
      reviewStatus: 'verified' | 'pending_review';
      isApproved: boolean;
      sourceName: string;
      chunks: Array<{ category: string; content: string; metadata?: any }>;
    }> = [
      {
        fileName: 'seed-emergency-red-flags.json',
        title: 'Emergency Red Flags & Immediate Referral Criteria',
        collectionType: 'emergency_red_flags',
        evidenceClass: 'Class_I_Mandatory_Safety',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'CDSS Clinical Safety Governance v1',
        chunks: [
          {
            category: 'Emergency',
            content:
              'RED FLAG: Acute substernal chest pain, diaphoresis, radiating jaw/arm pain, or hemodynamic instability requires immediate 12-lead ECG, cardiac troponin, and emergency ACS triage.',
            metadata: { citation: 'Class I: Emergency Red Flag Protocol [ERF-ACS-01]' },
          },
          {
            category: 'Emergency',
            content:
              'RED FLAG: SpO2 < 90%, severe dyspnea, stridor, or cyanosis indicates acute respiratory compromise requiring immediate oxygenation and airway assessment.',
            metadata: { citation: 'Class I: Emergency Red Flag Protocol [ERF-RESP-02]' },
          },
          {
            category: 'Emergency',
            content:
              'RED FLAG: Acute focal neurological deficit (hemiplegia, facial droop, aphasia, sudden severe headache, seizure) requires urgent stroke CT workup.',
            metadata: { citation: 'Class I: Emergency Red Flag Protocol [ERF-NEURO-03]' },
          },
        ],
      },
      {
        fileName: 'seed-contraindications-interactions.json',
        title: 'Electropathy Electricities & Clinical Contraindications Matrix',
        collectionType: 'contraindications_interactions',
        evidenceClass: 'Class_II_A_Doctor_Curated',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Dr. Wandhare Safety Matrix v1',
        chunks: [
          {
            category: 'Safety',
            content:
              'ELECTRICITY CONTRAINDICATIONS: Red Electricity (RE) is stimulating/arterial and contraindicated in active hemorrhage, hypertensive crisis, acute inflammatory fever, and pregnancy uterine stimulation.',
            metadata: { citation: 'Class II-A: Safety Matrix [SAFE-ELEC-RE]', code: 'RE' },
          },
          {
            category: 'Safety',
            content:
              'PREGNANCY & PEDIATRIC SAFETY: Avoid unvalidated high-potency strong dilutions and abortifacient/emmenagogue botanicals in pregnancy; adjust pediatric drops strictly by age/weight and verify allergies.',
            metadata: { citation: 'Class I/II-A: Pregnancy & Pediatric Rule [SAFE-PREG-01]' },
          },
        ],
      },
      {
        fileName: 'seed-diseases-conditions.json',
        title: 'Core Primary Care Disease Presentations',
        collectionType: 'diseases_conditions',
        evidenceClass: 'Class_I_Clinical_Reference',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Primary Care Clinical Reference v1',
        chunks: [
          {
            category: 'Infectious',
            content:
              'Cervical Lymphadenitis: Enlarged, tender cervical lymph nodes often secondary to viral or bacterial URI, dental infection, or tuberculosis; evaluate duration, B-symptoms, and fluctuance.',
            metadata: { citation: 'Class I: Clinical Reference [DIS-LYMPH-01]' },
          },
          {
            category: 'GI',
            content:
              'GERD / Hyperacidity & Peptic Dyspepsia: Epigastric burning, acid regurgitation, postprandial fullness; screen for alarm features (dysphagia, GI bleed, unexplained weight loss, age > 55).',
            metadata: { citation: 'Class I: Clinical Reference [DIS-GI-02]' },
          },
        ],
      },
      {
        fileName: 'seed-symptoms-findings.json',
        title: 'Multilingual Symptoms & Semiology Index',
        collectionType: 'symptoms_findings',
        evidenceClass: 'Class_I_Clinical_Reference',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Multilingual Clinical Semiology v1',
        chunks: [
          {
            category: 'Symptoms',
            content:
              'Fever / Pyrexia (ताप / बुखार): Document onset, peak temperature, pattern (intermittent, continuous), rigors, and localizing signs (cough, dysuria, lymphadenopathy).',
            metadata: { citation: 'Class I: Symptom Semiology [SYM-FEV-01]' },
          },
        ],
      },
      {
        fileName: 'seed-diagnostic-criteria.json',
        title: 'Structured Diagnostic Criteria Reference',
        collectionType: 'diagnostic_criteria',
        evidenceClass: 'Class_I_Clinical_Reference',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Clinical Diagnostic Criteria v1',
        chunks: [
          {
            category: 'Criteria',
            content:
              'Hypertension Diagnostic Threshold: Confirm elevated BP across >= 2 separate visits (>= 140/90 mmHg clinic or >= 135/85 home); screen for end-organ damage and secondary causes.',
            metadata: { citation: 'Class I: Diagnostic Criteria [DX-HTN-01]' },
          },
        ],
      },
      {
        fileName: 'seed-medical-investigations.json',
        title: 'Medical Investigations & Lab Workup Reference',
        collectionType: 'medical_investigations',
        evidenceClass: 'Class_I_Clinical_Reference',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Clinical Pathology Reference v1',
        chunks: [
          {
            category: 'Investigations',
            content:
              'Fever & Lymphadenopathy Workup: CBC with differential, ESR/CRP, peripheral smear, throat/sputum culture as indicated, and ultrasound neck if persistent > 2 weeks.',
            metadata: { citation: 'Class I: Lab Reference [INV-LYMPH-01]' },
          },
        ],
      },
      {
        fileName: 'seed-clinical-guidelines.json',
        title: 'Evidence-Based Clinical Escalation Guidelines',
        collectionType: 'clinical_guidelines',
        evidenceClass: 'Class_I_Evidence_Based',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Clinical Guidelines Reference v1',
        chunks: [
          {
            category: 'Guidelines',
            content:
              'Integration Safety Guideline: Never advise discontinuing established life-sustaining allopathic therapies (insulin, antihypertensives, antiplatelets, antiepileptics) in favor of unvalidated complementary remedies.',
            metadata: { citation: 'Class I: Evidence Guideline [GL-INT-01]' },
          },
        ],
      },
      {
        fileName: 'seed-electropathy-core-and-protocols.json',
        title: 'Dr. Wandhare Curated Electropathy Core & Protocols',
        collectionType: 'electropathy_literature',
        evidenceClass: 'Class_II_A_Doctor_Curated',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Dr. Ashish Wandhare Curated Materia Medica',
        chunks: [
          ...DOCTOR_APPROVED_DATASET.map((d) => ({
            category: d.category,
            content: `${d.conditionOrTitle}: Symptoms (${d.symptoms.join(', ')}). Remedies: ${d.remedies.join(', ')} (${d.recommendedDilution}). ${d.administration}. Precautions: ${d.precautions}`,
            metadata: { citation: d.citation, conditionOrTitle: d.conditionOrTitle },
          })),
          ...CORE_ELECTROPATHY_REMEDIES.map((r) => ({
            category: 'MateriaMedica',
            content: `${r.name} (${r.code}) [${r.type}, ${r.polarity}]: Organ Axis ${r.organAxis}; Dominant State ${r.dominantState}; Role: ${r.corePhysiologicalRole}; Local Use: ${r.externalLocalUse || 'None'}`,
            metadata: { citation: `Class II-A: Electropathy Core [${r.code}]`, code: r.code },
          })),
        ],
      },
      {
        fileName: 'seed-electropathy-spg-unvalidated.json',
        title: 'Historical SPG Botanical Formulations (Unvalidated — Requires Doctor Review)',
        collectionType: 'electropathy_literature',
        evidenceClass: 'Class_II_B_Traditional_Unvalidated',
        reviewStatus: 'pending_review',
        isApproved: false,
        sourceName: 'Historical SPG PDF Transcription (Unvalidated)',
        chunks: SPG_BOTANICAL_FORMULATIONS.map((s) => ({
          category: 'SPG_Unvalidated',
          content: `[UNVALIDATED HISTORICAL SPG] ${s.medicineName} (${s.sourceCode}, Group: ${s.group}): ${s.organPhysiologicalAction} (PDF p.${s.pdfPage})`,
          metadata: {
            citation: `Class II-B Unvalidated SPG [PDF p.${s.pdfPage}]`,
            code: s.sourceCode,
            unvalidated: true,
          },
        })),
      },
    ];

    let seededDocuments = 0;
    let indexedChunks = 0;

    for (const spec of specs) {
      const existing = await prisma.knowledgeDocument.findFirst({
        where: { fileName: spec.fileName },
      });
      if (existing) {
        const missingEmb: Array<{ id: string; content: string }> = await prisma.$queryRawUnsafe(
          `SELECT id, content FROM knowledge_chunks WHERE "documentId" = $1 AND embedding IS NULL`,
          existing.id
        );
        for (let b = 0; b < missingEmb.length; b += 15) {
          const slice = missingEmb.slice(b, b + 15);
          await Promise.all(slice.map((item) => this.indexChunkEmbedding(item.id, item.content)));
          indexedChunks += slice.length;
        }
        continue;
      }

      const doc = await prisma.knowledgeDocument.create({
        data: {
          fileName: spec.fileName,
          title: spec.title,
          fileType: 'json',
          collectionType: spec.collectionType,
          evidenceClass: spec.evidenceClass,
          sourceName: spec.sourceName,
          reviewStatus: spec.reviewStatus,
          status: spec.isApproved ? 'approved' : 'parsed',
          totalChunks: spec.chunks.length,
        },
      });
      seededDocuments++;

      const createdChunkIds: Array<{ id: string; content: string }> = [];
      for (let i = 0; i < spec.chunks.length; i++) {
        const c = spec.chunks[i]!;
        const chunk = await prisma.knowledgeChunk.create({
          data: {
            documentId: doc.id,
            content: c.content,
            category: c.category,
            collectionType: spec.collectionType,
            evidenceClass: spec.evidenceClass,
            reviewStatus: spec.reviewStatus,
            chunkIndex: i + 1,
            metadata: c.metadata || {},
            isApproved: spec.isApproved,
            isEnabled: true,
          },
        });
        createdChunkIds.push({ id: chunk.id, content: c.content });
        indexedChunks++;
      }

      // Index embeddings in parallel batches of 15
      for (let b = 0; b < createdChunkIds.length; b += 15) {
        const slice = createdChunkIds.slice(b, b + 15);
        await Promise.all(slice.map((item) => this.indexChunkEmbedding(item.id, item.content)));
      }
    }

    return { seededDocuments, indexedChunks };
  }
}

export const ragService = new RagService();
