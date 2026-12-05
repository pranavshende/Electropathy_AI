# Phase 4: Confidentiality, Integrity & Availability (CIA Triad) Assessment

> **Assessment Basis:** Code inspection + runtime tests in [raw_post_fix_audit.json](file:///Volumes/Projects/Electropathy_AI/docs/testing/raw_post_fix_audit.json), [raw_load_benchmark.json](file:///Volumes/Projects/Electropathy_AI/docs/testing/raw_load_benchmark.json), and PostgreSQL telemetry.

---

## 1. Confidentiality Evaluation

| Control Domain | Observed Implementation | Verification Status | Gap / Action Required |
| :--- | :--- | :--- | :--- |
| **Doctor-Scoped Patient Access** | `DoctorPatientAccess` checked on all Phase 2–4 endpoints + legacy `/patients/search` & `/patients/:id/summary` post-fix. | **Verified** (`403/403/403`, `0` leaked rows) | None for API routes. |
| **PII Redaction Before External AI** | [piiRedactionService.ts](file:///Volumes/Projects/Electropathy_AI/server/src/services/piiRedactionService.ts) redacts patient name, phone, email, address before outgoing Gemini calls. | **Verified** (`piiLeaked=false` in `SEC-08-AI`) | Redact practitioner notes if free-text contains third-party contact details via regex fallback (already handles Indian phones/emails/Aadhaar/PAN). |
| **Cross-Patient Zero-PHI Caching** | `allowZeroPhiCache` in [geminiService.ts](file:///Volumes/Projects/Electropathy_AI/server/src/services/geminiService.ts) is **strictly blocked whenever `knownPii` is set** and enabled **only** in General Knowledge Mode (`patientId: null`). | **Verified** by code & test | Safe by design. |
| **Non-PHI Structured Logging** | [index.ts](file:///Volumes/Projects/Electropathy_AI/server/src/index.ts) logs `{ requestId, method, path, status, durationMs }` JSON without request bodies or patient identifiers. | **Verified** | Avoid `console.error(error)` printing raw payloads in sub-controllers during future cleanup. |
| **Data Encryption In Transit / At Rest** | Supabase PostgreSQL SSL + HTTPS API + AES encryption wrapper in `documentStorageService.ts`. | Partially Verified | Must configure non-default `JWT_SECRET`, `JWT_REFRESH_SECRET`, and `DOCUMENT_ENCRYPTION_KEY` in Render production secrets (`dev` defaults currently present in workspace `.env`). |
| **Indian Regulatory & Healthcare Privacy Context (DPDP Act, 2023)** | Explicit `ConsentRecord` table & `PendingExtraction` clinical verification gate exist in schema/workflows. | **Not Legally Certified** | Full DPDP Act, 2023 compliance requires formal Data Fiduciary notices, consent withdrawal/erasure workflows, DPA agreements with Supabase/Google AI, and legal DPO sign-off — **compliance is NOT claimed without legal audit.** |

---

## 2. Integrity Evaluation

| Integrity Check | Test / Mechanism | Outcome | Notes |
| :--- | :--- | :--- | :--- |
| **Concurrent `PAT-YYYY-XXXX` Creation (`CIA-01-RACE`)** | Parallel `Promise.all` `POST /api/doctor/patients` | **PASS** (Fixed!) | Baseline failed with `P2002` `400/201`. After adding `patient_code_seq` + `P2002` retry in [doctorPatientService.ts](file:///Volumes/Projects/Electropathy_AI/server/src/services/doctorPatientService.ts), concurrent registrations returned `201/201` with distinct codes `PAT-2026-0005` and `PAT-2026-0006`. |
| **OTP Single-Use & Concurrent Replay Prevention** | `prisma.otpVerification.updateMany({ where: { id, isUsed: false }, data: { isUsed: true } })` | **Verified** in code + `WF-01B` | Compare-and-set blocks replay across restarts/replicas. |
| **Transactional Patient & Consultation Writes** | `prisma.$transaction(...)` wraps patient + access grant + consent + history + baseline vitals. | **Verified** | Atomic rollback prevents orphan patients without `DoctorPatientAccess`. |
| **Pending Extraction Doctor Gate** | AI extracts symptoms/allergies into `PendingExtraction` (`status=pending`) — patient chart mutates only after Doctor confirmation (`confirm`). | **Verified** (`WF-09-12` & `WF-13-14`) | Prevents silent AI hallucination corruption of EHR records. |
| **Vector & Source Document Consistency** | Re-embedded 56 sparse/null rows so **117/117** `knowledge_chunks` share identical `gemini-embedding-001` `vector(768)` space; unapproved docs remain isolated (`isApproved=false`). | **Verified** (`{ total: 117, nulls: 0, sparse: 0 }`) | Ongoing ingestion via [datasetIngestionService.ts](file:///Volumes/Projects/Electropathy_AI/server/src/services/datasetIngestionService.ts) embeds on Doctor verification. |
| **Audit Trail & Traceability** | `AuditLog` captures Doctor/Admin mutations + HTTP `X-Request-Id` correlation header (`index.ts`). | **Verified** | Traceable end-to-end. |

---

## 3. Availability & Degradation Evaluation

| Failure Scenario | Observed / Tested Behavior | Recovery Mechanism | Gap |
| :--- | :--- | :--- | :--- |
| **Gemini API Offline / Rate-Limited** | Fallback chain tries `gemini-2.5-flash` -> `gemini-2.0-flash` -> `gemini-robotics-er-2-preview` (12s timeout), then **deterministic clinical fallback** in [clinicalCopilotService.ts](file:///Volumes/Projects/Electropathy_AI/server/src/services/clinicalCopilotService.ts). | Automatic in-process fallback returns grounded RAG + convergence assessment (`0%` crash). | Requires Paid Gemini tier in prod to prevent fallback frequency under high traffic. |
| **Database Unavailability / Pool Timeout** | `DatabaseCircuitBreaker` (60s cooldown) + `/readyz` probe (`503` when DB down, `200` when healthy). | `pg.Pool` (`max=25, connectionTimeoutMillis=10000`) + Render auto-restart on `/readyz` failure. | Direct DB failure simulation (killing Postgres) was not executed against shared Supabase cloud instance; circuit breaker & `/readyz` verified by unit behavior + live startup check. |
| **Process Crash / Rolling Deploy** | `SIGTERM`/`SIGINT` graceful shutdown closes HTTP server, drains `prisma.$disconnect()` & `pgPool.end()` before exit. | Zero dropped active connections during rolling deploys. | Requires `>= 2` backend replicas on Render/AWS for zero-downtime HA. |
| **High Concurrency Burst (Up to 200 VUs + Spike)** | **0.0% errors** across 1,405 load requests + 100-VU spike; heap bounded `~70–95 MB`. | Bounded memory & `pg.Pool`; P95 latency rises cleanly instead of crashing. | Needs co-located region (`ap-south-1`) to hold P95 < 1s under sustained 100-VU burst. |

### Proposed Reliability Targets (Contingent on DR Plan Execution)
- **Target RTO (Recovery Time Objective):** **< 15 minutes** (re-deploy stateless API container + point to promoted Supabase PITR snapshot).
- **Target RPO (Recovery Point Objective):** **< 5 minutes** (requires enabling Supabase Pro Point-in-Time Recovery / continuous WAL archiving; free/nano snapshots are daily = 24h RPO).
