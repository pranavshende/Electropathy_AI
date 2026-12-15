# ElectropathyAI phase-wise development plan

Dec 14, 2026 · @Hitesh Warhate (Updated after full codebase review on `Testing` branch)

## Summary

The 10 requested changes and the 3 Main Vision pillars fit into **8 phases**, ordered so quick branding/session/access wins ship first, clinical and multilingual foundations follow, and subscriptions + the native mobile app are built on a stable, accurate web product. Every phase runs on a branch off `Testing`, merges back to `Testing`, and ends with checkable acceptance criteria.

**Main Vision pillars driving the roadmap:**

- **Handy**: fewer clicks, persistent login across the whole website and basic UI, quick AI access from the Doctor Dashboard, mobile-first ergonomics, and a dedicated mobile app.
- **Accuracy = 100% for remedy**: deterministic Stage 1–6 Electropathy protocol logic backed by verified citations, Main vs Supportive remedy clarity per bottle, doctor feedback-driven data acquisition, and a CI-gated clinical accuracy benchmark targeting 100% concordance against a senior-doctor-verified gold standard. (Note: "100%" is the quality target enforced against verified test cases and safety gates, alongside clinician-in-the-loop verification—never an unsupervised guarantee.)
- **Multilingual (AI Chatbot / patient response + bilingual forms)**: English, Hindi, and Marathi (plus extensible regional languages) across form labels & inputs (both options available while filling), AI Copilot responses, and patient-facing treatment instructions/replies.

| # | Requested change | Phase |
| --- | --- | --- |
| 1 | Rename hero (`Next Era of Medical Doctor & Clinic Portal` -> `ElectropathyAI`) | 1 |
| 2 | Stay logged in after login (basic UI & whole website) | 1 |
| 3 | Doctor Dashboard AI Assistant upgrade | 3 |
| 4 | Mobile application (Android & iOS) | 8 |
| 5 | Multilingual (Regional language) — keep both options while filling forms + patient response | 2 |
| 6 | Keep it handy | 3 |
| 7 | Main remedy and supportive remedy in each bottle | 4 |
| 8 | Remove pending approval | 1 |
| 9 | Google Ads (subscription-based) | 7 |
| 10 | Feedback-based remedy data acquisition | 5 |

Phase 6 (remedy accuracy benchmark & regression gate) delivers the **"Accuracy = 100% for remedy"** vision alongside Phase 4 and Phase 5.

## Current state (Verified on `Testing` branch)

Reviewed against the repository source (`client/`, `server/`, `docs/CLIENT_DEMO_WALKTHROUGH.md`, `Electropathy_AI_Demo_Walkthrough (1).md`, and `docs/architecture/MOBILE_PARITY_NOTES.md`). Note: `node_modules` are not yet installed in this freshly cloned workspace, so `npm run build` / `lint` / tests were not executed locally yet; `.github/workflows/ci.yml` only triggers on `main` and `master`, so pushes to `Testing` are currently unchecked.

**Existing Stack**

- **Client**: React 19 + Vite 8 SPA, translations in `client/src/i18n/translations.ts` (`en`, `hi`, `mr`), API client in `client/src/services/api.ts`, clinical workspace in `client/src/App.tsx` and `client/src/components/`.
- **Server**: Express 5 + Prisma 7 (`server/prisma/schema.prisma`, `prisma.config.ts`) on PostgreSQL with `pgvector`, Gemini LLM (`geminiService.ts`), hybrid RAG (`ragService.ts`), and BlackSMS 2FA OTP (`otpService.ts`). Note: `server/prisma/migrations/` only contains `add_performance_indexes.sql` (no full Prisma migration history yet), and `server/package.json` includes `xlsx@^0.18.5` for dataset uploads.
- **Remedy Engine**: Deterministic Stage 1–6 pipeline (`server/src/services/stage1DualTableService.ts` through `stage6ProtocolOptimizerService.ts`), outputting a Count Cesare Mattei 4-Bottle Protocol rendered by `client/src/components/FourBottleProtocolCard.tsx`.

**Codebase findings tied to requested changes**

