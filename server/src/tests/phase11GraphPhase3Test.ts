import { ragService } from '../services/ragService.js';
import { communitySummaryService } from '../services/graph/communitySummaryService.js';
import { InMemoryGraphWorkspace } from '../services/graph/graphBuilderService.js';
import { graphExtractionService } from '../services/graph/graphExtractionService.js';
import { graphContextBuilder } from '../services/graph/contextBuilder.js';
import { globalGraphRetriever } from '../services/graph/globalGraphRetriever.js';
import { graphRagService } from '../services/graph/graphRagService.js';
import { queryRouterService } from '../services/graph/queryRouterService.js';
import {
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

async function runPhase3Tests() {
  console.log('\n======================================================');
  console.log('🚀 PHASE 3 QUERY ROUTER, LOCAL/GLOBAL/DRIFT & CITATIONS');
  console.log('======================================================\n');

  // Prepare community reports from core + safety chunks
  const workspace = new InMemoryGraphWorkspace(true);
  await graphExtractionService.indexChunksToGraph(
    [
      ...CONTRAINDICATIONS_CORPUS_CHUNKS.map((c, idx) => ({
        id: `p3-safe-${idx}`,
        documentId: 'doc-p3-safe',
        collectionType: 'contraindications_interactions',
        evidenceClass: 'Class_I_Mandatory_Safety',
        reviewStatus: 'verified' as const,
        content: c.content,
        metadata: { code: c.code, citation: c.citation },
      })),
      ...EMERGENCY_RED_FLAGS_CORPUS_CHUNKS.slice(0, 5).map((c, idx) => ({
        id: `p3-erf-${idx}`,
        documentId: 'doc-p3-erf',
        collectionType: 'emergency_red_flags',
        evidenceClass: 'Class_I_Mandatory_Safety',
        reviewStatus: 'verified' as const,
        content: c.content,
        metadata: { code: c.code, citation: c.citation },
      })),
    ],
    { useLlm: false, persistToDb: false, workspace }
  );

  const commRes = await communitySummaryService.rebuildCommunitiesAndReports({
    graphVersion: 1,
    useLlm: false,
    persistToDb: false,
    workspace,
  });
  const reports = commRes.reports;

  // 1. Query Router Tests
  const rLocal = await queryRouterService.routeQuery({
    query: 'Scrofoloso 6 S6 renal colic dosing',
    context: 'patient_consultation',
    useLlmClassifier: false,
  });
  assert(rLocal.modeUsed === 'local', `Router routes specific remedy/symptom query -> local (${rLocal.reason})`);

  const rGlobal = await queryRouterService.routeQuery({
    query: 'Summarize all contraindications across Electropathy Electricities and NSAIDs',
    context: 'general_knowledge',
    useLlmClassifier: false,
  });
  assert(rGlobal.modeUsed === 'global', `Router routes corpus-wide summary query -> global (${rGlobal.reason})`);

  const rGlobalHi = await queryRouterService.routeQuery({
    query: 'सभी इलेक्ट्रोपैथी औषधियों के मुख्य नियम बताएं',
    context: 'general_knowledge',
    useLlmClassifier: false,
  });
  assert(rGlobalHi.modeUsed === 'global', `Router routes Hindi corpus-wide query -> global`);

  const rDrift = await queryRouterService.routeQuery({
    query: 'Complex multisystem hepatic-renal edema with cardiac involvement and diabetes',
    context: 'general_knowledge',
    useLlmClassifier: false,
  });
  assert(rDrift.modeUsed === 'drift', `Router routes exploratory multi-system query -> drift (${rDrift.reason})`);

  const rOverride = await queryRouterService.routeQuery({
    query: 'S1',
    mode: 'global',
    useLlmClassifier: false,
  });
  assert(rOverride.modeUsed === 'global', 'Router respects explicit mode override');

  // 2. Local GraphRAG Pipeline
  const localOut = await graphRagService.retrieve(
    'Red Electricity RE contraindications severe hypertension pregnancy bleeding',
    {
      mode: 'local',
      limit: 6,
      useLlm: false,
      useInMemoryOnly: true,
      skipHybridSearch: true,
      inMemoryReports: reports,
    }
  );
  assert(
    !localOut.abstained &&
      localOut.modeUsed === 'local' &&
      localOut.graphPaths.length > 0 &&
      localOut.chunks.length > 0,
    `Local GraphRAG retrieved ${localOut.chunks.length} chunks and ${localOut.graphPaths.length} multi-hop paths`
  );
  assert(
    localOut.builtContext.chunkSlots.length > 0 &&
      localOut.builtContext.entitySlots.length > 0 &&
      localOut.builtContext.relationSlots.length > 0,
    'Context Builder packed [C#], [E#], and [R#] slots under token budget'
  );

  // 3. Global Map-Reduce + Caching
  globalGraphRetriever.clearCache();
  const globalOut1 = await globalGraphRetriever.retrieve(
    'Summarize all contraindications and emergency red flags across hypertension pregnancy bleeding',
    { level: 1, useLlm: false, inMemoryReports: reports }
  );
  assert(
    !globalOut1.abstained &&
      globalOut1.communityReports.length > 0 &&
      globalOut1.partialAnswers.every((p) => p.helpfulnessScore >= 25),
    `Global Map-Reduce synthesized ${globalOut1.partialAnswers.length} filtered community answers`
  );

  // Cache test (via internal cache without inMemoryReports override)
  const globalCache1 = await globalGraphRetriever.retrieve(
    'Summarize all Red Electricity RE and renal contraindications',
    { level: 1, useLlm: false }
  );
  const globalCache2 = await globalGraphRetriever.retrieve(
    'Summarize all Red Electricity RE and renal contraindications',
    { level: 1, useLlm: false }
  );
  assert(
    !globalCache1.abstained && globalCache2.cacheHit === true,
    'Global Map-Reduce hits 30-min cache on repeat query'
  );

  // 4. DRIFT Hybrid Pipeline
  const driftOut = await graphRagService.retrieve(
    'Complex hepatic-renal congestion with urinary burning and hypertension risk',
    {
      mode: 'drift',
      limit: 6,
      useLlm: false,
      useInMemoryOnly: true,
      skipHybridSearch: true,
      inMemoryReports: reports,
    }
  );
  assert(
    !driftOut.abstained &&
      driftOut.modeUsed === 'drift' &&
      driftOut.communityReports.length > 0 &&
      driftOut.graphPaths.length > 0,
    `DRIFT hybrid retrieved ${driftOut.communityReports.length} community reports + ${driftOut.graphPaths.length} graph paths`
  );

  // 5. Abstention Gate
  const abstainLocal = await graphRagService.retrieve(
    'xyzzzy nonexistent fabricated gibberish condition 998877',
    {
      mode: 'local',
      useLlm: false,
      useInMemoryOnly: true,
      skipHybridSearch: true,
      inMemoryReports: reports,
    }
  );
  assert(abstainLocal.abstained && abstainLocal.chunks.length === 0, 'Local GraphRAG abstains cleanly on gibberish');

  const abstainGlobal = await globalGraphRetriever.retrieve(
    'quarterly cryptocurrency blockchain gpu hash rate pricing',
    { level: 1, useLlm: false, inMemoryReports: reports }
  );
  assert(abstainGlobal.abstained, 'Global Map-Reduce abstains cleanly on out-of-scope topic');

  // 6. Extended Citation Validation ([C#], [E#], [R#], [CR#] + convergence codes)
  const citeResult = ragService.validateCitations(
    ['C1', 'E1', 'R1', 'CR1', 'S6', 'FAKE-99', 'Imaginary Herb X'],
    localOut.chunks,
    ['S6'],
    localOut.builtContext.validCitationRefs
  );
  assert(
    citeResult.verifiedCitations.includes('C1') &&
      citeResult.verifiedCitations.includes('E1') &&
      citeResult.verifiedCitations.includes('R1') &&
      citeResult.verifiedCitations.includes('S6') &&
      citeResult.strippedCitations.includes('FAKE-99') &&
      citeResult.strippedCitations.includes('Imaginary Herb X') &&
      citeResult.hasUngroundedClaims,
    `validateCitations verified GraphRAG slots & stripped hallucinated claims (verified=${citeResult.verifiedCitations.join(',')}, stripped=${citeResult.strippedCitations.join(',')})`
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runPhase3Tests().catch((err) => {
  console.error('Phase 3 GraphRAG test crashed:', err);
  process.exit(1);
});
