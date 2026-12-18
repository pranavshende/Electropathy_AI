# ElectropathyAI — Mobile Application Design & Phase-Wise Implementation Plan

> **Scope:** Complete platform review, mobile design system (tokens, typography, elements, components, animations), screen wireframes, API/native connection architecture, and phase-wise implementation plan to build the **Android & iOS Mobile Application** using the existing **ElectropathyAI** web application (`client/` + `server/`).

---

## 1. Existing Platform Review & Mobile Baseline

### 1.1 Current Tech Stack
- **Web Frontend (`client/`)**: React 19, Vite 8, TypeScript, Tailwind CSS v4 (`client/src/index.css`), `lucide-react`, `react-markdown`, `remark-gfm`.
- **Backend (`server/`)**: Express 5, Prisma 7, PostgreSQL + `pgvector`, Gemini LLM (`geminiService.ts`), Hybrid GraphRAG (`ragService.ts`), BlackSMS 2FA OTP (`otpService.ts`), and deterministic **Stage 1–6 Electropathy Protocol Engine** (`stage1DualTableService.ts` → `stage6ProtocolOptimizerService.ts`).
- **Multilingual Support**: English (`en`), Hindi (`hi`), and Marathi (`mr`) via `LanguageContext.tsx`, `translations.ts`, `BiLabel.tsx`, `BiInput.tsx`, and phonetic transliteration (`transliteration.ts`).

### 1.2 What Already Exists for Mobile Web
A review of `client/src/` and `docs/` shows strong responsive foundations already built:
1. **PWA Shell**: `client/public/manifest.webmanifest` and `client/public/sw.js` (offline shell caching excluding PHI/API routes).
2. **Mobile Bottom Navigation Bar**: `ClinicalSidebar.tsx` renders a sticky 5-button `.mobile-bottom-bar` (`<= 860px`) in `client/src/index.css` plus a slide-over drawer for secondary items.
3. **Consultation 3-Tab Mobile Switcher**: `ConsultationDetailView.tsx` switches from the desktop 3-column grid (`.consultation-3panel` at `25fr 45fr 30fr`) to a 3-tab switcher (`patient` | `copilot` | `docs`) below `1023px`.
4. **Voice Input**: `useVoiceInput.ts` supports `en-IN`, `hi-IN`, and `mr-IN` dictation in `DoctorDashboard.tsx` (Quick Consult) and `ClinicalCopilotPanel.tsx`.
5. **Resilient Session Refresh**: `client/src/services/api.ts` uses `navigator.locks` single-flight token refresh, `trustedDeviceToken` (`30-day` device trust), and non-destructive `reconnecting` state in `client/src/App.tsx`.

### 1.3 Gaps to Solve for a Dedicated Native Mobile App
1. **Token & PHI Security**: Web uses `localStorage` for `electropathy_token`, `electropathy_refresh_token`, and `electropathy_trusted_device_*`. Native mobile must store tokens in **iOS Keychain / Android Keystore** and add **Biometric Unlock (Face ID / Fingerprint)**.
2. **Routing & API Origin**: Web uses relative `/api` (Vite proxy) and `window.location` / `window.history.pushState`. Native mobile needs explicit `VITE_API_BASE_URL` HTTPS origin, Capacitor CORS allowlisting, and deep-link handling (`resetToken`, notification deep links).
3. **Native Hardware & OS Integrations**:
   - **Camera / Document Scanner** for `POST /api/doctor/patients/:patientId/documents` (lab reports & prescriptions).
   - **Push Notifications (FCM / APNs)** for upcoming/overdue follow-ups and clinical reminders.
   - **Native Share & Print** for Consultation Reports and Regional Patient Copy (`?format=html` / PDF / WhatsApp text).
4. **Mobile UX Ergonomics**:
   - Centered desktop modals (`DoctorPatientRegistrationModal`, Quick Consult, Profile popovers) should adapt to **full-height or slide-up Bottom Sheets** on mobile (`< 640px`).
   - Dense tables (`DoctorPatientsDirectory`, `AdminPortal`) and Month Calendar grids (`DoctorAppointmentsPage`) need **mobile card/agenda views** as default.
   - Keyboard avoidance (`KeyboardResize.Native` / `adjustResize`) so the AI Copilot composer and bilingual form inputs are never covered by the soft keyboard.

