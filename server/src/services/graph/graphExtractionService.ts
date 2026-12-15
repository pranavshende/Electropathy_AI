import crypto from 'crypto';
import { prisma } from '../../db/prisma.js';
import { dbCircuitBreaker } from '../../db/circuitBreaker.js';
import { geminiService } from '../geminiService.js';
import { ragService } from '../ragService.js';
import { multilingualNlpService } from '../multilingualNlpService.js';
import {
  ExtractedClaimInput,
  ExtractedEntityInput,
  ExtractedGraphPayload,
  ExtractedRelationInput,
  graphBuilderService,
  InMemoryGraphWorkspace,
} from './graphBuilderService.js';
import { GraphEntityType, GraphRelationType, GraphReviewStatus } from './types.js';

export const EXTRACTION_PROMPT_VERSION = 'graph-extract-v1';
export const DEFAULT_EXTRACTION_MODEL = 'gemini-3.5-flash-lite';

const VALID_ENTITY_TYPES = new Set<GraphEntityType>([
  'ORGAN_SYSTEM',
  'SYMPTOM',
  'PHYSIOLOGICAL_STATE',
  'PHYSIOLOGICAL_REQ',
  'REMEDY',
  'ELECTRICITY',
  'BOTANICAL_SPG',
  'DISEASE',
  'INVESTIGATION',
  'GUIDELINE',
  'CONTRAINDICATION',
  'RED_FLAG',
  'MEDICATION_CLASS',
]);

const VALID_RELATION_TYPES = new Set<GraphRelationType>([
  'PART_OF',
  'PRESENTS_WITH',
  'AFFECTS_ORGAN',
  'INVOLVES_STATE',
  'REQUIRES_ACTION',
  'TREATED_BY',
  'CONTAINS_SPG',
  'WORKUP_WITH',
  'CONTRAINDICATED_IN',
  'INTERACTS_WITH',
  'ESCALATE_ON',
  'GOVERNED_BY',
]);

const HIGH_DENSITY_COLLECTIONS = new Set([
  'emergency_red_flags',
  'contraindications_interactions',
  'clinical_guidelines',
  'diagnostic_criteria',
]);

export interface ChunkExtractionInput {
  id: string;
  documentId: string;
  collectionType: string;
  evidenceClass: string;
  reviewStatus: GraphReviewStatus;
  content: string;
  metadata?: Record<string, any> | null;
}

export interface DocumentGraphIndexResult {
  documentId: string;
  chunksProcessed: number;
  cacheHits: number;
  llmCalls: number;
  gleaningPasses: number;
  entitiesCreated: number;
  entitiesMerged: number;
  relationsUpserted: number;
  claimsCreated: number;
  embeddedEntities: number;
  tokensUsed: number;
  skippedUnverified: boolean;
}

/**
 * Validates and normalizes raw LLM or deterministic extraction output against our closed schema.
 */