| Change | What the code does today |
| --- | --- |
| 1. Hero rename | `client/src/i18n/translations.ts` sets `hero.title1` to `'Next Era Of Medical'` (`en` line 76), `'चिकित्सा क्षेत्र का नया युग'` (`hi` line 179), `'वैद्यकीय क्षेत्रातील नवे पर्व'` (`mr` line 282). Immediately below it, `client/src/components/LoginModal.tsx` (lines 254–256) renders `{tr('Doctor & Clinic Portal', 'डॉक्टर और क्लिनिक पोर्टल', 'डॉक्टर आणि क्लिनिक पोर्टल')}`. `client/index.html` (line 14) still has `<title>Electropathy AI \| Clinical Decision Support &amp; Patient Portal</title>`. |
| 2. Stay logged in | `server/src/services/tokenService.ts` issues a 15-minute access token and 7-day refresh token, revoking the old refresh token immediately on rotation without a grace window. `client/src/App.tsx` (`checkAuth`, lines 92–111) calls `api.logout()` on *any* `getMe()` failure or exception (revoking tokens even on cold start or transient 5xx/network errors). `client/src/services/api.ts` (`tryRefreshSession`, lines 48–66) clears `localStorage` tokens on any non-OK refresh response and lacks cross-tab coordination (two tabs refreshing at once invalidate each other). Every login also requires SMS 2FA OTP with no "Trust this device" option. |
| 3. Doctor Dashboard AI Assistant | `client/src/components/DoctorDashboard.tsx` (lines 380–411) only renders a static card with a `Start conversation` button that navigates away to the `ai_assistant` tab (`DoctorAiAssistantPage.tsx`), plus a list of recent AI threads. There is no inline/docked AI assistant or 1-click patient-context chat on the dashboard itself. |
| 4. Mobile application | `docs/architecture/MOBILE_PARITY_NOTES.md` explicitly marks native iOS/Android apps (`FEAT-084`) out of scope. No Capacitor/React Native project or PWA manifest/service worker exists in `client/public/`. `ClinicalSidebar.tsx` uses a slide-over drawer on mobile rather than a bottom tab bar. |
| 5. Multilingual & dual-option forms | `tr(en, hi, mr)` renders only *one* language at a time based on the active toggle; forms (`DoctorPatientRegistrationModal.tsx`, `PatientClinicalProfile.tsx`, `ConsultationDetailView.tsx`) do not show English + regional language side-by-side or offer a per-field English/regional input & transliteration toggle. `Patient` in `schema.prisma` has no `preferredLanguage` field. **Critical gap**: `server/src/utils/pdfGenerator.ts` (`escapePdfText`, lines 6–18) replaces all non-ASCII characters (`[^\x20-\x7E]`) with `'?'`, which strips Hindi/Marathi Devanagari text from exported PDFs. |
| 6. Keep it handy | Reaching patient-scoped AI Copilot from the dashboard requires multiple clicks across tabs/modals. No "Quick Consult" single-screen flow, no voice-to-text input in `ClinicalCopilotPanel.tsx`, and no PWA home-screen install. |
| 7. Main & supportive remedy in bottle | In `stage6ProtocolOptimizerService.ts`, `ProtocolBottleItem.remedies` has no `remedyType: 'main' \| 'supportive'` field; Bottles 1 and 4 only pick 1 remedy each (lines 204, 322), while Bottles 2 and 3 pick up to 2 remedies with identical generic `role` strings. `FourBottleProtocolCard.tsx` lists remedies flatly without Main vs Supportive grouping. `TreatmentItem` in `schema.prisma` lacks `bottleNumber` and `remedyRole`, and `ConsultationDetailView.tsx` (`handleAdoptProtocol`, lines 229–238) collapses each bottle's remedies into one comma-joined `remedyCode` string. |
| 8. Remove pending approval | Three "pending" flows exist: (a) **Doctor account approval** — `userService.createDoctorByAdmin` defaults `verificationStatus = 'pending'` unless `autoVerify === true`, and `App.tsx` (lines 174–252) blocks unverified doctors with `"Doctor Account Awaiting Verification"`; (b) **Medical Library datasets** (`pending_review` until a `canVerifyReferences` doctor reviews); (c) **AI chart extractions** (`PendingExtraction` waiting for doctor `Confirm`). |
| 9. Google Ads (Subscription) | No `Plan`, `Subscription`, billing/usage quota, payment gateway, or Google AdSense/AdMob integration exists in `schema.prisma`, `server/`, or `client/`. |
| 10. Feedback-based remedy acquisition | `AIRecommendation` (`schema.prisma`, lines 199–220) stores `doctorFeedback`, `feedbackCategory`, and `feedbackReason`, and `Consultation.outcomeStatus` tracks `'ongoing' \| 'improved' \| 'resolved' \| 'unchanged' \| 'worsened'`, but nothing aggregates clinical outcomes or feeds them back into Stage 1–5 remedy convergence or curated knowledge entries. |