---

## 2. Mobile Architecture: Capacitor Native Wrapper

We recommend **Capacitor** wrapping the existing `client/` React 19 + Vite 8 application rather than a separate React Native rewrite:
- **100% Code Reuse**: Reuses `api.ts`, `LanguageContext`, `ThemeContext`, `FourBottleProtocolCard`, `ClinicalCopilotPanel`, `BiLabel`/`BiInput`, and all Stage 1–6 clinical workflows.
- **Single Maintenance Surface**: Bug fixes, translations, and clinical engine UI updates ship to Web, Android, and iOS together.
- **Native Bridge Layer (`client/src/native/`)**: Thin platform abstraction (`Capacitor.isNativePlatform()`) that falls back cleanly to browser APIs on web while using native plugins on iOS/Android.

```mermaid
flowchart TB
    subgraph MobileApp["Mobile App (Android & iOS via Capacitor)"]
        UI["React 19 + Vite 8 UI (client/src)"]
        Bridge["Native Bridge Layer (client/src/native/)"]
        Plugins["Capacitor Plugins: SecureStorage, Biometrics, Camera, Push, Haptics, Share"]
        UI --> Bridge --> Plugins
    end

    subgraph Backend["Existing ElectropathyAI Server (server/)"]
        Auth["/api/auth/* (Login, 2FA BlackSMS, Refresh, Me)"]
        Doctor["/api/doctor/* (Dashboard, Patients, Consultations, AI Copilot, Library)"]
        Admin["/api/admin/* (Doctors, Datasets, RAG, Analytics)"]
        PushSvc["FCM / APNs Notification Dispatcher (New)"]
    end

    UI -->|HTTPS JSON + SSE Stream| Auth
    UI -->|HTTPS JSON + Multipart + SSE| Doctor
    UI -->|HTTPS JSON| Admin
    PushSvc -->|Push Payload| Plugins
```

---

## 3. Mobile Design System (Tokens, Typography, Elements & Components)

### 3.1 Color & Theme Tokens (Synced with `client/src/index.css`)
The mobile app preserves the **"Modern Minimal + Classic Clinical Paper"** light theme and **"Evening Charting"** dark theme:

| Token | Light Mode | Dark Mode (`[data-theme="dark"]`) | Mobile Usage |
| :--- | :--- | :--- | :--- |
| `--primary` | `#0F4C5C` | `#3D8B9E` | Primary CTAs, active tabs, header accents |
| `--primary-dark` | `#0B3945` | `#2C6F80` | Pressed states, primary button border |
| `--primary-light` | `#EAF2F4` | `rgba(61, 139, 158, 0.16)` | Selected chips, icon badges, protocol bottle header |
| `--accent` | `#2A6F68` | `#4E9E94` | Clinical secondary CTAs, AI Copilot highlights |
| `--brass` | `#9A7B3E` | `#9A7B3E` | Editorial badges, secondary highlight |
| `--sidebar-bg` | `#111C26` | `#111C26` | Bottom navigation bar & drawer surface |
| `--bg-page` | `#F7F6F2` | `#0E141B` | App canvas background |
| `--bg-surface` | `#FFFFFF` | `#151D26` | Cards, bottom sheets, top bar |
| `--bg-elevated` | `#FBFAF8` | `#1A2430` | Nested panels, protocol headers |
| `--text-main` | `#16202A` | `#EDF1F5` | Primary clinical text |
| `--text-muted` | `#5C6773` | `#93A1B1` | Subtitles, timestamps, metadata |
| `--success` | `#1E5B3A` | `#6EE7B7` | Verified, saved, improved outcome |
| `--warning` | `#7A5612` | `#FCD34D` | Reconnecting, pending extraction, caution |
| `--danger` | `#8B2323` | `#FCA5A5` | Safety intercept, allergy alert, suspended |

