# 09 — Backend, Database, Multilingual & API Audit

Technical audit of `server/src/` services, controllers, routes, Prisma schema, database persistence, API consistency, and multilingual architecture.

---

## 1. Backend Architecture & Database Persistence Findings

| Finding ID | Area | Current Implementation & Evidence | Technical Impact & Recommended Fix |
|---|---|---|---|
| **BE-01** | **DB Connection Outage & Ephemeral Memory Drift** | Remote Supabase PostgreSQL pooler hostname fails DNS (`ENOTFOUND`), tripping `server/src/db/circuitBreaker.ts` into 60s cooldown mode. `patientProfilingStore.ts`, `conversationService.ts`, and `patientService.ts` save to in-memory arrays/maps that **vanish on server restart**. | Restore reliable PostgreSQL hosting (or configure local clinic Postgres per `VISION-06`), persist all 8 `PatientProfile*` tables to Prisma, and display a visible DB Health Warning in Admin Overview (`ADMIN-09`) instead of failing silently. |
| **BE-02** | **Incomplete Prisma Sync in Profiling** | `patientProfilingService.ts:789-829` (`syncProfileToPostgres`) upserts only the top-level `PatientProfile` row to PostgreSQL! Child tables (`PatientSymptom`, `PatientMedicalHistory`, `PatientMedication`, `PatientAllergy`, `PatientLifestyle`, `PatientProfileObservation`, `PatientProfileHistory`) are written **only** to `patientProfilingStore.ts` RAM. | Add Prisma transactional writes for all 7 child models inside `patientProfilingService.ts` when DB is available, and hydrate `patientProfilingStore` from Postgres on startup/lookup. |
| **BE-03** | **1:1 `PatientProfile.userId` Constraint (`FLOW-07`)** | `schema.prisma:319` defines `userId String? @unique`. `PatientCase` allows multiple patients per `userId`, whereas `PatientProfile` restricts 1 user to 1 profile. | Remove `@unique` from `PatientProfile.userId`, add `relationship` (`self`, `child`, `parent`, `spouse`) and `isDefault` fields, and add `patientProfileId` FK on `PatientCase` & `Conversation` (`DOCTOR-03`). |
| **BE-04** | **Unused Database Models (`OtpVerification`, `PatientDocument`)** | `OtpVerification` (`schema.prisma:37`) is ignored (`otpService.ts:9` uses RAM `Map`). `PatientDocument` (`schema.prisma:93`) has zero upload endpoints or controllers. | Move OTP records into `OtpVerification` so OTPs survive server restarts/horizontal scaling; implement `/api/documents` multipart upload + `PatientDocument` persistence (`FLOW-05`). |
| **BE-05** | **Disconnected 6-Stage Engine & Prescriptions** | `stage1`–`stage6` services execute in `adminChatService.ts` and `adminController.ts:613`, returning transient JSON without saving prescriptions (`DOCTOR-05`) or linking to `PatientChatService` (`UI-05`). | Add `Prescription` model (`id`, `patientProfileId`, `doctorId`, `bottlesJson`, `modificationReason`, `status`, `createdAt`) with Doctor approval endpoints (`DOCTOR-05`, `DOCTOR-06`). |
| **BE-06** | **Broken Cascade Delete on Chat Deletion (`FLOW-08`)** | `conversationService.ts` sets `isDeleted: true` on `Conversation`, leaving `PatientSymptom`, `PatientMedication`, `PatientMedicalHistory`, `PatientProfileObservation`, and `PatientProfileHistory` records intact. | Implement transactional cascade removal of extracted profile items matching `sourceConversationId` when a patient deletes a conversation, followed by recomputing `primarySymptoms` and `completenessScore`. |
| **BE-07** | **Missing Pagination & Filtering** | `adminController.ts:340,382` return paginated JSON, yet `AdminPortal.tsx` does not wire pagination controls for `Conversations` or `Patient Cases`, and `AdminPortal` lacks `status` update endpoints for `PatientCase`. | Wire pagination & filters across all Admin/Doctor tables and add `PATCH /api/doctor/cases/:id/status`. |
| **BE-08** | **Duplicate Patient Context Loaders** | `patientContextService.ts` queries `PatientCase` while `patientProfilingStore.ts` queries `PatientProfile`. `patientChatService.ts:87` only reads `patientContextService.ts`, ignoring auto-extracted chat allergies/meds! | Unify `patientContextService` to aggregate `PatientProfile` + `PatientCase` + `Prescription` + `PatientDocument` (`DOCTOR-03`). |

