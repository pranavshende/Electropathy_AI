# ElectropathyAI Mobile App — Testing & Debugging Plan (Automated & Manual)

> **Scope:** End-to-end automated and manual testing, device matrix QA, and production debugging playbook for the **ElectropathyAI** Android & iOS Capacitor application (`client/` + `server/`), covering **Phases M1–M7**.

---

## 1. Testing Strategy & Quality Pyramid

```mermaid
flowchart TB
    L5["5. Real-Device Manual QA (Android & iOS Physical Devices)"]
    L4["4. Backend Integration & Clinical Safety (npm test + test:graphrag)"]
    L3["3. Automated Mobile Viewport E2E (Playwright 360x800 & 390x844)"]
    L2["2. Unit & Native Bridge Contract Tests (storage, biometrics, camera, share, push)"]
    L1["1. Static & Build Gates (tsc -b, oxlint, vite build, npx cap sync)"]
    L1 --> L2 --> L3 --> L4 --> L5
```

### Target Device & Environment Matrix
| Platform | Viewport / OS | Themes & Languages | Network Profiles |
| :--- | :--- | :--- | :--- |
| **Android (Small/Standard)** | `360×800` (API 26+ / Android 8–15) | Light & Dark, `en` / `hi` / `mr` | Wi-Fi, 4G, Offline / Reconnect |
| **iOS (Standard/Pro Max)** | `390×844` & `430×932` (iOS 15–18) | Light & Dark, `en` / `hi` / `mr` | Wi-Fi, 5G, Airplane Mode toggle |
| **Mobile Web / PWA** | Chrome Android & Safari iOS | Light & Dark, `en` / `hi` / `mr` | Throttled 3G/4G |

---

## 2. Automated Testing Plan

### 2.1 Layer 1 — Static Analysis, Build & Capacitor Sync (Every Commit / PR)
Run inside `client/` and `server/`:
1. **TypeScript & Vite Production Bundle**:
   ```bash
   npm --prefix client run build
   ```
   - Verifies strict TypeScript (`tsc -b`) and chunk splitting (`index.js`, `ClinicalCopilotPanel`, `AdminPortal`, `DoctorPatientsDirectory`).
2. **Linter**:
   ```bash
   npm --prefix client run lint
   ```
   - Must exit with **`0` errors** (`oxlint`).
3. **Capacitor Native Sync**:
   ```bash
   npm --prefix client run mobile:sync
   ```
   - Verifies `dist/` copies cleanly into `android/app/src/main/assets/public` and `ios/App/App/public` with all 12 Capacitor plugins resolved.

### 2.2 Layer 2 — Native Bridge & Logic Unit Tests
Test each `client/src/native/*` and utility module with mocked Capacitor plugins (`Capacitor.isNativePlatform = () => true | false`):

| Module | Automated Assertions |
| :--- | :--- |
| `native/storage.ts` | `hydrateSecureStorage()` populates in-memory cache; `setSecret`/`removeSecret` never leave auth tokens in `localStorage` when `isNative() === true`. |
| `native/biometrics.ts` | Returns `{ available: false, biometryType: 'none' }` on web; maps `FACE_ID` → `'face'`, `FINGERPRINT` → `'fingerprint'`; handles user cancel gracefully (`false`, no crash). |
| `native/camera.ts` | `compressAndStripExif()` scales images `> 1600px` down to `<= 1600px`, outputs `image/jpeg`, revokes `URL.createObjectURL()`, and stays `< 10 MB`. |
| `native/share.ts` | Uses `@capacitor/share` on native, falls back to `navigator.share` then `navigator.clipboard.writeText` on web. |
| `native/push.ts` | Registers listener once (`pushInitialized` guard), sends token to `POST /api/auth/device-token`, dispatches `electropathy:navigate-deep-link` on tap. |
| `utils/useVoiceInput.ts` | Uses `@capacitor-community/speech-recognition` on native (`en-IN`/`hi-IN`/`mr-IN`), Web Speech API on web; cleans up on unmount. |
| `services/api.ts` | Concurrent `401` responses trigger **exactly 1** `POST /api/auth/refresh` flight; `5xx`/network error preserves tokens; `401`/`403`/`ACCOUNT_SUSPENDED` wipes Keychain & fires `electropathy:session-ended`. |

