import { prisma } from '../db/prisma.js';

/**
 * Phase 4: Canonical PostgreSQL-Backed Knowledge Graph Service
 * Serves verified v2026 Dual-Table registries, safety rules, clinical conditions,
 * symptoms, investigations, and multilingual synonyms from PostgreSQL.
 */
export class KnowledgeGraphService {
  private safetyCache: { data: any[]; expiresAt: number } | null = null;
  private readonly CACHE_TTL_MS = 5 * 60 * 1000;

  invalidateCache(): void {
    this.safetyCache = null;
  }

  async getStats() {
    const [
      sourceRegistries,
      remedyIdentities,
      coreRemedyStates,
      organActionRecords,
      remedyMappings,
      diseaseStates,
      organConcepts,
      physiologicalRequirements,
      clinicalConditions,
      clinicalSymptoms,
      conditionSymptomLinks,
      conditionInvestigations,
      safetyRules,
      medicalTermSynonyms,
      knowledgeChunkLinks,
      ragRetrievalLogs,
    ] = await Promise.all([
      prisma.sourceRegistry.count(),
      prisma.remedyIdentity.count(),
      prisma.coreRemedyState.count(),
      prisma.organActionRecord.count(),
      prisma.remedyMapping.count(),
      prisma.diseaseStateRegistry.count(),
      prisma.organConceptRegistry.count(),
      prisma.physiologicalRequirement.count(),
      prisma.clinicalCondition.count(),
      prisma.clinicalSymptom.count(),
      prisma.conditionSymptomLink.count(),
      prisma.conditionInvestigation.count(),
      prisma.safetyRule.count(),
      prisma.medicalTermSynonym.count(),
      prisma.knowledgeChunkLink.count(),
      prisma.ragRetrievalLog.count(),
    ]);

    return {
      sourceRegistries,
      remedyIdentities,
      coreRemedyStates,
      organActionRecords,
      remedyMappings,
      diseaseStates,
      organConcepts,
      physiologicalRequirements,
      clinicalConditions,
      clinicalSymptoms,
      conditionSymptomLinks,
      conditionInvestigations,
      safetyRules,
      medicalTermSynonyms,
      knowledgeChunkLinks,
      ragRetrievalLogs,
    };
  }

  async getDualTableData() {
    const [sources, identities, coreStates, organActions, mappings] = await Promise.all([
      prisma.sourceRegistry.findMany({ orderBy: { sourceCode: 'asc' } }),
      prisma.remedyIdentity.findMany({ orderBy: { canonicalCode: 'asc' } }),
      prisma.coreRemedyState.findMany({ orderBy: { officialCode: 'asc' } }),
      prisma.organActionRecord.findMany({ orderBy: { sourceEntryNo: 'asc' } }),
      prisma.remedyMapping.findMany({ where: { approvalStatus: { in: ['approved', 'published', 'practitioner_approved'] } } }),
    ]);

    return { sources, identities, coreStates, organActions, approvedMappings: mappings };
  }

  async getVerifiedSafetyRules(ruleType?: string) {
    const now = Date.now();
    let rows: any[];
    if (this.safetyCache && this.safetyCache.expiresAt > now) {
      rows = this.safetyCache.data;
    } else {
      rows = await prisma.safetyRule.findMany({
        where: { reviewStatus: 'verified' },
        include: { appliesToRemedy: { select: { canonicalCode: true, canonicalName: true } } },
        orderBy: [{ severity: 'asc' }, { code: 'asc' }],
      });
      this.safetyCache = { data: rows, expiresAt: now + this.CACHE_TTL_MS };
    }
    return ruleType ? rows.filter((r) => r.ruleType === ruleType) : rows;
  }

  async getRelevantContraindications(remedyCodes: string[]) {
    if (!remedyCodes.length) return [];
    const upper = new Set(remedyCodes.map((c) => c.toUpperCase()));
    const rules = await this.getVerifiedSafetyRules('remedy_contraindication');
    return rules.filter((r) => r.appliesToRemedy?.canonicalCode && upper.has(r.appliesToRemedy.canonicalCode.toUpperCase()));
  }

  async getConditionGraph(conditionCode: string) {
    const condition = await prisma.clinicalCondition.findUnique({
      where: { code: conditionCode },
      include: {
        symptomLinks: { include: { symptom: true }, orderBy: { weight: 'desc' } },
        investigations: true,
        safetyRules: true,
      },
    });
    if (!condition) return null;
    const chunkLinks = await prisma.knowledgeChunkLink.findMany({
      where: { entityCode: conditionCode },
      select: { chunkId: true, relationRole: true },
    });
    return { condition, chunkLinks };
  }
}

export const knowledgeGraphService = new KnowledgeGraphService();