---

## 2. Missing Backend APIs Required by Client Answers

| Endpoint Group | Endpoints Needed | Client Requirement |
|---|---|---|
| **Doctor Portal APIs** | `GET /api/doctor/dashboard` (new registrations + alerts), `GET /api/doctor/patients/:id/unified`, `POST /api/doctor/prescriptions`, `PATCH /api/doctor/prescriptions/:id`, `GET /api/doctor/patients/:id/compare-visits`, `POST /api/doctor/ai/feedback` | `DOCTOR-01`–`09`, `UC-01`, `UI-07` |
| **Assistant APIs** | `POST /api/assistant/walkin-patient`, `PATCH /api/assistant/cases/:id/assign`, `GET /api/assistant/queue` | `UC-06`, `UC-07` |
| **Patient Document & Booking APIs** | `POST /api/documents/upload` (Intake/Chat), `GET /api/documents/:id`, `GET/POST/PATCH /api/appointments` | `FLOW-05`, `UC-03` |
| **Patient Self-Profile & Family APIs** | `GET/POST /api/patients/profiles` (switch/create family member), `GET /api/patients/prescriptions` (Doctor-approved only) | `FLOW-07`, `UC-02` |
| **Admin Dataset, Prompt, Analytics & Approval APIs** | `POST /api/admin/datasets/upload` (Excel/CSV/PDF/JSON), `POST /api/admin/datasets/:id/approve`, `GET/PUT /api/admin/prompts`, `GET /api/admin/analytics/outcomes` (Cure % / Failure), `GET/POST /api/admin/approvals` | `ADMIN-06`–`09`, `DATA-06`, `DATA-08` |
| **Notifications API** | `GET /api/notifications`, `PATCH /api/notifications/:id/read` | `DOCTOR-08` |

---

## 3. Multilingual System Audit (`en`, `hi`, `mr`)

### Verified Strengths
* **NLP Language Engine (`server/src/services/multilingualNlpService.ts`):** Accurately handles 4-tier language precedence (explicit switch directive $\to$ Devanagari Hindi/Marathi markers $\to$ Romanized Hinglish/Marathi markers $\to$ user preference), cross-lingual organ/symptom synonym expansion, and Unicode tokenization.
* **Patient Portal i18n (`client/src/i18n/translations.ts`, `LanguageContext.tsx`):** Cleanly translates `LoginModal`, `Navbar`, `ChatHistoryView`, `PatientIntakeWizard`, `CaseHistoryList`, and `MedicalDisclaimer` across English, Hindi (`हिन्दी`), and Marathi (`मराठी`).

### Identified Multilingual Gaps
1. **Language Switcher UI (`UI-06`):** `Navbar.tsx:184-200` displays `EN | हिं | मरा` pills instead of a dropdown with full native script names (`English`, `हिन्दी`, `मराठी`).
2. **Backend Language Sync Missing (`FLOW-11`):** `LanguageContext.tsx:43-49` saves language switches to `localStorage` only, without calling `POST /auth/profile` to persist `preferredLang` in PostgreSQL for logged-in users.
3. **English-Only Admin & Doctor UIs:** `AdminPortal.tsx`, `AdminAIChatbot.tsx`, `PatientManagementView.tsx`, and `FourBottleProtocolCard.tsx` (`line 112` `"Count Cesare Mattei 4-Bottle Protocol"`) contain hardcoded English UI strings.
4. **English-Only Core Materia Medica (`DATA-05`):** `coreRemediesData.ts` (38 remedies) and `knowledgeData.ts` (8 protocols) are in English only; `symptomTaxonomy.ts` covers Hindi/Marathi synonyms for only **12** symptoms.
5. **Backend Error Messages Hardcoded in English:** `authController.ts`, `patientController.ts`, `conversationController.ts`, and `patientChatService.ts` return hardcoded English error strings instead of localized error codes/messages.
6. **Voice-to-Text Missing (`UI-08`):** No Hindi (`hi-IN`) / Marathi (`mr-IN`) speech-to-text microphone input exists in `ChatHistoryView.tsx`.
