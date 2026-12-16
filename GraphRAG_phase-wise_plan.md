# GraphRAG Phase-Wise Implementation Plan (ElectropathyAI)

> **Branch:** `Testing` (feature branches off `Testing`, verified & merged back to `Testing`)  
> **Reference Architecture:** GraphRAG System Design (Knowledge Graph + Hierarchical Leiden Communities + Local / Global / DRIFT Hybrid Retrieval + Grounded Citation Verification)  
> **Target Stack:** TypeScript / Node.js (Express 5 + Prisma 7) + PostgreSQL (`pgvector` 768-d HNSW + Bilingual FTS GIN) + Gemini API (`gemini-embedding-001`, `gemini-2.5-flash` / fallback chain)

---

## 1. Why GraphRAG for ElectropathyAI (Current vs. Target)

### 1.1 Current RAG Baseline (`ragService.ts` + `knowledgeService.ts`)
Today, ElectropathyAI uses a **Two-Stage Governed Hybrid RAG** (`server/src/services/ragService.ts`):
- **8 Verified Collections** in PostgreSQL (`knowledge_documents` & `knowledge_chunks`): `diseases_conditions`, `symptoms_findings`, `diagnostic_criteria`, `medical_investigations`, `clinical_guidelines`, `electropathy_literature`, `contraindications_interactions`, `emergency_red_flags`.
- **Hybrid Retrieval**: Parallel `pgvector` cosine similarity (`gemini-embedding-001`, 768-d, HNSW) + bilingual PostgreSQL FTS (`english` + `simple` GIN) fused via Reciprocal Rank Fusion (RRF), domain/collection boosts, calibrated abstention gate, and `validateCitations()`.
- **Paired Rule Engine**: Stages 1–6 (`stage1DualTableService.ts` → `stage6ProtocolOptimizerService.ts`) compute deterministic 4-bottle Electropathy protocols from structured taxonomies.

### 1.2 Where Current Chunk-Only RAG Hits Limits
| Query Pattern | Current Hybrid RAG Behavior | GraphRAG Solution |
| --- | --- | --- |
| **Multi-hop clinical chaining** (e.g., *"Patient has burning urination + renal colic + BP 175/100 + pregnancy — which Class II-A remedies apply and which Electricities are contraindicated?"*) | Retrieves isolated chunks; can miss indirect contraindications or lab-to-state-to-remedy hops. | **Local Graph Traversal (1–2 hops)** follows `SYMPTOM → DISEASE_STATE → REMEDY → CONTRAINDICATION` with explicit provenance paths. |
| **Corpus-wide / thematic ("Global") queries** (e.g., *"Summarize all Red Flag escalation criteria across respiratory and cardiovascular collections"* or *"Which remedies span both lymphatic and hepatic axes?"*) | Top-k (`k=6..10`) covers only a tiny fraction of the corpus. | **Global Map-Reduce over Leiden Community Reports** synthesizes corpus-wide themes cleanly. |
| **Exploratory / ambiguous presentations** | Single-shot query expansion may retrieve narrow chunks. | **DRIFT / Hybrid Search** combines high-level community primers with targeted local multi-hop follow-ups. |
| **Explainability in Doctor UI** | Flat `[CITE:...]` text snippets only. | Returns **verifiable graph paths** (`graph_paths[]`) + chunk/entity/community citations (`[C#]`, `[E#]`, `[R#]`, `[CR#]`). |

### 1.3 Pragmatic Storage Strategy (PostgreSQL-Native Property Graph)
Per Section 6.3 of the GraphRAG reference, a single **PostgreSQL instance (`pgvector` + FTS + relational graph tables)** handles up to ~100K documents without adding Neo4j/Memgraph operational overhead on Render/Supabase.
- We will model the Property Graph in **Prisma + PostgreSQL** (`graph_entities`, `graph_relations`, `graph_chunk_mentions`, `graph_claims`, `graph_communities`, `graph_community_reports`, `graph_index_runs`) behind a clean `GraphStore` service interface so an external graph DB can be swapped in later if scale exceeds 100K+ docs.
- We will reuse the **same `gemini-embedding-001` (768-d) vector space** across Chunks, Entities, and Community Reports, with `deterministicEmbedding` fallback for offline/test environments.

---

## 2. Domain Knowledge Graph Schema (Closed Clinical + Electropathy Schema)

Using a **closed / semi-closed clinical schema** prevents noisy/hallucinated nodes and enforces strict separation between conventional medicine (`Class I`) and Electropathy (`Class II-A` / `Class II-B`).

