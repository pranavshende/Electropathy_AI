# 13 — Phase-Wise Implementation Roadmap (Phases 0–7)

Detailed execution roadmap structured strictly into the 8 phases (`Phase 0` through `Phase 7`) specified for transforming Electropathy AI into a Doctor-Exclusive CDSS. *(Do not begin source-code modifications until client approves this plan and clarifies `15_CLIENT_CLARIFICATION_QUESTIONS.md`.)*

---

## Phase 0 — Requirement Reconciliation & Architecture Audit *(Current Phase — Completed in Docs)*
* **Scope:** Complete codebase/dataset audit, reconciliation of `Electropathy_Questions_and_Answers.xlsx` vs. Doctor-Exclusive directive, database/API design, and client clarification sign-off.
* **Key Tasks:** Present `15_CLIENT_CLARIFICATION_QUESTIONS.md` to Dr. Ashish Wandhare; confirm PostgreSQL hosting (`On-Premise` vs. `India VPC`), LLM PII redaction policy, optional Assistant role (`UC-06`), and knowledge source strategy (`DATA-01`/`DATA-09`).
* **Acceptance Criteria:** Client signs off on the Revised Requirements, clarified questions, and Phase 1–7 scope.

---

## Phase 1 — Authentication, Role Transformation & Patient Decommissioning *(Week 1)*
* **Goal:** Completely remove patient-facing authentication/UI and lock platform access strictly to verified Doctors & Administrators while preserving all legacy clinical records.
* **Tasks & Affected Files:**
  1. **Database & Non-Destructive Data Migration (`CDSS-01`, `CDSS-11`):** Update `server/prisma/schema.prisma` (`Doctor`, `Patient`, `DoctorPatientAccess`, `ConsentRecord`, `accountStatus`), write idempotent migration script preserving all `PatientCase`, `PatientProfile`, `Conversation`, and `Message` records, and mark legacy `patient`/`student` accounts inactive.
  2. **Remove Patient Auth & Security Hardening (`SEC-01`, `SEC-02`, `SEC-05`):** Clean `server/src/controllers/authController.ts`, `userService.ts`, `adminController.ts`, `smsService.ts`, `tokenService.ts`; remove patient OTP routes (`authRoutes.ts`); add `requireDoctor` middleware (`server/src/middlewares/doctorMiddleware.ts`); reject legacy `'patient'` tokens in `authMiddleware.ts`.
  3. **Remove Patient Routes & Admin Privacy Split (`ADMIN-03`, `ADMIN-05`):** Disable `/api/conversations/*` patient endpoints (`conversationRoutes.ts`, `patientChatService.ts`); split clinical endpoints out of `adminRoutes.ts`; mask medical PII in operational Admin views.
  4. **Frontend Auth & Shell Cleanup (`UC-04`, `FLOW-02`):** Replace patient `LoginModal.tsx` with Clinical Login; strip `student`/`researcher` signup options, `"Verified Patient"` badge, and patient bottom dock from `Navbar.tsx` and `App.tsx`; remove `ChatHistoryView` & `CaseHistoryList` patient shells; add `401` auto-refresh interceptor to `client/src/services/api.ts`.
* **Est. Effort:** 5 Engineering Days | **Dependencies:** Phase 0 Sign-Off & Live PostgreSQL Instance.
* **Testing Strategy:** `securityTest.ts` verifying `403` on all legacy patient tokens, Admin `403` on clinical records, zero public patient routes, and 100% legacy record count parity post-migration.

---

## Phase 2 — Doctor-Managed Patient Management System *(Week 2)*
* **Goal:** Enable Doctors to register, search, view, and manage longitudinal patient profiles, vitals, and clinical documents.
* **Tasks & Affected Files:**
  1. **Unified Patient CRUD & Access Guard (`CDSS-03`, `DOCTOR-02`, `DOCTOR-03`):** Create `server/src/controllers/doctorPatientController.ts` + `doctorPatientRoutes.ts` enforcing `verifyDoctorPatientAccess()` on every `:patientId` endpoint; auto-generate `PAT-YYYY-XXXX` codes.
  2. **Doctor Patient Registration & Vitals Form:** Refactor `PatientIntakeWizard.tsx` into non-mandatory `DoctorPatientRegistrationModal` capturing Demographics, optional History/Allergies/Meds, **Clinical Measurements (`ClinicalObservation`: BP, HR, Temp, SpO2, Height, Weight, Labs)**, and `ConsentRecord`.
  3. **Unified 2-Column Patient Profile & Timeline (`UI-07`, `DOCTOR-09`):** Refactor `PatientManagementView.tsx` into Doctor-scoped `PatientClinicalProfile.tsx` with single scrollable 2-column summary sheet, longitudinal timeline, and visit comparator.
  4. **Clinical Document Upload (`FLOW-05`):** Install `multer`, implement authenticated `/api/doctor/patients/:id/documents` + encrypted local storage (`MedicalDocument`), and add report viewer.