### 3.2 Typography & Safe Areas
- **Editorial Headings (`h1`, `h2`, `.font-editorial`)**: `Newsreader`, `Noto Sans Devanagari`, Georgia, serif.
- **UI & Clinical Body**: `Inter`, `Noto Sans Devanagari`, system sans-serif.
- **Clinical Numerics (`.kpi-number`, `.font-mono-clinical`)**: `JetBrains Mono` with `tabular-nums` for BP, HR, SpO2, temperature, dilutions, and KPI counts.
- **Safe Area Insets**:
  - Top bar: `padding-top: env(safe-area-inset-top)`
  - Bottom bar: `padding-bottom: calc(6px + env(safe-area-inset-bottom))`
  - Minimum font size: `16px` (`1rem`) on form inputs to prevent iOS Safari/WebView auto-zoom on focus.

### 3.3 Core Mobile UI Elements & Touch Standards
- **Tap Targets**: Minimum `44×44px` for all icon buttons (`Mic`, `Refresh`, `Back`, `Close`); `48px` height for primary buttons (`.btn-primary`, `.btn-accent`, `.btn-secondary`) and bottom bar items.
- **4 Button Variants**: `.btn-primary`, `.btn-accent`, `.btn-secondary`, `.btn-ghost`, `.btn-danger-outline`.
- **Bilingual Form Elements**:
  - `BiLabel`: Always renders `English / क्षेत्रीय` side-by-side.
  - `BiInput`: Supports inline `EN` / `हिं` / `मरा` script toggle + phonetic Roman-to-Devanagari transliteration.
  - `COMMON_COMPLAINT_CHIPS`: Horizontal scrollable quick-pick pills on mobile (`44px` height, `whitespace-nowrap`).
- **Mobile Containers**:
  - **Cards (`.theme-card`)**: `12px` radius, `1px solid var(--border-light)`, `14px`–`16px` padding.
  - **Bottom Sheets**: Replace centered desktop modals on `< 640px` with a drag-handle header (`36×4px` pill), max-height `90vh`, and sticky footer CTA.
  - **Classic Underline Tabs (`.classic-tabs`)**: Horizontal `overflow-x: auto` with `.hide-scrollbar` and snap-scroll for 9-tab Patient Profile and Medical Library categories.

### 3.4 Web-to-Mobile Component Adaptation Matrix

| Web Component (`client/src/components/`) | Mobile Adaptation |
| :--- | :--- |
| `Navbar.tsx` + `LoginModal.tsx` | Single-column Auth screen: compact language switcher (`EN \| हिं \| मरा`), Doctor/Admin segmented toggle, Credentials → 6-digit OTP → Trust Device → Biometric unlock prompt. |
| `ClinicalSidebar.tsx` | **Top App Bar** (Clinic name + `ServiceStatusBar compact` + `Reconnecting` pill) + **Sticky 5-Tab Bottom Bar** (`Dashboard`, `AI`, `Patients`, `Consults`, `More` drawer for `Appointments`, `Library`, `Settings`, `Sign Out`). |
| `DoctorDashboard.tsx` | 2×2 KPI grid, horizontal Quick Actions (`Quick Consult`, `Docked AI`, `New Patient`), Recent Patients/Consultations cards, Follow-up & Notification cards. |
| `DoctorAiAssistantPage.tsx` + `ClinicalCopilotPanel.tsx` | Full-height mobile chat; slide-over conversation history drawer; sticky bottom composer with `Mic` (`useVoiceInput`), GraphRAG mode pill, attachment picker, and inline `FourBottleProtocolCard`. |
| `FourBottleProtocolCard.tsx` | Segmented `Option A` / `Option B` toggle, collapsible Bottle 1–4 cards with Main/Supportive remedy badges, dilution & dosage schedule, and sticky `Adopt Protocol` CTA. |
| `DoctorPatientsDirectory.tsx` | Sticky search bar + filter chips + stacked Patient Summary Cards (Name, Age/Gender, Mobile, Last Visit, Quick `Consult` & `AI` buttons). |
| `PatientClinicalProfile.tsx` | Compact sticky patient header (allergies banner always visible) + horizontal scrollable 9-tab bar + single-column vitals/history forms + **Native Camera Upload** in `Documents` tab. |
| `ConsultationDetailView.tsx` | **3-Tab Mobile Switcher** (`Patient Info` \| `AI Copilot` \| `Docs & Plan`) + live Autosave status badge + **Native Share** for Regional Patient Copy & Report. |
| `DoctorAppointmentsPage.tsx` | **Agenda List View** by default (Today / Upcoming / Overdue) with 1-tap `Complete` / `Reschedule` / `Open Consult`; optional compact Month Calendar toggle. |
| `DoctorMedicalLibraryPage.tsx` + `KnowledgeGraphExplorer.tsx` | Search bar + horizontal category tabs + verification queue cards + touch-pan/pinch-zoom GraphRAG subgraph view. |
| `DoctorSettingsPage.tsx` | Grouped settings cards: Profile, Clinic, **Biometric & Device Security**, Password, Language, Theme (`Light` / `Dark`), App Version. |
| `AdminPortal.tsx` | Mobile-accessible Admin drawer + stacked KPI cards + Doctor verification/suspension cards + Dataset & AI Feedback review cards. |

