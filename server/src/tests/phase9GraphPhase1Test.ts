import {
  entityResolutionService,
  jaroWinklerSimilarity,
} from '../services/graph/entityResolutionService.js';
import {
  graphBuilderService,
  InMemoryGraphWorkspace,
} from '../services/graph/graphBuilderService.js';
import {
  ChunkExtractionInput,
  graphExtractionService,
  validateExtractedPayload,
} from '../services/graph/graphExtractionService.js';
import { graphTraversalService } from '../services/graph/graphTraversalService.js';
import {
  DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS,
  INVESTIGATIONS_CORPUS_CHUNKS,
} from '../data/clinical/diagnosticsLabsCorpus.js';
import {
  CLINICAL_GUIDELINES_CORPUS_CHUNKS,
  CONTRAINDICATIONS_CORPUS_CHUNKS,
  EMERGENCY_RED_FLAGS_CORPUS_CHUNKS,
} from '../data/clinical/guidelinesSafetyCorpus.js';
import { DISEASES_CORPUS_CHUNKS } from '../data/clinical/diseasesSymptomsCorpus.js';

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

async function runPhase1Tests() {
  console.log('\n======================================================');
  console.log('🧪 PHASE 1 GRAPHRAG EXTRACTION, CACHE & ENTITY RESOLUTION');
  console.log('======================================================\n');

  // 1. Closed-Schema Validation
  const validated = validateExtractedPayload({
    entities: [
      { name: 'Metformin', type: 'MEDICATION_CLASS', description: 'Oral biguanide antidiabetic agent' },
      { name: 'FakeNode', type: 'INVALID_TYPE', description: 'Should be rejected' },
      { name: 'X', type: 'DISEASE', description: 'Too short' },
    ],
    relations: [
      { source: 'Metformin', target: 'Metformin', type: 'INTERACTS_WITH', description: 'Self loop' },
      { source: 'Metformin', target: 'eGFR < 30', type: 'CONTRAINDICATED_IN', description: 'Lactic acidosis risk', strength: 99 },
      { source: 'Metformin', target: 'eGFR < 30', type: 'BAD_REL', description: 'Invalid relation' },
    ],
    claims: [
      { subject: 'Metformin', statement: 'Contraindicated when eGFR < 30 mL/min/1.73m2 due to lactic acidosis risk.' },
      { subject: 'Metformin', statement: 'short' },
    ],
  });
  assert(validated.entities.length === 1 && validated.entities[0]!.name === 'Metformin', 'Schema validator drops invalid entity types & short names');
  assert(
    validated.relations.length === 1 && validated.relations[0]!.strength === 10,
    'Schema validator drops self-loops/invalid relations and clamps strength'
  );
  assert(validated.claims.length === 1, 'Schema validator enforces minimum claim length');

  // 2. Entity Resolution & Alias Deduplication
  const workspace = new InMemoryGraphWorkspace(true);
  const s1Match = await entityResolutionService.resolveEntity(
    { name: 'Scrofoloso 1', entityType: 'REMEDY', description: 'Lymph cleanser', code: 'S-1' },
    workspace.nodes,
    { allowLlmAdjudication: false }
  );
  assert(
    Boolean(s1Match.matchedExisting && s1Match.normalizedKey === 's1'),
    `Alias resolution maps "Scrofoloso 1" / "S-1" -> canonical S1 (${s1Match.resolutionMethod})`
  );

  const reMatch = await entityResolutionService.resolveEntity(
    { name: 'R.E.', entityType: 'ELECTRICITY', description: 'Red Electricity arterial stimulant' },
    workspace.nodes,
    { allowLlmAdjudication: false }
  );
  assert(
    Boolean(reMatch.matchedExisting && reMatch.normalizedKey === 're'),
    `Alias resolution maps "R.E." -> canonical RE (${reMatch.resolutionMethod})`
  );

  assert(
    entityResolutionService.isGenericHubEntity('Patient') &&
      entityResolutionService.isGenericHubEntity('Treatment') &&
      !entityResolutionService.isGenericHubEntity('Scrofoloso-6'),
    'Generic hub stoplist flags ultra-generic nodes (Patient, Treatment)'
  );

  const jw = jaroWinklerSimilarity('Community Acquired Pneumonia', 'Community-Acquired Pneumonia');
  assert(jw >= 0.9, `Jaro-Winkler similarity scores punctuation variants accurately (${jw})`);

  const bpKey1 = entityResolutionService.canonicalizeKey('रक्तदाब');
  const bpKey2 = entityResolutionService.canonicalizeKey('Blood Pressure');
  assert(bpKey1 === 'blood_pressure' && bpKey1 === bpKey2, `Cross-lingual canonicalization aligns "रक्तदाब" & "Blood Pressure" -> ${bpKey1}`);

  // 3. Extraction Cache Hit Verification & Deterministic Extraction
  graphExtractionService.clearMemoryCache();
  const sampleChunks: ChunkExtractionInput[] = [
    ...DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS.slice(0, 6).map((c, idx) => ({
      id: `dx-${idx}`,
      documentId: 'doc-dx',
      collectionType: 'diagnostic_criteria',
      evidenceClass: 'Class_I_Clinical_Reference',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
    ...INVESTIGATIONS_CORPUS_CHUNKS.slice(0, 4).map((c, idx) => ({
      id: `inv-${idx}`,
      documentId: 'doc-inv',
      collectionType: 'medical_investigations',
      evidenceClass: 'Class_I_Clinical_Reference',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
    ...CONTRAINDICATIONS_CORPUS_CHUNKS.map((c, idx) => ({
      id: `safe-${idx}`,
      documentId: 'doc-safe',
      collectionType: 'contraindications_interactions',
      evidenceClass: 'Class_I_Mandatory_Safety',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
    ...CLINICAL_GUIDELINES_CORPUS_CHUNKS.slice(0, 5).map((c, idx) => ({
      id: `gl-${idx}`,
      documentId: 'doc-gl',
      collectionType: 'clinical_guidelines',
      evidenceClass: 'Class_I_Evidence_Based',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
    ...EMERGENCY_RED_FLAGS_CORPUS_CHUNKS.slice(0, 5).map((c, idx) => ({
      id: `erf-${idx}`,
      documentId: 'doc-erf',
      collectionType: 'emergency_red_flags',
      evidenceClass: 'Class_I_Mandatory_Safety',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
    ...DISEASES_CORPUS_CHUNKS.slice(0, 5).map((c, idx) => ({
      id: `dis-${idx}`,
      documentId: 'doc-dis',
      collectionType: 'diseases_conditions',
      evidenceClass: 'Class_I_Clinical_Reference',
      reviewStatus: 'verified' as const,
      content: c.content,
      metadata: { code: c.code, citation: c.citation },
    })),
  ];

  const firstRun = await graphExtractionService.indexChunksToGraph(sampleChunks, {
    useLlm: false,
    persistToDb: false,
    workspace,
  });
  assert(
    firstRun.chunksProcessed === sampleChunks.length &&
      firstRun.cacheHits === 0 &&
      firstRun.entitiesCreated > 0 &&
      firstRun.relationsUpserted > 0 &&
      firstRun.claimsCreated > 0,
    `First extraction run processed ${firstRun.chunksProcessed} verified chunks (created=${firstRun.entitiesCreated}, merged=${firstRun.entitiesMerged}, rels=${firstRun.relationsUpserted}, claims=${firstRun.claimsCreated})`
  );

  // Second run on exact same chunks must hit cache 100%
  const secondRun = await graphExtractionService.indexChunksToGraph(sampleChunks, {
    useLlm: false,
    persistToDb: false,
    workspace,
  });
  assert(
    secondRun.cacheHits === sampleChunks.length && secondRun.llmCalls === 0,
    `Second extraction run achieved 100% cache hit (${secondRun.cacheHits}/${sampleChunks.length}) with 0 LLM calls`
  );

  // 4. Provenance Aggregation & Mention Linking
  assert(workspace.mentions.length >= sampleChunks.length, `Chunk mentions linked (${workspace.mentions.length})`);
  assert(workspace.claims.length >= 10, `Verifiable claims persisted (${workspace.claims.length})`);

  // Verify duplicate relation aggregation increases weight and tracks multiple sourceChunkIds
  const dupBefore = workspace.edges.length;
  await graphBuilderService.upsertExtractedChunkGraph(
    {
      entities: [
        { name: 'Metformin', type: 'MEDICATION_CLASS', description: 'Biguanide' },
        { name: 'Metformin Safety Rules', type: 'CONTRAINDICATION', description: 'Hold if eGFR < 30', code: 'SAFE-MET-01' },
      ],
      relations: [
        { source: 'Metformin', target: 'Metformin Safety Rules', type: 'CONTRAINDICATED_IN', description: 'eGFR < 30 lactic acidosis risk', strength: 8 },
      ],
      claims: [],
    },
    {
      chunkId: 'extra-provenance-chunk',
      documentId: 'doc-extra',
      evidenceClass: 'Class_I_Mandatory_Safety',
      reviewStatus: 'verified',
      persistToDb: false,
      allowLlmAdjudication: false,
    },
    workspace
  );
  const aggregatedEdge = workspace.edges.find((e) => e.sourceChunkIds.includes('extra-provenance-chunk'));
  assert(
    workspace.edges.length === dupBefore && Boolean(aggregatedEdge && aggregatedEdge.sourceChunkIds.length >= 2 && aggregatedEdge.weight > 1.6),
    'Duplicate relation aggregated edge weight and preserved multi-chunk provenance without duplicating edge'
  );

  // 5. Governance Gate: pending_review chunks MUST NOT enter verified graph
  const nodesBeforePending = workspace.nodes.length;
  const pendingRun = await graphExtractionService.indexChunksToGraph(
    [
      {
        id: 'pending-spg-1',
        documentId: 'doc-pending-spg',
        collectionType: 'electropathy_literature',
        evidenceClass: 'Class_II_B_Traditional_Unvalidated',
        reviewStatus: 'pending_review',
        content: 'Unverified experimental herb X99 cures everything immediately.',
      },
    ],
    { useLlm: false, persistToDb: false, workspace }
  );
  assert(
    pendingRun.chunksProcessed === 0 && workspace.nodes.length === nodesBeforePending,
    'Governance gate strictly blocks pending_review chunks from indexing into live graph'
  );

  // 6. Entity Linking on Newly Extracted Nodes
  const linkRes = await graphTraversalService.linkEntities('NSAIDs contraindications CKD peptic ulcer', {
    useInMemoryOnly: true,
    graphNodes: workspace.nodes.filter((n) => n.reviewStatus === 'verified'),
  });
  assert(
    linkRes.seeds.some((s) => s.entity.canonicalName.toLowerCase().includes('nsaid')),
    'Entity linker resolves newly extracted MEDICATION_CLASS / CONTRAINDICATION entities'
  );

  console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}

runPhase1Tests().catch((err) => {
  console.error('Phase 1 GraphRAG test crashed:', err);
  process.exit(1);
});
