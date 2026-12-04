# 02 — Complete Codebase Audit

**Audit Method:** Full recursive file inventory (`client/`, `server/`, `project_Structure/`), static code inspection with exact line references, and runtime verification of dataset counts and build pipelines. No source files were modified.

---

## 1. Verified Technology Stack

| Layer | Actual Technologies (Verified from `package.json` & Source) | Notes / Absent Expected Stack |
|---|---|---|
| **Frontend Web** | React `19.2.8`, Vite `8.3.0`, TypeScript `~6.0.2`, Tailwind CSS `4.3.5`, `lucide-react` `1.59.0`, `react-markdown` `10.1.0`, `remark-gfm` `4.0.1` | **No `react-router-dom`** (uses `window.location` + React state in `client/src/App.tsx:22-37`). **No `i18next`** (custom context in `client/src/i18n/`). |
| **Mobile App** | **Not Implemented** | Only a mobile-responsive web SPA (`client/src/index.css` media queries). No React Native, Flutter, or Expo codebase exists. |
| **Backend API** | Node.js `v24.11.1`, Express `5.3.0`, TypeScript `7.0.2` (ESM), `tsx` `4.23.15` | **No `multer`**, **`xlsx`**, or **`pdf-parse`** installed (`server/package.json`). |
| **Database & ORM** | PostgreSQL (`pg` `8.23.1`), Prisma `7.10.1` (`@prisma/adapter-pg`), `server/prisma/schema.prisma` (20 models) | **No `pgvector`** extension or vector columns in `schema.prisma`. Remote Supabase DB currently unreachable (`ENOTFOUND`). |
| **AI & NLP** | Google Gemini REST API (`gemini-2.5-flash` primary, `gemini-robotics-er-2-preview` fallback) via `axios` `1.20.0`; custom TypeScript NLP & 6-stage convergence engine | **No embeddings API**, **no vector store**, **no BM25 library**, **no reranker**. |
| **Auth & Security** | `jsonwebtoken` `9.0.3`, `bcryptjs` `3.0.3`, `helmet` `8.3.0`, `cors` `2.8.6`, `express-rate-limit` `8.7.1`, BlackSMS HTTP API | OTP stored in memory (`Map`), not in Prisma `OtpVerification`. |

---

## 2. Frontend Inventory (`client/src/`)