---

## 4. Animations & Micro-Interactions

All animations must respect `prefers-reduced-motion: reduce` and use GPU-composited properties (`transform`, `opacity`) for 60fps mobile performance.

| Interaction | Animation Specification | Haptic Feedback (Native) |
| :--- | :--- | :--- |
| **Screen / Tab Switch** | `fadeIn` (`opacity: 0 -> 1`, `translateY(4px -> 0)`, `200ms cubic-bezier(0.22, 1, 0.36, 1)`) | `ImpactStyle.Light` on bottom-bar tap |
| **Bottom Sheet Open/Close** | Slide up `translateY(100% -> 0)` (`260ms ease-out`) + backdrop `opacity: 0 -> 0.45` | `ImpactStyle.Light` on open |
| **Drawer Slide-Over (`More` / AI History)** | `translateX(-100% -> 0)` (`240ms ease-out`) | None |
| **AI Streaming & Thinking** | Subtle 3-dot pulse + progressive markdown token fade; `Stop` button morphs smoothly | `ImpactStyle.Light` when response completes |
| **Voice Dictation (`useVoiceInput`)** | Concentric teal pulse ring (`scale(1 -> 1.35)`, `opacity(0.6 -> 0)`, `1.2s infinite`) around `Mic` button | `ImpactStyle.Medium` on start/stop |
| **4-Bottle Protocol Option A/B** | Segmented pill indicator slide (`180ms ease`) + bottle card accordion expand/collapse | `NotificationType.Success` on `Adopt Protocol` |
| **Safety Intercept / Allergy Alert** | Subtle `2px` horizontal shake (`150ms`) on critical red banner mount | `NotificationType.Warning` |
| **Autosave Status Pill** | Smooth crossfade: `Saving…` (`.spin` loader) → `Saved 14:22` (green check) | None (non-intrusive) |
| **Pull-to-Refresh** | Native overscroll spinner on Dashboard, Patients, Consultations, Appointments | `ImpactStyle.Light` at threshold |

---

## 5. Wireframes & Screen Flow Connections

### 5.1 End-to-End Navigation & Screen Flow

```mermaid
flowchart LR
    Splash["Splash + Token/Biometric Check"] --> Auth["Login (Email/Mobile + Password)"]
    Auth --> OTP["BlackSMS 6-Digit 2FA + Trust Device"]
    OTP --> BioSetup["Optional Biometric Enroll"]
    BioSetup --> Shell["Doctor App Shell (Top Bar + 5-Tab Bottom Bar)"]
    Splash -->|Valid Keychain Token + Biometric| Shell

    Shell --> TabDash["1. Dashboard"]
    Shell --> TabAI["2. AI Assistant"]
    Shell --> TabPat["3. Patients"]
    Shell --> TabCon["4. Consultations"]
    Shell --> TabMore["5. More Drawer"]

    TabDash -->|1-Tap Quick Consult| ConsultWS["Consultation 3-Tab Workspace"]
    TabDash -->|Docked AI Sheet| TabAI
    TabPat -->|Tap Patient| PatProfile["Patient Clinical Profile (9 Tabs)"]
    PatProfile -->|Start Consult / Ask AI| ConsultWS
    TabCon -->|Tap Consultation| ConsultWS
    ConsultWS -->|Adopt 4-Bottle Protocol| DocsPlan["Docs & Plan Tab + Patient Copy Share"]

    TabMore --> Appts["Appointments Agenda"]
    TabMore --> Lib["Medical Library + GraphRAG"]
    TabMore --> Settings["Settings (Biometrics, Theme, Lang)"]
    TabMore --> Admin["Admin Portal (if role=admin)"]
```