### 2.1 Entity (Node) Types
| `entityType` | Examples | Seed / Extraction Source |
| --- | --- | --- |
| `DISEASE` | `Community-Acquired Pneumonia`, `GERD`, `Iron-Deficiency Anemia` | `diseasesSymptomsCorpus`, uploaded guidelines |
| `SYMPTOM` | `Burning Urination`, `Renal Colic`, `Dyspnea`, `Constipation` | `SYMPTOM_TAXONOMY`, `diseasesSymptomsCorpus` |
| `ORGAN_SYSTEM` | `Kidneys`, `Liver`, `Bronchial Tree`, `Lymphatic System` | `ORGAN_TAXONOMY` |
| `PHYSIOLOGICAL_STATE` | `Lymphatic Toxicity`, `Hepatobiliary Congestion`, `Venous Congestion` | `DISEASE_STATE_TAXONOMY` |
| `PHYSIOLOGICAL_REQ` | `REQ_LYMPH_DRAINAGE`, `REQ_LITHIC_DISSOLUTION` | `PHYSIOLOGICAL_REQUIREMENTS` |
| `REMEDY` | `S1 (Scrofoloso 1)`, `S6`, `C4`, `P1`, `F1` | `CORE_ELECTROPATHY_REMEDIES` |
| `ELECTRICITY` | `RE (Red Electricity)`, `BE (Blue Electricity)`, `GE`, `WE`, `YE` | `CORE_ELECTROPATHY_REMEDIES` |
| `BOTANICAL_SPG` | Historical SPG botanical entries (Class II-B until verified) | `SPG_BOTANICAL_FORMULATIONS` |
| `INVESTIGATION` | `HbA1c`, `Troponin`, `LFT Panel`, `Urinalysis` | `diagnosticsLabsCorpus` |
| `GUIDELINE` | `GL-INT-01`, `GL-ABX-01`, `GL-DENGUE-MON` | `guidelinesSafetyCorpus` |
| `CONTRAINDICATION` | `Severe Hypertension >=160/100`, `Pregnancy`, `eGFR < 30` | `guidelinesSafetyCorpus` |
| `RED_FLAG` | `ACS Chest Pain`, `Cauda Equina Syndrome`, `SpO2 < 90%` | `guidelinesSafetyCorpus` |
| `MEDICATION_CLASS` | `NSAIDs`, `Metformin`, `Anticoagulants`, `Levothyroxine` | `guidelinesSafetyCorpus` |

### 2.2 Relation (Edge) Types
- `PRESENTS_WITH` (`DISEASE` → `SYMPTOM`)
- `AFFECTS_ORGAN` (`DISEASE` / `PHYSIOLOGICAL_STATE` / `REMEDY` → `ORGAN_SYSTEM`)
- `INVOLVES_STATE` (`DISEASE` / `SYMPTOM` → `PHYSIOLOGICAL_STATE`)
- `REQUIRES_ACTION` (`PHYSIOLOGICAL_STATE` → `PHYSIOLOGICAL_REQ`)
- `TREATED_BY` (`PHYSIOLOGICAL_STATE` / `DISEASE` → `REMEDY` / `ELECTRICITY`)
- `CONTAINS_SPG` (`REMEDY` → `BOTANICAL_SPG`)
- `WORKUP_WITH` (`DISEASE` / `SYMPTOM` → `INVESTIGATION`)
- `CONTRAINDICATED_IN` (`REMEDY` / `ELECTRICITY` / `MEDICATION_CLASS` → `CONTRAINDICATION`)
- `INTERACTS_WITH` (`MEDICATION_CLASS` / `REMEDY` → `MEDICATION_CLASS`)
- `ESCALATE_ON` (`DISEASE` / `SYMPTOM` → `RED_FLAG`)
- `GOVERNED_BY` (`DISEASE` / `MEDICATION_CLASS` / `REMEDY` → `GUIDELINE`)
- **Provenance Links:** `MENTIONS` (`KnowledgeChunk` ↔ `GraphEntity`), `SUPPORTS` (`KnowledgeChunk` → `GraphClaim`)

### 2.3 Governance & Safety Invariants (Non-Negotiable)
1. **Two-Stage Verification Gate**: Entities, edges, claims, and community reports inherit `reviewStatus` (`verified` | `pending_review` | `deprecated`) and `evidenceClass`. `pending_review` / `Class_II_B_Traditional_Unvalidated` records are **never** traversed or summarized into live clinical answers unless explicitly enabled for reviewer inspection.
2. **Evidence Separation**: Every graph node/edge preserves `Class I` (Standard Clinical) vs. `Class II-A` (Doctor-Curated Electropathy) metadata.
3. **Zero Patient PHI in Global Graph**: The Knowledge Graph stores *only* de-identified medical & Electropathy literature—never patient charts or PII.
4. **Zero % Confidence Scores & Mandatory Citation Validation**: All outputs obey existing `stripPercentageScores()` and extended `validateCitations()`.

---

## 3. Phased Implementation Roadmap

| Phase | Scope | Est. Effort | Branch Strategy | Depends On |
| --- | --- | --- | --- | --- |
| **Phase 0** | Property-Graph Schema (Prisma + `pgvector`), Deterministic Taxonomy/Dual-Table Graph Seeder & 1–2 Hop Local Traversal Prototype | S | `feat/graphrag-phase0-schema` → `Testing` | Current `ragService.ts` |
| **Phase 1** | Offline Extraction Pipeline (LLM Entity/Relation/Claim Extraction + Caching + Gleaning) & Multi-Signal Entity Resolution / Deduplication | M | `feat/graphrag-phase1-extraction` → `Testing` | Phase 0 |
| **Phase 2** | Hierarchical Leiden Community Detection (`L0`/`L1`/`L2`) & Evidence-Isolated Bottom-Up Community Summarization | M | `feat/graphrag-phase2-communities` → `Testing` | Phase 1 |
| **Phase 3** | Online Query Router (`local` / `global` / `drift`), Local + Global Map-Reduce + DRIFT Retrievers, Context Builder & Copilot Integration | L | `feat/graphrag-phase3-query` → `Testing` | Phase 2 |
| **Phase 4** | Incremental Delta Updates, Provenance Rollback, Observability/Cost Telemetry, Admin Reindex & Subgraph Visualization APIs | M | `feat/graphrag-phase4-ops` → `Testing` | Phase 3 |
| **Phase 5** | 100+ Query Golden Set (Single-Fact, Multi-Hop, Global, EN/HI/MR), A/B Baseline Evaluation, CI Regression Gate & Rollout | M | `feat/graphrag-phase5-eval` → `Testing` | Phase 4 |
| **Phase 6** | Client UI & Ops Console: Interactive Knowledge Graph Explorer, Copilot `graphPaths` & Mode Selector, Admin Reindex & Rollout Control | M | `feat/graph-rag` | Phase 4, Phase 5 |