export function validateExtractedPayload(raw: any): ExtractedGraphPayload {
  const entities: ExtractedEntityInput[] = [];
  const relations: ExtractedRelationInput[] = [];
  const claims: ExtractedClaimInput[] = [];

  if (Array.isArray(raw?.entities)) {
    for (const e of raw.entities) {
      const name = String(e?.name || '').trim();
      const type = String(e?.type || '').trim().toUpperCase() as GraphEntityType;
      const description = String(e?.description || name).trim();
      if (!name || name.length < 2 || !VALID_ENTITY_TYPES.has(type)) continue;
      entities.push({
        name: name.slice(0, 140),
        type,
        description: description.slice(0, 600),
        aliases: Array.isArray(e?.aliases)
          ? e.aliases.map((a: any) => String(a || '').trim()).filter(Boolean).slice(0, 12)
          : undefined,
        code: typeof e?.code === 'string' && e.code.trim() ? e.code.trim() : undefined,
      });
    }
  }

  if (Array.isArray(raw?.relations)) {
    for (const r of raw.relations) {
      const source = String(r?.source || '').trim();
      const target = String(r?.target || '').trim();
      const type = String(r?.type || '').trim().toUpperCase() as GraphRelationType;
      const description = String(r?.description || `${source} ${type} ${target}`).trim();
      if (!source || !target || source.toLowerCase() === target.toLowerCase()) continue;
      if (!VALID_RELATION_TYPES.has(type)) continue;
      const rawStrength = Number(r?.strength ?? 7);
      const strength = Number.isFinite(rawStrength) ? Math.min(10, Math.max(1, rawStrength)) : 7;
      relations.push({
        source: source.slice(0, 140),
        target: target.slice(0, 140),
        type,
        description: description.slice(0, 500),
        strength,
      });
    }
  }

  if (Array.isArray(raw?.claims)) {
    for (const c of raw.claims) {
      const subject = String(c?.subject || '').trim();
      const statement = String(c?.statement || '').trim();
      if (!subject || !statement || statement.length < 8) continue;
      claims.push({
        subject: subject.slice(0, 140),
        statement: statement.slice(0, 500),
        date: typeof c?.date === 'string' && c.date.trim() ? c.date.trim().slice(0, 32) : undefined,
      });
    }
  }

  return { entities, relations, claims };
}

function mergePayloads(a: ExtractedGraphPayload, b: ExtractedGraphPayload): ExtractedGraphPayload {
  const entMap = new Map<string, ExtractedEntityInput>();
  for (const e of [...a.entities, ...b.entities]) {
    const key = `${e.type}::${e.name.toLowerCase()}`;
    if (!entMap.has(key)) entMap.set(key, e);
  }

  const relMap = new Map<string, ExtractedRelationInput>();
  for (const r of [...a.relations, ...b.relations]) {
    const key = `${r.source.toLowerCase()}::${r.type}::${r.target.toLowerCase()}`;
    if (!relMap.has(key)) relMap.set(key, r);
  }

  const claimMap = new Map<string, ExtractedClaimInput>();
  for (const c of [...a.claims, ...b.claims]) {
    const key = `${c.subject.toLowerCase()}::${c.statement.toLowerCase()}`;
    if (!claimMap.has(key)) claimMap.set(key, c);
  }

  return {
    entities: Array.from(entMap.values()),
    relations: Array.from(relMap.values()),
    claims: Array.from(claimMap.values()),
  };
}

export class GraphExtractionService {
  private extractionCache = new Map<string, ExtractedGraphPayload>();

  computeCacheKey(content: string, model = DEFAULT_EXTRACTION_MODEL): string {
    return crypto
      .createHash('sha256')
      .update(`${content.trim()}|${EXTRACTION_PROMPT_VERSION}|${model}`)
      .digest('hex');
  }

  clearMemoryCache(): void {
    this.extractionCache.clear();
  }