| File | Responsibility | Audit Observations & Exact Line Evidence |
|---|---|---|
| `client/src/App.tsx` | Root shell, routing (`/` vs `/admin`), session hydration | Lines 22–37 check `/admin`, `?admin`, `#admin`. Lines 138–152 show identical `ChatHistoryView` + `CaseHistoryList` for ALL non-admin roles (`patient`, `practitioner`, `student`, `researcher`). |
| `client/src/components/Navbar.tsx` | Top capsule navigation, language pills, user menu | Lines 80–137 render `Consultations` and `Records` tabs on desktop (hidden on mobile via `.hide-on-mobile`). Lines 184–200 render compact pills `EN | हिं | मरा` instead of native-name dropdown. No notification bell or Light/Dark toggle. |
| `client/src/components/LoginModal.tsx` | Patient OTP/Password/Reset + Admin login portal | Allows choosing `userType` (`patient`, `practitioner`, `student`, `researcher`) during registration (lines 53, 394 in `authController.ts`). Includes one-click demo credential autofill buttons (`handleFillPatientDemo`, `handleFillAdminDemo`). |
| `client/src/components/ChatHistoryView.tsx` | Patient AI consultation chat & sidebar | Optimistic UI append (`executeSend`, lines 407–444), inline `ThinkingTimeline`, quick prompts, copy button. Missing: voice-to-text, file attachment, `FourBottleProtocolCard` rendering, PDF export. |
| `client/src/components/ThinkingTimeline.tsx` | 4-stage reasoning progress card | Lines 27–84 hardcode technical Electropathy stage strings (`Dual-Table Materia Medica`, `Count Mattei D1-D30`). Lines 93–118 simulate progress using a local `setInterval` (`900ms`, `2200ms`, `3600ms`), not real backend SSE progress. |
| `client/src/components/CaseHistoryList.tsx` | Records tab (`PatientCase` roster & detail modal) | Lines 22, 92–97 show slightly different title for `practitioner`, otherwise identical UI. Supports edit (`PatientIntakeWizard`) and `window.print()` (line 397). Shows unapproved `PatientCase` submissions (`status: 'submitted'`). |
| `client/src/components/PatientIntakeWizard.tsx` | 5-step clinical intake modal/form | Captures demographics, complaints, illness, past medical, lifestyle, and Electropathy temperament. Supports `window.print()` (line 235). Missing: document/lab upload UI. |
| `client/src/components/AdminPortal.tsx` | Admin command center (`/admin`) | Light theme (`#FFFFFF`). 7 tabs (lines 894–901): `overview`, `patients`, `ai-assistant`, `users`, `conversations`, `cases`, `audit`. Missing: dataset upload tab, prompt config, analytics charts, cure/failure reports, pagination on `conversations`/`cases`. |
| `client/src/components/PatientManagementView.tsx` | Auto-profiled patient roster & 8-tab modal | Uses dark slate Tailwind theme (`bg-slate-900/60`), clashing visually with `AdminPortal.tsx`. Uses an 8-tab modal (lines 444–533) rather than a 2-column scrollable summary sheet. |
| `client/src/components/AdminAIChatbot.tsx` | Practitioner clinical decision-support chat + Knowledge viewer | Wired to `POST /api/admin/chat`; renders `FourBottleProtocolCard`, missing info alerts, and safety alerts. Read-only `Knowledge Base` tab (line 72) with no upload/edit/approve controls. |
| `client/src/components/FourBottleProtocolCard.tsx` | Visual 4-bottle Option A / Option B card | Used only in `AdminAIChatbot.tsx`. Read-only; no Accept, Modify, Reject, or Save Prescription actions. |
| `client/src/components/MedicalDisclaimer.tsx` | Statutory medical disclaimer footer | Compact footer on login (`compact=true`), full footer on non-chat screens. Hidden when `isChatActive` is true in `App.tsx:155-157`! |
| `client/src/i18n/LanguageContext.tsx` & `translations.ts` | Centralized i18n dictionary (`en`, `hi`, `mr`) | Complete translations for patient screens (`common`, `navbar`, `hero`, `auth`, `pathways`, `disclaimer`, `chat`, `records`, `protocol`, `intake`), **but `AdminPortal`, `AdminAIChatbot`, and `PatientManagementView` are hardcoded in English**. `setLanguage` saves to `localStorage` only, not backend `POST /auth/profile`. |
| `client/src/services/api.ts` | Fetch-based REST client | Stores tokens in `localStorage` (`electropathy_token`, `electropathy_admin_token`, `electropathy_refresh_token`). **Does not implement automatic 401 token refresh** despite `/auth/refresh` existing on backend. |

---

## 3. Backend Inventory (`server/src/`)

