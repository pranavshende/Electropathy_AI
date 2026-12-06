# Electropathy AI — Master Implementation Plan

> **Program Objective:** Upgrade Electropathy AI from its current baseline (`52/85 Working`) into a verified, non-technical, secure, high-availability doctor-exclusive Clinical Decision Support & Patient Management platform ready for qualified clinical and operational sign-off.  
> **Non-Destructive Guarantee:** Preserve all existing database data, clinical records, and patient/consultation isolation; apply strictly additive schema evolutions with backward-compatible defaults.

---

## Phase Sequence & Scope Summary

| Phase | Title | Core Deliverables |
| :---: | :--- | :--- |
| **Phase 0** | Baseline Audit & Implementation Planning | Complete repo/schema/RAG inspection, live & local baseline metrics, 85-feature traceability matrix, architectural decisions |
| **Phase 1** | Auth, RBAC, Session & CORS Hardening | Strict Doctor/Admin isolation, session invalidation on password reset/suspension, CORS origin & error-header hardening |
| **Phase 2** | Navigation & Non-Technical UX Restructuring | Exactly **6** Doctor nav destinations + Profile Menu (`My Profile`, `Clinic Info`, `Language`, `Appearance`, `Security`, `Change Password`, `Sign Out`); **6** Admin nav destinations + Profile Menu; Patient History merged into Patient Profile (`8 tabs`); zero developer jargon / raw JSON in UI |
| **Phase 3** | Doctor Dashboard & Patient Management | Scoped clinic KPIs, separate `diet` & `sleep` fields, non-preselected clinical vs external-AI consent, Patient `Archive / Restore`, audited `ClinicalAmendment` history for corrections |
| **Phase 4** | Consultation Workspace, Autosave & Reports | Explicit `Approve` / `Modify` / `Reject` / `Save Draft` treatment review, Investigation urgency (`routine`/`urgent`/`immediate`) & results/ranges, debounced optimistic-concurrency Draft Autosave (`version`), authorized downloadable PDF/print reports |
| **Phase 5** | AI Assistant, Streaming, Feedback & Requests | SSE progressive AI streaming + Abort/Cancel + TTFT metric, readable editable Record Suggestion cards, persistent categorized Doctor AI feedback -> sanitized Admin view, Knowledge Improvement Requests |
| **Phase 6** | Secure Medical Report Analysis | Magic-byte MIME/PDF validation, anti-injection framing, structured lab extraction (`Report type`, date, measurements, units, ranges, flagged values, doctor confirm gate), report attachment inside Patient AI Assistant |
| **Phase 7** | Appointments & Medical Library Governance | Full `Appointments` lifecycle, `Medical Library` real pagination beyond page 1, restricted `canVerifyReferences` permission for reference approval, source/evidence disclaimers |
| **Phase 8** | Admin Operations (Non-Technical) | Explicit `autoVerify=false` doctor onboarding, expiring single-use password reset/activation links, reference metadata + `Rejected` filter + controlled version history, replace raw prompt editor with structured `AI Quality & Feedback`, real date-filtered `Reports` + Doctor activity trends, searchable `Activity & Security`, persisted `Platform Settings` |
| **Phase 9–12** | RAG/Token Optimization, Security, Availability & DB Perf | Prompt & context budgeting, cache invalidation on patient/library mutations, SQL/CSRF/SSRF/prompt-injection audit, graceful AI outage banner, DB query/index tuning & bundle splitting |
| **Phase 13–15** | 100 Concurrent User Load Test, Playwright E2E, Clinical Eval & Final Docs | Real 100-VU mixed workload benchmark + isolated real-provider AI burst limits, Chromium Playwright multi-role E2E suite, 100-case synthetic AI clinical evaluation dataset, final docs & verification report |

---

## Database Evolution Strategy (Additive & Rollback-Safe)

1. Every Prisma schema addition uses **nullable columns, safe `@default(...)` values, or new additive tables** (`clinical_amendments`, `knowledge_improvement_requests`, `platform_settings`) — zero `DROP TABLE`, `DROP COLUMN`, or destructive casts.
2. **Rollback Plan:**
   - Schema changes are backward-compatible with previous backend reads; rolling back backend deployment to git tag/commit `c6c366b` continues operating cleanly against the additive columns/tables.
   - Code rollback uses standard git revert / Render deploy rollback without touching historical clinical rows.