* **Est. Effort:** 5 Engineering Days | **Dependencies:** Phase 1.
* **Testing Strategy:** Integration tests verifying `DoctorPatientAccess` isolation, non-destructive history updates, and authenticated-only document streaming.

---

## Phase 3 — Consultation Management & Follow-Up System *(Week 3)*
* **Goal:** Implement patient-specific consultations, clinical documentation, confirmed diagnoses, official treatment plans, and follow-up tracking.
* **Tasks & Affected Files:**
  1. **Consultation Lifecycle APIs (`Section 8`):** Create `consultationController.ts` & `consultationService.ts` supporting `Consultation`, `ConfirmedDiagnosis`, `TreatmentPlan`/`TreatmentItem` (`Accept/Edit/Reject + Optional Reason`), `Investigation`, `FollowUp`, and Consultation Report export (`GET /report`).
  2. **Doctor Dashboard Live KPIs (`CDSS-02`, `DOCTOR-01`):** Implement `GET /api/doctor/dashboard` querying live authorized DB counts (Total Patients, Today's/Recent Consultations, Upcoming Follow-Ups, Pending Drafts, New Registrations) with zero hardcoded fallback numbers.
  3. **In-App Follow-Up Notifications (`DOCTOR-08`) & Outcome Tracking (`ADMIN-08`):** Add `Notification` table and consultation `outcomeStatus` (`improved`, `resolved`, `unchanged`, `worsened`) feeding anonymized outcome reports in `AdminPortal`.
* **Est. Effort:** 5 Engineering Days | **Dependencies:** Phase 2.
* **Testing Strategy:** Verify historical consultations/diagnoses are never overwritten on follow-up visits (`Section 7`); test Doctor approval state transitions.

---

## Phase 4 — AI Clinical Decision Support Copilot *(Weeks 4–5)*
* **Goal:** Transform chatbot into a Doctor-facing Dual-Mode CDSS with PII redaction, differential diagnosis, treatment drafting, and confirmation-gated extraction.
* **Tasks & Affected Files:**
  1. **PII Redaction Proxy & Paid Gemini Config (`CDSS-12`, `VISION-05`):** Wrap outbound Gemini calls in `geminiService.ts` with strict PII stripping (`[PATIENT_REF]`); configure paid API quota/retry handling.
  2. **Dual-Mode Clinical Copilot (`CDSS-04`, `CDSS-07`):** Build `clinicalCopilotService.ts` supporting **Patient Consultation Mode** (strictly bound to `doctorId + patientId + consultationId`) and **General Knowledge Mode** (zero PHI).
  3. **Structured Differential Diagnosis & Follow-Up Engine (`CDSS-05`, `FLOW-04`, `FLOW-06`):** Output structured JSON DDx cards (supporting/opposing findings, missing info, targeted follow-ups, investigations, clinical urgency/red flags, citations, uncertainty — zero fake %).
  4. **10-Part Treatment Advisor (`CDSS-06`, `UI-05`):** Generate structured treatment drafts separating **Evidence-Based Medicine** vs. **Traditional Electropathy** (`FourBottleProtocolCard` draft mode), keeping all plans Draft until Doctor confirmation.
  5. **Doctor-Confirmed Clinical Extraction (`CDSS-08`):** Refactor `patientProfilingService.ts` to stage extracted symptoms, meds, allergies, and labs as `pending_doctor_confirmation` rather than silently overwriting patient records.
* **Est. Effort:** 8 Engineering Days | **Dependencies:** Phase 3.
* **Testing Strategy:** Cross-patient isolation test (switching patients never leaks context); verify zero patient PII in outbound Gemini request payloads; verify unconfirmed extractions never mutate permanent history.

---

## Phase 5 — RAG & Knowledge Base Enhancement *(Weeks 6–7)*
* **Goal:** Build the 8-collection medical & Electropathy knowledge architecture with hybrid search, reranking, citation validation, and Admin dataset ingestion.
* **Tasks & Affected Files:**
  1. **8-Collection Schema & `pgvector` Setup (`CDSS-09`, `DATA-01`):** Enable `pgvector` in PostgreSQL; tag `KnowledgeDocument`/`KnowledgeChunk` across the 8 collections (Diseases, Symptoms, Criteria, Investigations, Guidelines, Electropathy Literature, Contraindications/Interactions, Emergency Red Flags).
  2. **Hybrid Semantic + BM25 Search, Reranking & Citation Validator:** Upgrade `knowledgeService.ts` with `pgvector` embeddings + Postgres `tsvector` RRF fusion + reranker + post-generation citation validator & knowledge abstention logic.
  3. **Dataset Curation & Safety Metadata (`DATA-02`, `DATA-03`):** Tag 60 SPG formulations as `Class II-B Traditional/Unvalidated` until Doctor review; ingest confirmed clinical protocols, pregnancy/pediatric rules, & drug-remedy interactions.
  4. **Admin Dataset Uploader & Prompt Governance (`ADMIN-06`, `ADMIN-07`, `ADMIN-09`, `DATA-06`):** Build multi-format batch ingestion (`.xlsx`, `.csv`, `.pdf`, `.json`) with preview, duplicate check, provenance metadata, Doctor verification gate before publish, and version rollback.
* **Est. Effort:** 8 Engineering Days | **Dependencies:** Client dataset/source confirmation (`DATA-09`, `DATA-05`, `DATA-07`).
* **Testing Strategy:** Retrieval recall/precision tests across all 8 collections; hallucinated citation injection test (verify validator catches fabricated codes/references).

---

## Phase 6 — UI/UX Transformation (3-Panel Workspace, Theme & Multilingual) *(Week 8)*
* **Goal:** Deliver the Doctor-focused 3-Panel Consultation Workspace, Left Sidebar navigation, Light/Dark theme system, and confirmed multilingual Doctor UI.
* **Tasks & Affected Files:**
  1. **Left Sidebar & Theme Toggle (`UI-01`, `UI-03`):** Unify Light/Dark CSS tokens across `DoctorPortal`, `ConsultationWorkspace`, `PatientClinicalProfile`, `AdminPortal`, and `FourBottleProtocolCard`.
  2. **3-Panel Desktop Consultation Workspace + Mobile Tabs (`CDSS-10`):** Build Left Panel (Patient Profile/History/Vitals), Center Panel (Dual-Mode AI Copilot + DDx + Pending Extractions), Right Panel (Notes + Provisional/Confirmed Dx + Investigations + Editable Treatment Plan + Follow-Up + Save/Print Report).
  3. **Admin Operational Separation & Multilingual Sync (`UI-06`, `ADMIN-03`):** Finalize non-clinical Admin portal (`Doctor Verification`, `Dataset Upload`, `System Health`, `Masked Audit Logs`, `Outcome Aggregates`); add full native-name language dropdown (`English, हिन्दी, मराठी`) synced to user profile.
* **Est. Effort:** 5 Engineering Days | **Dependencies:** Phases 2–5.
* **Testing Strategy:** Responsive viewport tests (`1440px` 3-panel desktop vs. `375px` 3-tab mobile), accessibility & theme contrast audit.

---

## Phase 7 — Comprehensive Testing & Production Readiness *(Week 9)*
* **Goal:** Clinical validation, security hardening, migration rehearsal, and production deployment readiness.
* **Tasks:**
  1. **Automated Full Regression (`npm test`):** Functional, API integration, RBAC (`patient` rejected `403`, `admin` blocked from clinical notes), and strict cross-patient isolation tests.
  2. **AI Clinical Evaluation (`VISION-04`):** Execute 30–50 sample clinical case suite with Dr. Ashish Wandhare grading DDx quality, investigations, citation accuracy, hallucination absence, emergency red-flag recall, and Evidence vs. Electropathy distinction (`>= 90%` benchmark).
  3. **Migration Dry-Run & Security/Load Audit (`VISION-05`, `VISION-06`):** Rehearse non-destructive data migration on production snapshot; load test 1,000 consultations/day; verify TLS, PII redaction, and automated encrypted DB + document backups.
* **Est. Effort:** 5 Engineering Days | **Dependencies:** Phases 1–6.
* **Total Estimated Effort (Phases 1–7):** **~41 Engineering Days (~8–9 Weeks)** for 1 Full-Stack + 1 AI/Backend Engineer *(plus external dataset authoring lead time if 100+ protocols are created from scratch)*.
