import { geminiService } from '../geminiService.js';
import { ExpandedQuery, multilingualNlpService } from '../multilingualNlpService.js';

export type GraphRagMode = 'local' | 'global' | 'drift';
export type GraphRagModeInput = 'auto' | GraphRagMode;

export interface QueryRouteRequest {
  query: string;
  mode?: GraphRagModeInput;
  context?: 'patient_consultation' | 'general_knowledge';
  useLlmClassifier?: boolean;
}

export interface QueryRouteResult {
  modeUsed: GraphRagMode;
  reason: string;
  rewrittenQuery: string;
  nlp: ExpandedQuery;
  subQueries: string[];
}

const GLOBAL_THEMATIC_PATTERN =
  /\b(all|across all|across systems|summarize all|summary of all|main themes|overview of|compare all|corpus|every contraindication|list all|major emergency|all red flags|broad overview|general principles)\b|सभी|सारे|समग्र|सर्व|एकूण/i;

const DRIFT_EXPLORATORY_PATTERN =
  /\b(complex|multisystem|multi-system|combined|interaction between|tell me about|exploratory|relationship between|how does .* connect|along with .* and)\b/i;

export class QueryRouterService {
  /**
   * Classifies an incoming clinical or Electropathy query into `local` (entity/multi-hop),
   * `global` (corpus-wide map-reduce), or `drift` (global primer + local follow-ups).
   */
  async routeQuery(req: QueryRouteRequest): Promise<QueryRouteResult> {
    const clean = (req.query || '').trim();
    const nlp = multilingualNlpService.expandQuery(clean);
    const rewrittenQuery = [clean, nlp.normalizedEnglishQuery, nlp.searchKeywords.slice(0, 8).join(' ')]
      .filter(Boolean)
      .join(' ')
      .trim();

    if (req.mode && req.mode !== 'auto') {
      return {
        modeUsed: req.mode,
        reason: `Explicit mode override (${req.mode})`,
        rewrittenQuery,
        nlp,
        subQueries: this.deriveSubQueries(clean, nlp),
      };
    }

    // 1. Fast deterministic rules
    if (GLOBAL_THEMATIC_PATTERN.test(clean) && req.context !== 'patient_consultation') {
      return {
        modeUsed: 'global',
        reason: 'Corpus-wide / thematic query markers detected',
        rewrittenQuery,
        nlp,
        subQueries: this.deriveSubQueries(clean, nlp),
      };
    }

    const multiEntityCount =
      nlp.entities.organs.length + nlp.entities.symptoms.length + nlp.entities.remedies.length;

    if (
      DRIFT_EXPLORATORY_PATTERN.test(clean) ||
      (multiEntityCount >= 3 && clean.split(/\s+/).length >= 8)
    ) {
      return {
        modeUsed: 'drift',
        reason: 'Exploratory or multi-system clinical query routed to DRIFT hybrid mode',
        rewrittenQuery,
        nlp,
        subQueries: this.deriveSubQueries(clean, nlp),
      };
    }

    // Specific entity/remedy/symptom lookup or focused patient consultation -> local
    if (
      req.context === 'patient_consultation' ||
      nlp.entities.remedies.length > 0 ||
      nlp.entities.symptoms.length > 0 ||
      nlp.entities.organs.length > 0
    ) {
      return {
        modeUsed: 'local',
        reason: 'Entity-centric or clinical consultation query routed to local multi-hop graph',
        rewrittenQuery,
        nlp,
        subQueries: this.deriveSubQueries(clean, nlp),
      };
    }

    // 2. Optional lightweight LLM classifier for ambiguous general-knowledge queries
    if (
      req.useLlmClassifier !== false &&
      geminiService.isConfigured() &&
      process.env.NODE_ENV !== 'test' &&
      clean.split(/\s+/).length >= 4
    ) {
      try {
        const cls = await geminiService.generateStructuredJson<{
          mode: GraphRagMode;
          subQueries: string[];
        }>(
          `Classify this medical/Electropathy query into "local" (specific disease/remedy/symptom/lab), "global" (corpus-wide summary/all rules/themes), or "drift" (exploratory/multi-system).\nQUERY: ${clean}\nJSON:{"mode":"local|global|drift","subQueries":[str]}`,
          'Route queries accurately. Return strict JSON only.',
          undefined,
          { model: 'gemini-3.5-flash-lite', maxOutputTokens: 160 }
        );
        if (cls.data?.mode && ['local', 'global', 'drift'].includes(cls.data.mode)) {
          return {
            modeUsed: cls.data.mode,
            reason: 'LLM query router classification',
            rewrittenQuery,
            nlp,
            subQueries:
              Array.isArray(cls.data.subQueries) && cls.data.subQueries.length > 0
                ? cls.data.subQueries.slice(0, 3)
                : this.deriveSubQueries(clean, nlp),
          };
        }
      } catch {
        // Fallback cleanly to local
      }
    }

    return {
      modeUsed: 'local',
      reason: 'Default entity/hybrid local retrieval',
      rewrittenQuery,
      nlp,
      subQueries: this.deriveSubQueries(clean, nlp),
    };
  }

  private deriveSubQueries(query: string, nlp: ExpandedQuery): string[] {
    const subs: string[] = [];
    if (nlp.entities.symptoms.length > 0 && nlp.entities.remedies.length > 0) {
      subs.push(`${nlp.entities.symptoms.join(' ')} clinical diagnosis and Electropathy protocol`);
      subs.push(`${nlp.entities.remedies.join(' ')} contraindications safety precautions`);
    } else if (nlp.entities.organs.length >= 2) {
      for (const org of nlp.entities.organs.slice(0, 3)) {
        subs.push(`${org} ${nlp.entities.symptoms.join(' ')}`.trim());
      }
    } else if (nlp.normalizedEnglishQuery && nlp.normalizedEnglishQuery !== query) {
      subs.push(nlp.normalizedEnglishQuery);
    }
    return Array.from(new Set(subs.filter(Boolean))).slice(0, 3);
  }
}

export const queryRouterService = new QueryRouterService();
