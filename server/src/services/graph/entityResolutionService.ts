import { geminiService } from '../geminiService.js';
import { multilingualNlpService } from '../multilingualNlpService.js';
import { ragService } from '../ragService.js';
import { normalizeGraphKey } from './coreGraphSeeder.js';
import { GraphEntityType, GraphNodeDTO } from './types.js';

const GENERIC_HUB_NAMES = new Set([
  'patient',
  'patients',
  'doctor',
  'clinician',
  'physician',
  'treatment',
  'therapy',
  'medicine',
  'medicines',
  'remedy',
  'remedies',
  'symptom',
  'symptoms',
  'disease',
  'diseases',
  'condition',
  'conditions',
  'medication',
  'medications',
  'drug',
  'drugs',
  'hospital',
  'clinic',
  'visit',
  'diagnosis',
  'clinical evaluation',
]);

// Canonical alias map for cross-lingual & punctuation-variant Electropathy/clinical terms
const CANONICAL_EQUIVALENCE_MAP: Record<string, string> = {
  s1: 's1',
  's-1': 's1',
  'scrofoloso 1': 's1',
  'scrofoloso-1': 's1',
  s2: 's2',
  's-2': 's2',
  'scrofoloso 2': 's2',
  'scrofoloso-2': 's2',
  s5: 's5',
  's-5': 's5',
  'scrofoloso 5': 's5',
  'scrofoloso-5': 's5',
  s6: 's6',
  's-6': 's6',
  'scrofoloso 6': 's6',
  'scrofoloso-6': 's6',
  slass: 'slass',
  's.lass': 'slass',
  's lass': 'slass',
  'scrofoloso-lassativo': 'slass',
  'scrofoloso lassativo': 'slass',
  re: 're',
  'r.e.': 're',
  'r.e': 're',
  'red electricity': 're',
  be: 'be',
  'b.e.': 'be',
  'b.e': 'be',
  'blue electricity': 'be',
  ge: 'ge',
  'g.e.': 'ge',
  'g.e': 'ge',
  'green electricity': 'ge',
  we: 'we',
  'w.e.': 'we',
  'w.e': 'we',
  'white electricity': 'we',
  ye: 'ye',
  'y.e.': 'ye',
  'y.e': 'ye',
  'yellow electricity': 'ye',
  bp: 'blood_pressure',
  'blood pressure': 'blood_pressure',
  'रक्तदाब': 'blood_pressure',
  'रक्तचाप': 'blood_pressure',
  hba1c: 'hba1c',
  'glycated hemoglobin': 'hba1c',
  'a1c': 'hba1c',
  egfr: 'egfr',
  'estimated gfr': 'egfr',
  nsaid: 'nsaids',
  nsaids: 'nsaids',
  'non-steroidal anti-inflammatory drugs': 'nsaids',
};