---

## Phase 0: Graph Schema, Postgres Storage & Deterministic Core Graph

**Goal:** Establish the PostgreSQL property-graph data model, `pgvector` HNSW indexes for entities/communities, and a zero-LLM-cost deterministic core graph seeded directly from ElectropathyAI's verified taxonomies and Stage 1–2 matrices, proving multi-hop traversal locally.

### Features & Implementation Steps
1. **Prisma Schema Extensions (`server/prisma/schema.prisma`)**
   - Add models:
     - `GraphEntity`: `id`, `canonicalName`, `normalizedKey` (unique with `entityType`), `entityType`, `description`, `aliases` (`String[]` / `Json`), `evidenceClass`, `reviewStatus`, `degree`, `metadata` (`Json`), `embedding` (`Unsupported("vector(768)")?`), `graphVersion`, timestamps.
     - `GraphRelation`: `id`, `sourceEntityId`, `targetEntityId`, `relationType`, `description`, `weight` (`Float`), `confidence` (`Float`), `evidenceClass`, `reviewStatus`, `sourceChunkIds` (`Json`), `sourceDocIds` (`Json`), `graphVersion`, timestamps.
     - `GraphChunkMention`: `id`, `chunkId` (`KnowledgeChunk` FK), `entityId` (`GraphEntity` FK), `mentionCount`, `confidence`.
     - `GraphClaim`: `id`, `subjectEntityId`, `chunkId`, `statement`, `claimDate`, `evidenceClass`, `reviewStatus`, `confidence`.
     - `GraphCommunity`: `id`, `communityKey`, `level` (`Int`: 0, 1, 2), `parentCommunityId`, `size`, `evidenceScope` (`Class_I` | `Class_II_A` | `mixed_verified`), `isDirty` (`Boolean`), `graphVersion`.
     - `GraphCommunityMember`: `communityId`, `entityId`.
     - `GraphCommunityReport`: `id`, `communityId` (`@unique`), `title`, `summary`, `findings` (`Json`), `rating` (`Float`), `sourceChunkIds` (`Json`), `embedding` (`Unsupported("vector(768)")?`), `model`, `promptVersion`.
     - `GraphIndexRun`: `id`, `graphVersion`, `triggerType` (`seed` | `incremental` | `full_leiden`), `status`, `promptVersion`, `schemaVersion`, `embeddingModel`, `stats` (`Json`), `tokensUsed`, `estimatedCostUsd`, `startedAt`, `completedAt`.
2. **Vector & Graph Indexes (`server/prisma/migrations/add_graph_rag_indexes.sql`)**
   - HNSW `vector_cosine_ops` indexes on `graph_entities(embedding)` and `graph_community_reports(embedding)`.
   - GIN index on `graph_entities` (`canonicalName`, `description`) and B-tree composite indexes on `graph_relations("sourceEntityId", "reviewStatus")`, `graph_relations("targetEntityId", "reviewStatus")`, and `graph_chunk_mentions("entityId")`.
3. **Deterministic Core Graph Builder (`server/src/services/graph/coreGraphSeeder.ts`)**
   - Zero-LLM-cost builder that converts existing verified structured data into `GraphEntity`, `GraphRelation`, and `GraphChunkMention` rows:
     - `ORGAN_TAXONOMY` → `ORGAN_SYSTEM` nodes + hierarchy
     - `DISEASE_STATE_TAXONOMY` & `PHYSIOLOGICAL_REQUIREMENTS` → `PHYSIOLOGICAL_STATE`, `PHYSIOLOGICAL_REQ`, `INVOLVES_STATE`, `REQUIRES_ACTION`
     - `SYMPTOM_TAXONOMY` (EN/HI/MR aliases) → `SYMPTOM` nodes linked to organs & states
     - `CORE_ELECTROPATHY_REMEDIES` & `stage2MappingMatrixService` → `REMEDY`, `ELECTRICITY`, `TREATED_BY`, `AFFECTS_ORGAN`
     - `SPG_BOTANICAL_FORMULATIONS` → `BOTANICAL_SPG` (preserving `Class_II_B_Traditional_Unvalidated` / `pending_review` unless reconciled & verified)
   - Embed entities (`name + type + description`) in batch via `ragService.generateEmbeddingsBatch()`.
4. **Local 1–2 Hop Graph Traversal Prototype (`server/src/services/graph/graphTraversalService.ts`)**
   - Implement entity linking (768-d vector ANN + exact alias/code match) and bounded 1–2 hop traversal with degree penalty (`1 / sqrt(degree + 1)`) and `reviewStatus = 'verified'` enforcement.

