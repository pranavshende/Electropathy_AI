import crypto from 'crypto';
import { prisma } from '../../db/prisma.js';
import { dbCircuitBreaker } from '../../db/circuitBreaker.js';
import { geminiService } from '../geminiService.js';
import { multilingualNlpService } from '../multilingualNlpService.js';
import { ragService } from '../ragService.js';
import {
  CommunityReportDTO,
  communitySummaryService,
} from './communitySummaryService.js';
import { cosineSimilarity } from './entityResolutionService.js';

export interface GlobalRetrievalOptions {
  level?: 0 | 1;
  maxCommunities?: number;
  graphVersion?: number;
  useLlm?: boolean;
  inMemoryReports?: CommunityReportDTO[];
}

export interface GlobalPartialAnswer {
  communityId: string;
  communityTitle: string;
  evidenceScope: string;
  helpfulnessScore: number;
  partialAnswer: string;
  sourceChunkIds: string[];
}

export interface GlobalRetrievalResult {
  levelUsed: 0 | 1;
  communityReports: CommunityReportDTO[];
  partialAnswers: GlobalPartialAnswer[];
  synthesizedSummary: string;
  sourceChunkIds: string[];
  cacheHit: boolean;
  abstained: boolean;
  abstentionReason?: string;
}

interface GlobalCacheEntry {
  result: GlobalRetrievalResult;
  expiresAt: number;
}

export class GlobalGraphRetriever {
  private cache = new Map<string, GlobalCacheEntry>();
  private inMemoryReportCache: CommunityReportDTO[] | null = null;
  private readonly CACHE_TTL_MS = 30 * 60 * 1000;

  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Global Map-Reduce Retrieval:
   * 1. Select community level (L1 default, L0 for broad corpus summaries) & prefilter by vector + rating
   * 2. Map: parallel LLM (or deterministic) scoring 0..100 & grounded partial answers
   * 3. Filter (<25 dropped) & Reduce into global findings
   */
  async retrieve(query: string, options?: GlobalRetrievalOptions): Promise<GlobalRetrievalResult> {
    const cleanQuery = query.trim();
    const level: 0 | 1 = options?.level ?? (/\b(entire|whole|all systems|corpus|overall)\b/i.test(cleanQuery) ? 0 : 1);
    const graphVersion = options?.graphVersion ?? 1;
    const maxCommunities = Math.min(12, Math.max(2, options?.maxCommunities ?? 8));

    const cacheKey = crypto
      .createHash('sha256')
      .update(`${cleanQuery.toLowerCase()}|L${level}|v${graphVersion}`)
      .digest('hex');

    if (!options?.inMemoryReports) {
      const cached = this.cache.get(cacheKey);
      if (cached && cached.expiresAt > Date.now()) {
        return { ...cached.result, cacheHit: true };
      }
    }

    const nlp = multilingualNlpService.expandQuery(cleanQuery);
    const expanded = `${cleanQuery} ${nlp.normalizedEnglishQuery} ${nlp.searchKeywords.join(' ')}`.trim();

    const pool = await this.loadReportsByLevel(level, graphVersion, expanded, options?.inMemoryReports);
    if (pool.length === 0) {
      return {
        levelUsed: level,
        communityReports: [],
        partialAnswers: [],
        synthesizedSummary: '',
        sourceChunkIds: [],
        cacheHit: false,
        abstained: true,
        abstentionReason: 'No verified community reports available for global synthesis.',
      };
    }

    // Prefilter top-N communities combining similarity + clinical importance rating
    const queryVec = options?.inMemoryReports
      ? ragService.deterministicEmbedding(expanded)
      : (await ragService.generateEmbeddingWithMeta(expanded)).vector;

    const queryTokens = Array.from(
      new Set(
        expanded
          .toLowerCase()
          .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 3)
      )
    );

    const scoredPool = pool.map((rep) => {
      const vec = rep.embedding || ragService.deterministicEmbedding(`${rep.title} ${rep.summary}`);
      const sem = cosineSimilarity(queryVec, vec);
      const hay = `${rep.title} ${rep.summary} ${rep.keyEntities.join(' ')}`.toLowerCase();
      const kwHits = queryTokens.filter((t) => hay.includes(t)).length;
      const kwCov = queryTokens.length > 0 ? kwHits / queryTokens.length : 0;
      const ratingNorm = rep.rating / 10;
      const rankScore = sem * 0.45 + kwCov * 0.4 + ratingNorm * 0.15;
      return { rep, sem, kwHits, rankScore };
    });

    const prefiltered = scoredPool
      .sort((a, b) => b.rankScore - a.rankScore)
      .slice(0, maxCommunities);

    const shouldUseLlm =
      options?.useLlm !== false && geminiService.isConfigured() && process.env.NODE_ENV !== 'test';