**Security & reliability bugs found during review (fix in Phase 1)**

1. `POST /api/auth/profile` (`authController.ts`, lines 307 & 330–347) accepts a `password` field and hashes/updates it without checking `currentPassword` or revoking active refresh tokens (`POST /api/auth/change-password` already enforces both). Remove `password` handling from `updateProfile`.
2. `authController.ts` (lines 159 & 284) and `otpService.ts` (line 76) return `devOtp` whenever `NODE_ENV !== 'production'`. If a staging/production server runs without `NODE_ENV=production`, 2FA is exposed in the API response. Gate `devOtp` strictly on `NODE_ENV !== 'production' && process.env.ALLOW_DEV_OTP === 'true'`.
3. `otpService.ts` (`verifyOtp`, lines 125–132) increments wrong `attempts` via read-then-write, allowing concurrent guesses to bypass `MAX_ATTEMPTS = 10`. Switch to atomic `{ increment: 1 }` with a `where: { attempts: { lt: MAX_ATTEMPTS } }` guard.
4. `tokenService.ts` (`verifyAndRotateRefreshToken`, lines 124–128) checks `user.isActive` and decommissioned roles, but does not block `user.accountStatus === 'suspended'` or `doctorProfile.verificationStatus === 'suspended'` from minting new tokens on refresh.

## Phase-wise roadmap

Each phase is implemented on a feature branch off `Testing`, verified against its acceptance criteria, and merged back to `Testing`. Phases 1–3 can be parallelized after Phase 1's CI/auth base; Phases 4–6 build sequentially; Phases 7 and 8 ship on top of the stabilized web product.

| Phase | Scope | Size | Depends on |
| --- | --- | --- | --- |
| 1 | Quick wins: ElectropathyAI branding, stay logged in across whole site, remove pending approval, security fixes, CI on `Testing` | S | none |
| 2 | Multilingual forms (English + regional labels & dual input), patient-response copy & Devanagari PDF fix | M | none |
| 3 | Handy doctor workflow, Dashboard docked AI Assistant, voice input & PWA | M | 1 |
| 4 | Main and supportive remedy per bottle (engine, UI, saved treatment plan & PDF) | M | none |
| 5 | Feedback-based remedy data acquisition & outcome loop | L | 4 |
| 6 | Remedy accuracy benchmark & CI regression gate (targeting 100%) | M | 4, 5 |
| 7 | Subscription plans, Indian payment gateway & policy-safe Google Ads | L | 1 |
| 8 | Dedicated mobile application (Android & iOS) | L | 1, 2, 3 |

---

### Phase 1: Branding, Persistent Login, Remove Pending Approval & Security Fixes

Goal: Replace the landing hero with **ElectropathyAI**, keep users logged in seamlessly across the basic UI and whole website, remove the blocking doctor pending-approval gate, and patch auth bugs.

1. **Rename Hero to ElectropathyAI (Change 1)**
   1. Update `hero.title1` in `client/src/i18n/translations.ts` (`en`, `hi`, `mr`) to `ElectropathyAI` (or `इलेक्ट्रोपैथी AI` / `ElectropathyAI` per final brand preference—see Open Questions).
   2. Update `client/src/components/LoginModal.tsx` (lines 254–256) so `Next Era Of Medical` + `Doctor & Clinic Portal` becomes the single clean `ElectropathyAI` headline (removing the old `Doctor & Clinic Portal` subtitle or moving it to the subtle eyebrow label above).
   3. Update `client/index.html` `<title>` and meta description to remove the discontinued `Patient Portal` wording.
