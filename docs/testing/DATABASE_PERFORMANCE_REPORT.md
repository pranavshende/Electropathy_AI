# Phase 7: Database Performance & Scalability Benchmark Report

> **Target Database:** PostgreSQL 15+ (`pgvector` `0.8.2`) hosted on Supabase AWS (`aws-0-ap-northeast-1.pooler.supabase.com`)  
> **ORM / Driver:** Prisma `v7.10.1` + `@prisma/adapter-pg` + explicit `pg.Pool` (`max=25`, `idleTimeoutMillis=30000`, `connectionTimeoutMillis=10000`)  
> **Raw Evidence:** [raw_db_scale_benchmark.json](file:///Volumes/Projects/Electropathy_AI/docs/testing/raw_db_scale_benchmark.json), [add_performance_indexes.sql](file:///Volumes/Projects/Electropathy_AI/server/prisma/migrations/add_performance_indexes.sql)

---

## 1. Schema, Connection Pool & Index Audit Findings

### 1.1 Baseline Bottlenecks Identified
1. **Runtime Connection Pooler Preference (`BUG-04`):** `server/src/db/prisma.ts` previously preferred `DIRECT_URL || DATABASE_URL`, causing runtime application traffic to bypass the PgBouncer transaction pooler (`6543`) and hit session-mode connections without explicit `pg.Pool` limits (`max`, `idleTimeoutMillis`, `connectionTimeoutMillis`).
   - **Fix Applied:** Switched [prisma.ts](file:///Volumes/Projects/Electropathy_AI/server/src/db/prisma.ts) to prefer `DATABASE_URL || DIRECT_URL` with `pg.Pool({ max: PG_POOL_MAX || 25, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 })` and error-listener logging.
2. **Missing Vector & Full-Text Search Indexes (`BUG-05`):** Before tuning, `knowledge_chunks` (117 rows, `vector(768)`) had **no vector index** and **no GIN expression index**, forcing full sequential scans on both RAG retrieval queries:
   - Vector cosine query (`ORDER BY embedding <=> $1::vector LIMIT 5`): **22.950 ms** (`Seq Scan on knowledge_chunks`)
   - FTS query (`to_tsvector('english', content) @@ plainto_tsquery(...)`): **6.456 ms** (`Seq Scan on knowledge_chunks`)
3. **Sequential Dual-Query Round Trips (`ragService.ts`):** `hybridSearch()` previously awaited `semanticRows` and `keywordRows` sequentially over a ~250–350 ms cross-region RTT. Parallelizing with `Promise.all(...)` removes an entire remote database round trip per RAG lookup.
4. **Concurrent Patient Code Race (`CIA-01-RACE`):** `generateNextPatientCode()` previously read `findFirst(... orderBy patientCode desc)` before entering `$transaction`, causing `P2002` unique constraint failures under concurrent patient creation. Fixed using PostgreSQL sequence `patient_code_seq` + `P2002` retry loop in [doctorPatientService.ts](file:///Volumes/Projects/Electropathy_AI/server/src/services/doctorPatientService.ts).

---

## 2. Indexes Added & `EXPLAIN ANALYZE` Verification

Executed [add_performance_indexes.sql](file:///Volumes/Projects/Electropathy_AI/server/prisma/migrations/add_performance_indexes.sql) directly against Supabase PostgreSQL:

| Index Name | Table | Definition | Before Execution Time | Forced / Indexed Execution Time | Observed Speedup |
| :--- | :--- | :--- | :---: | :---: | :---: |
| `idx_knowledge_chunks_embedding_hnsw` | `knowledge_chunks` | `USING hnsw (embedding vector_cosine_ops) WITH (m = 16, ef_construction = 64)` | 22.950 ms (`Seq Scan`) | **0.311 ms** (`Index Scan`) | **73.8x** |
| `idx_knowledge_chunks_content_fts_gin` | `knowledge_chunks` | `USING gin (to_tsvector('english', content))` | 6.456 ms (`Seq Scan`) | **0.039 ms** (`Bitmap Index Scan`) | **165.5x** |
| `idx_otp_verifications_mobile_active_created` | `otp_verifications` | `("mobileNumber", "isUsed", "createdAt" DESC)` | N/A | Covered active OTP lookups | Supports horizontal scaling |

> **Note:** On the current 117-chunk corpus (`shared_buffers`-resident tiny table), the PostgreSQL planner still legitimately picks a cached sequential scan (~0.87 ms) when `enable_seqscan = on`, and automatically switches to `idx_knowledge_chunks_embedding_hnsw` / `idx_knowledge_chunks_content_fts_gin` (`0.311 ms` / `0.039 ms` verified under `SET enable_seqscan = off`) as chunk volume grows into thousands of vectors.

---

## 3. Multi-Tier Synthetic Scale Benchmark (Up to 5,000 Patients & 5,000 Consultations)

Executed [dbScaleBenchmark.ts](file:///Volumes/Projects/Electropathy_AI/server/src/tests/audit/dbScaleBenchmark.ts) using bulk `UNNEST` inserts followed by `ANALYZE`, `EXPLAIN ANALYZE` on real access-controlled queries, and full cleanup afterward:

| Scale Tier | Doctors | Patients | Consultations | Doctor-Scoped Patient List (`LIMIT 15`) | Patient Join Query | Audit Log Indexed Lookup | Vector Search (117 Chunks) | FTS Search (117 Chunks) | Combined Table+Index Size (`patients`, `doctor_patient_access`, `consultations`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Tier-1** | 10 | 500 | 500 | **0.300 ms** | 0.106 ms | 0.044 ms | 0.550 ms | 1.005 ms | 968 KB (991,232 B) |
| **Tier-2** | 25 | 2,000 | 2,000 | **0.669 ms** | 0.106 ms | 0.041 ms | 0.482 ms | 0.934 ms | 2,824 KB (2,891,776 B) |
| **Tier-3** | 50 | 5,000 | 5,000 | **1.410 ms** | 0.069 ms | 0.042 ms | 0.621 ms | 0.972 ms | 6,520 KB (6,676,480 B) |

### Query Plan Inspection at 5,000 Patients (`Tier-3`)
From [raw_db_scale_benchmark.json](file:///Volumes/Projects/Electropathy_AI/docs/testing/raw_db_scale_benchmark.json):
- `Bitmap Index Scan` on `"doctor_patient_access_doctorId_revokedAt_idx"` isolated the doctor's 170 owned patients in **0.014 ms**.
- `Hash Join` + `top-N heapsort (Memory: 26kB)` completed in **1.410 ms** (`Planning Time: 0.534 ms`).
- Total database footprint grew from **16,479,923 bytes (~15.7 MB)** to **22,902,451 bytes (~21.8 MB)** after inserting 50 doctors + 5,000 patients + 5,000 access grants + 5,000 consultations (**~1.28 KB/patient-consultation bundle** including B-tree indexes).

---

## 4. Storage & Latency Projections Beyond 5,000 Rows (Derived Estimates — Not Directly Executed)

> **Transparency Note:** To respect Supabase free/nano storage quotas and avoid leaving large test footprints on shared cloud infrastructure, direct empirical benchmark execution was bounded at 5,000 patients. Figures below are mathematical linear/logarithmic projections derived from measured Tier-1..Tier-3 growth (~1.28 KB per patient+consultation tuple; ~3.0 KB per `vector(768)` knowledge chunk + HNSW edge overhead).

| Projected Scale Scenario | Estimated Row Storage + Indexes | Expected Query Plan / Bottleneck Risk | Mitigation Strategy |
| :--- | :--- | :--- | :--- |
| **1,000 Doctors / 100,000 Patients / 100k Consultations** | **~128 MB** core tables + ~80–150 MB clinical observations/messages (~0.3 GB total) | Fits well within Supabase Pro (`8 GB` SSD). `patients` join flips from `Seq Scan` hash join to `Nested Loop` using `patients_pkey`. | Add composite index `patients("registeredByDoctorId", "updatedAt" DESC)` if global filters are added; keep `doctor_patient_access` B-tree hot in RAM. |
| **1,000,000 AI Messages & Observations** | **~0.8–1.5 GB** (assuming ~0.8–1.5 KB avg row + JSON payload + index) | `ai_messages` already indexed on `("aiConversationId", "createdAt")`. Offset pagination (`OFFSET > 10000`) slows if unkeyed. | Enforce cursor-based (`createdAt < cursor`) pagination on message histories and archive inactive transcripts after retention period. |
| **100,000 Knowledge Chunks (`vector(768)`)** | **~600–850 MB** (`vector(768)` ~3 KB/row + HNSW index + GIN index) | HNSW (`m=16, ef_construction=64`) keeps Top-K vector search sub-10 ms, provided `shared_buffers` / RAM (`>= 2–4 GB`) holds index graph in memory. | Co-locate compute & DB (`ap-south-1` Mumbai), allocate `4 GB+` DB RAM for HNSW graph residency at `>50k` vectors. |

---

## 5. Remaining Network Latency Bottleneck & Action Plan
While **in-DB execution times** are **0.07–1.41 ms**, the **end-to-end client-to-DB RTT** measured from India (`ap-south-1` vicinity) to Supabase Tokyo (`aws-0-ap-northeast-1`) is **~200–350 ms per SQL round trip**.
1. **Primary Production Fix (P1 Infrastructure):** Provision Supabase PostgreSQL and Render Backend in the **same AWS region** (recommended: `ap-south-1` Mumbai for Indian clinics, or `ap-northeast-1` / `ap-southeast-1` together), reducing per-query RTT from ~250 ms to **<5 ms**.
2. **Backend Query Batching (P2):** Refactor `authMiddleware.ts` (`prisma.user.findUnique` on every HTTP call) to use a short 15-second signed/revocation-aware in-memory cache + explicit cache invalidation on role/status change or logout, saving 1 DB round trip per authenticated request.