### 5.2 Key Screen Wireframes (`390 × 844` Mobile Viewport)

#### Screen A: Auth, 2FA OTP & Biometric Unlock
```text
+---------------------------------------+
| [Logo] ElectropathyAI   [EN | हिं | मरा]|
+---------------------------------------+
|                                       |
|  Clinical Decision Support            |
|  [ Doctor Portal ]  [ Admin Portal ]  |
|                                       |
|  +---------------------------------+  |
|  | Email or Mobile (+91)           |  |
|  | [ dr.sharma@clinic.in         ] |  |
|  | Password                        |  |
|  | [ ••••••••••••           (eye)] |  |
|  |                                 |  |
|  | [   Sign In & Send OTP  ->    ] |  |
|  +---------------------------------+  |
|                                       |
|  --- OR (when device trusted) ---     |
|  [  Unlock with Face ID / Fingerprint ] |
|                                       |
|  [!] Clinical Decision Support Notice |
+---------------------------------------+
```

#### Screen B: Doctor Dashboard & Quick Actions
```text
+---------------------------------------+
| Dr. Sharma Clinic   [● API ● DB ● AI] |
+---------------------------------------+
| Good Afternoon, Dr. Sharma            |
| +----------------+ +----------------+ |
| | 142            | | 8              | |
| | Total Patients | | Today Consults | |
| +----------------+ +----------------+ |
| +----------------+ +----------------+ |
| | 5              | | 12             | |
| | Follow-ups Due | | AI Threads     | |
| +----------------+ +----------------+ |
|                                       |
| [ + Quick Consult ] [ Ask AI Copilot ]|
|                                       |
| Recent Patients                 See > |
| +-----------------------------------+ |
| | Ramesh Patil (45M) • Hypertens.   | |
| | [Consult]  [AI]                   | |
| +-----------------------------------+ |
| Upcoming Follow-ups                   |
| +-----------------------------------+ |
| | Sunita Rao • Today 4:00 PM [Done] | |
| +-----------------------------------+ |
+---------------------------------------+
| [Home]  [AI]  [Patients] [Consults] [=]|
+---------------------------------------+
```

#### Screen C: Consultation 3-Tab Workspace & 4-Bottle Protocol
```text
+---------------------------------------+
| <- Ramesh Patil (45M)   [Saved 14:22] |
| [ Patient Info ] [ AI Copilot* ] [Docs]|
+---------------------------------------+
| [!] Allergy: Sulfa Drugs              |
|                                       |
| AI: Based on Stage 1-6 convergence:   |
| +-----------------------------------+ |
| | 4-Bottle Protocol  [Opt A | Opt B]| |
| | Bottle 1: Constitutional          | |
| |  • Main: S1 (30C)  • Supp: C1     | |
| |  • Dosage: 10 drops TID           | |
| | Bottle 2: Organ / Drainage        | |
| |  • Main: L1        • Supp: F1     | |
| | [  Adopt Protocol to Plan  ->   ] | |
| +-----------------------------------+ |
|                                       |
| +-----------------------------------+ |
| | Ask clinical question...  [Mic][>]| |
| +-----------------------------------+ |
+---------------------------------------+
| [Home]  [AI]  [Patients] [Consults] [=]|
+---------------------------------------+
```

#### Screen D: Patient Profile (9 Tabs) & Native Camera Upload
```text
+---------------------------------------+
| <- Ramesh Patil • +91 98***43210      |
| [Overview][History][Consults][Vitals]>|
+---------------------------------------+
| Reports & Documents                   |
| +-----------------------------------+ |
| | [📷 Scan Report] [📄 Upload File] | |
| +-----------------------------------+ |
|                                       |
| • CBC_Report_Dec2026.pdf   [Analyze]  |
|   Extracted: Hb 13.2 g/dL (Verified)  |
| • Prescription_Old.jpg     [View]     |
|                                       |
+---------------------------------------+
| [Home]  [AI]  [Patients] [Consults] [=]|
+---------------------------------------+
```

---

## 6. Connections & API Integration Map

### 6.1 Frontend-to-Backend Endpoint Mapping