  /**
   * Deterministic structured extractor used when LLM extraction is disabled, offline, or in test mode.
   * Extracts clinical entities, Electropathy remedies, lab thresholds, contraindications, and claims.
   */
  extractDeterministicFromChunk(chunk: ChunkExtractionInput): ExtractedGraphPayload {
    const content = chunk.content.trim();
    const code = typeof chunk.metadata?.code === 'string' ? chunk.metadata.code.trim() : undefined;
    const entities: ExtractedEntityInput[] = [];
    const relations: ExtractedRelationInput[] = [];
    const claims: ExtractedClaimInput[] = [];

    // Identify primary concept title from structured prefixes in the ElectropathyAI corpora
    const colonIdx = content.indexOf(':');
    const primaryTitle =
      colonIdx > 3 && colonIdx < 95
        ? content.slice(0, colonIdx).replace(/^RED FLAG\s*[—-]\s*/i, '').trim()
        : content.split(/[.|\n]/)[0]!.slice(0, 80).trim();

    let primaryType: GraphEntityType = 'DISEASE';
    if (chunk.collectionType === 'emergency_red_flags') primaryType = 'RED_FLAG';
    else if (chunk.collectionType === 'contraindications_interactions') primaryType = 'CONTRAINDICATION';
    else if (chunk.collectionType === 'clinical_guidelines') primaryType = 'GUIDELINE';
    else if (chunk.collectionType === 'medical_investigations' || chunk.collectionType === 'diagnostic_criteria') {
      primaryType = 'INVESTIGATION';
    } else if (chunk.collectionType === 'symptoms_findings') primaryType = 'SYMPTOM';
    else if (chunk.collectionType === 'electropathy_literature') primaryType = 'REMEDY';

    if (primaryTitle.length >= 3) {
      entities.push({
        name: primaryTitle,
        type: primaryType,
        description: content.slice(0, 450),
        code,
        aliases: code ? [code, primaryTitle] : [primaryTitle],
      });
    }

    // Extract referenced Electropathy remedies & electricities via multilingual NLP + code scan
    const nlp = multilingualNlpService.expandQuery(content);
    for (const remCode of nlp.entities.remedies) {
      const isElec = ['R.E.', 'B.E.', 'G.E.', 'W.E.', 'Y.E.', 'RE', 'BE', 'GE', 'WE', 'YE'].includes(
        remCode.toUpperCase()
      );
      entities.push({
        name: remCode,
        type: isElec ? 'ELECTRICITY' : 'REMEDY',
        description: `Electropathy ${isElec ? 'Electricity' : 'Remedy'} referenced in ${primaryTitle}`,
        code: remCode,
      });
      if (primaryTitle.length >= 3 && primaryTitle !== remCode) {
        relations.push({
          source: primaryType === 'CONTRAINDICATION' ? remCode : primaryTitle,
          target: primaryType === 'CONTRAINDICATION' ? primaryTitle : remCode,
          type: primaryType === 'CONTRAINDICATION' ? 'CONTRAINDICATED_IN' : 'TREATED_BY',
          description: `${primaryTitle} links to ${remCode}`,
          strength: 7,
        });
      }
    }

    // Extract key medication classes & lab markers when mentioned
    const medKeywords: Array<{ re: RegExp; name: string }> = [
      { re: /\bNSAIDs?\b|\bibuprofen\b|\bdiclofenac\b/i, name: 'NSAIDs' },
      { re: /\bMetformin\b/i, name: 'Metformin' },
      { re: /\bACE[- ]?inhibitor|\blisinopril\b|\bramipril\b/i, name: 'ACE Inhibitors' },
      { re: /\bBeta[- ]?Blocker|\bpropranolol\b|\bcarvedilol\b/i, name: 'Beta-Blockers' },
      { re: /\bwarfarin\b|\bDOACs?\b|\banticoagulant/i, name: 'Anticoagulants' },
      { re: /\bcorticosteroid/i, name: 'Systemic Corticosteroids' },
    ];
    for (const mk of medKeywords) {
      if (mk.re.test(content)) {
        entities.push({
          name: mk.name,
          type: 'MEDICATION_CLASS',
          description: `Medication class referenced in ${primaryTitle}`,
        });
        if (primaryTitle.length >= 3) {
          relations.push({
            source: mk.name,
            target: primaryTitle,
            type: primaryType === 'CONTRAINDICATION' ? 'CONTRAINDICATED_IN' : 'GOVERNED_BY',
            description: `${mk.name} is referenced under ${primaryTitle}`,
            strength: 8,
          });
        }
      }
    }

    // Extract structured lab/clinical claims (sentences with numeric thresholds or MUST/NEVER rules)
    const sentences = content
      .split(/(?<=[.;])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 16);
    for (const s of sentences.slice(0, 3)) {
      if (/(\d|>=|<=|<|>|never|contraindicated|requires|avoid)/i.test(s) && primaryTitle.length >= 3) {
        claims.push({
          subject: primaryTitle,
          statement: s,
        });
      }
    }

    return validateExtractedPayload({ entities, relations, claims });
  }