    // Map phase (parallel bounded)
    const partials: GlobalPartialAnswer[] = await Promise.all(
      prefiltered.map(async ({ rep, sem, kwHits }) => {
        if (shouldUseLlm) {
          try {
            const res = await geminiService.generateStructuredJson<{
              helpfulnessScore: number;
              partialAnswer: string;
            }>(
              `QUESTION: ${cleanQuery}\nCOMMUNITY REPORT (${rep.communityKey}, scope=${rep.evidenceScope}, rating=${rep.rating}):\nTitle: ${rep.title}\nSummary: ${rep.summary}\nFindings: ${rep.findings.map((f) => `[${f.evidenceClass}] ${f.claim}`).join(' | ')}\nScore helpfulness 0-100 and extract ONLY facts from this report answering the question. Return JSON {"helpfulnessScore":number,"partialAnswer":str}.`,
              'You are a map-phase biomedical analyst. Score 0 if irrelevant. Never invent facts.',
              undefined,
              { model: 'gemini-3.5-flash-lite', maxOutputTokens: 350 }
            );
            return {
              communityId: rep.communityId,
              communityTitle: rep.title,
              evidenceScope: rep.evidenceScope,
              helpfulnessScore: Math.min(100, Math.max(0, Number(res.data?.helpfulnessScore || 0))),
              partialAnswer: String(res.data?.partialAnswer || '').trim(),
              sourceChunkIds: rep.sourceChunkIds,
            };
          } catch {
            // Fall through to deterministic scoring
          }
        }

        const detScore = Math.min(
          100,
          Math.round((sem * 55 + Math.min(35, kwHits * 12) + rep.rating * 1.2) * 10) / 10
        );
        return {
          communityId: rep.communityId,
          communityTitle: rep.title,
          evidenceScope: rep.evidenceScope,
          helpfulnessScore: detScore,
          partialAnswer: `${rep.title} [${rep.evidenceScope}]: ${rep.summary}`,
          sourceChunkIds: rep.sourceChunkIds,
        };
      })
    );

    // Filter out low-scoring (< 25) partials
    const keptPartials = partials
      .filter((p) => p.helpfulnessScore >= 25 && p.partialAnswer.length > 0)
      .sort((a, b) => b.helpfulnessScore - a.helpfulnessScore);

    if (keptPartials.length === 0) {
      return {
        levelUsed: level,
        communityReports: [],
        partialAnswers: [],
        synthesizedSummary: '',
        sourceChunkIds: [],
        cacheHit: false,
        abstained: true,
        abstentionReason: 'No community reports met the global helpfulness threshold (>=25) for this query.',
      };
    }

    const keptIds = new Set(keptPartials.map((p) => p.communityId));
    const keptReports = prefiltered.map((p) => p.rep).filter((r) => keptIds.has(r.communityId));
    const sourceChunkIds = Array.from(new Set(keptPartials.flatMap((p) => p.sourceChunkIds)));

    const synthesizedSummary = keptPartials
      .slice(0, 6)
      .map((p, idx) => `[CR${idx + 1}] (${p.evidenceScope}, score ${p.helpfulnessScore}) ${p.partialAnswer}`)
      .join('\n');

    const result: GlobalRetrievalResult = {
      levelUsed: level,
      communityReports: keptReports,
      partialAnswers: keptPartials,
      synthesizedSummary,
      sourceChunkIds,
      cacheHit: false,
      abstained: false,
    };

    if (!options?.inMemoryReports) {
      if (this.cache.size >= 100) {
        const firstKey = this.cache.keys().next().value;
        if (firstKey) this.cache.delete(firstKey);
      }
      this.cache.set(cacheKey, { result, expiresAt: Date.now() + this.CACHE_TTL_MS });
    }

    return result;
  }

  private async loadReportsByLevel(
    level: 0 | 1,
    graphVersion: number,
    queryText: string,
    inMemoryReports?: CommunityReportDTO[]
  ): Promise<CommunityReportDTO[]> {
    if (inMemoryReports && inMemoryReports.length > 0) {
      return inMemoryReports.filter((r) => r.level === level);
    }

    if (dbCircuitBreaker.isDbAvailable()) {
      try {
        const { vector } = await ragService.generateEmbeddingWithMeta(queryText);
        const vecLiteral = `[${vector.join(',')}]`;
        const rows = await prisma.$queryRawUnsafe<any[]>(
          `SELECT r."communityId", c."communityKey", c.level, c."parentCommunityId", c."evidenceScope",
                  r.title, r.summary, r.findings, r.rating, r."sourceChunkIds", r.model, r."promptVersion"
           FROM graph_community_reports r
           JOIN graph_communities c ON c.id = r."communityId"
           WHERE c.level = $1
             AND c."graphVersion" = $2
             AND c."isDirty" = false
             AND c."evidenceScope" != 'Class_II_B'
           ORDER BY CASE WHEN r.embedding IS NOT NULL THEN r.embedding <=> $3::vector ELSE 1.0 END ASC, r.rating DESC
           LIMIT 20`,
          level,
          graphVersion,
          vecLiteral
        );

        if (rows.length > 0) {
          dbCircuitBreaker.recordSuccess();
          return rows.map((row) => ({
            communityId: row.communityId,
            communityKey: row.communityKey,
            level: Number(row.level) as 0 | 1 | 2,
            parentCommunityId: row.parentCommunityId,
            evidenceScope: row.evidenceScope,
            title: row.title,
            summary: row.summary,
            keyEntities: [],
            keyRelations: [],
            findings: Array.isArray(row.findings) ? row.findings : [],
            rating: Number(row.rating || 5),
            sourceChunkIds: Array.isArray(row.sourceChunkIds) ? row.sourceChunkIds : [],
            model: row.model || 'db',
            promptVersion: row.promptVersion || 'v1',
          }));
        }
      } catch (err) {
        dbCircuitBreaker.recordError(err);
      }
    }

    // Offline fail-safe: build deterministic community reports once and cache in memory
    if (!this.inMemoryReportCache) {
      const rebuilt = await communitySummaryService.rebuildCommunitiesAndReports({
        graphVersion,
        useLlm: false,
        persistToDb: false,
      });
      this.inMemoryReportCache = rebuilt.reports;
    }

    return this.inMemoryReportCache.filter((r) => r.level === level);
  }
}

export const globalGraphRetriever = new GlobalGraphRetriever();