2. **Stay Logged In Across Basic UI & Whole Website (Change 2)**
   1. In `client/src/App.tsx` (`checkAuth`), only clear session / log out on explicit `401`/`403` (or `ACCOUNT_SUSPENDED`). On network errors, timeouts, or `5xx` (e.g., server restart/cold start), preserve local tokens, keep the authenticated shell active or show a non-destructive "Reconnecting..." banner, and retry.
   2. In `client/src/services/api.ts` (`tryRefreshSession`), do **not** call `clearTokens()` on network errors or `5xx` responses; only clear tokens when `/auth/refresh` returns `401`/`403`.
   3. Fix multi-tab refresh races using `navigator.locks` (with `BroadcastChannel` / `localStorage` fallback), re-reading the latest refresh token after acquiring the lock.
   4. In `server/src/services/tokenService.ts`, extend refresh token lifetime from 7 days to 30 days (sliding on rotation) and allow a short 20–30 second grace window for a just-rotated refresh token so concurrent requests don't trigger false logouts.
   5. Add **"Keep me signed in / Trust this device for 30 days"** on the 2FA OTP screen (`LoginModal.tsx` + `authController.ts`): store a server-signed HttpOnly/device trust token so returning logins on the same device skip repeated SMS OTPs until expiry or password change.
3. **Remove Pending Approval (Change 8)**
   1. Default `autoVerify` to `true` in `adminController.createDoctor` and `userService.createDoctorByAdmin` so newly provisioned doctors start with `verificationStatus = 'verified'` and `accountStatus = 'active'`.
   2. Remove the blocking `"Doctor Account Awaiting Verification"` screen in `client/src/App.tsx` (lines 195–252) for `pending` doctors while preserving the `suspended` lockout screen.
   3. Clean up pending-doctor clutter on the Admin overview/quick actions (keep `suspended` / `verified` management intact). Confirm in Open Questions whether dataset `pending_review` or AI `PendingExtraction` should remain untouched as safety gates.
4. **Security & CI Fixes**
   1. Apply the 4 auth fixes listed in Current State (`updateProfile` password removal, `ALLOW_DEV_OTP` flag, atomic OTP attempts, suspended check on refresh).
   2. Add `Testing` to push/PR branches in `.github/workflows/ci.yml`.

**Acceptance:**
- [x] Landing hero displays `ElectropathyAI` cleanly across `en`, `hi`, and `mr` with no leftover `Next Era Of Medical` or `Patient Portal` title.
- [x] Reloading any page while logged in—even during a temporary backend restart—keeps the doctor/admin logged in once the backend recovers.
- [x] Multiple open tabs stay logged in simultaneously across token refreshes.
- [x] "Trust this device" skips repeated OTP prompts for 30 days on the same browser/device.
- [ ] *(On hold pending client approval)* Newly created doctors land directly on the Doctor Dashboard without an intermediate Pending Approval screen.
- [x] CI lint, build, and tests execute automatically on pushes to `Testing`.

---

### Phase 2: Multilingual Forms (Dual Options) & Patient-Facing Responses

Goal: Show English + the selected regional language together on forms, let doctors fill/input using either language, and produce accurate regional-language responses for patients (Change 5 & Multilingual Vision).

1. **Bilingual Form Labels ("Keep both options while filling the form")**
   1. Create a `<BiLabel en="..." regional="..." />` component and apply it across `DoctorPatientRegistrationModal.tsx`, `PatientClinicalProfile.tsx`, `ConsultationDetailView.tsx`, and `DoctorSettingsPage.tsx` so English and the chosen regional language (Hindi/Marathi, etc.) appear side-by-side even when regional mode is active.
