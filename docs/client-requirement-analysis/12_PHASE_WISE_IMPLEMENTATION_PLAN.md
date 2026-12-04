# 12 — Phase-Wise Implementation Plan

Execution roadmap sequenced by clinical safety, security, architectural dependencies, and client priorities. *(Do not begin coding until client clarifies the items in `13_CLIENT_CLARIFICATION_QUESTIONS.md`.)*

---

## Phase 0 — Critical Security, Privacy & Database Foundation *(Week 1)*

| Task ID | Req IDs | Task Description | Technical Approach & Affected Files | Est. Effort |
|---|---|---|---|---|
| **P0-01** | `VISION-05`, `VISION-06` | Restore persistent PostgreSQL & configure on-premise DB + paid Gemini quota | Provision local/clinic PostgreSQL 16 (`server/.env`, `prisma/schema.prisma`), migrate schema, verify non-fallback persistence, configure paid Gemini API key. | 1d |
| **P0-02** | `ADMIN-02`, `SEC-01`, `SEC-02`, `SEC-05` | Harden authentication, remove hardcoded fallback passwords/keys & fix role escalation | Clean `authController.ts`, `adminController.ts`, `smsService.ts`, `tokenService.ts`, `userService.ts`; persist OTPs in `OtpVerification`; implement `401` auto-refresh in `client/src/services/api.ts`; tighten `rateLimiter.ts`. | 2d |
| **P0-03** | `VISION-03`, `DATA-02` | Block unvalidated SPG data & internal scores from Patient Chat | Filter `knowledgeService.ts` queries by `isApproved: true` & `verificationStatus: 'Verified'` for patients; strip `datasetMatchesCount` from patient response in `conversationController.ts`. | 0.5d |
| **P0-04** | `ADMIN-03`, `ADMIN-05` | Enforce strict Doctor vs. non-doctor Admin privacy boundary | Create `middlewares/doctorMiddleware.ts`; block `role: 'admin'` from reading raw medical chats/diagnoses or editing clinical observations; mask medical PII on admin summary routes. | 1.5d |
| **P0-05** | `UC-04`, `UC-08` | Remove `student` role & gate `researcher` role from V1 signup | Update `LoginModal.tsx`, `authController.ts:394`, `userService.ts:176`, `schema.prisma`. | 0.5d |

---

## Phase 1 — Core Roles, Doctor Dashboard & Unified Patient Model *(Weeks 2–3)*

| Task ID | Req IDs | Task Description | Technical Approach & Affected Files | Est. Effort |
|---|---|---|---|---|
| **P1-01** | `FLOW-07`, `DOCTOR-03` | Migrate schema to Family Multi-Profiles & Unified Patient Profile | Remove `@unique` on `PatientProfile.userId`; add `relationship`; link `PatientCase` & `Conversation` to `patientProfileId`; persist all 7 profiling child tables to Prisma (`patientProfilingService.ts`). | 3d |
| **P1-02** | `DOCTOR-01`, `DOCTOR-02`, `UI-03`, `UI-07` | Build dedicated Doctor Dashboard (`DoctorPortal.tsx`) with Left Sidebar & 2-Col Summary Sheet | Route `practitioner` to `/doctor` in `App.tsx`; build New Registrations & Urgent Red-Flag home screen, unified **2-column scrollable patient sheet**, and clinic-wide queue for Dr. Wandhare. | 4d |
| **P1-03** | `DOCTOR-05`, `DOCTOR-06`, `UC-02` | Build Interactive 4-Bottle Prescription Editor & Patient `My Records` Sync | Add `Prescription` model; add Accept/Edit/Reject + optional reason dropdown to `FourBottleProtocolCard.tsx` in Doctor view; update `CaseHistoryList.tsx` so patients see Doctor-approved prescriptions/advice only. | 3d |
| **P1-04** | `UC-06`, `UC-07` | Implement Clinic Assistant Role & Receptionist Desk | Add `role: 'assistant'`, `requireAssistantOrDoctor` middleware, `AssistantPortal.tsx` for walk-in registration, report upload, and Doctor assignment (blocking clinical edits/prescriptions). | 3d |
| **P1-05** | `FLOW-08` | Implement Cascade Deletion of Extracted Medical Facts | Update `conversationService.ts` & `patientProfilingService.ts` to purge linked symptoms/meds/history/observations matching `sourceConversationId` when a patient deletes a chat. | 1d |

---

## Phase 2 — AI Triage, Dataset Expansion & Self-Service Upload *(Weeks 4–5)*

