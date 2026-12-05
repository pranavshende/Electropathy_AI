# Phase 5: RAG Pipeline Evaluation Report (105-Query Synthetic Clinical Benchmark)

> **Corpus Size Audited:** 117 chunks across all 8 clinical & Electropathy collections (`vector(768)` + `tsvector` English FTS)  
> **Benchmark Dataset:** [ragBenchmarkDataset.ts](file:///Volumes/Projects/Electropathy_AI/server/src/tests/audit/ragBenchmarkDataset.ts) (`105` synthetic queries: Emergency `12`, Contraindication `10`, Diseases `10`, Symptoms/Diagnostic/Investigations/Guidelines `12`, Electropathy Materia Medica & Remedies `31`, Multilingual HI/MR `12`, Ambiguous `8`, Out-of-Scope Abstention `10`)  
> **Raw Evidence:** [raw_baseline_audit.json](file:///Volumes/Projects/Electropathy_AI/docs/testing/raw_baseline_audit.json) vs [raw_post_fix_audit.json](file:///Volumes/Projects/Electropathy_AI/docs/testing/raw_post_fix_audit.json)

---

## 1. Critical Pipeline Defect Caught: Embedding Vector-Space Split

Database telemetry prior to optimization revealed why baseline Top-1 precision lagged (`64.9%`):

| Knowledge Collection | Total Chunks | Null Embeddings | Sparse Deterministic Vectors (Before Fix) | Dense `gemini-embedding-001` Vectors (Before Fix) | Unified `gemini-embedding-001` (Post-Fix) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `electropathy_literature` | 106 | 8 | 37 | 61 | **106 (0 null, 0 sparse)** |
| `emergency_red_flags` | 3 | 0 | 3 | 0 | **3** |
| `contraindications_interactions` | 2 | 0 | 2 | 0 | **2** |
| `clinical_guidelines` | 1 | 0 | 1 | 0 | **1** |
| `diagnostic_criteria` | 1 | 0 | 1 | 0 | **1** |
| `diseases_conditions` | 2 | 0 | 2 | 0 | **2** |
| `medical_investigations` | 1 | 0 | 1 | 0 | **1** |
| `symptoms_findings` | 1 | 0 | 1 | 0 | **1** |
| **Total Corpus** | **117** | **8 -> 0** | **48 -> 0** | **61 -> 117** | **117 (100% Consistent)** |

Because 48 chunks held sparse MD5 hashed vectors and 61 held dense `gemini-embedding-001` vectors while live queries used `gemini-embedding-001`, semantic cosine similarity on half the corpus had collapsed to `-0.02 .. +0.01`, forcing retrieval onto raw un-filtered OR-joined `ts_query` hits!

---

## 2. Optimizations Implemented in [ragService.ts](file:///Volumes/Projects/Electropathy_AI/server/src/services/ragService.ts)

1. **Unified Dense `gemini-embedding-001` Backfill (`117/117` chunks)** + `REINDEX INDEX idx_knowledge_chunks_embedding_hnsw`.
2. **PostgreSQL HNSW (`vector_cosine_ops`) + GIN (`to_tsvector('english', content)`) Indexes:**
   - In-DB Vector search dropped from `22.950 ms` (`Seq Scan`) -> **`0.311 ms`** (`Index Scan` / `0.621 ms` at 5k patient DB).
   - In-DB FTS search dropped from `6.456 ms` (`Seq Scan`) -> **`0.039 ms`** (`Bitmap Index Scan`).
3. **Parallel Query Execution (`Promise.all`):** Runs semantic pgvector and FTS GIN queries concurrently instead of sequentially.
4. **In-Memory Query Embedding Cache (`MAX_EMBED_CACHE=500`)** + raised Gemini embedding timeout to `6000 ms` with 3-strike circuit breaker.
5. **Stopword Stripping + Whole-Word Lexical Scoring + Calibrated Collection Priority + Abstention Gate:**
   - Removed English stopwords (`in`, `of`, `with`, `is`) from `to_tsquery`.
   - Replaced substring `.includes()` with whole-word `wordSet.has(t)` matching (eliminating `"dom"` matching `"abdominal"` and `"react"` matching `"reaction"`).
   - Recalibrated `collectionBoost` (`1.06` max instead of `1.375`) so non-emergency queries (e.g. `140/90` Hypertension criteria or `S1`/`C10` Electropathy remedies) are not crowded out by unrelated high-priority chunks.
   - Strengthened abstention gate (`lowSemanticConfidence < 0.56` or zero whole-word clinical overlap `< 0.78`).

---

## 3. Before vs After Benchmark Results (`105` Queries)

| Metric | Baseline (Before Fix) | Post-Fix & Backfill | Delta |
| :--- | :---: | :---: | :---: |
| **Evaluated In-Scope Queries** | 94 | 94 | — |
| **Precision@1** | `64.9%` | **`85.1%`** | **+20.2%** |
| **Recall@5** | `91.5%` | **`94.7%`** | **+3.2%** |
| **Mean Reciprocal Rank (MRR)** | `0.760` | **`0.893`** | **+0.133** |
| **Out-of-Scope Abstention Accuracy (`10` queries)** | `80.0%` (`8/10`) | **`90.0%` (`9/10`)** | **+10.0%** |
| **Citation Integrity (`validateCitations`)** | `100.0%` | **`100.0%`** | Maintained |
| **RAG End-to-End P50 Latency (uncached queries)** | `717 ms` | **`695 ms`** | -22 ms (mainly external embed API + Tokyo RTT) |
| **RAG End-to-End P95 Latency** | `866 ms` | `914 ms` | Bounded sub-1s |

### Remaining Observed RAG Edge Cases
- **1/10 Out-of-Scope Abstention Miss (`Q105`: `"orchestral timpani tuning pedal mechanism"`):** `gemini-embedding-001` yielded relatively high cosine similarity while a general clinical keyword matched in BM25. For general non-medical queries, LLM system instruction also acts as secondary domain guardrail, and raising `noWholeWordMatch` threshold slightly above `0.78` or requiring `matchedUserWords >= 1` for English queries can close that last edge case.
- **Residual ~5% Recall Gap (`5/94`):** A small set of niche legacy Electropathy remedy aliases (`V1`, `Ven1`) had sparse text tokens relative to broader clinical descriptions; enriching `metadata.aliases` and chunking long paragraphs with overlap (`~15%`) will further lift recall.