| Mobile Feature / Screen | `client/src/services/api.ts` | Backend Route (`server/src/routes/`) | Transport / Notes |
| :--- | :--- | :--- | :--- |
| Login & 2FA OTP | `loginWithPassword`, `verify2fa`, `resend2fa` | `POST /api/auth/login`, `/verify-2fa`, `/resend-2fa` | Passes `trustedDeviceToken` from Secure Storage |
| Session & Biometric Restore | `refreshSession`, `getMe`, `logout` | `POST /api/auth/refresh`, `GET /api/auth/me`, `POST /api/auth/logout` | Single-flight refresh; `401/403` clears Keychain |
| System Health Pill | `getSystemStatus` | `GET /api/health` & `/api/doctor/dashboard` | Polled every 30s in `ServiceStatusBar` |
| Dashboard & Quick Consult | `getDoctorDashboard`, `startConsultation` | `GET /api/doctor/dashboard`, `POST /api/doctor/patients/:id/consultations` | Pre-loads recent patients & follow-ups |
| Patient Directory & Profile | `listPatients`, `registerPatient`, `getPatientProfile` | `GET/POST /api/doctor/patients`, `GET/PATCH /api/doctor/patients/:id` | Doctor-isolated via `DoctorPatientAccess` |
| Vitals, History, Allergies | `recordVitals`, `addMedicalHistory`, `addAllergy` | `POST /api/doctor/patients/:id/vitals`, `/medical-history`, `/allergies` | Dual-language `BiInput` payloads |
| Document Camera Upload | `uploadPatientDocument`, `analyzeDocument` | `POST /api/doctor/patients/:id/documents`, `POST /api/doctor/documents/:docId/analyze` | `multipart/form-data` (10 MB max: JPG/PNG/WEBP/PDF) |
| AI Copilot (Patient & General) | `sendConsultationAiMessageStream`, `sendGeneralAiStream` | `POST /api/doctor/consultations/:id/ai/message/stream`, `POST /api/doctor/ai/general-knowledge/stream` | Server-Sent Events (SSE) streaming |
| Extractions & Feedback | `confirmExtraction`, `submitMessageFeedback` | `POST /api/doctor/consultations/:id/ai/extractions/:eid/confirm`, `POST /api/doctor/ai/feedback` | Updates chart + logs AI quality |
| Consultation Save & Plan | `updateConsultation`, `saveTreatmentPlan`, `downloadConsultationReport` | `PATCH /api/doctor/consultations/:id`, `POST .../treatment-plan`, `GET .../report` | Optimistic `version` lock + `?format=html` UTF-8 |
| Appointments & Push | `listFollowUps`, `updateFollowUpStatus`, `listNotifications` | `GET /api/doctor/appointments`, `PATCH /api/doctor/follow-ups/:id`, `GET /api/doctor/notifications` | Paired with FCM/APNs device token registration |
| Medical Library & GraphRAG | `searchMedicalLibrary`, `getRagSubgraph` | `GET /api/doctor/medical-library`, `GET /api/doctor/rag/graph` | Filterable by category & verification status |
| Admin Portal | `adminLogin`, `getAdminOverview`, `getDoctors`, `verifyDoctor` | `POST /api/admin/login`, `GET /api/admin/overview`, `GET/PATCH /api/admin/doctors/*` | Admin-only role guard |

### 6.2 Native Hardware & OS Connections
1. **Secure Storage**: `@capacitor/preferences` / `capacitor-secure-storage-plugin` (iOS Keychain, Android EncryptedSharedPreferences/Keystore) for `accessToken`, `refreshToken`, `trustedDeviceToken`.
2. **Biometrics**: `@capgo/capacitor-native-biometric` (Face ID / Touch ID / Android BiometricPrompt) gating app resume when `biometricEnabled === true`.
3. **Camera**: `@capacitor/camera` (`CameraResultType.Uri` → `Blob` upload) with compression (`maxWidth: 1600`, `quality: 85`) to stay well under the `10 MB` Multer limit.
4. **Push Notifications**: `@capacitor/push-notifications` (FCM + APNs) → new backend endpoint `POST /api/auth/device-token` to bind device tokens to `User.id` for follow-up reminders.
5. **Share & Print**: `@capacitor/share` + `@capacitor/filesystem` to share Regional Patient Copy text to WhatsApp or open/print the UTF-8 consultation report.

