# ElectropathyAI Mobile Application — Master System Architecture & Phase Index

> **Location:** `App-development/`  
> **Baseline Reference:** [MOBILE_APP_DESIGN_AND_IMPLEMENTATION_PLAN.md](../docs/mobile/MOBILE_APP_DESIGN_AND_IMPLEMENTATION_PLAN.md)  
> **Target Platforms:** Android (API 26+) & iOS (iOS 15+) via **Capacitor** wrapping `client/` (React 19 + Vite 8 + Tailwind CSS v4) connected to `server/` (Express 5 + Prisma 7 + PostgreSQL/`pgvector` + Gemini/GraphRAG).

---

## 1. Phase Directory

| Phase | Document | Core System Design Focus |
| :--- | :--- | :--- |
| **M1** | [PHASE_M1_NATIVE_SHELL_SECURITY_AND_BIOMETRIC_AUTH.md](./PHASE_M1_NATIVE_SHELL_SECURITY_AND_BIOMETRIC_AUTH.md) | Zero-Trust Token Lifecycle, Keychain/Keystore Enclave, Biometric Gate, Single-Flight Refresh (`navigator.locks`), CORS/CSP |
| **M2** | [PHASE_M2_NAVIGATION_SHELL_DASHBOARD_AND_QUICK_CONSULT.md](./PHASE_M2_NAVIGATION_SHELL_DASHBOARD_AND_QUICK_CONSULT.md) | App Shell State Machine, SWR Caching, Bottom-Sheet Modal System, Haptics Engine, 3-Tap Quick Consult |
| **M3** | [PHASE_M3_AI_COPILOT_STREAMING_VOICE_AND_4BOTTLE_PROTOCOL.md](./PHASE_M3_AI_COPILOT_STREAMING_VOICE_AND_4BOTTLE_PROTOCOL.md) | SSE Streaming with Backpressure & AbortControl, Voice Pipeline (`en-IN`/`hi-IN`/`mr-IN`), Stage 1–6 Protocol State Machine |
| **M4** | [PHASE_M4_CONSULTATION_WORKSPACE_BILINGUAL_AND_SHARE.md](./PHASE_M4_CONSULTATION_WORKSPACE_BILINGUAL_AND_SHARE.md) | Optimistic Concurrency Control (`version`), Zero-PHI-on-Disk Autosave, Bilingual Transliteration, Native Share/Print |
| **M5** | [PHASE_M5_PATIENT_PROFILE_CAMERA_SCANNER_AND_LIBRARY.md](./PHASE_M5_PATIENT_PROFILE_CAMERA_SCANNER_AND_LIBRARY.md) | Camera Capture & Client Compression, EXIF Stripping, Multipart Upload Resilience, GraphRAG Touch Explorer |
| **M6** | [PHASE_M6_APPOINTMENTS_PUSH_NOTIFICATIONS_SETTINGS_AND_ADMIN.md](./PHASE_M6_APPOINTMENTS_PUSH_NOTIFICATIONS_SETTINGS_AND_ADMIN.md) | FCM/APNs Push Pipeline, Idempotent Reminder Scheduler, Deep-Link Router, Admin Mobile Parity |
| **M7** | [PHASE_M7_PRODUCTION_QA_CLINICAL_SAFETY_AND_STORE_RELEASE.md](./PHASE_M7_PRODUCTION_QA_CLINICAL_SAFETY_AND_STORE_RELEASE.md) | Device Matrix QA, OWASP MASVS Security Audit, 60fps & Cold-Start Budgets, Signed `.aab`/`.ipa` & Staged Rollout |
| **QA** | [MOBILE_TESTING_AND_DEBUGGING_PLAN.md](./MOBILE_TESTING_AND_DEBUGGING_PLAN.md) | Automated (Static, Unit, Playwright Mobile Viewport, GraphRAG/CDSS) & Manual Suites + Android/iOS Debugging Playbook |

---

## 2. Global Production System Architecture

```mermaid
flowchart TB
    subgraph Client["Mobile App (Capacitor + React 19 + Vite 8)"]
        UI["UI Layer (Light/Dark + EN/HI/MR)"]
        State["In-Memory State + SWR Cache (Zero PHI on Disk)"]
        Native["Native Bridge (client/src/native/)"]
        SecStore["Keychain / Keystore (Tokens Only)"]
        UI --> State --> Native
        Native --> SecStore
    end

    subgraph Edge["API Gateway / TLS Termination"]
        TLS["HTTPS / TLS 1.3 + Rate Limiter"]
        CORS["Strict Origin Allowlist (capacitor://localhost, https://localhost, Web)"]
    end

    subgraph Backend["Express 5 + Prisma 7 Server"]
        Auth["Auth & 2FA Service (BlackSMS + Grace Window)"]
        Clinical["Clinical & Consultation Service (OCC version)"]
        StageEngine["Deterministic Stage 1-6 Remedy Engine"]
        Copilot["Clinical Copilot + Hybrid GraphRAG (SSE)"]
        PushWorker["Push Dispatcher (FCM / APNs)"]
    end

    subgraph Data["PostgreSQL + pgvector + Encrypted Storage"]
        DB[(Supabase PostgreSQL + pgvector)]
        DocStore["Encrypted Clinical Document Store"]
    end

    Client -->|HTTPS + Bearer JWT| TLS --> CORS --> Backend
    Backend --> DB
    Backend --> DocStore
```

---

## 3. Cross-Cutting Production Engineering Principles

1. **Zero-PHI-at-Rest on Device**:
   - Encrypted Keychain/Keystore stores **only** `accessToken`, `refreshToken`, `trustedDeviceToken`, and `biometricEnabled` flag.
   - Patient demographics, vitals, clinical notes, and AI transcripts remain **strictly in-memory** and are purged on logout, suspension, or `401/403` auth rejection.
   - `sw.js` caches only static shell assets (JS/CSS/fonts/icons), never `/api/*` responses.
2. **Resilience & Graceful Degradation**:
   - Transient `5xx` or network drops preserve tokens and surface the non-destructive `Reconnecting…` banner (`App.tsx`) with exponential backoff.
   - Backend circuit breaker (`server/src/db/circuitBreaker.ts`) + `ServiceStatusBar` give clinicians real-time visibility into API, DB, and RAG health.
3. **Deterministic Clinical Safety**:
   - AI Copilot never invents ungrounded remedies; Stage 1–6 deterministic rules and `PendingExtraction` confirmation gates remain server-enforced.
4. **Performance & Battery Budgets**:
   - Cold start to interactive shell: `< 1.5s` (cached user shell + lazy-loaded route chunks).
   - UI animations: strictly `transform` and `opacity` at `60fps`, respecting `prefers-reduced-motion`.
   - SSE streams and `ServiceStatusBar` polling (`30s`) pause automatically when the app enters the background (`App.addListener('appStateChange')`).
