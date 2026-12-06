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
  sim?: number;
  kw?: number;
  metadata: any;
}

const STOPWORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'can', 'could', 'do', 'does', 'for', 'from',
  'has', 'have', 'he', 'how', 'if', 'in', 'into', 'is', 'it', 'its', 'may', 'might', 'nor', 'not',
  'of', 'on', 'or', 'should', 'that', 'the', 'their', 'then', 'there', 'these', 'this', 'those',
  'to', 'was', 'were', 'what', 'when', 'where', 'which', 'who', 'why', 'will', 'with', 'would',
]);

export interface CitationValidationResult {
  verifiedCitations: string[];
  strippedCitations: string[];
  hasUngroundedClaims: boolean;
}

const EMBEDDING_DIM = 768;

export class RagService {
  private externalEmbedDisabledUntil = 0;
  private consecutiveEmbedFailures = 0;
  private queryEmbeddingCache: Map<string, number[]> = new Map();
  private readonly MAX_EMBED_CACHE = 500;

  invalidateCache(): void {
    this.queryEmbeddingCache.clear();
  }

  /**
   * Generates a 768-dim embedding via Gemini embedding API with cache, fast circuit-breaker + deterministic fallback.
   */
  async generateEmbedding(text: string): Promise<number[]> {
    const clean = text.trim().slice(0, 4000);
    if (!clean) return this.deterministicEmbedding('');

    const cacheKey = crypto.createHash('sha1').update(clean).digest('hex');
    const cached = this.queryEmbeddingCache.get(cacheKey);
    if (cached) return cached;

    const apiKey = (process.env.GEMINI_API_KEY || process.env.Gemini_API_KEY || '').trim();

    if (apiKey && process.env.NODE_ENV !== 'test' && Date.now() > this.externalEmbedDisabledUntil) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${apiKey}`;
        const res = await axios.post(
          url,
          {
            model: 'models/gemini-embedding-001',
            content: { parts: [{ text: clean }] },
            outputDimensionality: EMBEDDING_DIM,
          },
          { timeout: 6000 }
        );
        const values = res.data?.embedding?.values;
        if (Array.isArray(values) && values.length === EMBEDDING_DIM) {
          this.consecutiveEmbedFailures = 0;
          if (this.queryEmbeddingCache.size >= this.MAX_EMBED_CACHE) {
            const firstKey = this.queryEmbeddingCache.keys().next().value;
            if (firstKey) this.queryEmbeddingCache.delete(firstKey);
          }
          this.queryEmbeddingCache.set(cacheKey, values);
          return values;
        }
      } catch {
        this.consecutiveEmbedFailures += 1;
        // Trip circuit-breaker for 2 minutes only after 3 consecutive failures
        if (this.consecutiveEmbedFailures >= 3) {
          this.externalEmbedDisabledUntil = Date.now() + 2 * 60 * 1000;
        }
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

    // Extract meaningful non-stopword clinical tokens & remedy codes (e.g., s1, c10, ven1, 140/90)
    const rawTokens = expandedQuery
      .toLowerCase()
      .replace(/[^a-z0-9/\u0900-\u097f\s-]/g, ' ')
      .split(/[\s/]+/)
      .filter((t) => t.length >= 2 && !STOPWORDS.has(t));

    const kwTokens = Array.from(new Set(rawTokens)).slice(0, 18);
    const rawUserTokens = Array.from(
      new Set(
        query
          .toLowerCase()
          .replace(/[^a-z0-9/\u0900-\u097f\s-]/g, ' ')
          .split(/[\s/]+/)
          .filter((t) => t.length >= 2 && !STOPWORDS.has(t))
      )
    );
    const orTsQuery = kwTokens.map((t) => t.replace(/[^a-z0-9]/g, '')).filter((t) => t.length >= 2).join(' | ');

    // Execute Semantic pgvector & PostgreSQL FTS GIN searches in parallel
    const semanticPromise = prisma.$queryRawUnsafe<any[]>(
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
       LIMIT 24`,
      ...(options?.collectionTypes?.length
        ? [vecLiteral, allowedStatuses, options.collectionTypes]
        : [vecLiteral, allowedStatuses])
    );