### Phase 0 Acceptance Criteria
- [x] Prisma schema (`GraphEntity`, `GraphRelation`, `GraphChunkMention`, `GraphClaim`, `GraphCommunity`, `GraphCommunityMember`, `GraphCommunityReport`, `GraphIndexRun`) validates & generates cleanly; HNSW and relational DDL script (`server/prisma/migrations/add_graph_rag_indexes.sql`) ready for PostgreSQL apply.
- [x] Deterministic seeder (`coreGraphSeeder.ts`) populates core Electropathy taxonomy + 38 remedies + organ/symptom/safety links (147 verified entities, 60 pending_review SPG entities, 366 relations) with zero LLM calls and resilient in-memory fallback.
- [x] Integration test (`phase8GraphPhase0Test.ts`) passes 50/50 assertions across 11 multi-hop English/Hindi/Marathi/safety queries, zero `pending_review` leakage, and 2 out-of-scope abstention traps.

---

## Phase 1: Offline Extraction Pipeline & Entity Resolution (Deduplication)

**Goal:** Automatically extract entities, typed relations, and verifiable claims from all 8 unstructured/semi-structured collections and newly uploaded Doctor/Admin datasets, with multi-signal entity resolution so the graph stays clean and unified.

### Features & Implementation Steps
1. **Extraction Worker & Prompt Contract (`server/src/services/graph/graphExtractionService.ts`)**
   - Uses `geminiService.generateStructuredJson()` with a fast/cost-effective tier (`gemini-3.5-flash-lite` / `gemini-2.5-flash`) and strict closed-schema validation (Zod / TypeScript validator with retry on malformed JSON).
   - **Extraction Cache**: Keyed by `(sha256(chunk.content), EXTRACTION_PROMPT_VERSION, model)` stored in chunk metadata or `GraphIndexRun` artifacts so unchanged chunks never re-incur LLM cost.
   - **1-Pass Gleaning**: Optional second pass on high-density clinical chunks (`emergency_red_flags`, `contraindications_interactions`, `clinical_guidelines`) asking *"Did you miss any clinical entities, contraindications, or lab thresholds?"*
   - **Rate-Limit-Aware Batching**: Bounded concurrency (e.g., 3–5 concurrent workers) with exponential backoff and fallback handling.
2. **Entity Resolution / Deduplication (`server/src/services/graph/entityResolutionService.ts`)**
   - Prevents fragmentation (e.g., `"S1"`, `"S-1"`, `"Scrofoloso 1"`, `"Scrofoloso-1"` or `"BP"`, `"Blood Pressure"`, `"रक्तदाब"`):
     - **Step 1 (Blocking)**: Normalize case/punctuation + map known codes/EN-HI-MR synonyms via `multilingualNlpService` + retrieve top-5 ANN candidates from `graph_entities` (`sim >= 0.86`).
     - **Step 2 (Multi-Signal Scoring)**: Combine Jaro-Winkler string similarity, embedding cosine similarity, and shared neighbor overlap.
     - **Step 3 (LLM Adjudication)**: For borderline pairs (`0.78 <= score < 0.90`), invoke lightweight LLM judge (`sameEntity: boolean`, `canonicalName`).
     - **Step 4 (Merge)**: Union `aliases[]`, merge descriptions, sum edge weights, and preserve all `sourceChunkIds[]`.
3. **Provenance-Backed Graph Upsert (`server/src/services/graph/graphBuilderService.ts`)**
   - Upsert `GraphEntity`, `GraphRelation`, `GraphChunkMention`, and `GraphClaim`.
   - Aggregate duplicate edges (`weight += newWeight`), merge descriptions concisely, and track `degree` on `GraphEntity` for hub damping.
   - **Generic Hub Stoplist**: Flag ultra-generic entities (e.g., `"Patient"`, `"Doctor"`, `"Treatment"`, `"Symptom"`) so they are excluded or heavily damped during traversal.
4. **Hook into Dataset Ingestion Governance (`server/src/services/datasetIngestionService.ts`)**
   - `stageUploadedDataset()` continues to stage chunks as `pending_review` without touching the live graph.
   - `verifyAndPublishDocument(..., 'verify')` triggers `graphExtractionService.indexDocumentToGraph(docId)` after vector embedding, automatically promoting extracted nodes/edges with `reviewStatus = 'verified'`.

### Phase 1 Acceptance Criteria
- [x] Extraction pipeline (`graphExtractionService.ts`) supports LLM structured extraction + 1-pass gleaning + deterministic fallback, achieving 100% cache hit (`0` duplicate LLM calls) on re-run across verified chunks.
- [x] Entity resolution (`entityResolutionService.ts`) merges multilingual & code aliases (`S1`/`Scrofoloso 1`, `R.E.`/`RE`, `रक्तदाब`/`Blood Pressure`) using canonical equivalence, Jaro-Winkler, 768-d cosine, and optional LLM adjudication.
- [x] `pending_review` documents (including Class II-B unvalidated SPG) are blocked from live graph extraction until `datasetIngestionService.verifyAndPublishDocument(..., 'verify')` promotes them.
- [x] Integration tests (`phase9GraphPhase1Test.ts`) pass 15/15 assertions covering schema validation, cache hits, provenance aggregation, alias merging, and governance gating.

---

## Phase 2: Hierarchical Leiden Community Detection & Summarization

**Goal:** Cluster the verified knowledge graph into hierarchical communities and generate bottom-up LLM community reports so ElectropathyAI can answer corpus-wide ("Global") and cross-domain questions.