  /**
   * Extracts entities, relations, and claims from a single chunk with content-hash caching,
   * schema validation, 1-pass gleaning (for high-density chunks), and deterministic fallback.
   */
  async extractFromChunk(
    chunk: ChunkExtractionInput,
    options?: {
      useLlm?: boolean;
      enableGleaning?: boolean;
      model?: string;
    }
  ): Promise<{
    payload: ExtractedGraphPayload;
    cacheHit: boolean;
    llmCalls: number;
    gleaningPasses: number;
    tokensUsed: number;
  }> {
    const model = options?.model || DEFAULT_EXTRACTION_MODEL;
    const cacheKey = this.computeCacheKey(chunk.content, model);

    // 1. Check in-memory cache and persisted chunk metadata cache
    const memCached = this.extractionCache.get(cacheKey);
    if (memCached) {
      return { payload: memCached, cacheHit: true, llmCalls: 0, gleaningPasses: 0, tokensUsed: 0 };
    }

    const metaCache = chunk.metadata?.graphExtractionCache;
    if (metaCache?.cacheKey === cacheKey && metaCache?.payload) {
      const validated = validateExtractedPayload(metaCache.payload);
      this.extractionCache.set(cacheKey, validated);
      return { payload: validated, cacheHit: true, llmCalls: 0, gleaningPasses: 0, tokensUsed: 0 };
    }

    const shouldCallLlm =
      options?.useLlm !== false && geminiService.isConfigured() && process.env.NODE_ENV !== 'test';

    if (!shouldCallLlm) {
      const det = this.extractDeterministicFromChunk(chunk);
      this.extractionCache.set(cacheKey, det);
      return { payload: det, cacheHit: false, llmCalls: 0, gleaningPasses: 0, tokensUsed: 0 };
    }

    const systemInstruction = `You are a biomedical & Electropathy Knowledge Graph extractor.
Extract ONLY facts explicitly present in the input text.
Allowed entity types: ${Array.from(VALID_ENTITY_TYPES).join(', ')}.
Allowed relation types: ${Array.from(VALID_RELATION_TYPES).join(', ')}.
Return strict JSON: {"entities":[{"name":str,"type":str,"description":str,"aliases":[str],"code":str}],"relations":[{"source":str,"target":str,"type":str,"description":str,"strength":number}],"claims":[{"subject":str,"statement":str,"date":str}]}`;

    let llmCalls = 0;
    let gleaningPasses = 0;
    let tokensUsed = 0;
    let payload: ExtractedGraphPayload | null = null;

    // Primary extraction with 1 retry on parse/schema failure
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        llmCalls++;
        const res = await geminiService.generateStructuredJson<any>(
          `COLLECTION: ${chunk.collectionType} | EVIDENCE: ${chunk.evidenceClass}\nTEXT:\n${chunk.content}`,
          systemInstruction,
          undefined,
          { model, maxOutputTokens: 1600 }
        );
        tokensUsed += res.usage?.totalTokens || 0;
        payload = validateExtractedPayload(res.data);
        break;
      } catch (err) {
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 400));
        }
      }
    }

    if (!payload) {
      const det = this.extractDeterministicFromChunk(chunk);
      this.extractionCache.set(cacheKey, det);
      return { payload: det, cacheHit: false, llmCalls, gleaningPasses: 0, tokensUsed };
    }

    // Optional 1-pass gleaning on high-density safety/guideline/diagnostic chunks
    const doGlean =
      options?.enableGleaning !== false && HIGH_DENSITY_COLLECTIONS.has(chunk.collectionType);
    if (doGlean) {
      try {
        llmCalls++;
        gleaningPasses = 1;
        const gleanRes = await geminiService.generateStructuredJson<any>(
          `Previously extracted entities: ${payload.entities.map((e) => `${e.name}(${e.type})`).join(', ') || 'None'}.
Did you miss any clinical entities, contraindications, red flags, remedies, or numeric thresholds in this text? Return ONLY newly discovered entities, relations, and claims in the same JSON format (empty arrays if complete).\nTEXT:\n${chunk.content}`,
          systemInstruction,
          undefined,
          { model, maxOutputTokens: 1000 }
        );
        tokensUsed += gleanRes.usage?.totalTokens || 0;
        const extra = validateExtractedPayload(gleanRes.data);
        payload = mergePayloads(payload, extra);
      } catch {
        // Keep primary extraction cleanly
      }
    }

    this.extractionCache.set(cacheKey, payload);

    // Persist extraction cache on KnowledgeChunk.metadata when DB is reachable
    if (dbCircuitBreaker.isDbAvailable()) {
      prisma.$executeRawUnsafe(
        `UPDATE knowledge_chunks SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('graphExtractionCache', $2::jsonb) WHERE id = $1`,
        chunk.id,
        JSON.stringify({ cacheKey, promptVersion: EXTRACTION_PROMPT_VERSION, model, payload })
      ).catch(() => {});
    }

    return { payload, cacheHit: false, llmCalls, gleaningPasses, tokensUsed };
  }

  /**
   * Processes a batch of chunks with bounded worker concurrency & rate-limit awareness,
   * resolving and upserting into PostgreSQL or an isolated InMemoryGraphWorkspace.
   */
  async indexChunksToGraph(
    chunks: ChunkExtractionInput[],
    options?: {
      concurrency?: number;
      useLlm?: boolean;
      enableGleaning?: boolean;
      persistToDb?: boolean;
      workspace?: InMemoryGraphWorkspace;
    }
  ): Promise<Omit<DocumentGraphIndexResult, 'documentId' | 'embeddedEntities' | 'skippedUnverified'>> {
    const concurrency = Math.min(5, Math.max(1, options?.concurrency ?? 3));
    const totals = {
      chunksProcessed: 0,
      cacheHits: 0,
      llmCalls: 0,
      gleaningPasses: 0,
      entitiesCreated: 0,
      entitiesMerged: 0,
      relationsUpserted: 0,
      claimsCreated: 0,
      tokensUsed: 0,
    };

    // Filter strictly: never promote pending_review / deprecated chunks into verified graph
    const eligible = chunks.filter((c) => c.reviewStatus === 'verified');
    if (eligible.length === 0) return totals;

    // 1. Extract in bounded concurrent batches (rate-limit safe)
    const extractedItems: Array<{ chunk: ChunkExtractionInput; payload: ExtractedGraphPayload }> = [];
    for (let i = 0; i < eligible.length; i += concurrency) {
      const slice = eligible.slice(i, i + concurrency);
      const batchRes = await Promise.all(
        slice.map(async (chunk) => {
          const res = await this.extractFromChunk(chunk, {
            useLlm: options?.useLlm,
            enableGleaning: options?.enableGleaning,
          });
          return { chunk, res };
        })
      );

      for (const { chunk, res } of batchRes) {
        totals.chunksProcessed++;
        if (res.cacheHit) totals.cacheHits++;
        totals.llmCalls += res.llmCalls;
        totals.gleaningPasses += res.gleaningPasses;
        totals.tokensUsed += res.tokensUsed;
        extractedItems.push({ chunk, payload: res.payload });
      }
    }

    // 2. Upsert sequentially into graph builder so intra-batch entity merges stay consistent
    for (const { chunk, payload } of extractedItems) {
      const up = await graphBuilderService.upsertExtractedChunkGraph(
        payload,
        {
          chunkId: chunk.id,
          documentId: chunk.documentId,
          evidenceClass: chunk.evidenceClass,
          reviewStatus: chunk.reviewStatus,
          persistToDb: options?.persistToDb,
          allowLlmAdjudication: options?.useLlm,
        },
        options?.workspace
      );
      totals.entitiesCreated += up.entitiesCreated;
      totals.entitiesMerged += up.entitiesMerged;
      totals.relationsUpserted += up.relationsUpserted;
      totals.claimsCreated += up.claimsCreated;
    }

    return totals;
  }

  /**
   * Indexes a single verified KnowledgeDocument into the PostgreSQL knowledge graph
   * and generates 768-d embeddings for any newly created verified entities.
   */
  async indexDocumentToGraph(
    documentId: string,
    options?: { useLlm?: boolean; enableGleaning?: boolean }
  ): Promise<DocumentGraphIndexResult> {
    if (!dbCircuitBreaker.isDbAvailable()) {
      return {
        documentId,
        chunksProcessed: 0,
        cacheHits: 0,
        llmCalls: 0,
        gleaningPasses: 0,
        entitiesCreated: 0,
        entitiesMerged: 0,
        relationsUpserted: 0,
        claimsCreated: 0,
        embeddedEntities: 0,
        tokensUsed: 0,
        skippedUnverified: false,
      };
    }

    const doc = await prisma.knowledgeDocument.findUnique({
      where: { id: documentId },
      include: { chunks: true },
    });

    if (!doc || doc.reviewStatus !== 'verified' || doc.status !== 'approved') {
      return {
        documentId,
        chunksProcessed: 0,
        cacheHits: 0,
        llmCalls: 0,
        gleaningPasses: 0,
        entitiesCreated: 0,
        entitiesMerged: 0,
        relationsUpserted: 0,
        claimsCreated: 0,
        embeddedEntities: 0,
        tokensUsed: 0,
        skippedUnverified: true,
      };
    }

    const run = await prisma.graphIndexRun.create({
      data: {
        graphVersion: 1,
        triggerType: 'incremental',
        status: 'running',
        promptVersion: EXTRACTION_PROMPT_VERSION,
        embeddingModel: 'gemini-embedding-001',
      },
    });

    try {
      const chunkInputs: ChunkExtractionInput[] = doc.chunks
        .filter((c) => c.isEnabled && c.isApproved && c.reviewStatus === 'verified')
        .map((c) => ({
          id: c.id,
          documentId: c.documentId,
          collectionType: c.collectionType,
          evidenceClass: c.evidenceClass,
          reviewStatus: c.reviewStatus as GraphReviewStatus,
          content: c.content,
          metadata: (c.metadata as Record<string, any>) || {},
        }));

      const totals = await this.indexChunksToGraph(chunkInputs, {
        useLlm: options?.useLlm,
        enableGleaning: options?.enableGleaning,
        persistToDb: true,
      });

      // Embed any newly added verified entities missing 768-d vectors
      let embeddedEntities = 0;
      const unembedded: Array<{ id: string; canonicalName: string; entityType: string; description: string }> =
        await prisma.$queryRawUnsafe(
          `SELECT id, "canonicalName", "entityType", description FROM graph_entities WHERE "reviewStatus" = 'verified' AND embedding IS NULL`
        );
      if (unembedded.length > 0) {
        const vecs = await ragService.generateEmbeddingsBatch(
          unembedded.map((u) => `${u.canonicalName} [${u.entityType}]: ${u.description}`)
        );
        for (let i = 0; i < unembedded.length; i++) {
          const row = unembedded[i]!;
          const vec = vecs[i]!;
          await prisma.$executeRawUnsafe(
            `UPDATE graph_entities SET embedding = $1::vector, "embeddingModel" = $3 WHERE id = $2`,
            `[${vec.vector.join(',')}]`,
            row.id,
            vec.embeddingModel
          );
          embeddedEntities++;
        }
      }

      const result: DocumentGraphIndexResult = {
        documentId,
        ...totals,
        embeddedEntities,
        skippedUnverified: false,
      };

      await prisma.graphIndexRun.update({
        where: { id: run.id },
        data: {
          status: 'completed',
          stats: result as any,
          tokensUsed: totals.tokensUsed,
          completedAt: new Date(),
        },
      });

      return result;
    } catch (err: any) {
      dbCircuitBreaker.recordError(err);
      await prisma.graphIndexRun
        .update({
          where: { id: run.id },
          data: { status: 'failed', errorMessage: String(err?.message || err), completedAt: new Date() },
        })
        .catch(() => {});
      throw err;
    }
  }
}

export const graphExtractionService = new GraphExtractionService();