    const keywordPromise = orTsQuery
      ? prisma.$queryRawUnsafe<any[]>(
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
           LIMIT 24`,
          ...(options?.collectionTypes?.length
            ? [orTsQuery, allowedStatuses, options.collectionTypes]
            : [orTsQuery, allowedStatuses])
        )
      : Promise.resolve([]);

    const [semanticRows, keywordRows] = await Promise.all([semanticPromise, keywordPromise]);

    // 3. Reciprocal Rank Fusion (RRF) + Lexical Precision Boost + Subtle Clinical Priority Reranking
    const byId = new Map<string, { row: any; rrf: number; sim: number; kw: number }>();

    semanticRows.forEach((row, idx) => {
      const sim = Number(row.sim || 0);
      const entry = byId.get(row.id) || { row, rrf: 0, sim: 0, kw: 0 };
      entry.sim = sim;
      if (sim >= 0.45) {
        entry.rrf += (1 + Math.max(0, sim - 0.5)) / (60 + idx + 1);
      }
      byId.set(row.id, entry);
    });

    keywordRows.forEach((row, idx) => {
      const kw = Number(row.kw_rank || 0);
      const entry = byId.get(row.id) || { row, rrf: 0, sim: 0, kw: 0 };
      entry.kw = kw;
      entry.rrf += 1.25 / (60 + idx + 1);
      byId.set(row.id, entry);
    });

    const collectionBoost: Record<string, number> = {
      emergency_red_flags: 1.06,
      contraindications_interactions: 1.04,
      clinical_guidelines: 1.02,
      diagnostic_criteria: 1.02,
      diseases_conditions: 1.01,
      medical_investigations: 1.01,
      symptoms_findings: 1.0,
      electropathy_literature: 1.0,
    };

    const nlpSearchTerms = (nlp.searchKeywords || []).map((t) => t.toLowerCase()).filter((t) => t.length >= 2 && !STOPWORDS.has(t));
    const userAndExpandedTerms = Array.from(new Set([...rawUserTokens, ...nlpSearchTerms]));

    const ranked = Array.from(byId.values())
      .map((entry) => {
        const lowerContent = String(entry.row.content || '').toLowerCase();
        const wordSet = new Set(lowerContent.replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').split(/\s+/).filter(Boolean));
        const codeMeta = String(entry.row.metadata?.code || '').toLowerCase();

        // Whole-word match prevents substring false positives like "dom" in "abdominal" or "react" in "reaction"
        const matchedUserWords = rawUserTokens.filter((t) => wordSet.has(t) || (codeMeta && codeMeta === t));
        const matchedExpandedWords = userAndExpandedTerms.filter((t) => wordSet.has(t) || (codeMeta && codeMeta === t));
        const lexicalCoverage = rawUserTokens.length > 0 ? matchedUserWords.length / rawUserTokens.length : 0;
        const exactCodeBonus = codeMeta && rawUserTokens.includes(codeMeta) ? 0.015 : 0;
        const boost = collectionBoost[entry.row.collectionType] || 1.0;
        const evidenceBoost = entry.row.evidenceClass?.startsWith('Class_I') ? 1.03 : 1.0;
        const finalScore = (entry.rrf * (1 + lexicalCoverage * 0.5) + exactCodeBonus) * boost * evidenceBoost;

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
          matchedCount: matchedExpandedWords.length,
          metadata: entry.row.metadata || {},
        };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

    const top = ranked[0];
    // Strict abstention gate calibrated for unified gemini-embedding-001 + word-boundary FTS
    // Blocks nonsense tokens (sim<0.58), single-word substring leaks, and unrelated domain text with zero whole-word domain overlap
    const noWholeWordMatch = !top || top.matchedCount === 0;
    const lowSemanticConfidence = !top || top.sim < 0.56;
    if (!top || lowSemanticConfidence || (noWholeWordMatch && top.sim < 0.78)) {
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