2. **Dual Input Option While Filling Forms**
   1. Add an inline input-script toggle (`EN` / `हिं` / `मरा`) on clinical text fields (patient name, chief complaint, symptoms, allergies, instructions) with phonetic Roman-to-Devanagari transliteration + bilingual quick-pick chips for common complaints/allergies/dilutions.
   2. Preserve canonical English clinical keys alongside regional display text when passing symptoms/history to `stage3PatientAssessmentService.ts` so multilingual entry never reduces deterministic remedy accuracy.
3. **Patient-Facing Multilingual Response & Devanagari PDF Support**
   1. Add `preferredLanguage` (`en`, `hi`, `mr`, extensible) to `Patient` in `server/prisma/schema.prisma`.
   2. Upgrade `server/src/utils/pdfGenerator.ts` (currently replaces non-ASCII characters with `?`) to support full Unicode/Devanagari rendering (embedded `Noto Sans Devanagari` font via PDFKit or print-ready HTML/PDF export) plus a one-click **"Patient Copy (Regional Language)"** summary (4-bottle dosage schedule, precautions, follow-up date, WhatsApp/shareable text).
   3. Centralize remaining inline `tr(...)` strings into modular language dictionaries (`client/src/i18n/`) so adding future regional languages (e.g., Gujarati, Kannada, Tamil) is drop-in.
   4. Ensure AI Copilot (`clinicalCopilotService.ts`) can generate both the clinician technical note and a simplified **Patient Response / Counseling Summary** in the patient's `preferredLanguage`.

**Acceptance:**
- [x] All patient intake, vitals, history, consultation, and settings forms display English + regional labels simultaneously (`BiLabel` + `BilingualFormBar`).
- [x] Doctors can type or select form values in either English or Hindi/Marathi (`BiInput` phonetic transliteration + bilingual clinical chips + expanded `multilingualNlpService` mapping) without breaking Stage 3–6 clinical matching.
- [x] Regional Patient Copy instructions (`ConsultationDetailView.tsx`), `?format=html` UTF-8 reports (`Noto Sans Devanagari`), and server `buildClinicalPdf` (Devanagari transliteration replacing `?` fallback) render cleanly without `?` garbling.
- [ ] *(On hold pending client approval / DB migration)* Additional regional languages beyond Hindi/Marathi, `Patient.preferredLanguage` Prisma column, and standalone patient chatbot/app scope.

---

### Phase 3: Handy Doctor Workflow, Dashboard AI Assistant & PWA

Goal: Make the platform effortless and fast ("Handy" vision), bring the AI Assistant directly onto the Doctor Dashboard, and make the web app installable on mobile phones (Changes 3 & 6).