---

## 7. Phase-Wise Implementation Plan

Each phase is structured around **Design**, **Components**, **Features**, **Wireframes/Connections**, and **Acceptance Criteria**.

### Phase M1: Native Capacitor Shell, Design Tokens & Secure Auth/Biometrics
- **Design**: Configure Capacitor (`capacitor.config.ts`), iOS/Android app icons & splash screens from `client/public/logo.png`, safe-area CSS (`env(safe-area-inset-*)`), `16px` input font-size rule, and light/dark status bar sync with `ThemeContext`.
- **Components**: `client/src/native/storage.ts`, `client/src/native/biometrics.ts`, `LoginModal.tsx` (biometric unlock button), `App.tsx` (app-state resume lock).
- **Features**:
  - Migrate token persistence in `api.ts` from `localStorage` to native Keychain/Keystore (with web fallback).
  - Add 30-day Trusted Device + Face ID / Fingerprint unlock.
  - Configure `VITE_API_BASE_URL` for native builds and update `server/src/index.ts` CORS allowlist for `capacitor://localhost` and `http://localhost`.
- **Wireframes / Connections**: Screen A (Auth + 2FA OTP + Biometric) ↔ `POST /api/auth/login`, `/verify-2fa`, `/refresh`, `/me`.
- **Acceptance**: Doctor logs in once with BlackSMS 2FA, closes app, reopens, and unlocks via Face ID / Fingerprint without re-entering password or OTP.

### Phase M2: Mobile Navigation Shell, Doctor Dashboard & Quick Consult
- **Design**: Refine `.mobile-bottom-bar` (5 tabs + safe-area padding), build slide-over `More` drawer for `Appointments`, `Medical Library`, `Settings`, `Sign Out`, and convert centered modals into slide-up **Bottom Sheets** on `< 640px`.
- **Components**: `ClinicalSidebar.tsx`, `DoctorDashboard.tsx`, `ServiceStatusBar.tsx`, `DoctorPatientRegistrationModal.tsx`, `client/src/native/haptics.ts`.
- **Features**:
  - 2×2 KPI grid, pull-to-refresh on Dashboard, 1-tap **Quick Consult** bottom sheet with patient search + voice chief complaint.
  - Docked AI Copilot bottom sheet directly from Dashboard.
- **Wireframes / Connections**: Screen B (Dashboard) ↔ `GET /api/doctor/dashboard`, `GET /api/doctor/patients`, `POST /api/doctor/patients/:id/consultations`.
- **Acceptance**: Zero horizontal overflow (`scrollWidth <= innerWidth`) across `360px`–`430px` viewports; Quick Consult launches in ≤ 3 taps.

### Phase M3: AI Clinical Copilot, Voice Input & 4-Bottle Protocol Card
- **Design**: Mobile full-screen chat layout with keyboard-aware sticky composer, pulsing voice mic ring (`useVoiceInput`), GraphRAG mode selector pill, and collapsible `FourBottleProtocolCard` with Option A/B segmented control.
- **Components**: `DoctorAiAssistantPage.tsx`, `ClinicalCopilotPanel.tsx`, `FourBottleProtocolCard.tsx`, `MarkdownMessage.tsx`.
- **Features**:
  - SSE streaming on mobile WebView (`fetch` ReadableStream) with `Stop` button.
  - Native microphone permission handling for `en-IN`, `hi-IN`, `mr-IN` dictation.
  - Interactive `PendingExtraction` confirm/reject cards and thumbs-up/down feedback.
- **Wireframes / Connections**: Screen C (AI Copilot & 4-Bottle Card) ↔ `POST .../ai/message/stream`, `POST /api/doctor/ai/general-knowledge/stream`, `POST .../extractions/:eid/confirm`.
- **Acceptance**: Streaming AI responses, voice dictation, and 4-Bottle Protocol adoption work smoothly with soft keyboard open.