### 2.3 Layer 3 — Automated Mobile Viewport E2E (`playwright-core`)
Using the repo's existing `playwright-core` dependency, run an automated mobile viewport suite at **`360×800`** and **`390×844`** (`hasTouch: true`, `isMobile: true`):

1. **Zero Horizontal Overflow Check**:
   - Assert `document.documentElement.scrollWidth <= window.innerWidth + 1` across **every** screen: Login, Dashboard, Quick Consult Sheet, AI Assistant, Patients Directory, Patient Profile (all 8/9 tabs), Consultation 3-Tab Workspace, Appointments Agenda, Medical Library, Settings, and Admin Portal.
2. **Touch-Target & Font-Size Audit**:
   - Assert all interactive `.mobile-bottom-btn`, `.btn-primary`, and icon buttons have bounding box `>= 40×40px` (target `44×44px`).
   - Assert all `.input-field` elements compute `fontSize >= 16px` at `<= 860px` viewport (prevents iOS auto-zoom).
3. **Zero-PHI Storage & Service Worker Audit**:
   - After logging in and opening a Patient Profile + Consultation, assert `localStorage` contains **zero** patient names, chief complaints, vitals, or AI messages.
   - Assert `sw.js` `NEVER_CACHE_PREFIXES` rejects `/api/`, `/auth/`, `/doctor/`, `/admin/`, `/patients/`, `/conversations/`.
4. **Core Flows E2E**:
   - Login + 2FA OTP → Dashboard KPIs render → Open Quick Consult Bottom Sheet → Create Consultation → Switch `Patient Info` / `AI Copilot` / `Docs & Plan` tabs → Send AI query & render `FourBottleProtocolCard` → Adopt Option A.

### 2.4 Layer 4 — Backend & Clinical Safety Integration Tests
Run against `server/` after any mobile-related backend change (CORS, `POST /api/auth/device-token`):
```bash
npm --prefix server run test:graphrag
npm --prefix server test
```
- Confirms `POST /api/auth/device-token` rejects unauthenticated requests (`401`), caps stored tokens at 5 per user, and preserves Stage 1–6 clinical safety & GraphRAG accuracy.

---

## 3. Manual Testing Plan (Step-by-Step Test Suites)

### Suite M1: Cold Start, Auth, 2FA & Biometric Security
- [ ] **TC-M1.1 Fresh Login & Keychain Persistence**: Sign in with email/mobile + password + BlackSMS 6-digit OTP with `Trust this device` checked. Force-kill the app, reopen → verify **Unlock with Face ID / Fingerprint** prompts and restores Dashboard without re-entering password/OTP.
- [ ] **TC-M1.2 Biometric Cancel / Fallback**: Tap Cancel on Face ID / Fingerprint prompt → verify app falls back cleanly to Login screen without crashing or wiping trusted device state.
- [ ] **TC-M1.3 Background Timeout Lock**: Background the app for `> 5 minutes`, resume → verify biometric re-verification prompt appears before showing patient charts.
- [ ] **TC-M1.4 Account Suspension / Revoke**: Suspend doctor in Admin Portal while mobile session is active → next API call returns `403 ACCOUNT_SUSPENDED`, wipes Keychain, and redirects to Login/Suspended screen.