### Features & Implementation Steps
1. **Hierarchical Leiden Clustering (`server/src/services/graph/leidenCommunityService.ts`)**
   - Pure TypeScript / Node-native weighted modularity + Leiden refinement algorithm over verified `GraphEntity` + `GraphRelation` edges (no Python sidecar required, keeping Render/Node deployment simple).
   - Produces 3 hierarchy levels:
     - `L0`: Coarse clinical/Electropathy domains (e.g., Cardiorenal & Vascular, GI–Hepatobiliary, Respiratory, Safety & Contraindications).
     - `L1`: Mid-level therapeutic & diagnostic clusters (max cluster size ~25–40 entities).
     - `L2`: Fine-grained condition/remedy clusters (max cluster size ~8–15 entities).
   - Persists `GraphCommunity` (`level`, `parentCommunityId`, `size`, `isDirty = false`) and `GraphCommunityMember` rows.
2. **Evidence-Isolated Bottom-Up Summarization (`server/src/services/graph/communitySummaryService.ts`)**
   - **Security / Evidence Isolation Rule**: Summarize `Class_I` clinical communities separately from or explicitly tagged against `Class_II_A` Electropathy communities, and strictly **exclude** `pending_review` / `Class_II_B` entities so unverified content cannot leak into global summaries.
   - **Bottom-Up Synthesis**:
     - Summarize `L2` leaf communities from their member entities, top-weight relations, and key claims.
     - Summarize `L1` and `L0` parent communities from child `GraphCommunityReport` summaries (keeping prompts compact within token limits).
   - Output structured JSON report: `title`, `summary`, `keyEntities[]`, `keyRelations[]`, `findings[]` (each linked to `sourceChunkIds[]`), and `rating` (clinical importance `1–10`).
   - Embed each report summary with `gemini-embedding-001` (768-d) into `graph_community_reports.embedding`.

### Phase 2 Acceptance Criteria
- [x] Hierarchical Leiden (`leidenCommunityService.ts`) deterministically clusters verified entities into nested `L0`/`L1`/`L2` communities (`L0=40, L1=51, L2=55`, obeying size bounds `<=35` / `<=14`) with valid parent-child hierarchy.
- [x] Every `GraphCommunityReport` (`communitySummaryService.ts`) contains `Class_I` vs `Class_II_A` separated findings, grounded `sourceChunkIds[]` rolled up bottom-up, clinical importance `rating`, and a 768-d embedding.
- [x] Unverified (`pending_review` / `Class_II_B`) nodes are verified absent from all community memberships and summaries.
- [x] Integration tests (`phase10GraphPhase2Test.ts`) pass 11/11 assertions and CLI `npm run communities:graph` executes idempotently with `GraphIndexRun` tracking.

---

## Phase 3: Online Query Router, Multi-Mode Retrievers & Copilot Integration

**Goal:** Upgrade live clinical AI responses in `clinicalCopilotService.ts` with intelligent query routing (`local` / `global` / `drift`), parallel hybrid + graph retrieval, budgeted context construction, and end-to-end citation & path verification.

### Features & Implementation Steps
1. **Query Understanding & Router (`server/src/services/graph/queryRouterService.ts`)**
   - Fast classification + query rewrite (deterministic fast-path rules + lightweight LLM classifier fallback):
     - **`local` (Entity-Centric / Multi-Hop)**: Patient consultation messages, specific remedy lookups (`S1`, `P1`), specific symptom/lab workup queries.
     - **`global` (Corpus-Wide / Thematic)**: Broad comparative/summary queries in General Knowledge Mode (e.g., *"Summarize all contraindications across Electropathy Electricities and NSAIDs"*, *"What are the major emergency escalation rules across systems?"*).
     - **`drift` (Hybrid Exploratory)**: Ambiguous or multi-system queries (e.g., *"Complex hepatic-renal edema with cardiac involvement"*).
   - Supports explicit `mode` override (`auto | local | global | drift`) for API callers and benchmarks.
   - Integrates `multilingualNlpService.expandQuery()` for `en`, `hi`, `mr`, Hinglish, and Romanized Marathi.
2. **Local Graph + Hybrid Retriever (`server/src/services/graph/localGraphRetriever.ts`)**
   - **Step 1 (Entity Linking)**: Embed expanded query → ANN search on `graph_entities.embedding` + exact/fuzzy code & multilingual alias match → seed entities (`top 8`).
   - **Step 2 (Bounded Graph Expansion)**: Traverse `1..2` hops from seeds using weighted scoring with **hub degree damping**, `minWeight` threshold, `maxNodes = 40`, and strict `reviewStatus = 'verified'` filtering. Record `graph_paths[]` (`nodes[]`, `edges[]`, `evidenceClass`).
   - **Step 3 (Chunk & Hybrid Fusion)**: Pull `MENTIONS`-linked `KnowledgeChunk` rows from seed + neighbor entities, run existing `ragService` dense `pgvector` + bilingual FTS in parallel, and fuse all candidate chunks via **RRF**.
   - **Step 4 (Community Context & Diversity Reranking)**: Attach top matching `L2`/`L1` `GraphCommunityReport` snippets for seed entities; apply **Maximal Marginal Relevance (MMR)** + collection/evidence-class priority reranking.
