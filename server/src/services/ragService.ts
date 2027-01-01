import axios from 'axios';
import crypto from 'crypto';
import { prisma } from '../db/prisma.js';
import { SPG_BOTANICAL_FORMULATIONS } from '../data/electropathy/index.js';
import { multilingualNlpService } from './multilingualNlpService.js';
import { DISEASES_CORPUS_CHUNKS, SYMPTOMS_CORPUS_CHUNKS, StructuredClinicalChunkSpec } from '../data/clinical/diseasesSymptomsCorpus.js';
import { DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS, INVESTIGATIONS_CORPUS_CHUNKS } from '../data/clinical/diagnosticsLabsCorpus.js';
import {
  CLINICAL_GUIDELINES_CORPUS_CHUNKS,
  CONTRAINDICATIONS_CORPUS_CHUNKS,
  EMERGENCY_RED_FLAGS_CORPUS_CHUNKS,
} from '../data/clinical/guidelinesSafetyCorpus.js';
import { ELECTROPATHY_LITERATURE_CORPUS_CHUNKS } from '../data/clinical/electropathyCorpus.js';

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
  'clinical', 'condition', 'conditions', 'disease', 'diseases', 'existent', 'medical', 'non',
  'patient', 'patients', 'syndrome',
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
  private queryEmbeddingCache: Map<string, { vector: number[]; embeddingModel: 'gemini-embedding-001' | 'deterministic-fallback' }> = new Map();
  private readonly MAX_EMBED_CACHE = 500;

  invalidateCache(): void {
    this.queryEmbeddingCache.clear();
  }

  /**
   * Generates a 768-dim embedding + model tag via Gemini embedding API with cache, retry, & deterministic fallback.
   */
  async generateEmbeddingWithMeta(
    text: string
  ): Promise<{ vector: number[]; embeddingModel: 'gemini-embedding-001' | 'deterministic-fallback' }> {
    const clean = text.trim().slice(0, 4000);
    if (!clean) return { vector: this.deterministicEmbedding(''), embeddingModel: 'deterministic-fallback' };

    const cacheKey = crypto.createHash('sha1').update(clean).digest('hex');
    const cached = this.queryEmbeddingCache.get(cacheKey);
    if (cached) return cached;

    const apiKey = (process.env.GEMINI_API_KEY || process.env.Gemini_API_KEY || '').trim();

    if (apiKey && process.env.NODE_ENV !== 'test' && Date.now() > this.externalEmbedDisabledUntil) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=${apiKey}`;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await axios.post(
            url,
            {
              model: 'models/gemini-embedding-001',
              content: { parts: [{ text: clean }] },
              outputDimensionality: EMBEDDING_DIM,
            },
            { timeout: 10000 }
          );
          const values = res.data?.embedding?.values;
          if (Array.isArray(values) && values.length === EMBEDDING_DIM) {
            this.consecutiveEmbedFailures = 0;
            const entry = { vector: values, embeddingModel: 'gemini-embedding-001' as const };
            if (this.queryEmbeddingCache.size >= this.MAX_EMBED_CACHE) {
              const firstKey = this.queryEmbeddingCache.keys().next().value;
              if (firstKey) this.queryEmbeddingCache.delete(firstKey);
            }
            this.queryEmbeddingCache.set(cacheKey, entry);
            return entry;
          }
        } catch {
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, attempt === 0 ? 700 : 1800));
            continue;
          }
          this.consecutiveEmbedFailures += 1;
          if (this.consecutiveEmbedFailures >= 6) {
            this.externalEmbedDisabledUntil = Date.now() + 10 * 1000;
          }
        }
      }
    }

    return { vector: this.deterministicEmbedding(clean), embeddingModel: 'deterministic-fallback' };
  }

  /**
   * Batch-embeds multiple texts using Gemini `batchEmbedContents` with retry/backoff to prevent rate-limit fallback.
   */
  async generateEmbeddingsBatch(
    texts: string[]
  ): Promise<Array<{ vector: number[]; embeddingModel: 'gemini-embedding-001' | 'deterministic-fallback' }>> {
    const apiKey = (process.env.GEMINI_API_KEY || process.env.Gemini_API_KEY || '').trim();
    const cleaned = texts.map((t) => t.trim().slice(0, 4000));
    const results: Array<{ vector: number[]; embeddingModel: 'gemini-embedding-001' | 'deterministic-fallback' }> = new Array(
      cleaned.length
    );

    if (!apiKey || process.env.NODE_ENV === 'test') {
      return cleaned.map((t) => ({ vector: this.deterministicEmbedding(t), embeddingModel: 'deterministic-fallback' as const }));
    }

    const BATCH_SIZE = 20;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents?key=${apiKey}`;

    for (let start = 0; start < cleaned.length; start += BATCH_SIZE) {
      const slice = cleaned.slice(start, start + BATCH_SIZE);
      let batchSuccess = false;

      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const res = await axios.post(
            url,
            {
              requests: slice.map((text) => ({
                model: 'models/gemini-embedding-001',
                content: { parts: [{ text: text || 'clinical knowledge' }] },
                outputDimensionality: EMBEDDING_DIM,
              })),
            },
            { timeout: 30000 }
          );
          const embeddings = res.data?.embeddings;
          if (Array.isArray(embeddings) && embeddings.length === slice.length) {
            for (let i = 0; i < slice.length; i++) {
              const vals = embeddings[i]?.values;
              if (Array.isArray(vals) && vals.length === EMBEDDING_DIM) {
                results[start + i] = { vector: vals, embeddingModel: 'gemini-embedding-001' };
              } else {
                results[start + i] = {
                  vector: this.deterministicEmbedding(slice[i]!),
                  embeddingModel: 'deterministic-fallback',
                };
              }
            }
            this.consecutiveEmbedFailures = 0;
            this.externalEmbedDisabledUntil = 0;
            batchSuccess = true;
            break;
          }
        } catch {
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, attempt === 0 ? 1200 : 2800));
          }
        }
      }

      if (!batchSuccess) {
        for (let i = 0; i < slice.length; i++) {
          results[start + i] = {
            vector: this.deterministicEmbedding(slice[i]!),
            embeddingModel: 'deterministic-fallback',
          };
        }
      }

      if (start + BATCH_SIZE < cleaned.length) {
        await new Promise((r) => setTimeout(r, 350));
      }
    }

    return results;
  }

  async indexChunksBatch(items: Array<{ id: string; content: string }>): Promise<void> {
    if (items.length === 0) return;
    const embeddings = await this.generateEmbeddingsBatch(items.map((item) => item.content));
    for (let i = 0; i < items.length; i++) {
      const item = items[i]!;
      const emb = embeddings[i]!;
      const vecLiteral = `[${emb.vector.join(',')}]`;
      await prisma.$executeRawUnsafe(
        `UPDATE knowledge_chunks SET embedding = $1::vector, metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('embeddingModel', $3::text) WHERE id = $2`,
        vecLiteral,
        item.id,
        emb.embeddingModel
      );
    }
  }

  async generateEmbedding(text: string): Promise<number[]> {
    const res = await this.generateEmbeddingWithMeta(text);
    return res.vector;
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
    const { vector, embeddingModel } = await this.generateEmbeddingWithMeta(content);
    const vecLiteral = `[${vector.join(',')}]`;
    await prisma.$executeRawUnsafe(
      `UPDATE knowledge_chunks SET embedding = $1::vector, metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('embeddingModel', $3::text) WHERE id = $2`,
      vecLiteral,
      chunkId,
      embeddingModel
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
      mode?: string;
    }
  ): Promise<{ chunks: HybridChunkResult[]; abstained: boolean; abstentionReason?: string }> {
    const startedAt = Date.now();
    const limit = Math.min(20, options?.limit || 6);
    const nlp = multilingualNlpService.expandQuery(query);
    const expandedQuery = `${query} ${nlp.normalizedEnglishQuery} ${nlp.searchKeywords.join(' ')}`.trim();
    const { vector: queryVec, embeddingModel: queryEmbedModel } = await this.generateEmbeddingWithMeta(expandedQuery);
    const vecLiteral = `[${queryVec.join(',')}]`;

    const allowedStatuses = options?.includeUnvalidatedSpg
      ? ['verified', 'transcribed_unvalidated']
      : ['verified'];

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
          .replace(/[^a-z0-9/\u0900-\u097f\s.-]/g, ' ')
          .split(/[\s/]+/)
          .filter((t) => t.length >= 2 && !STOPWORDS.has(t))
      )
    );
    const englishTsQuery = kwTokens.map((t) => t.replace(/[^a-z0-9]/g, '')).filter((t) => t.length >= 2).join(' | ');
    const simpleTsQuery = Array.from(
      new Set(
        expandedQuery
          .toLowerCase()
          .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 2 && !STOPWORDS.has(t))
      )
    )
      .slice(0, 22)
      .join(' | ');

    // Execute Semantic pgvector & Bilingual PostgreSQL FTS GIN searches in parallel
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
       LIMIT 30`,
      ...(options?.collectionTypes?.length
        ? [vecLiteral, allowedStatuses, options.collectionTypes]
        : [vecLiteral, allowedStatuses])
    );

    const keywordPromise = (() => {
      if (!englishTsQuery && !simpleTsQuery) return Promise.resolve([]);
      const args: any[] = [allowedStatuses, vecLiteral];
      const conds: string[] = [];
      const rankExprs: string[] = [];
      if (englishTsQuery) {
        args.push(englishTsQuery);
        const p = `$${args.length}`;
        conds.push(`to_tsvector('english', kc.content) @@ to_tsquery('english', ${p})`);
        rankExprs.push(`ts_rank_cd(to_tsvector('english', kc.content), to_tsquery('english', ${p}))`);
      }
      if (simpleTsQuery) {
        args.push(simpleTsQuery);
        const p = `$${args.length}`;
        conds.push(`to_tsvector('simple', kc.content) @@ to_tsquery('simple', ${p})`);
        rankExprs.push(`ts_rank_cd(to_tsvector('simple', kc.content), to_tsquery('simple', ${p}))`);
      }
      let colClause = '';
      if (options?.collectionTypes?.length) {
        args.push(options.collectionTypes);
        colClause = `AND kc."collectionType" = ANY($${args.length}::text[])`;
      }
      const rankSql = rankExprs.length > 1 ? `GREATEST(${rankExprs.join(', ')})` : rankExprs[0]!;
      return prisma.$queryRawUnsafe<any[]>(
        `SELECT kc.id, kc."documentId", kc."collectionType", kc."evidenceClass", kc."reviewStatus",
                kc.category, kc.content, kc.metadata,
                ${rankSql} AS kw_rank,
                CASE WHEN kc.embedding IS NOT NULL THEN 1 - (kc.embedding <=> $2::vector) ELSE 0 END AS sim
         FROM knowledge_chunks kc
         WHERE kc."isEnabled" = true
           AND kc."isApproved" = true
           AND kc."reviewStatus" = ANY($1::text[])
           AND (${conds.join(' OR ')})
           ${colClause}
         ORDER BY kw_rank DESC
         LIMIT 30`,
        ...args
      );
    })();

    // Signal 3: Knowledge Graph Synonym -> Entity -> Chunk traversal (graceful fallback if empty/unavailable)
    const graphTerms = Array.from(new Set([...rawUserTokens, ...kwTokens.slice(0, 8)])).slice(0, 16);
    const graphPromise: Promise<any[]> =
      graphTerms.length === 0
        ? Promise.resolve([])
        : prisma
            .$queryRawUnsafe<any[]>(
              `WITH matched_codes AS (
                 SELECT DISTINCT "canonicalCode"
                 FROM medical_term_synonyms
                 WHERE LOWER(term) = ANY($1::text[])
                 LIMIT 20
               )
               SELECT DISTINCT ON (kc.id)
                      kc.id, kc."documentId", kc."collectionType", kc."evidenceClass", kc."reviewStatus",
                      kc.category, kc.content, kc.metadata,
                      CASE WHEN kc.embedding IS NOT NULL THEN 1 - (kc.embedding <=> $3::vector) ELSE 0 END AS sim
               FROM matched_codes mc
               INNER JOIN knowledge_chunk_links kcl ON kcl."entityCode" = mc."canonicalCode"
               INNER JOIN knowledge_chunks kc ON kc.id = kcl."chunkId"
               WHERE kc."isEnabled" = true
                 AND kc."isApproved" = true
                 AND kc."reviewStatus" = ANY($2::text[])
                 ${options?.collectionTypes?.length ? `AND kc."collectionType" = ANY($4::text[])` : ''}
               LIMIT 20`,
              ...(options?.collectionTypes?.length
                ? [graphTerms, allowedStatuses, vecLiteral, options.collectionTypes]
                : [graphTerms, allowedStatuses, vecLiteral])
            )
            .catch(() => []);

    const [semanticRows, keywordRows, graphRows] = await Promise.all([semanticPromise, keywordPromise, graphPromise]);

    // 3. Reciprocal Rank Fusion (3-Signal RRF: pgvector HNSW + Dual-GIN FTS + Knowledge Graph)
    const byId = new Map<string, { row: any; rrf: number; sim: number; kw: number; graphMatch: boolean }>();

    semanticRows.forEach((row, idx) => {
      const sim = Number(row.sim || 0);
      const entry = byId.get(row.id) || { row, rrf: 0, sim: 0, kw: 0, graphMatch: false };
      entry.sim = sim;
      if (sim >= 0.45) {
        entry.rrf += (1 + Math.max(0, sim - 0.5)) / (60 + idx + 1);
      }
      byId.set(row.id, entry);
    });

    keywordRows.forEach((row, idx) => {
      const kw = Number(row.kw_rank || 0);
      const entry = byId.get(row.id) || { row, rrf: 0, sim: Number(row.sim || 0), kw: 0, graphMatch: false };
      entry.kw = kw;
      if (entry.sim === 0 && row.sim !== undefined) entry.sim = Number(row.sim || 0);
      entry.rrf += 1.25 / (60 + idx + 1);
      byId.set(row.id, entry);
    });

    graphRows.forEach((row, idx) => {
      const entry = byId.get(row.id) || { row, rrf: 0, sim: Number(row.sim || 0), kw: 0, graphMatch: false };
      if (entry.sim === 0 && row.sim !== undefined) entry.sim = Number(row.sim || 0);
      entry.graphMatch = true;
      entry.rrf += 0.9 / (60 + idx + 1);
      byId.set(row.id, entry);
    });

    const lowerQuery = query.toLowerCase();
    const isInvestigationIntent = /\b(cbc|esr|crp|ultrasound|usg|x-?ray|mri|ct\s*scan|hba1c|lft|rft|tsh|urinalysis|biopsy|panel|workup|criteria|lab|labs|investigation|investigations|blood\s*test)\b/i.test(lowerQuery);
    const isSafetyIntent = /\b(contraindicat|red\s*flag|emergency|chest\s*pain|spo2|pregnant|pregnancy|bleeding|hemorrhag|allergy|interaction|avoid)\b/i.test(lowerQuery);

    const collectionBoost: Record<string, number> = {
      emergency_red_flags: isSafetyIntent ? 1.14 : 1.06,
      contraindications_interactions: isSafetyIntent ? 1.12 : 1.04,
      clinical_guidelines: 1.02,
      diagnostic_criteria: isInvestigationIntent ? 1.1 : 1.02,
      diseases_conditions: 1.01,
      medical_investigations: isInvestigationIntent ? 1.14 : 1.01,
      symptoms_findings: 1.0,
      electropathy_literature: 1.0,
    };

    const nlpSearchTerms = (nlp.searchKeywords || []).map((t) => t.toLowerCase()).filter((t) => t.length >= 2 && !STOPWORDS.has(t));
    const userAndExpandedTerms = Array.from(new Set([...rawUserTokens, ...nlpSearchTerms]));

    const sortedAll = Array.from(byId.values())
      .map((entry) => {
        const lowerContent = String(entry.row.content || '').toLowerCase();
        const wordSet = new Set(lowerContent.replace(/[^a-z0-9\u0900-\u097f]+/g, ' ').split(/\s+/).filter(Boolean));
        const codeMeta = String(entry.row.metadata?.code || '').toLowerCase();

        // Whole-word match prevents substring false positives like "dom" in "abdominal" or "react" in "reaction"
        const matchedUserWords = rawUserTokens.filter((t) => wordSet.has(t) || (codeMeta && codeMeta === t));
        const matchedExpandedWords = userAndExpandedTerms.filter((t) => wordSet.has(t) || (codeMeta && codeMeta === t));
        const lexicalCoverage = rawUserTokens.length > 0 ? matchedUserWords.length / rawUserTokens.length : 0;
        const exactCodeBonus = codeMeta && rawUserTokens.includes(codeMeta) ? 0.015 : 0;
        const graphBonus = entry.graphMatch ? 0.004 : 0;
        const boost = collectionBoost[entry.row.collectionType] || 1.0;
        const evidenceBoost = entry.row.evidenceClass?.startsWith('Class_I') ? 1.03 : 1.0;
        const finalScore = (entry.rrf * (1 + lexicalCoverage * 0.5) + exactCodeBonus + graphBonus) * boost * evidenceBoost;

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
      .sort((a, b) => b.score - a.score);

    // Soft per-collection diversity balancing (always keeps rank #1 untouched; max 2/collection on pass 1)
    let ranked = sortedAll.slice(0, limit);
    if (!options?.collectionTypes?.length && limit >= 4 && sortedAll.length > limit) {
      const topScore = sortedAll[0]?.score || 0;
      const colCounts = new Map<string, number>();
      const pickedIds = new Set<string>();
      const balanced: typeof sortedAll = [];

      // Pass 1: preserve top-1 strictly, then prefer diversity across collections
      for (let i = 0; i < sortedAll.length && balanced.length < limit; i++) {
        const cand = sortedAll[i]!;
        if (i === 0) {
          balanced.push(cand);
          pickedIds.add(cand.id);
          colCounts.set(cand.collectionType, 1);
          continue;
        }
        const used = colCounts.get(cand.collectionType) || 0;
        if (used < 2 && cand.score >= topScore * 0.55) {
          balanced.push(cand);
          pickedIds.add(cand.id);
          colCounts.set(cand.collectionType, used + 1);
        }
      }
      // Pass 2: fill any remaining slots by raw score descending
      for (const cand of sortedAll) {
        if (balanced.length >= limit) break;
        if (!pickedIds.has(cand.id)) {
          balanced.push(cand);
          pickedIds.add(cand.id);
        }
      }
      ranked = balanced;
    }

    const top = ranked[0];
    // Hybrid abstention gate calibrated for unified Gemini semantic similarity + bilingual FTS precision
    const sameEmbeddingSpace = Boolean(
      top &&
        queryEmbedModel === 'gemini-embedding-001' &&
        (top.metadata?.embeddingModel || 'gemini-embedding-001') === 'gemini-embedding-001'
    );
    const hasExactCodeHit = Boolean(
      top?.metadata?.code && rawUserTokens.includes(String(top.metadata.code).toLowerCase())
    );
    const hasStrongLexicalMatch = Boolean(
      top &&
        (top as any).matchedCount >= 2 &&
        (sameEmbeddingSpace ? top.sim >= 0.42 && (top.kw > 0.01 || top.sim >= 0.48) : top.kw >= 0.015)
    );
    const hasModerateMatchWithSemantic = Boolean(
      top &&
        sameEmbeddingSpace &&
        (top as any).matchedCount >= 1 &&
        top.sim >= 0.56
    );
    const hasHighSemanticMatch = Boolean(top && sameEmbeddingSpace && top.sim >= 0.72);

    const isAbstained =
      !top || (!hasExactCodeHit && !hasStrongLexicalMatch && !hasModerateMatchWithSemantic && !hasHighSemanticMatch);

    // Non-PHI fire-and-forget RAG telemetry (stores SHA-256 hash only — never raw query/PHI)
    const queryHash = crypto.createHash('sha256').update(query.trim().toLowerCase()).digest('hex').slice(0, 32);
    prisma.ragRetrievalLog
      .create({
        data: {
          queryHash,
          language: nlp.detectedLanguage.targetLang || 'en',
          mode: options?.mode || 'hybrid_search',
          detectedEntities: {
            organs: nlp.entities.organs,
            symptoms: nlp.entities.symptoms,
            remedies: nlp.entities.remedies,
          } as any,
          topChunkIds: isAbstained ? [] : ranked.map((r) => r.id),
          topCollections: isAbstained ? [] : ranked.map((r) => r.collectionType),
          topSim: Number(top?.sim || 0),
          topKw: Number(top?.kw || 0),
          graphHits: graphRows.length,
          abstained: isAbstained,
          latencyMs: Date.now() - startedAt,
          embeddingModel: queryEmbedModel,
        },
      })
      .catch(() => {});

    if (isAbstained) {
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
   * Post-Generation Citation Validator: ensures every cited ID/code exists ONLY in retrieved chunks or convergence candidates.
   */
  validateCitations(
    citedReferences: string[],
    retrievedChunks: Array<{ id: string; citation?: string; metadata?: any }>,
    allowedConvergenceCodes: string[] = []
  ): CitationValidationResult {
    const validTokens = new Set<string>();
    for (const c of retrievedChunks) {
      validTokens.add(c.id.toLowerCase());
      if (c.citation) validTokens.add(c.citation.toLowerCase());
      if (c.metadata?.code) validTokens.add(String(c.metadata.code).toLowerCase());
      if (c.metadata?.sourceCode) validTokens.add(String(c.metadata.sourceCode).toLowerCase());
    }
    for (const code of allowedConvergenceCodes) {
      if (code) validTokens.add(String(code).toLowerCase());
    }

    const verifiedCitations: string[] = [];
    const strippedCitations: string[] = [];

    for (const ref of citedReferences) {
      const clean = ref.trim();
      if (!clean) continue;
      const lower = clean.replace(/^cite:\s*/i, '').replace(/^\[|\]$/g, '').trim().toLowerCase();
      if (!lower) continue;
      const isGrounded = Array.from(validTokens).some(
        (token) => lower === token || lower.includes(token) || (lower.length >= 4 && token.includes(lower))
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
   * Seeds & syncs structured verified documents across all 8 collections + pgvector embeddings (hash-idempotent).
   */
  async seedEightCollections(): Promise<{ seededDocuments: number; indexedChunks: number }> {
    const mapSpecChunks = (list: StructuredClinicalChunkSpec[]) =>
      list.map((item) => ({
        category: item.category,
        content: item.content,
        language: item.language || 'en',
        metadata: {
          citation: item.citation,
          ...(item.code ? { code: item.code } : {}),
        },
      }));

    const specs: Array<{
      fileName: string;
      title: string;
      collectionType: KnowledgeCollectionType;
      evidenceClass: string;
      reviewStatus: 'verified' | 'pending_review';
      isApproved: boolean;
      sourceName: string;
      chunks: Array<{ category: string; content: string; language?: string; metadata?: any }>;
    }> = [
      {
        fileName: 'seed-emergency-red-flags.json',
        title: 'Emergency Red Flags & Immediate Referral Criteria',
        collectionType: 'emergency_red_flags',
        evidenceClass: 'Class_I_Mandatory_Safety',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'CDSS Clinical Safety Governance v2',
        chunks: mapSpecChunks(EMERGENCY_RED_FLAGS_CORPUS_CHUNKS),
      },
      {
        fileName: 'seed-contraindications-interactions.json',
        title: 'Clinical & Electropathy Contraindications Matrix',
        collectionType: 'contraindications_interactions',
        evidenceClass: 'Class_II_A_Doctor_Curated',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Primary Care & Dr. Wandhare Safety Matrix v2',
        chunks: mapSpecChunks(CONTRAINDICATIONS_CORPUS_CHUNKS),
      },
      {
        fileName: 'seed-diseases-conditions.json',
        title: 'Primary Care Outpatient Disease Presentations & Differentials',
        collectionType: 'diseases_conditions',
        evidenceClass: 'Class_I_Clinical_Reference',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Primary Care Clinical Reference v2',
        chunks: mapSpecChunks(DISEASES_CORPUS_CHUNKS),
      },
      {
        fileName: 'seed-symptoms-findings.json',
        title: 'Multilingual Symptoms & Semiology Index (EN / HI / MR)',
        collectionType: 'symptoms_findings',
        evidenceClass: 'Class_I_Clinical_Reference',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Multilingual Clinical Semiology v2',
        chunks: mapSpecChunks(SYMPTOMS_CORPUS_CHUNKS),
      },
      {
        fileName: 'seed-diagnostic-criteria.json',
        title: 'Structured Diagnostic Criteria Reference',
        collectionType: 'diagnostic_criteria',
        evidenceClass: 'Class_I_Clinical_Reference',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Clinical Diagnostic Criteria v2',
        chunks: mapSpecChunks(DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS),
      },
      {
        fileName: 'seed-medical-investigations.json',
        title: 'Medical Investigations & Lab Workup Reference',
        collectionType: 'medical_investigations',
        evidenceClass: 'Class_I_Clinical_Reference',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Clinical Pathology Reference v2',
        chunks: mapSpecChunks(INVESTIGATIONS_CORPUS_CHUNKS),
      },
      {
        fileName: 'seed-clinical-guidelines.json',
        title: 'Evidence-Based Clinical Escalation Guidelines',
        collectionType: 'clinical_guidelines',
        evidenceClass: 'Class_I_Evidence_Based',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Clinical Guidelines Reference v2',
        chunks: mapSpecChunks(CLINICAL_GUIDELINES_CORPUS_CHUNKS),
      },
      {
        fileName: 'seed-electropathy-core-and-protocols.json',
        title: 'Dr. Wandhare Curated Electropathy Core, Taxonomies & Protocols',
        collectionType: 'electropathy_literature',
        evidenceClass: 'Class_II_A_Doctor_Curated',
        reviewStatus: 'verified',
        isApproved: true,
        sourceName: 'Dr. Ashish Wandhare Curated Materia Medica v2',
        chunks: mapSpecChunks(ELECTROPATHY_LITERATURE_CORPUS_CHUNKS),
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

    this.externalEmbedDisabledUntil = 0;
    this.consecutiveEmbedFailures = 0;
    let seededDocuments = 0;
    let indexedChunks = 0;
    const geminiAvailable = Boolean((process.env.GEMINI_API_KEY || process.env.Gemini_API_KEY || '').trim()) && process.env.NODE_ENV !== 'test';

    for (const spec of specs) {
      const specHash = crypto.createHash('sha256').update(JSON.stringify(spec.chunks)).digest('hex');
      const existing = await prisma.knowledgeDocument.findFirst({
        where: { fileName: spec.fileName },
      });

      if (existing) {
        if (existing.contentHash !== specHash) {
          // Non-destructively upgrade managed seed document to expanded structured chunks
          await prisma.knowledgeChunk.deleteMany({ where: { documentId: existing.id } });
          await prisma.knowledgeDocument.update({
            where: { id: existing.id },
            data: {
              title: spec.title,
              sourceName: spec.sourceName,
              evidenceClass: spec.evidenceClass,
              contentHash: specHash,
              totalChunks: spec.chunks.length,
              reviewStatus: spec.reviewStatus,
              status: spec.isApproved ? 'approved' : 'parsed',
            },
          });
          const createdChunkIds: Array<{ id: string; content: string }> = [];
          for (let i = 0; i < spec.chunks.length; i++) {
            const c = spec.chunks[i]!;
            const chunk = await prisma.knowledgeChunk.create({
              data: {
                documentId: existing.id,
                content: c.content,
                category: c.category,
                collectionType: spec.collectionType,
                evidenceClass: spec.evidenceClass,
                reviewStatus: spec.reviewStatus,
                language: c.language || 'en',
                chunkIndex: i + 1,
                metadata: c.metadata || {},
                isApproved: spec.isApproved,
                isEnabled: true,
              },
            });
            createdChunkIds.push({ id: chunk.id, content: c.content });
            indexedChunks++;
          }
          await this.indexChunksBatch(createdChunkIds);
          seededDocuments++;
          continue;
        }

        const missingOrStaleEmb: Array<{ id: string; content: string }> = await prisma.$queryRawUnsafe(
          geminiAvailable
            ? `SELECT id, content FROM knowledge_chunks WHERE "documentId" = $1 AND (embedding IS NULL OR metadata->>'embeddingModel' IS DISTINCT FROM 'gemini-embedding-001')`
            : `SELECT id, content FROM knowledge_chunks WHERE "documentId" = $1 AND embedding IS NULL`,
          existing.id
        );
        if (missingOrStaleEmb.length > 0) {
          await this.indexChunksBatch(missingOrStaleEmb);
          indexedChunks += missingOrStaleEmb.length;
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
          contentHash: specHash,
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
            language: c.language || 'en',
            chunkIndex: i + 1,
            metadata: c.metadata || {},
            isApproved: spec.isApproved,
            isEnabled: true,
          },
        });
        createdChunkIds.push({ id: chunk.id, content: c.content });
        indexedChunks++;
      }

      await this.indexChunksBatch(createdChunkIds);
    }

    this.invalidateCache();
    return { seededDocuments, indexedChunks };
  }
}

export const ragService = new RagService();
