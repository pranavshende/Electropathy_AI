# Master Testing, Security, Performance & Production Readiness Plan

**Date:** December 5, 2026  
**Target System:** Electropathy AI — Doctor-Exclusive Clinical Decision Support System (CDSS)  
**Stack:** React 19 + Vite 8 + Express 5 + Prisma 7 + PostgreSQL (Supabase + `pgvector`) + Google Gemini API + BlackSMS 2FA

---

## 1. Scope & Environment Inventory

### Environment Capabilities & Constraints
- **Runtime:** Node.js `v26.14.0`, npm, TypeScript, `tsx`, `oxlint`, `psql`.
- **External Services:** Remote Supabase PostgreSQL (`ap-northeast-1` pooler port `6543` transaction / `5432` session), Google Gemini API (`GEMINI_API_KEY` configured in `server/.env`), BlackSMS (`SMS_PROVIDER=blacksms`).
- **Load / Browser Tools:** `k6`, `locust`, `artillery`, `autocannon`, and `playwright` are not installed in this environment. Concurrent HTTP load tests are executed using a Node.js asynchronous virtual-user harness (`server/src/tests/audit/loadBenchmark.ts`) against a live Express 5 server instance, while 2–4 hour endurance runs and 100-simultaneous external Gemini burst tests are scoped/documented as environmental/cost constraints.
- **Safety Constraint:** All tests use synthetic doctors, synthetic patients (`[TEST_*]`), and isolated transaction/cleanup hooks — zero destructive operations against production records.

---

## 2. Phase-Wise Execution Matrix

| Audit Phase | Deliverable | Execution Method | Target Acceptance Gate |
|---|---|---|---|
| **1. Codebase Analysis** | `SYSTEM_ARCHITECTURE_AUDIT.md` | Static inspection, dependency tree, `npm audit`, dead code trace | Complete architecture, API & DB inventory + P0–P4 defect list |
| **2. E2E Workflows (17 Flows)** | `WORKFLOW_TEST_REPORT.md` | Live Express + PostgreSQL HTTP test suite across positive/negative/boundary/concurrency cases | 100% critical workflow pass; 0 patient-portal access |
| **3. Security Audit** | `SECURITY_AUDIT_REPORT.md` | OWASP Top 10 / API Top 10 / LLM Top 10 automated exploit & regression suite + `npm audit` | 0 unresolved Critical/High vulnerabilities |
| **4. CIA Triad** | `CIA_TRIAD_ASSESSMENT.md` | Cross-doctor isolation, encryption, FK/transaction/race tests, DB/LLM downtime simulation | 0 cross-patient leaks; graceful degradation |
| **5. RAG & Clinical AI (100+ Queries)** | `RAG_EVALUATION_REPORT.md`, `CLINICAL_AI_SAFETY_REPORT.md` | 105-query synthetic clinical benchmark (`Precision@K`, `Recall@K`, `MRR`, abstention, citation accuracy) | Citation accuracy `100%`, abstention on unknown queries, 0 fake `%` |
| **6. Token Optimization & Cost** | `TOKEN_OPTIMIZATION_REPORT.md`, `AI_COST_ANALYSIS.md` | Real Gemini `usageMetadata` capture + before/after prompt compression, dynamic Top-K & General Knowledge caching | Measurable token & cost reduction with preserved clinical safety |
| **7. DB Performance** | `DATABASE_PERFORMANCE_REPORT.md` | `EXPLAIN ANALYZE` before/after indexing + synthetic scale benchmark (100–1,000 doctors, 10k–100k patients, 1M msg benchmark where feasible or isolated schema/projection) | Missing HNSW/GIN/composite indexes added; indexed lookup latency `< 50 ms` |
| **8. Concurrent Load (5–200 VUs)** | `LOAD_TEST_REPORT.md`, `100_CONCURRENT_USERS_REPORT.md` | Node HTTP virtual-user suite (`5, 10, 25, 50, 100, 150, 200` VUs) + mocked vs controlled AI concurrency | `< 1%` error rate, `< 500 ms` non-AI P95 at 100 VUs |
| **9. Scalability & Infra** | `INFRASTRUCTURE_SCALING_PLAN.md`, `DISASTER_RECOVERY_PLAN.md` | Pool sizing, single-instance vs multi-instance state audit (OTP/rate limiter), RTO/RPO analysis | Concrete 100 / 500 / 1,000 concurrent user architecture |
| **10–12. Frontend, CI/CD, Monitoring** | `PRODUCTION_READINESS_REPORT.md`, `BUG_TRACKER.md` | Vite bundle/lint/responsive audit, `.github/workflows/ci.yml`, correlation IDs, structured logs, `/readyz` | CI gating + observability verified |