### Phase M4: Consultation 3-Tab Workspace, Bilingual Forms & Patient Copy Share
- **Design**: 3-tab mobile switcher (`Patient Info` | `AI Copilot` | `Docs & Plan`), live Autosave status pill, and dual-language `BiLabel` + `BiInput` layout stacked cleanly for one-handed input.
- **Components**: `ConsultationDetailView.tsx`, `BiLabel.tsx`, `BiInput.tsx`, `client/src/native/share.ts`.
- **Features**:
  - Optimistic concurrency (`version`) autosave while switching tabs.
  - Native Share sheet for **Regional Patient Copy** (EN/HI/MR dosage & precautions) to WhatsApp/SMS, plus native print/PDF export.
- **Wireframes / Connections**: Screen C (`Docs & Plan` tab) ↔ `PATCH /api/doctor/consultations/:id`, `POST .../treatment-plan`, `GET .../report?format=html`.
- **Acceptance**: Doctor can complete a full consultation, adopt a 4-Bottle protocol, and share a Hindi/Marathi Patient Copy via native Share sheet.

### Phase M5: Patient Profile (9 Tabs), Native Camera Scanner & Medical Library
- **Design**: Sticky patient header with persistent allergy alert banner, horizontal snap-scrolling 9-tab bar, single-column vitals/history forms, and touch-friendly `KnowledgeGraphExplorer`.
- **Components**: `DoctorPatientsDirectory.tsx`, `PatientClinicalProfile.tsx`, `DoctorMedicalLibraryPage.tsx`, `KnowledgeGraphExplorer.tsx`, `client/src/native/camera.ts`.
- **Features**:
  - **Scan Report / Prescription** via `@capacitor/camera` → client-side resize/compress → upload to `MedicalDocument` → 1-tap AI `Analyze`.
  - Mobile card layout for Patients Directory replacing wide tables.
- **Wireframes / Connections**: Screen D (Patient Profile & Camera) ↔ `POST /api/doctor/patients/:id/documents`, `POST /api/doctor/documents/:docId/analyze`, `GET /api/doctor/medical-library`, `GET /api/doctor/rag/graph`.
- **Acceptance**: Taking a photo of a lab report uploads, encrypts, and triggers AI document analysis end-to-end on Android & iOS.

### Phase M6: Appointments Agenda, Push Notifications, Settings & Admin Parity
- **Design**: Mobile-first **Agenda List** for Appointments (Today / Upcoming / Overdue), grouped Settings list with Biometric toggle, and mobile-stacked Admin Portal cards.
- **Components**: `DoctorAppointmentsPage.tsx`, `DoctorSettingsPage.tsx`, `AdminPortal.tsx`, `client/src/native/push.ts`, plus backend push token route (`server/src/routes/authRoutes.ts` + notification dispatcher).
- **Features**:
  - FCM (Android) & APNs (iOS) push notifications for follow-up reminders with deep-link navigation directly to the patient/consultation.
  - 1-tap follow-up status update (`completed`, `rescheduled`, `missed`).
- **Wireframes / Connections**: `GET /api/doctor/appointments`, `PATCH /api/doctor/follow-ups/:id`, `POST /api/auth/device-token`, `GET/PATCH /api/admin/*`.
- **Acceptance**: Scheduled follow-up triggers a native push notification; tapping it opens the relevant consultation.

### Phase M7: QA, Clinical Safety Audit & App Store / Play Store Release
- **Design & Verification**: Test across `360×800` (Android) and `390×844` / `430×932` (iOS) in Light & Dark themes and `en` / `hi` / `mr`.
- **Security & Clinical Safety**:
  - Verify zero PHI stored in unencrypted `localStorage` or service worker cache (`sw.js`).
  - Verify all Stage 1–6 safety intercepts (red flags, pediatric/R.E. blocks) render with high-contrast alerts and haptic warnings.
- **Store Release**:
  - Generate signed Android `.aab` (Google Play Console — internal/closed testing first for field clinic validation).
  - Generate signed iOS `.ipa` (TestFlight → Apple App Store) with App Privacy & Medical Disclaimer declarations.

---

## 8. Immediate Next Steps & Open Confirmations
1. Confirm **Capacitor** (wrapping `client/`) as the mobile framework vs. a separate React Native codebase.
2. Confirm Firebase (FCM) + Apple Developer (APNs) credentials for Phase M6 push notifications.
3. Confirm whether **Phase M1** should begin on a dedicated branch off `Testing` (e.g., `feat/mobile-capacitor-m1`).
