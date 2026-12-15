import { InMemoryGraphWorkspace } from '../services/graph/graphBuilderService.js';
import { ChunkExtractionInput, graphExtractionService } from '../services/graph/graphExtractionService.js';
import { leidenCommunityService } from '../services/graph/leidenCommunityService.js';
import { communitySummaryService } from '../services/graph/communitySummaryService.js';
import { DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS } from '../data/clinical/diagnosticsLabsCorpus.js';
import {
  CLINICAL_GUIDELINES_CORPUS_CHUNKS,
  CONTRAINDICATIONS_CORPUS_CHUNKS,
  EMERGENCY_RED_FLAGS_CORPUS_CHUNKS,
} from '../data/clinical/guidelinesSafetyCorpus.js';

let passed = 0;
let failed = 0;

function assert(cond: boolean, label: string, detail?: any) {
  if (cond) {
    passed++;
    console.log(`  ✔ [PASS] ${label}`);
  } else {
    failed++;
    console.error(`  ✖ [FAIL] ${label}`, detail ?? '');
  }
}

async function runPhase2Tests() {
  console.log('\n======================================================');
  console.log('🧬 PHASE 2 LEIDEN COMMUNITIES & BOTTOM-UP SUMMARIZATION');
  console.log('======================================================\n');

  // 1. Build enriched workspace (core graph + extracted clinical/safety chunks)
  const workspace = new InMemoryGraphWorkspace(true);
  const chunks: ChunkExtractionInput[] = [
    ...DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS.slice(0, 6).map((c, idx) => ({
      id: `p2-dx-${idx}`,
      documentId: 'doc-p2-dx',
      collectionType: 'diagnostic_criteria',
      evidenceClass: 'Class_I_Clinical_Reference',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
    ...CONTRAINDICATIONS_CORPUS_CHUNKS.map((c, idx) => ({
      id: `p2-safe-${idx}`,
      documentId: 'doc-p2-safe',
      collectionType: 'contraindications_interactions',
      evidenceClass: 'Class_I_Mandatory_Safety',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
    ...CLINICAL_GUIDELINES_CORPUS_CHUNKS.slice(0, 6).map((c, idx) => ({
      id: `p2-gl-${idx}`,
      documentId: 'doc-p2-gl',
      collectionType: 'clinical_guidelines',
      evidenceClass: 'Class_I_Evidence_Based',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
    ...EMERGENCY_RED_FLAGS_CORPUS_CHUNKS.slice(0, 6).map((c, idx) => ({
      id: `p2-erf-${idx}`,
      documentId: 'doc-p2-erf',
      collectionType: 'emergency_red_flags',
      evidenceClass: 'Class_I_Mandatory_Safety',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
  ];

  await graphExtractionService.indexChunksToGraph(chunks, {
    useLlm: false,
    persistToDb: false,
    workspace,
  });

  // Inject an explicit pending_review Class II-B node to confirm strict exclusion from communities & reports
  const canaryId = 'canary-pending-spg-z99';
  workspace.nodes.push({
    id: canaryId,
    canonicalName: 'Unverified Experimental SPG Herb Z99',
    normalizedKey: 'unverified_z99',
    entityType: 'BOTANICAL_SPG',
    description: 'Unvalidated secret test herb Z99 that must never appear in community summaries.',
    aliases: ['Z99'],
    evidenceClass: 'Class_II_B_Traditional_Unvalidated',
    reviewStatus: 'pending_review',
    degree: 1,
    isHubSuppressed: false,
    graphVersion: 1,
  });

  // 2. Run Hierarchical Leiden Clustering
  const leiden1 = await leidenCommunityService.buildHierarchicalCommunities({
    graphVersion: 1,
    persistToDb: false,
    workspace,
  });

  assert(
    leiden1.countsByLevel.L0 >= 2 &&
      leiden1.countsByLevel.L1 >= leiden1.countsByLevel.L0 &&
      leiden1.countsByLevel.L2 >= leiden1.countsByLevel.L1,
    `Hierarchical Leiden produced nested L0/L1/L2 levels (L0=${leiden1.countsByLevel.L0}, L1=${leiden1.countsByLevel.L1}, L2=${leiden1.countsByLevel.L2})`
  );

  const l0Ids = new Set(leiden1.communities.filter((c) => c.level === 0).map((c) => c.id));
  const l1Ids = new Set(leiden1.communities.filter((c) => c.level === 1).map((c) => c.id));
  const validParents =
    leiden1.communities.filter((c) => c.level === 1).every((c) => c.parentCommunityId && l0Ids.has(c.parentCommunityId)) &&
    leiden1.communities.filter((c) => c.level === 2).every((c) => c.parentCommunityId && l1Ids.has(c.parentCommunityId));
  assert(validParents, 'Every L1 community links to a valid L0 parent and every L2 links to a valid L1 parent');

  const sizeBoundsValid =
    leiden1.communities.filter((c) => c.level === 1).every((c) => c.size <= 35) &&
    leiden1.communities.filter((c) => c.level === 2).every((c) => c.size <= 14);
  assert(sizeBoundsValid, 'All L1 (<=35) and L2 (<=14) communities respect size bounds');

  const pendingLeakedInMemberList = leiden1.communities.some((c) => {
    return c.memberEntityIds.some((id) => {
      const node = workspace.nodes.find((n) => n.id === id);
      return !node || node.reviewStatus !== 'verified' || node.evidenceClass.includes('Class_II_B');
    });
  });
  assert(!pendingLeakedInMemberList, 'Zero pending_review or Class_II_B entities appear in any community');

  // Re-run Leiden to verify deterministic reproducibility
  const leiden2 = await leidenCommunityService.buildHierarchicalCommunities({
    graphVersion: 1,
    persistToDb: false,
    workspace,
  });
  assert(
    leiden2.communities.length === leiden1.communities.length &&
      leiden2.countsByLevel.L0 === leiden1.countsByLevel.L0 &&
      leiden2.countsByLevel.L2 === leiden1.countsByLevel.L2,
    `Leiden clustering is deterministic across runs (${leiden2.communities.length} communities)`
  );

  // 3. Bottom-Up Evidence-Isolated Community Summarization + 768-d Embeddings
  const summaryRes = await communitySummaryService.rebuildCommunitiesAndReports({
    graphVersion: 1,
    useLlm: false,
    persistToDb: false,
    workspace,
  });

  assert(
    summaryRes.reportsGenerated === summaryRes.communitiesTotal && summaryRes.reportsGenerated > 0,
    `Generated reports for 100% of communities (${summaryRes.reportsGenerated}/${summaryRes.communitiesTotal})`
  );

  const allEmbedded = summaryRes.reports.every((r) => Array.isArray(r.embedding) && r.embedding.length === 768);
  assert(allEmbedded, 'All community reports carry 768-dim vector embeddings');

  const hasCanaryLeak = summaryRes.reports.some((r) =>
    `${r.title} ${r.summary} ${r.keyEntities.join(' ')} ${r.findings.map((f) => f.claim).join(' ')}`.includes('Z99')
  );
  assert(!hasCanaryLeak, 'Zero Class II-B / pending_review leakage in community report summaries or findings');

  const validEvidenceTags = summaryRes.reports.every((r) =>
    r.findings.every((f) => f.evidenceClass === 'Class_I' || f.evidenceClass === 'Class_II_A')
  );
  assert(validEvidenceTags, 'All community findings strictly separated into Class_I vs Class_II_A tags');

  const l0ReportsWithChunks = summaryRes.reports.filter((r) => r.level === 0 && r.sourceChunkIds.length > 0);
  assert(
    l0ReportsWithChunks.length > 0,
    `Parent L0 reports roll up grounded sourceChunkIds from child L1/L2 reports (${l0ReportsWithChunks.length} L0 reports have chunk provenance)`
  );

  const maxRating = Math.max(...summaryRes.reports.map((r) => r.rating));
  assert(maxRating >= 7.5, `Safety-bearing communities receive elevated clinical importance rating (max=${maxRating})`);

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runPhase2Tests().catch((err) => {
  console.error('Phase 2 GraphRAG test crashed:', err);
  process.exit(1);
});