| Layer | Files | Key Findings & Technical Debt |
|---|---|---|
| **Server Entry & DB** | `index.ts`, `db/prisma.ts`, `db/circuitBreaker.ts` | Startup non-blocking `SELECT 1` probe (`index.ts:54-63`). `dbCircuitBreaker` trips for 60s on `ENOTFOUND`/`XX000`, silently degrading DB reads/writes to non-persistent memory arrays. |
| **Routes & Middleware** | `routes/*.ts`, `middlewares/authMiddleware.ts`, `adminMiddleware.ts`, `rateLimiter.ts` | Only `authenticate` and `requireAdmin` (`req.user.role !== 'admin'`) exist. **No `requirePractitioner` or `requireAssistant` middleware.** Rate limiter (`100 req/15m`) protects only `/send-otp` and `/verify-otp`, leaving `/login`, `/admin/login`, and `/chat` unthrottled. |
| **Controllers** | `authController.ts`, `patientController.ts`, `conversationController.ts`, `adminController.ts`, `patientProfileController.ts` | `authController.ts:202,249-269` & `adminController.ts:46,70,74` contain hardcoded fallback passwords and dev-mode synthetic logins. `patientProfileController.ts` is mounted under `/admin` (`requireAdmin`), blocking `practitioner` users. |
| **Chat & AI Services** | `geminiService.ts`, `patientChatService.ts`, `adminChatService.ts`, `multilingualNlpService.ts`, `knowledgeService.ts` | `geminiService.ts:37-42` `sanitizeInput` only removes control chars. `patientChatService.ts` does not invoke `stage1`–`stage6` convergence or `FourBottleProtocolCard` data. `knowledgeService.ts` uses keyword scoring, not embeddings/BM25, and includes unvalidated SPG records in patient queries. |
| **Patient Profiling** | `patientProfilingService.ts`, `patientProfilingStore.ts`, `patientContextService.ts` | `patientProfilingService.ts` runs asynchronously via `setImmediate` (`patientChatService.ts:305`), deduplicates by `messageId`, and guards hypothetical queries—but `PatientProfile.userId` is `@unique` (1:1), cannot split family members, and only syncs core `PatientProfile` row to Postgres (symptoms/meds/timeline stay in `patientProfilingStore.ts` memory!). |
| **Convergence Engine** | `stage1DualTableService.ts` to `stage6ProtocolOptimizerService.ts` | Full deterministic 6-stage pipeline implemented and tested, but wired **only** to `AdminAIChatbot` (`adminChatService.ts`), not to patient chat or prescription persistence. |
| **Auth / Messaging / Audit** | `userService.ts`, `otpService.ts`, `tokenService.ts`, `smsService.ts`, `auditService.ts` | `otpService.ts` uses an in-memory `Map` instead of `OtpVerification` table. `smsService.ts` logs OTPs in plaintext and carries a hardcoded fallback API key. `tokenService.ts` uses default fallback JWT secret strings if env vars are absent. `auditService.ts` has no in-memory ring buffer during DB outage. |

---

## 4. Database Schema Inventory (`server/prisma/schema.prisma`)

20 Prisma models defined across 7 domains:
1. **Auth:** `User`, `OtpVerification` *(unused at runtime)*, `RefreshToken`
2. **Clinical Intake:** `PatientCase`, `PatientDocument` *(unused at runtime — no upload API/UI)*
3. **Chat:** `Conversation`, `Message`
4. **RAG Knowledge:** `KnowledgeDocument`, `KnowledgeChunk` *(no vector/embedding column)*
5. **Governance:** `AuditLog`
6. **v2026 Dual-Table:** `RemedyIdentity`, `SourceRegistry`, `CoreRemedyState`, `OrganActionRecord`, `RemedyMapping`
7. **Auto-Profiling:** `PatientProfile` (`userId @unique` — blocks family sub-profiles), `PatientSymptom`, `PatientMedicalHistory`, `PatientMedication`, `PatientAllergy`, `PatientLifestyle`, `PatientProfileObservation`, `PatientProfileHistory`

---

## 5. Automated Test Coverage Inventory (`server/src/tests/`)

12 TypeScript test scripts exist (`allApisTest.ts`, `chatbotVerificationTest.ts`, `electropathyRagTest.ts`, `functionalTest.ts`, `multilingualVerificationTest.ts`, `passwordAuthTest.ts`, `patientProfilingMasterTest.ts`, `securityTest.ts`, `stage1DualTableTest.ts`, `stage2MappingMatrixTest.ts`, `stage3And4Test.ts`, `stage5And6Test.ts`).
* **Limitation:** None of the tests measure clinical accuracy against doctor-graded cases (`>90%` requirement in `VISION-04`), and `package.json` `"test"` script exits with `"Error: no test specified"`.
* **Runtime Verification:** Client (`npm --prefix client run build`) and Server (`npm --prefix server run build`) compiled cleanly in the prior build cycle; `patientProfilingMasterTest.ts` passed 32/32 assertions using the rule-based fallback when Gemini hit free-tier `429` limits. Live end-to-end persistence to remote PostgreSQL could **not** be runtime-verified because the Supabase pooler hostname fails DNS resolution (`ENOTFOUND`).