### Suite M2: Navigation Shell, Bottom Sheets & Offline Resilience
- [ ] **TC-M2.1 5-Tab Bottom Bar & `More` Drawer**: Tap `Home`, `AI`, `Patients`, `Visits`, `More` → feel subtle `impactLight` haptic, verify active teal highlight (`#5EEAD4`), and confirm `More` drawer opens `Appointments`, `Medical Library`, `Settings`, `Theme`, `Language`, `Sign Out`.
- [ ] **TC-M2.2 Quick Consult (≤ 3 Taps)**: On Dashboard, tap `Quick Consult` → Bottom Sheet slides up (`240ms`) → pick recent patient → tap a bilingual complaint chip → tap `Start & Open AI Copilot` → verify `notifySuccess` haptic and direct navigation into Consultation Workspace.
- [ ] **TC-M2.3 Network Drop & Reconnect**: Toggle Airplane Mode ON → verify non-destructive `Reconnecting…` banner appears and tokens are **not** cleared. Toggle Airplane Mode OFF → verify workspace recovers automatically.

### Suite M3: AI Copilot, Voice Dictation & 4-Bottle Protocol
- [ ] **TC-M3.1 Voice Dictation (`en-IN`, `hi-IN`, `mr-IN`)**: Switch language to `HI` and `MR`, tap `Mic` in AI Copilot → verify pulsing red ring (`.mic-listening-pulse`) + OS mic permission prompt → speak clinical complaint → verify Devanagari/English transcript populates input.
- [ ] **TC-M3.2 SSE Streaming & Stop**: Send complex clinical query → verify smooth token streaming, keyboard stays above composer, and tapping `Stop` aborts the stream cleanly preserving partial text.
- [ ] **TC-M3.3 4-Bottle Protocol & Safety Intercept**: Trigger a protocol → switch `Option A` / `Option B` → tap `Adopt Protocol` (`notifySuccess` haptic). Trigger a red-flag/R.E. contraindication → verify red Safety Intercept banner + `notifyWarning` haptic.

### Suite M4: Consultation 3-Tab Workspace, Bilingual Forms & Native Share
- [ ] **TC-M4.1 3-Tab Switcher & Autosave**: Edit `Chief Complaint` using `BiInput` (`EN` / `हिं` / `मरा` phonetic transliteration), switch to `AI Copilot` tab → verify `Saving…` → `Saved` pill updates.
- [ ] **TC-M4.2 OCC `409 Conflict`**: Open the same consultation on Web and Mobile, save on Web first, then edit on Mobile → verify conflict resolution prompt appears without silently overwriting data.
- [ ] **TC-M4.3 Regional Patient Copy Share**: Open Report → select `Patient Copy (HI/MR)` → tap `Share / Copy` → verify native OS share sheet opens WhatsApp/SMS with intact Devanagari text; tap `Print / Save Regional PDF` → verify UTF-8 HTML file shares cleanly.

### Suite M5: Patient Profile (9 Tabs) & Native Camera Scanner
- [ ] **TC-M5.1 Horizontal 9-Tab Swipe**: Swipe across all Patient Profile tabs (`Overview` through `Follow-ups`) → verify smooth horizontal scroll with zero page-level horizontal overflow.
- [ ] **TC-M5.2 Camera Capture & EXIF Strip**: In `Documents` tab, tap `Scan Report` → capture photo of a lab report → verify upload succeeds (`< 10 MB`), `notifySuccess` fires, and `Analyze Report` extracts values.

### Suite M6: Appointments Agenda, Push Notifications & Settings
- [ ] **TC-M6.1 Agenda Default & 1-Tap Complete**: Open `Appointments` → verify Agenda List renders by default on mobile → tap `Done` on a follow-up → verify `notifySuccess` haptic and status update.
- [ ] **TC-M6.2 Push Notification Deep Link**: Trigger a push notification containing `consultationId` while app is backgrounded/closed → tap notification → verify lock-screen text has **zero PHI** and app opens directly to that consultation.
- [ ] **TC-M6.3 Settings Biometric Toggle**: Toggle Face ID / Fingerprint Quick Unlock OFF in Settings → kill & reopen app → verify app opens without biometric prompt.

---

## 4. Debugging Playbook (Automated & Manual)

### 4.1 Android Debugging (WebView + Native)
- **Connect Device / Emulator**:
  ```bash
  adb devices
  adb reverse tcp:5000 tcp:5000   # Forward local backend port 5000 to phone
  ```