export function jaroWinklerSimilarity(s1Raw: string, s2Raw: string): number {
  const s1 = s1Raw.trim().toLowerCase();
  const s2 = s2Raw.trim().toLowerCase();
  if (s1 === s2) return 1.0;
  if (!s1.length || !s2.length) return 0.0;

  const matchDistance = Math.max(0, Math.floor(Math.max(s1.length, s2.length) / 2) - 1);
  const s1Matches = new Array<boolean>(s1.length).fill(false);
  const s2Matches = new Array<boolean>(s2.length).fill(false);

  let matches = 0;
  for (let i = 0; i < s1.length; i++) {
    const start = Math.max(0, i - matchDistance);
    const end = Math.min(i + matchDistance + 1, s2.length);
    for (let j = start; j < end; j++) {
      if (s2Matches[j]) continue;
      if (s1[i] !== s2[j]) continue;
      s1Matches[i] = true;
      s2Matches[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0.0;

  let k = 0;
  let transpositions = 0;
  for (let i = 0; i < s1.length; i++) {
    if (!s1Matches[i]) continue;
    while (!s2Matches[k]) k++;
    if (s1[i] !== s2[k]) transpositions++;
    k++;
  }

  const jaro = (matches / s1.length + matches / s2.length + (matches - transpositions / 2) / matches) / 3;
  let prefix = 0;
  for (let i = 0; i < Math.min(4, s1.length, s2.length); i++) {
    if (s1[i] === s2[i]) prefix++;
    else break;
  }
  return Math.round((jaro + prefix * 0.1 * (1 - jaro)) * 10000) / 10000;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i] || 0;
    const vb = b[i] || 0;
    dot += va * vb;
    na += va * va;
    nb += vb * vb;
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom > 0 ? dot / denom : 0;
}

export interface EntityResolutionCandidate {
  name: string;
  entityType: GraphEntityType;
  description: string;
  aliases?: string[];
  code?: string;
  embedding?: number[];
  neighborKeys?: string[];
}

export interface EntityResolutionDecision {
  matchedExisting: GraphNodeDTO | null;
  canonicalName: string;
  normalizedKey: string;
  mergedAliases: string[];
  mergedDescription: string;
  isHubSuppressed: boolean;
  resolutionMethod: 'exact_key' | 'alias_map' | 'multi_signal' | 'llm_adjudicated' | 'new_entity';
  score: number;
}

export class EntityResolutionService {
  isGenericHubEntity(name: string): boolean {
    const clean = name.trim().toLowerCase();
    return clean.length < 2 || GENERIC_HUB_NAMES.has(clean);
  }

  canonicalizeKey(name: string, code?: string): string {
    const candidates = [code, name].filter((v): v is string => Boolean(v && v.trim()));
    for (const c of candidates) {
      const lower = c.trim().toLowerCase();
      if (CANONICAL_EQUIVALENCE_MAP[lower]) {
        return CANONICAL_EQUIVALENCE_MAP[lower]!;
      }
      const noPunct = lower.replace(/[^a-z0-9\u0900-\u097f]/g, '');
      if (CANONICAL_EQUIVALENCE_MAP[noPunct]) {
        return CANONICAL_EQUIVALENCE_MAP[noPunct]!;
      }
    }

    // Check multilingual NLP synonym expansion for organ/symptom canonicalization
    const nlp = multilingualNlpService.expandQuery(name);
    if (nlp.entities.remedies.length === 1 && name.trim().length <= 20) {
      return normalizeGraphKey(nlp.entities.remedies[0]!);
    }

    return normalizeGraphKey(code || name);
  }

  /**
   * Resolves a candidate entity against existing GraphNodeDTO pool using:
   * 1. Blocking (canonical key, alias equivalence, and top-5 embedding similarity)
   * 2. Multi-signal scoring (Jaro-Winkler + embedding cosine + alias/neighbor overlap)
   * 3. Optional LLM adjudication on borderline pairs (0.78 <= score < 0.90)
   */
  async resolveEntity(
    candidate: EntityResolutionCandidate,
    existingPool: GraphNodeDTO[],
    options?: { allowLlmAdjudication?: boolean; neighborMap?: Map<string, Set<string>> }
  ): Promise<EntityResolutionDecision> {
    const candKey = this.canonicalizeKey(candidate.name, candidate.code);
    const hubSuppressed = this.isGenericHubEntity(candidate.name);
    const candAliases = Array.from(
      new Set([candidate.name.trim(), ...(candidate.aliases || []), ...(candidate.code ? [candidate.code] : [])].filter(Boolean))
    );

    const compatibleTypes = new Set<GraphEntityType>([candidate.entityType]);
    if (candidate.entityType === 'REMEDY' || candidate.entityType === 'ELECTRICITY') {
      compatibleTypes.add('REMEDY');
      compatibleTypes.add('ELECTRICITY');
    }

    const typeFiltered = existingPool.filter((n) => compatibleTypes.has(n.entityType));

    // 1. Exact normalized key or known equivalence match
    for (const existing of typeFiltered) {
      if (existing.normalizedKey === candKey) {
        return this.buildMergeDecision(existing, candidate, candAliases, hubSuppressed, 'exact_key', 1.0);
      }
      const existingAliasesLower = new Set([
        existing.canonicalName.toLowerCase(),
        ...existing.aliases.map((a) => a.toLowerCase()),
      ]);
      if (candAliases.some((a) => existingAliasesLower.has(a.toLowerCase()))) {
        return this.buildMergeDecision(existing, candidate, candAliases, hubSuppressed, 'alias_map', 0.97);
      }
    }

    // 2. Blocking + Multi-signal scoring
    const candVec =
      candidate.embedding ||
      ragService.deterministicEmbedding(`${candidate.name} ${candidate.entityType} ${candidate.description}`);
    const candTokens = new Set(
      candidate.name
        .toLowerCase()
        .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 2)
    );

    const scored: Array<{ node: GraphNodeDTO; score: number }> = [];
    for (const existing of typeFiltered) {
      const strSim = Math.max(
        jaroWinklerSimilarity(candidate.name, existing.canonicalName),
        ...existing.aliases.slice(0, 8).map((a) => jaroWinklerSimilarity(candidate.name, a))
      );

      const exVec =
        existing.embedding ||
        ragService.deterministicEmbedding(`${existing.canonicalName} ${existing.entityType} ${existing.description}`);
      const semSim = cosineSimilarity(candVec, exVec);

      const exTokens = new Set(
        existing.canonicalName
          .toLowerCase()
          .replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 2)
      );
      const unionSize = new Set([...candTokens, ...exTokens]).size || 1;
      const intersectionSize = [...candTokens].filter((t) => exTokens.has(t)).length;
      const tokenJaccard = intersectionSize / unionSize;

      let neighborJaccard = 0;
      if (candidate.neighborKeys?.length && options?.neighborMap) {
        const exNeighbors = options.neighborMap.get(existing.id);
        if (exNeighbors && exNeighbors.size > 0) {
          const overlap = candidate.neighborKeys.filter((nk) => exNeighbors.has(nk)).length;
          neighborJaccard = overlap / Math.max(candidate.neighborKeys.length, exNeighbors.size);
        }
      }

      // Blocking filter: skip clearly unrelated candidates
      if (strSim < 0.65 && semSim < 0.72 && tokenJaccard < 0.5) continue;

      const composite =
        0.42 * strSim + 0.35 * semSim + 0.15 * tokenJaccard + 0.08 * neighborJaccard;
      scored.push({ node: existing, score: Math.round(composite * 1000) / 1000 });
    }

    scored.sort((a, b) => b.score - a.score);
    const best = scored[0];

    if (best && best.score >= 0.88) {
      return this.buildMergeDecision(best.node, candidate, candAliases, hubSuppressed, 'multi_signal', best.score);
    }

    // 3. Optional LLM adjudication for borderline pairs (0.78 <= score < 0.88)
    if (
      best &&
      best.score >= 0.78 &&
      options?.allowLlmAdjudication !== false &&
      geminiService.isConfigured() &&
      process.env.NODE_ENV !== 'test'
    ) {
      try {
        const adj = await geminiService.generateStructuredJson<{
          sameEntity: boolean;
          canonicalName: string;
        }>(
          `Compare two medical/Electropathy entities of type ${candidate.entityType}:
A: "${candidate.name}" — ${candidate.description}
B: "${best.node.canonicalName}" — ${best.node.description}
Return JSON {"sameEntity": boolean, "canonicalName": string}.`,
          'You are a strict biomedical & Electropathy ontology adjudicator. Only set sameEntity=true if A and B refer to the exact same clinical concept or remedy.',
          undefined,
          { model: 'gemini-3.5-flash-lite', maxOutputTokens: 200 }
        );
        if (adj.data?.sameEntity) {
          const merged = this.buildMergeDecision(
            best.node,
            candidate,
            candAliases,
            hubSuppressed,
            'llm_adjudicated',
            best.score
          );
          if (adj.data.canonicalName?.trim()) {
            merged.canonicalName = adj.data.canonicalName.trim();
          }
          return merged;
        }
      } catch {
        // Fall through to creating distinct entity safely
      }
    }

    return {
      matchedExisting: null,
      canonicalName: candidate.name.trim(),
      normalizedKey: candKey,
      mergedAliases: candAliases,
      mergedDescription: candidate.description.trim(),
      isHubSuppressed: hubSuppressed,
      resolutionMethod: 'new_entity',
      score: best?.score || 0,
    };
  }

  private buildMergeDecision(
    existing: GraphNodeDTO,
    candidate: EntityResolutionCandidate,
    candAliases: string[],
    hubSuppressed: boolean,
    method: EntityResolutionDecision['resolutionMethod'],
    score: number
  ): EntityResolutionDecision {
    const mergedAliases = Array.from(
      new Set([...existing.aliases, ...candAliases, existing.canonicalName])
    );
    const mergedDescription =
      candidate.description.trim().length > existing.description.length + 20 &&
      !existing.description.toLowerCase().includes(candidate.description.trim().slice(0, 40).toLowerCase())
        ? `${existing.description} ${candidate.description.trim()}`.slice(0, 1200)
        : existing.description;

    return {
      matchedExisting: existing,
      canonicalName: existing.canonicalName,
      normalizedKey: existing.normalizedKey,
      mergedAliases,
      mergedDescription,
      isHubSuppressed: existing.isHubSuppressed || hubSuppressed,
      resolutionMethod: method,
      score,
    };
  }
}

export const entityResolutionService = new EntityResolutionService();