| Task ID | Req IDs | Task Description | Technical Approach & Affected Files | Est. Effort |
|---|---|---|---|---|
| **P2-01** | `FLOW-04`, `FLOW-06`, `UI-05` | Implement 2–3 Question Multi-Turn Triage, Severity Flagging & Patient 4-Bottle Card | Add `triageStage` state to `patientChatService.ts` so vague/short queries ask 2–3 targeted questions first; wire `FourBottleProtocolCard` into `ChatHistoryView.tsx`; flag high-severity/red-flag chats into Doctor queue. | 3d |
| **P2-02** | `DOCTOR-04`, `DATA-04` | Add AI Chat Clinical Brief & Core-vs-SPG Side-by-Side Comparison | Generate concise 4-point clinical brief per conversation (`patientProfilingService.ts`); render dual-column Core vs. SPG table in `AdminAIChatbot.tsx` / Doctor Copilot. | 2d |
| **P2-03** | `DATA-01`, `DATA-03` | Expand Clinical Knowledge Base to 100+ Protocols & Safety Matrix | Ingest Dr. Wandhare's 100+ protocols + pregnancy/lactation, pediatric dosing, and RE/BE/GE/YE/WE contraindications into `coreRemediesData.ts` / DB & Stage 3 Safety Gate. *(Blocked on `DATA-09`)* | 4d |
| **P2-04** | `ADMIN-06`, `DATA-06`, `DATA-07`, `ADMIN-09` | Build Multi-Format Dataset Uploader (`Excel/CSV/PDF/JSON`) & Approval Queue | Install `multer`, `xlsx`, `csv-parse`, `pdf-parse`; build Admin upload wizard with column mapping, duplicate detection, preview, and mandatory Doctor approval before live publish. | 5d |
| **P2-05** | `ADMIN-07`, `ADMIN-09` | Build Admin Prompt Configurator & Approval Workflow for Delete/Export | Add `SystemPromptConfig` and `ApprovalRequest` models + Admin UI editors & approval queues. | 2d |

---

## Phase 3 — Patient Workflows: Report Uploads, Appointments & Outcome Analytics *(Weeks 6–7)*

| Task ID | Req IDs | Task Description | Technical Approach & Affected Files | Est. Effort |
|---|---|---|---|---|
| **P3-01** | `FLOW-05` | Lab Report / X-Ray Upload + AI Value Extraction | Add `multer` upload endpoint (`POST /api/documents/upload`) in Intake & Chat; integrate Gemini Vision/PDF extraction summary surfaced in Doctor's Patient Summary Sheet. | 3d |
| **P3-02** | `UC-03`, `DOCTOR-08` | Appointment Booking System (In-Clinic & Online) + Doctor In-App Notifications | Add `Appointment` & `Notification` Prisma models, Doctor slot manager, Patient booking modal, Assistant schedule desk, and Doctor Navbar notification bell. | 4d |
| **P3-03** | `ADMIN-08`, `DOCTOR-09` | Side-by-Side Visit Comparison & Cure % / Failure Outcome Analytics | Add clinical outcome tagging (`cured`, `improved`, `failed`) on Doctor follow-ups; build Doctor Visit Comparator UI and Admin Cure % / Failure reports dashboard. | 3d |

---

## Phase 4 — UI/UX Polish, Theme System & Voice Input *(Week 8)*

| Task ID | Req IDs | Task Description | Technical Approach & Affected Files | Est. Effort |
|---|---|---|---|---|
| **P4-01** | `UI-01`, `UI-03`, `UI-06` | Unified Light/Dark Theme Toggle, Left Sidebar & Native Language Dropdown | Refactor CSS tokens across `PatientManagementView.tsx`, `AdminPortal.tsx`, `FourBottleProtocolCard.tsx`; add dropdown (`English`, `हिन्दी`, `मराठी`) synced to `/auth/profile`. | 3d |
| **P4-02** | `UI-04`, `UI-08`, `UI-02` | Simplified Patient `ThinkingTimeline`, Hindi/Marathi Voice-to-Text & Final Branding | Add patient-friendly `ThinkingTimeline` copy; integrate Web Speech API (`hi-IN`, `mr-IN`) in `ChatHistoryView.tsx`; apply verified clinic branding & logo (`UI-02`). | 2d |

---

## Phase 5 — Clinical Accuracy Evaluation, Security Testing & Production Rollout *(Week 9)*

| Task ID | Req IDs | Task Description | Technical Approach & Affected Files | Est. Effort |
|---|---|---|---|---|
| **P5-01** | `VISION-04` | 50-Case EN/HI/MR Doctor Evaluation Harness (`>= 90%` Sign-off) | Build Doctor evaluation interface over 30–50 representative cases across English, Hindi, and Marathi; tune retrieval weights/prompts until Dr. Wandhare signs off `>= 90%`. | 3d |
| **P5-02** | `VISION-05`, `VISION-06` | Load Testing (1,000 patients/day), Security Pen-Testing & Local Server Deployment | Run automated regression, RBAC boundary tests (`securityTest.ts`), load tests, backup verification, and on-premise clinic deployment. | 3d |

**Total Estimated Engineering Effort:** **~8–9 Weeks (1 Full-Stack + 1 AI/Backend Engineer, or ~45–50 Engineering Days)**, subject to timely client dataset delivery (`DATA-01`/`DATA-09`) and clarification sign-off.