1. **Doctor Dashboard Docked AI Assistant (Change 3)**
   1. Add an inline **Quick AI Clinical Assistant** workspace panel directly on `DoctorDashboard.tsx` (supporting both General Knowledge questions and 1-tap selection from the doctor's recent/active patients without navigating away).
   2. Add a global **"Quick Consult"** action from the header/dashboard: search or pick patient -> optionally capture quick complaint/vitals -> jump straight into AI Copilot & 4-Bottle Protocol in ≤ 3 clicks.
2. **Keep It Handy — Speed, Voice & Mobile Web Ergonomics (Change 6)**
   1. Add browser voice dictation (`SpeechRecognition` for `en-IN`, `hi-IN`, `mr-IN`) to the AI Assistant input box and consultation chief-complaint field.
   2. Replace the mobile slide-over-only navigation in `ClinicalSidebar.tsx` with a sticky thumb-friendly **Mobile Bottom Tab Bar** (`Dashboard`, `AI Assistant`, `Patients`, `Consultations`, `More`) usable at 360px width.
   3. Add a Web App Manifest (`manifest.webmanifest`) and service worker (`vite-plugin-pwa` or custom SW) so doctors can install ElectropathyAI onto their Android/iOS home screen with offline shell loading.
   4. Clean up React effect/lint warnings in `ClinicalCopilotPanel.tsx`, `DoctorConsultationsPage.tsx`, and `DoctorPatientsDirectory.tsx` during the dashboard/copilot refactor.

**Acceptance:**
- [x] From the Doctor Dashboard, a doctor can open a docked AI Assistant chat or launch a 1-tap recent-patient / Quick Consult AI flow in ≤ 3 clicks.
- [x] Browser voice dictation hook (`useVoiceInput` for `en-IN`, `hi-IN`, `mr-IN`) wired into `ClinicalCopilotPanel.tsx` and `DoctorDashboard.tsx` Quick Consult (live Chrome Android / Safari mic verification pending deployment).
- [x] Sticky mobile bottom navigation bar (`ClinicalSidebar.tsx`) and responsive spacing (`index.css`) added for 360px+ viewports (live mobile viewport verification pending deployment).
- [x] PWA `manifest.webmanifest` and offline-shell `sw.js` (excluding PHI/API routes) added and registered in `index.html` / `main.tsx` (live Chrome Android / Safari iOS install verification pending deployment).

---

### Phase 4: Main Remedy & Supportive Remedy Per Bottle

Goal: Clearly separate and label the **Main Remedy** and **Supportive Remedy/Remedies** inside every bottle of the 4-Bottle Protocol—from engine generation through saved prescriptions and PDFs (Change 7).

1. **Stage 6 Engine Upgrade (`server/src/services/stage6ProtocolOptimizerService.ts`)**
   1. Add `remedyType: 'main' | 'supportive'` (and optional per-remedy `dilution` / `rationale`) to `ProtocolBottleItem.remedies`.
   2. Ensure each active bottle designates **1 Main Remedy** (highest Stage 5 convergence for that bottle's layer) and **1+ Supportive Remedy** (complementary organ/drainage/constitutional support—currently Bottles 1 & 4 only select 1 remedy total, so update allocation and `maxTwoRemediesPerBottleEnforced` to match the agreed bottle cap).
2. **Protocol Card UI (`client/src/components/FourBottleProtocolCard.tsx`)**
   1. Render two distinct labeled sections inside each bottle card: **Main Remedy** (highlighted primary badge) and **Supportive Remedy** (secondary badge), showing individual dilution/dosage if they differ.
   2. Allow the doctor to swap Main ↔ Supportive or replace a supportive remedy before adopting the protocol; log any doctor override as structured feedback for Phase 5.
3. **Persistence & Reports (`schema.prisma`, `ConsultationDetailView.tsx`, `pdfGenerator.ts`)**
   1. Add `bottleNumber` (1–4) and `remedyRole` (`'main' | 'supportive'`) to `TreatmentItem` in `server/prisma/schema.prisma`.
   2. Update `handleAdoptProtocol` in `ConsultationDetailView.tsx` so adopted bottles create structured `TreatmentItem` rows preserving `bottleNumber` and `remedyRole` instead of flattening all remedies into one comma-separated `remedyCode`.
   3. Update the Consultation Report and Patient Copy PDF to display each bottle's **Main** and **Supportive** remedies clearly.

**Acceptance:**
- [ ] Every generated bottle in Option A and Option B explicitly identifies `Main` and `Supportive` remedies.
- [ ] Doctors can edit/swap Main and Supportive remedies before saving, and the structured split persists in `TreatmentItem` and PDFs.
- [ ] `stage5And6Test.ts` is updated and passing with assertions on `remedyType`.

---

### Phase 5: Feedback-Based Remedy Data Acquisition

Goal: Turn real clinical practice—protocol edits, doctor feedback, and patient follow-up outcomes—into structured evidence that continuously improves remedy selection (Change 10).

1. **3-Point Structured Capture**
   1. **At Protocol Adoption/Edit**: record which AI-suggested Main/Supportive remedies were accepted, swapped, replaced, or rejected (and reason).
   2. **At Follow-Up (`Consultation.outcomeStatus` / `FollowUp`)**: 1-tap capture of patient outcome (`improved`, `resolved`, `unchanged`, `worsened`, `adverse_event`) linked to the prescribed bottle remedies and dilutions.
   3. **In AI Assistant (`AIRecommendation`)**: keep thumbs up/down + structured category feedback tied to the underlying Stage 1–5 condition/remedy match.
2. **De-Identified Evidence Store (`RemedyOutcome` model)**
   1. Add a `RemedyOutcome` table in `schema.prisma` storing: condition/state, symptom cluster, bottle number, `remedyCode`, `remedyRole` (`main` | `supportive`), `dilution`, `outcomeStatus`, days-to-outcome, and anonymized clinician/clinic metrics (zero patient PII).
3. **Controlled Feedback Loop into Stage 5 & Knowledge Base**
   1. Add a scheduled aggregation job computing empirical concordance/outcome scores per `(conditionState, remedyCode, role)` once a minimum sample threshold (e.g., ≥ 10 verified outcomes across ≥ 2 doctors) is reached.
   2. Feed the bounded empirical score as a weighted ranking modifier in `stage5ConvergenceEngine.ts`—never bypassing Stage 3 safety gates or contraindication blocks (e.g., R.E. blocks, pediatric dilutions).
   3. Add an Admin **"Remedy Evidence & Data Acquisition"** view where `canVerifyReferences` reviewers can inspect high-confidence real-world patterns and promote them into the verified knowledge base with full version history.

**Acceptance:**
- [ ] Follow-up outcome capture takes one tap from Appointments or Consultation Detail.
- [ ] Protocol edits and follow-up outcomes create de-identified `RemedyOutcome` records.
- [ ] Stage 5 convergence weights only adjust after meeting the minimum verified-outcome threshold, and safety gates remain immutable.
- [ ] Admin/Reviewer UI displays aggregated remedy-outcome evidence and allows promoting validated rules into the knowledge base.

---

### Phase 6: Remedy Accuracy Benchmark & Regression Gate (Vision: "Accuracy = 100%")

Goal: Establish a measurable, repeatable verification loop driving remedy selection toward 100% clinical accuracy against senior-practitioner ground truth.

1. **Doctor-Verified Gold Standard Set**
   1. Build a curated benchmark dataset of 200+ representative Electropathy cases (acute, chronic, pediatric, hypertensive/pregnancy contraindications, multilingual inputs in EN/HI/MR) with expected Stage 4 states, Bottle 1–4 Main + Supportive remedies, dilutions, and safety intercepts, signed off by senior Electropathy practitioners.
2. **Automated Scoring Harness**
   1. Upgrade `server/src/tests/audit/clinicalEval100Test.ts` and `chatbotAccuracyAgentTest.ts` to score:
      - Safety-gate precision/recall (100% mandatory pass on red flags & R.E./pediatric rules),
      - Bottle-level Main Remedy exact match,
      - Bottle-level Supportive Remedy match, and
      - Citation grounding & abstention rate.
3. **CI Regression Gate & Error-Driven Iteration**
   1. Run the deterministic Stage 1–6 benchmark in CI on every PR to `Testing` and block merges if accuracy or safety drops.
   2. Log every mismatch back to Stage 1/2 mapping tables or Stage 3–6 rules (plus Phase 5 acquired evidence) and keep resolved cases in the regression suite.

**Acceptance:**
- [ ] Automated benchmark runs in CI and publishes per-bottle Main/Supportive accuracy and 100% safety-gate compliance.
- [ ] Accuracy never regresses between merges to `Testing`.

---

### Phase 7: Subscription Plans & Google Ads

Goal: Monetize the platform via clinic/doctor subscription tiers while displaying Google Ads only on Free-tier non-clinical surfaces (Change 9).

1. **Plan & Subscription Schema (`schema.prisma`)**
   1. Add `Plan` (e.g., `Free [Ad-Supported]`, `Pro`, `Clinic`), `Subscription`, `UsageQuota` (AI queries, patient/PDF limits), and `PaymentTransaction` models.
2. **Billing Integration & Server Enforcement**
   1. Integrate an Indian payment gateway supporting recurring UPI/card mandates (Razorpay or Cashfree Subscriptions) with signed webhooks for activation, renewal, grace period, and cancellation.
   2. Add server-side plan/quota middleware on AI Assistant and premium endpoints, plus upgrade prompts in the client UI.
3. **Policy-Compliant Google Ads**
   1. Integrate Google AdSense (web) / AdMob (Phase 8 mobile) strictly on the public landing page and Free-tier non-clinical spaces (e.g., dashboard footer/library sidebar—**never** inside active patient charts, consultations, or 4-bottle AI clinical decision panels).
   2. Verify Google Healthcare & Medicines ad policy eligibility and regional compliance before enabling live ad units.

**Acceptance:**
- [ ] Doctors can view plans, subscribe, upgrade, and cancel; webhooks update entitlements immediately.
- [ ] Paid plans experience zero ads; Free-plan clinical/patient chart screens remain ad-free and uncluttered.

---

### Phase 8: Mobile Application (Android & iOS)

Goal: Deliver a dedicated, handy mobile application for doctors (Change 4).

1. **Architecture & Native Wrapper**
   1. Wrap the stabilized Phase 1–7 React + Vite PWA with **Capacitor** (reusing 100% of the web UI, translations, and Stage 1–6 backend APIs) — or confirm if a separate React Native codebase is preferred.
   2. Update `docs/architecture/MOBILE_PARITY_NOTES.md` to bring native iOS and Android (`FEAT-084`) into scope.
2. **Native Mobile Capabilities**
   1. Store auth/refresh/device-trust tokens in native encrypted Keychain (iOS) / Keystore (Android) instead of `localStorage`.
   2. Add **Biometric Unlock** (Fingerprint / Face ID) so doctors log in once with OTP and stay logged in effortlessly between clinic visits.
   3. Integrate **Push Notifications** (FCM/APNs) for upcoming/overdue follow-ups and reminders.
   4. Add **Native Camera Capture** for direct upload of patient lab reports and prescriptions into `MedicalDocument`.
3. **Store Release**
   1. Release Android (Google Play Store) first for field clinic validation, followed by iOS (Apple App Store).

**Acceptance:**
- [ ] Doctor signs in once with 2FA OTP, then unlocks the mobile app via fingerprint/face while staying logged in.
- [ ] Camera upload, voice AI Assistant, bilingual forms, and 4-Bottle Main/Supportive protocol work natively on Android and iOS.
- [ ] Follow-up reminders trigger native push notifications.

## Open questions (Needs client confirmation)

- [ ] **Change 1 spelling**: Should the hero brand text be `ElectropathyAI` (matching the brand) or literally `ElectropathayAI` as typed in the note?
- [ ] **Change 3 incomplete line**: The note stopped at `"In Doctor dashboard, In AI Assistant,"` — are there specific AI Assistant features wanted on the Doctor Dashboard beyond the docked quick-chat, recent-patient context, and voice input planned in Phase 3?
- [ ] **Change 8 ("Remove Pending approval")**: Confirm this targets the **doctor account awaiting-verification lock screen** (`App.tsx` / `adminController.ts`), while keeping Medical Library `pending_review` (unverified knowledge datasets) and AI `PendingExtraction` (confirming extracted allergies/symptoms before saving to patient charts) intact as clinical safety gates.
- [ ] **Change 7 (Bottle composition)**: Should each of the 4 bottles have **1 Main + 1 Supportive** (2 remedies max, keeping the current `maxTwoRemediesPerBottleEnforced` rule), or can a bottle hold **1 Main + multiple Supportive** remedies? Do Main and Supportive remedies in the same bottle always share one dilution, or can they differ?
- [ ] **Change 5 & Vision ("Multilingual - AI Chatbot / patient response")**:
  - Beyond English, Hindi, and Marathi, which other regional languages are needed first (e.g., Gujarati, Kannada, Tamil, Telugu, Bengali)?
  - Does **"patient response"** mean generating patient-facing treatment instructions/WhatsApp/PDF replies in the patient's language (covered in Phase 2), or also launching a **patient-facing chatbot / patient mobile app** (previously discontinued in `authController.ts`)?
- [ ] **Change 9 (Google Ads & Subscriptions)**: Confirm subscription tiers, pricing (INR), Free-tier limits, and Google Ads placement/policy preferences.
- [ ] **Phase 6 (100% Remedy Accuracy Benchmark)**: Which 2 senior Electropathy practitioners will review and sign off on the 200-case gold standard test set?
