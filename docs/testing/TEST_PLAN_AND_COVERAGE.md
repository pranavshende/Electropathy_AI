# Test Plan & Coverage Matrix

| Suite | File | Scope & Assertions | Latest Verified Result |
| :--- | :--- | :--- | :---: |
| **Phase 1 Security & RBAC** | `server/src/tests/phase1SecurityTest.ts` | Legacy `410`, unauth `401`, pending/admin RBAC `403` | **`15 / 15 PASSED`** |
| **Phase 2 Patient Isolation** | `server/src/tests/phase2PatientIsolationTest.ts` | `PAT-YYYY-XXXX`, BMI, Doctor A/B `403`, AES-256 doc checksum | **`8 / 8 PASSED`** |
| **Phase 3 Consultations** | `server/src/tests/phase3ConsultationTest.ts` | Visits, immutability, follow-ups, anonymized admin analytics | **`10 / 10 PASSED`** |
| **Phase 4 AI Copilot** | `server/src/tests/phase4CopilotTest.ts` | Zero-PII redaction, red flags, `ai_draft`, pending extractions | **`12 / 12 PASSED`** |
| **Phase 5 Hybrid RAG** | `server/src/tests/phase5RagTest.ts` | 8 collections, abstention, citation check, ordinary `403` vs `canVerifyReferences` `200`, rollback | **`12 / 12 PASSED`** |
| **Phase 7 Baseline Eval** | `server/src/tests/phase7ClinicalEvalTest.ts` | 30-case clinical eval + 20-req RAG/DB burst | **`30 / 30 PASSED`** (`1,709 ms`) |
| **Redesign Full E2E** | `server/src/tests/audit/redesignE2ETest.ts` | Non-auto-verify default, reviewer toggle, SSE, draft conflict `409`, investigation ranges, plan reject, `%PDF-` reports, magic-byte block, consent gate, archive/restore, amendments, 24h recovery token, filtered reports & settings | **`35 / 35 PASSED`** |
| **Security & Recovery** | `server/src/tests/audit/securityAndRecoveryTest.ts` | `/readyz`, CORS/Helmet, SQLi, scripted `/JS` PDF block, AI outage + prompt-injection fallback, single-use token replay block, `EXPLAIN ANALYZE` (`198ms`) + checksum | **`8 / 8 PASSED`** |
| **Playwright Chromium UI** | `server/src/tests/audit/playwrightUiE2ETest.ts` | Chrome 158 real browser across 4 roles (Desktop `1440x900` + Mobile `390x844`), 6-item navs, Profile Menus, 8-tab patient profile, zero overflow, 0 console/page errors | **`16 / 16 PASSED`** |
| **100-User Load Benchmark** | `server/src/tests/audit/load100Benchmark.ts` | 100 concurrent VUs (300 requests, `0%` errors) + 5 live Gemini burst | **`300 / 300 OK`** + **`5 / 5 Live`** |
| **100-Case Clinical Eval** | `server/src/tests/audit/clinicalEval100Test.ts` | 10 categories (15+15+10+10+10+10+10+10+5+5) + RAG abstention + EN/HI/MR live Gemini | **`100 / 100 PASSED`** |
