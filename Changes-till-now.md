# Changes Till Now (`Testing` vs Previous Deployed `main`) & QA Test Checklist

Comparison of the **`Testing`** branch against **`origin/main`** (previous deployed baseline at `ada5bd3`, `36` files changed across **Phases 1, 2, and 3**).

---

## 1. Summary of Changes vs Previous Deployed Project (`main`)

| Area | Previous Deployed (`main`) | Current `Testing` Branch | Phase |
| --- | --- | --- | --- |
| **Landing Hero & Title** | Displayed `Next Era Of Medical` + `Doctor & Clinic Portal`; `<title>` still mentioned `Patient Portal`. | Hero reads **`ElectropathyAI`** across `en`, `hi`, and `mr` (`translations.ts`, `LoginModal.tsx`); `<title>` updated to `ElectropathyAI \| Clinical Decision Support` (`client/index.html`). | 1 |
| **Session Persistence ("Stay Logged In")** | 7-day refresh token with no grace window; `checkAuth` called `api.logout()` on *any* error/cold start; `tryRefreshSession` wiped tokens on any non-OK response or multi-tab race; OTP required on every login. | Non-destructive auth check keeps cached non-PHI shell + shows **Reconnecting** banner on transient/5xx errors (`App.tsx`, `api.ts`); `navigator.locks` + `storage` event sync across tabs; **30-day sliding refresh** with **30s rotation grace window** (`tokenService.ts`); **"Keep me logged in — trust this device for 30 days"** checkbox skips repeat OTP (`LoginModal.tsx`, `authController.ts`, `adminController.ts`). | 1 |
| **Auth Security & CI** | `POST /api/auth/profile` accepted `password`; `devOtp` returned whenever `NODE_ENV !== 'production'`; non-atomic OTP attempts; suspended users could refresh; CI ignored `Testing`. | Removed `password` from `updateProfile`; gated `devOtp` on `ALLOW_DEV_OTP=true` (or `test`); atomic OTP attempt increments (`otpService.ts`); blocked `suspended` accounts on refresh (`tokenService.ts`); added `Testing` to `.github/workflows/ci.yml`. | 1 |
| **Multilingual Forms (Dual Options)** | Forms rendered only *one* language at a time via `tr(en, hi, mr)`; no regional typing helper on form fields. | Added `<BilingualFormBar />` (`EN + मराठी`, `EN + हिन्दी`, `EN`) and `<BiLabel />` (`BiLabel.tsx`, `LanguageContext.tsx`) plus `<BiInput />` (`BiInput.tsx`) with phonetic Roman-to-Devanagari transliteration (`transliteration.ts`) and bilingual clinical chips across Registration, Consultation Intake/Notes/Diagnosis, Patient Profile, and Settings. | 2 |
| **Devanagari Reports, Patient Copy & NLP** | `pdfGenerator.ts` replaced all non-ASCII Devanagari characters with `?`; no patient-friendly regional summary view; fewer Marathi/Hindi clinical form synonyms. | `pdfGenerator.ts` transliterates Devanagari cleanly in raw PDFs (zero `????`) and adds `?format=html` UTF-8 reports with `Noto Sans Devanagari` (`consultationController.ts`, `doctorPatientController.ts`); added **Patient Copy (Regional)** (`EN` / `हिन्दी` / `मराठी`) copy + print/PDF view in `ConsultationDetailView.tsx`; expanded Hindi/Marathi symptom mappings in `multilingualNlpService.ts`. | 2 |
| **Dashboard AI Assistant & Quick Consult** | Dashboard only had a static card redirecting to the AI tab; reaching patient AI took multiple clicks. | Embedded **Docked AI Clinical Assistant** (`Open Chat Here`) + **1-Tap Patient AI Consult** chips directly on `DoctorDashboard.tsx`, plus a **Quick Consult & AI Copilot** modal with instant patient search and 1-click launch into `ConsultationDetailView`. | 3 |
| **Voice Input, Mobile Nav & PWA** | No voice dictation; mobile used only a slide-over drawer; no PWA manifest/service worker; 36 client lint warnings. | Added `useVoiceInput` (`en-IN`/`hi-IN`/`mr-IN`) in `ClinicalCopilotPanel.tsx` & `DoctorDashboard.tsx`; sticky **Mobile Bottom Tab Bar** (`ClinicalSidebar.tsx`, `index.css`); PWA `manifest.webmanifest` + offline-shell `sw.js` (excluding PHI/API routes); reduced lint warnings from 36 to 28 (0 in modified files). | 3 |

### Currently On Hold (Not Yet Changed)
- **Remove Pending Approval** (Phase 1.3 — doctor awaiting-verification screen kept intact until confirmed)
- **Bottle Main vs Supportive Limits** (Phase 4 & Phase 5 feedback acquisition)
- **Extra Regional Languages & Patient-Facing Chatbot/App** (Phase 2 extension / Phase 8)
- **100% Gold-Set Benchmark & Reviewers** (Phase 6)
- **Subscriptions & Google Ads** (Phase 7)

