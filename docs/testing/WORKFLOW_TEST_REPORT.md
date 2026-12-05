# Phase 2: End-to-End Workflow Test Report

> **Scope:** Complete 17-step Doctor-Exclusive CDSS clinical workflow + negative/boundary/concurrency/auth probes.  
> **Raw Evidence:** [raw_baseline_audit.json](file:///Volumes/Projects/Electropathy_AI/docs/testing/raw_baseline_audit.json) (Baseline) & [raw_post_fix_audit.json](file:///Volumes/Projects/Electropathy_AI/docs/testing/raw_post_fix_audit.json) (Post-Fix Verification)  
> **Test Runner:** [runComprehensiveAudit.ts](file:///Volumes/Projects/Electropathy_AI/server/src/tests/audit/runComprehensiveAudit.ts)

---

## 1. Workflow Execution Summary (`14/14` Post-Fix Workflow Scenarios Passed)

| ID | Workflow Covered | Expected Result | Post-Fix Actual Result | Duration (ms) | Status |
| :--- | :--- | :--- | :--- | :---: | :---: |
| `WF-01A` | Admin provisions verified Doctor account (`POST /api/admin/doctors`) | `201 Created` | `201` | 1,876 | **PASS** |
| `WF-01B` | Doctor Password + 2FA OTP login issues JWT + RefreshToken | `200` challenge + `200` verified | `200/200` (DB-persisted OTP in `otp_verifications`) | 3,814 | **PASS** |
| `WF-01C` | Patient password/OTP login & legacy patient chat blocked | `403 / 410 / 410` | `403/410/410` | 298 | **PASS** |
| `WF-02` | Doctor profile update changes `preferredLang` while ignoring `role: admin` escalation | `200`, `lang=hi`, `role=doctor` | `200`, `role=doctor` | 1,210 | **PASS** |
| `WF-03` | Doctor dashboard KPI initialization (`GET /api/doctor/dashboard`) | `200` + live numeric KPIs | `200` | 1,996 | **PASS** |
| `WF-04-NEG` | Empty patient `fullName` rejected (`POST /api/doctor/patients`) | `400 Bad Request` | `400` | 291 | **PASS** |
| `WF-04-06` | Doctor registers patient with history, allergies, medications & vitals (BMI calculation) | `201`, computed `BMI=27` | `201`, `BMI=27` | 4,314 | **PASS** |
| `WF-07` | Patient profile retrieval & non-destructive partial `PATCH` update (`city=Nagpur`) | `200 / 200`, `city=Nagpur` | `200/200` | 2,179 | **PASS** |
| `WF-08` | Consultation start & patient-specific AI context initialization | `201` + `consultationId` | `201` | 1,576 | **PASS** |
| `WF-09-12` | RAG-grounded DDx, 10-part `ai_draft` treatment plan, & `PendingExtraction` staging | `200`, `ddx=true`, `draft=true` | `200 ddx=true draft=true` | 3,107 | **PASS** |
| `WF-13-14` | AI message persistence, pending extraction Doctor confirm, follow-up & consultation report | `msgs>=2`, `200`, `201`, `200` | `msgs=2` | 6,751 | **PASS** |
| `WF-15` | **Live Gemini 2.5 Flash** Marathi (`mr`) General Knowledge generation | Non-empty Marathi response | `model=gemini-2.5-flash`, `latency=1615ms`, `chars=518` | 1,616 | **PASS** |
| `WF-16` | Admin dataset listing & pgvector system health (`GET /api/admin/datasets`, `/admin/health`) | `200` + `pgvector=enabled` | `200/200 pgvector=enabled` | 1,568 | **PASS** |
| `WF-17` | Refresh token rotation blocks replay (`401`) & logout revokes refresh tokens (`401`) | `200 / 401 / 200 / 401` | `200/401/200/401` | 2,506 | **PASS** |

---

## 2. Patient-Only Lockdown Verification
Verified at API and routing layers:
- `POST /api/auth/login` rejects non-doctor/non-admin accounts (`403`).
- `POST /api/auth/otp/request` and `POST /api/auth/otp/verify` return `410 Gone`.
- `POST /api/conversations/message` and `/api/patients/*` return `410 Gone`.
- `POST /api/doctor/chat` and `/api/doctor/patient-profiles*` now also return `410 Gone` (post-fix).
- Frontend UI renders Doctor-Exclusive Portal (`LoginModal` -> `DoctorDashboard` / `ConsultationDetailView` / `ClinicalCopilotPanel` / `AdminPortal`), with unused legacy patient wizard/chat components removed from `client/src/components/`.

---

## 3. Notes on Test Conditions
- **LLM Stubbing vs Live Verification:** During `WF-09-12` / `WF-13-14`, `geminiService.generateStructuredJson` was deterministically stubbed after running real PII redaction and real Hybrid RAG (`pgvector` + `tsvector`) so prompts and zero-PII enforcement could be inspected verbatim. Live Gemini execution was separately verified in `WF-15` (`gemini-2.5-flash`, 1,615 ms, 518 Marathi chars) and in the 5-VU live burst benchmark (`P95 = 4,625 ms`, 0% error).
- **Automated Frontend Browser E2E:** Playwright/Cypress browser automation was not executed (`playwright` binary is not installed in this environment); frontend quality was verified via `tsc -b`, `vite build`, `oxlint` (0 errors), and static route/component inspection.