- **Chrome DevTools Remote Inspection**:
  1. Enable **USB Debugging** on Android device.
  2. Open `chrome://inspect/#devices` in desktop Chrome.
  3. Click **Inspect** under `com.electropathyai.clinical` WebView to inspect Console, Network (SSE streams, `401` refresh), Application Storage (verify zero PHI), and CSS layout.
- **Native Logs (`logcat`)**:
  ```bash
  adb logcat -s Capacitor Console Chromium
  ```

### 4.2 iOS Debugging (WKWebView + Xcode)
- **Safari Web Inspector**:
  1. On iPhone/Simulator: *Settings → Safari → Advanced → Web Inspector = ON*.
  2. On macOS Safari: *Develop → [Device Name] → ElectropathyAI* for full DOM, Console, and Network inspection.
- **Xcode Console**: Filter by `ElectropathyAI` or `Capacitor` to inspect Keychain errors, `NSCameraUsageDescription` / `NSMicrophoneUsageDescription` / `NSFaceIDUsageDescription` permission crashes, and APNs registration tokens.

### 4.3 Common Mobile Failure Modes & Fast Fixes

| Symptom | Likely Root Cause | Diagnostic Check | Fix |
| :--- | :--- | :--- | :--- |
| **API calls fail with `CORS` or `Failed to fetch` on phone** | `VITE_API_BASE_URL` missing in `.env.production` (relative `/api` hits `capacitor://localhost`), or origin missing in `server/src/index.ts` | Inspect Network tab in `chrome://inspect` / Safari Inspector | Set `VITE_API_BASE_URL=https://<api-host>/api` and rebuild + `cap sync`; verify `nativeAppOrigins` in `server/src/index.ts` |
| **Infinite login loop / logged out on app switch** | Keychain read failed before `checkAuth()` or `401` refresh race | Check `api.hydrateStorage()` timing & `POST /auth/refresh` status | Ensure `await api.hydrateStorage()` runs first in `App.tsx`; verify single-flight `refreshPromise` |
| **iOS screen zooms in when tapping an input** | Input computed `font-size < 16px` | Inspect computed style on `.input-field` | Keep `font-size: 16px` in `@media (max-width: 860px)` in `client/src/index.css` |
| **Soft keyboard covers AI Copilot input** | Capacitor Keyboard resize mode misconfigured | Check `client/capacitor.config.ts` | Ensure `Keyboard: { resize: 'native', resizeOnFullScreen: true }` |
| **Camera upload rejected (`413` / Multer `> 10 MB`)** | Uncompressed 12 MP camera photo uploaded directly | Check `File.size` in Network `multipart/form-data` | Ensure upload goes through `captureClinicalDocument()` (`1600px`, JPEG `0.85`) |
| **iOS Voice Dictation button hidden** | Missing `NSMicrophoneUsageDescription` or `NSSpeechRecognitionUsageDescription` in `Info.plist` | Check `CapSpeechRecognition.available()` result | Add both usage description keys to `ios/App/App/Info.plist` |

---

## 5. QA Exit & Release Sign-Off Checklist
- [ ] `npm --prefix client run build` and `npm --prefix client run lint` pass with **0 errors**.
- [ ] `npm --prefix server test` and `npm --prefix server run test:graphrag` pass **100%**.
- [ ] Playwright mobile viewport audit (`360×800` & `390×844`) reports **`0px` horizontal overflow** and **zero PHI** in `localStorage` / `sw.js`.
- [ ] All Manual Suites (**M1–M6**) pass on at least 1 physical Android device and 1 physical iOS device in Light/Dark modes and `en`/`hi`/`mr`.
- [ ] Production environment uses HTTPS TLS 1.3 (`VITE_API_BASE_URL`), testing 2FA OTP override (`123456`) is removed, and signed `.aab` / `.ipa` are verified in Internal/TestFlight tracks.