3. **Global Map-Reduce Retriever (`server/src/services/graph/globalGraphRetriever.ts`)**
   - Select community level (`L1` default, `L0` for very broad queries) and prefilter top-N communities by embedding similarity + importance `rating` (caps LLM map cost).
   - **Map**: Parallel LLM calls scoring each community batch (`0–100` helpfulness) and extracting partial grounded claims with `[CR#]` + `[C#]` IDs.
   - **Filter & Reduce**: Drop low-scoring (`< 25`) partials and synthesize top findings for Context Builder (cached by `(questionHash, level, graphVersion)`).
4. **DRIFT Hybrid Retriever (`server/src/services/graph/driftRetriever.ts`)**
   - Pulls top `L1` community reports to generate a brief primer + 2–3 targeted follow-up sub-queries, runs `localGraphRetriever` in parallel for those sub-queries, and merges results.
5. **Budgeted Context Builder & Extended Citation Validator (`server/src/services/graph/contextBuilder.ts` + `ragService.ts`)**
   - Packs prompt context under a strict token budget:
     - **40%** Chunks (`[C1]`, `[C2]`, ...)
     - **25%** Entities & Relation Triples (`[E1]`, `[R1: S6 --CONTRAINDICATED_IN--> ...]`)
     - **25%** Community Reports (`[CR1]`, ...)
     - **10%** System/Safety instructions & JSON schema
   - Keep **Abstention Gate**: If both hybrid chunk retrieval and graph entity/community linking fall below calibrated thresholds, abstain cleanly (`abstained: true`) rather than hallucinating.
   - Extend `ragService.validateCitations()` to verify `[C#]`, `[E#]`, `[R#]`, and `[CR#]` IDs against retrieved context + Stage 5 convergence codes, stripping ungrounded claims.
6. **Clinical Copilot Integration (`server/src/services/clinicalCopilotService.ts`)**
   - Wire GraphRAG into `processConsultationMessage()`, `processGeneralKnowledgeQuery()`, and `streamGeneralKnowledgeQuery()`.
   - Preserve all existing invariants: `ConsentRecord` external AI gate, `piiRedactionService.redact()`, Stage 3–6 convergence pairing, `buildDeterministicFallback()`, `PendingExtraction` staging, and SSE event order (`started` → `reference` [including `graphPaths`] → `content` → `completed`).

### Phase 3 Acceptance Criteria
- [x] `local`, `global`, and `drift` modes (`queryRouterService.ts`, `localGraphRetriever.ts`, `globalGraphRetriever.ts`, `driftRetriever.ts`, `graphRagService.ts`) integrated into `clinicalCopilotService.ts` for Consultation and General Knowledge endpoints (streaming & non-streaming).
- [x] `graphContextBuilder.ts` enforces 40%/25%/25%/10% token slices with `[C#]`, `[E#]`, `[R#]`, `[CR#]` slots, and `ragService.validateCitations()` verifies GraphRAG slots + convergence codes while stripping hallucinated citations.
- [x] Patient PII redaction, `ConsentRecord` external AI gate, `PendingExtraction` staging, and deterministic offline fallback remain 100% intact.
- [x] Integration tests (`phase11GraphPhase3Test.ts`) pass 13/13 assertions (routing, Local+MMR, Global Map-Reduce+caching, DRIFT hybrid, abstention, and citation validation).

---

## Phase 4: Incremental Updates, Observability, Cost Governance & Graph APIs

**Goal:** Support non-destructive incremental graph updates when knowledge documents are added, updated, or rolled back, expose Graph inspection/visualization APIs, and instrument full latency & token-cost telemetry.

### Features & Implementation Steps
1. **Incremental Graph Updates & Rollback (`server/src/services/graph/incrementalGraphService.ts`)**
   - **Delta Detection**: Compare `KnowledgeDocument.contentHash` on re-upload/seed sync (`new`, `modified`, `deleted`).
   - **Chunk-Level Provenance Removal**: When `datasetIngestionService.rollbackDocument(docId)` or deprecation runs, decrement/remove `docId`/`chunkIds` from `sourceChunkIds[]` on `GraphRelation` and `GraphClaim`, and delete orphaned `GraphEntity` nodes with zero remaining provenance.
   - **Dirty-Community Tracking**: Mark any `GraphCommunity` containing modified/deleted entities as `isDirty = true` and re-summarize only dirty communities + their ancestor communities.
   - **Periodic Full Leiden Rebuild + Blue/Green `graphVersion`**: Scheduled/admin-triggered full Leiden clustering writes a new `graphVersion` and swaps atomically so queries never read half-built communities, keeping the previous version for rollback.
2. **REST Endpoints (`server/src/routes/doctorRoutes.ts`, `server/src/routes/adminRoutes.ts`)**
   - `GET /api/doctor/rag/graph?q=...` or `?entityId=...&hops=2` — returns subgraph (`nodes[]`, `edges[]`) for interactive inspection in Doctor Medical Library / Copilot drawer.
   - `GET /api/doctor/rag/entities/:id` — entity detail, aliases, community membership, linked chunks, and neighbor relations.
   - `POST /api/admin/rag/reindex` (`mode: 'incremental' | 'full_leiden'`) — triggers async indexing job and returns `jobId`.
   - `GET /api/admin/rag/jobs/:jobId` — reports `GraphIndexRun` status, chunk progress, tokens used, and estimated cost.