---

## 2. What to Check & Test

### A. Automated Checks (Run First)
1. `cd client && npm run lint && npm run build` — should pass with **0 errors**.
2. `cd server && npm run build` — should compile TypeScript & generate Prisma client with **0 errors**.
3. `cd server && npx tsx src/tests/phase1SecurityTest.ts` — verify **19/19 PASS** (RBAC, discontinued patient 410s, trusted device token version/suspension checks, `/auth/profile` password rejection).
4. `cd server && npx tsx src/tests/phase2MultilingualTest.ts` — verify **12/12 PASS** (PDF Devanagari transliteration without `????`, UTF-8 HTML report, Hindi/Marathi NLP expansion).

### B. Manual Feature-by-Feature Test Cases

#### 1. Phase 1 — Branding, Persistent Login & Security
- [ ] **Hero & Title**: Open `http://localhost:5173`. Switch topbar language (`EN` / `हिं` / `मरा`). Confirm hero headline reads **`ElectropathyAI`** (no `Next Era Of Medical` or `Doctor & Clinic Portal`), and browser tab title reads `ElectropathyAI | Clinical Decision Support`.
- [ ] **Trusted Device Login**: Sign in as Doctor (`9823888801` / `Password@1234`), verify **"Keep me logged in — trust this device for 30 days"** is checked on the OTP screen, and complete 2FA. Sign out, then sign in again with password — confirm it goes straight to the dashboard without asking for OTP.
- [ ] **Stay Logged In on Refresh & Backend Restart**: While logged in, stop the backend (`Ctrl+C` in `server` terminal), reload `http://localhost:5173` — confirm it does **not** kick you back to the login screen (shows **Reconnecting…** instead). Restart `server` (`npm run dev`) and confirm the session recovers automatically within ~10s (or via **Retry**).
- [ ] **Multi-Tab Sync**: Open two tabs on `http://localhost:5173`. Work in both; sign out in Tab 1 and confirm Tab 2 signs out cleanly as well.
- [ ] **Security Check**: Confirm `POST /api/auth/login` does **not** return `devOtp` unless `ALLOW_DEV_OTP=true` is explicitly set in `server/.env`.

#### 2. Phase 2 — Bilingual Forms, Dual Input & Patient Copy
- [ ] **Registration Form (`+ Add patient`)**: Confirm the `Form Language Mode` bar (`EN + मराठी` / `EN + हिन्दी` / `EN`) appears and labels show **both** English and the regional language (e.g., `Full Name / पूर्ण नाव`).
- [ ] **Dual-Script Input**: Switch a field's mini toggle to `मरा` or `हिं` and type a Roman word (e.g., `Rahul Sharma` or `tap`). Confirm the live Devanagari preview appears with **Use Devanagari** and **Keep Both** (`Rahul Sharma (राहुल शर्मा)`) buttons, and test quick-pick symptom/condition/allergy chips.
- [ ] **Consultation Forms & Patient Profile**: Open a patient chart (`Aarav Rajesh Sharma`) and a consultation; check Step 1 Intake, Clinical Notes, Confirmed Diagnosis, Add Condition/Allergy/Medication, Vitals, and Doctor Settings for bilingual labels and dual inputs.
- [ ] **Patient Copy & Devanagari Reports**: In a consultation, click **Generate Report** → switch to **Patient Copy (Regional)** → toggle `English`, `हिन्दी`, and `मराठी`. Test **Copy Text** and **Print / Save Regional PDF** (confirm crisp Devanagari text). Also test **Download PDF** and verify any Devanagari names/notes do **not** render as `????`.

#### 3. Phase 3 — Handy Workflow, Dashboard AI, Voice & Mobile/PWA
- [ ] **Dashboard Docked AI**: On the Doctor Dashboard, click **Open Chat Here** inside the **AI Clinical Assistant** card and send a general Electropathy query without leaving the dashboard.
- [ ] **Quick Consult (≤ 3 Clicks)**: Click **Quick Consult & AI** (or one of the **1-Tap Patient AI Consult** pills) → filter/pick a patient → click **Start & Open AI Copilot →** and confirm it opens the consultation workspace directly.
- [ ] **Voice Dictation**: In Chrome/Edge, click the **Microphone** icon in the AI Copilot input bar (or Quick Consult modal), speak in English, Hindi, or Marathi (matching the selected language), and verify speech transcribes into the input field.
- [ ] **Mobile Bottom Bar (`360px`–`390px`)**: Open DevTools (`F12`) → Device Toolbar (`360×800` or `390×844`). Confirm zero horizontal scrolling, sticky bottom navigation (`Home`, `AI`, `Patients`, `Visits`, `More`), and `More` opens the full menu drawer cleanly.
- [ ] **PWA Installability (Production Build)**: Run `npm run build && npm run preview` (`http://localhost:4173`), open DevTools → **Application** → **Manifest** & **Service Workers**, and verify `manifest.webmanifest` loads and `sw.js` registers cleanly.