3. **Observability, Telemetry & `/api/status` (`server/src/index.ts`, `prisma/schema.prisma`)**
   - Extend `AITelemetryLog` (or add `ragTelemetry` JSON) with `ragMode` (`hybrid_legacy` | `graph_local` | `graph_global` | `graph_drift`), `routeMs`, `retrieveMs`, `rerankMs`, `generateMs`, `seedEntitiesCount`, `graphHopsUsed`, and `abstained`.
   - Update `GET /api/status` `services.ragModel` payload with `graphEntities`, `graphRelations`, `graphCommunities`, and `activeGraphVersion`.
   - Enforce extraction budget caps in `geminiService` / `GraphIndexRun`.

### Phase 4 Acceptance Criteria
- [x] `incrementalGraphService.ts` + `datasetIngestionService.rollbackDocument()` remove exclusive chunk/document provenance, delete orphaned entities, and mark affected communities + ancestor hierarchy `isDirty = true`, with blue/green `graph_rag_active_version` swaps on `full_leiden` rebuilds.
- [x] `GET /api/doctor/rag/graph`, `GET /api/doctor/rag/entities/:id`, `POST /api/admin/rag/reindex`, and `GET /api/admin/rag/jobs/:jobId` enforce Doctor/Admin auth and return valid subgraph/entity/job payloads.
- [x] `AITelemetryLog.ragTelemetry` records per-stage GraphRAG metrics (`ragMode`, `routeMs`, `retrieveMs`, `buildMs`, `seedEntitiesCount`, `graphHopsUsed`, `abstained`) and `/api/status` exposes `graphEntities`, `graphRelations`, `graphCommunities`, and `activeGraphVersion`.
- [x] Integration tests (`phase12GraphPhase4Test.ts`) pass 14/14 assertions.

---

## Phase 5: Golden-Set Evaluation, A/B Benchmarking, CI Gate & Rollout

**Goal:** Prove quantitatively that GraphRAG beats the existing Hybrid RAG baseline on multi-hop and global clinical queries without regressing latency, faithfulness, or multilingual accuracy, then gate CI on the `Testing` branch.

### Features & Implementation Steps
1. **100+ Query Golden Benchmark Set (`server/src/tests/audit/graphRagBenchmarkDataset.ts`)**
   - Expand `ragBenchmarkDataset.ts` to **100+ verified queries**:
     - ~40% **Single-Fact / Lookup** (diseases, lab thresholds, specific remedy codes)
     - ~40% **Multi-Hop Relational** (symptom + comorbidity/pregnancy/vitals → Stage/State → Remedy + Contraindication + Investigation)
     - ~20% **Global / Thematic** (corpus-wide safety rules, cross-axis Electropathy principles, multi-system differentials)
     - Multilingual coverage (`en`, `hi`, `mr`, Hinglish) + out-of-scope **Abstention** traps (`expectAbstain: true`).
2. **A/B Evaluation Harness (`server/src/tests/audit/graphRagAccuracyBenchmark.ts`)**
   - Compares **Baseline (`ragService.hybridSearch` only)** vs. **GraphRAG (`local` / `global` / `drift`)** on:
     - **Recall@5** & **MRR**
     - **Multi-Hop Path Recall** (did retrieval surface all hops of the gold clinical path?)
     - **Citation Precision & Faithfulness** (zero ungrounded IDs; ≥ 90% supported claims)
     - **Abstention Accuracy** (100% abstention on fabricated/out-of-scope prompts)
     - **Latency (p50 / p95)** and **Token Cost per Query**
3. **Feature Flag & Safe Rollout (`USE_GRAPH_RAG`)**
   - Support `GRAPH_RAG_MODE=off | shadow | on` environment/platform setting (`PlatformSetting`):
     - `shadow`: runs GraphRAG asynchronously in background for comparison telemetry while serving verified baseline.
     - `on`: serves GraphRAG live with automatic fallback to `ragService.hybridSearch` / `knowledgeService` on graph failure.
4. **CI Gate on `Testing` (`.github/workflows/ci.yml`)**
   - Add Phase 0–5 GraphRAG tests and deterministic benchmark assertions to `server/package.json` (`npm run test:graphrag`) and CI workflow on `Testing`.

### Phase 5 Acceptance Criteria
- [x] GraphRAG outperforms Baseline on Multi-Hop Path Recall (**90.5%** vs **47.6%**, +42.9%) and Global Thematic Recall (**88.9%** vs **66.7%**, +22.2%) while boosting Single-Fact Recall@5 (**100%** vs **73.8%**) across the 108-query Golden Set (`graphRagBenchmarkDataset.ts` + `graphRagAccuracyBenchmark.ts`).
- [x] Faithfulness **96.1%** (≥ 90%), Citation Precision **99.1%** (≥ 95%), Abstention Accuracy **100%**, and `GRAPH_RAG_MODE` (`off | shadow | on`) rollout gate verified in `phase13GraphPhase5Test.ts` (11/11).
- [x] `cd server && npm run build` and `npm run test:graphrag` (Phases 0–5) pass cleanly and are wired into `.github/workflows/ci.yml`.

---

## Phase 6: GraphRAG Client UI, Interactive Explorer, Copilot Paths & Admin Ops Console

**Goal:** Expose the verified Knowledge Graph, multi-hop reasoning paths, retrieval mode selection, and Admin reindex/rollout governance directly in the Doctor and Admin web UIs on `feat/graph-rag`.

### Features & Implementation Steps
1. **Backend GraphRAG API Refinements (`server/`)**
   - **`clinicalCopilotService.ts` & `clinicalCopilotController.ts`**: Accept optional `ragMode` (`auto` | `local` | `global` | `drift`) across consultation and general knowledge endpoints (JSON and SSE streaming), emitting `ragModeUsed` and `graphPaths` in SSE `reference` events.
   - **`incrementalGraphService.ts`**: Fix async `inMemoryJobs` initial status (`running` instead of premature `completed`) and add `listIndexJobs()` for Admin run history (`GraphIndexRun` + in-memory fallback).
   - **`adminController.ts` & `adminRoutes.ts`**: Expose `GET /api/admin/rag/jobs` and allow persisting `graph_rag_mode` (`on` | `shadow` | `off`) via `PUT /api/admin/settings` (`PlatformSetting`).
2. **Client API & Type Contracts (`client/src/types.ts`, `client/src/services/api.ts`)**
   - Parse GraphRAG metrics (`graphEntities`, `graphRelations`, `graphCommunities`, `activeGraphVersion`) in `getSystemStatus()`.
   - Add `getRagSubgraph()`, `getRagEntityDetail()`, `adminTriggerRagReindex()`, `adminGetRagJobStatus()`, `adminListRagJobs()`, and optional `ragMode` parameter on AI queries.
3. **Interactive Knowledge Graph Explorer (`client/src/components/KnowledgeGraphExplorer.tsx` + `DoctorMedicalLibraryPage.tsx`)**
   - SVG interactive subgraph viewer + entity inspector panel inside `DoctorMedicalLibraryPage` (`Knowledge Graph` tab) with search query, hop-depth (`1`–`3`), entity-type legend (`Class I` vs `Class II-A`), verified relation paths, linked literature chunks, and Leiden communities.
4. **Copilot Reasoning Visualization & Status Bar (`client/src/components/ClinicalCopilotPanel.tsx`, `ServiceStatusBar.tsx`)**
   - Add retrieval mode selector (`Auto` | `Local` | `Global` | `DRIFT`), display verified multi-hop `graphPaths[]` & active `ragModeUsed` badge per assistant turn, and surface entity/relation counts in `ServiceStatusBar`.
5. **Admin Portal GraphRAG Governance (`client/src/components/AdminPortal.tsx`)**
   - In the AI Quality tab, add live GraphRAG metrics, `graph_rag_mode` rollout selector (`on` | `shadow` | `off`), Incremental vs Full Blue/Green Leiden Reindex triggers with job status polling, and recent `GraphIndexRun` job history.

### Phase 6 Acceptance Criteria
- [x] Doctor Medical Library includes an interactive Knowledge Graph Explorer querying `/api/doctor/rag/graph` & `/api/doctor/rag/entities/:id` with verified-only nodes, hop selector, and path chains.
- [x] Clinical Copilot UI displays `ragModeUsed` & expandable `graphPaths` and passes optional `ragMode` override to streaming/non-streaming endpoints.
- [x] Admin Portal manages `graph_rag_mode` rollout (`on` / `shadow` / `off`), triggers incremental/Leiden reindex jobs, and inspects recent job history.
- [x] Integration tests (`phase14GraphPhase6Test.ts` 10/10), `npm run test:graphrag`, `server` build, and `client` lint/build all pass cleanly.

---

## 4. Mapping to Existing Files in `server/`

| Existing File | Role in GraphRAG Integration |
| --- | --- |
| [schema.prisma](file:///c:/Projects/electro/server/prisma/schema.prisma) | Add `GraphEntity`, `GraphRelation`, `GraphChunkMention`, `GraphClaim`, `GraphCommunity`, `GraphCommunityReport`, `GraphIndexRun`. |
| [ragService.ts](file:///c:/Projects/electro/server/src/services/ragService.ts) | Keep `generateEmbeddingWithMeta` / `generateEmbeddingsBatch`, `hybridSearch` (used as dense+FTS branch & fallback), and extend `validateCitations()`. |
| [datasetIngestionService.ts](file:///c:/Projects/electro/server/src/services/datasetIngestionService.ts) | Hook `verifyAndPublishDocument()` and `rollbackDocument()` into incremental graph indexing & provenance cleanup. |
| [multilingualNlpService.ts](file:///c:/Projects/electro/server/src/services/multilingualNlpService.ts) | Power EN/HI/MR entity alias normalization and cross-lingual query expansion for entity linking. |
| [clinicalCopilotService.ts](file:///c:/Projects/electro/server/src/services/clinicalCopilotService.ts) | Call `graphRagService.retrieve()` (Router → Local/Global/DRIFT → Context Builder) in consultation & general knowledge modes; emit `graphPaths` in SSE `reference` event. |
| [geminiService.ts](file:///c:/Projects/electro/server/src/services/geminiService.ts) | Power structured entity extraction, community summarization, and map-reduce generation with existing PII redaction & budget tracking. |
| [stage1DualTableService.ts](file:///c:/Projects/electro/server/src/services/stage1DualTableService.ts) & [stage2MappingMatrixService.ts](file:///c:/Projects/electro/server/src/services/stage2MappingMatrixService.ts) | Provide deterministic verified core nodes/edges for Phase 0 seeding without LLM cost. |
| [index.ts](file:///c:/Projects/electro/server/src/index.ts) | Expose GraphRAG entity/relation/community counts in `/api/status`. |
