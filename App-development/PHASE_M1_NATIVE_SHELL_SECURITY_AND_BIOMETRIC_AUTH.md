# Phase M1: Native Shell, Design Tokens, Security & Biometric Auth

> **Goal:** Establish the production Capacitor shell for Android & iOS, migrate web `localStorage` auth to hardware-backed Keychain/Keystore, add Biometric Unlock (Face ID / Fingerprint), and harden network/CORS boundaries.

---

## 1. System Design & Security Architecture

### 1.1 Zero-Trust Token & Biometric State Machine
On web, `client/src/services/api.ts` stores `electropathy_token`, `electropathy_refresh_token`, `electropathy_admin_token`, `electropathy_trusted_device_*`, and `electropathy_user_cache` in `localStorage`. On mobile, this is upgraded to a **dual-layer enclave model**:

```mermaid
stateDiagram-v2
    [*] --> ColdStart
    ColdStart --> CheckKeychain: Read tokens from Keychain/Keystore
    CheckKeychain --> Unauthenticated: No tokens
    CheckKeychain --> BiometricPrompt: Tokens present & biometricEnabled=true
    CheckKeychain --> HydrateSession: Tokens present & biometricEnabled=false
    BiometricPrompt --> HydrateSession: Biometric Success
    BiometricPrompt --> Credentials2FA: Biometric Failed / Fallback
    Credentials2FA --> OTP2FA: Password OK & !trustedDevice
    Credentials2FA --> HydrateSession: Password OK & trustedDevice valid
    OTP2FA --> HydrateSession: 6-digit BlackSMS OTP OK
    HydrateSession --> Authenticated: GET /api/auth/me -> 200
    HydrateSession --> Reconnecting: Network / 5xx (Preserve Tokens)
    HydrateSession --> Unauthenticated: 401 / 403 / ACCOUNT_SUSPENDED (Wipe Keychain)
```

### 1.2 Single-Flight Token Refresh & Grace Window
- **Problem**: Multiple concurrent API calls on app resume (e.g., `getMe()`, `getDoctorDashboard()`, `getSystemStatus()`) can hit an expired 15-minute access token simultaneously.
- **Solution**:
  - Client (`api.ts`): `refreshPromise` + `navigator.locks` (with in-memory mutex fallback for WebViews lacking `navigator.locks`) ensures **only 1** `POST /api/auth/refresh` flight executes at a time.
  - Server (`tokenService.ts`): 30-day sliding refresh token with a 20–30s rotation grace window and strict `accountStatus !== 'suspended'` check.

---

## 2. Design System, Elements & Native Shell

### 2.1 Capacitor & OS Configuration (`capacitor.config.ts`)
- `appId`: `com.electropathyai.clinical`
- `appName`: `ElectropathyAI`
- `webDir`: `dist`
- **Plugins**:
  - `@capacitor/status-bar`: Syncs light/dark status bar style (`Style.Dark` / `Style.Light`) with `ThemeContext.tsx`.
  - `@capacitor/keyboard`: `resize: 'native'` (Android `adjustResize`, iOS scroll-into-view) so inputs are never occluded.
  - `@capacitor/splash-screen`: Branded `#08142E` splash matching `client/public/logo.png`, auto-hidden after `App.tsx` finishes `checkAuth()`.
  - `capacitor-secure-storage-plugin` + `@capgo/capacitor-native-biometric`.

### 2.2 Design Tokens & Safe-Area Rules (`client/src/index.css`)
- **Color Palette**: Preserve Light (`--primary: #0F4C5C`, `--bg-page: #F7F6F2`) and Dark (`--primary: #3D8B9E`, `--bg-page: #0E141B`).
- **Safe Areas**:
  - `padding-top: env(safe-area-inset-top)` on `.nav-header` and sticky app headers.
  - `padding-bottom: env(safe-area-inset-bottom)` on auth footer and bottom bars.
- **iOS Input Zoom Prevention**: Enforce `font-size: 16px` on `.input-field` on touch viewports (`@media (max-width: 860px)`).

---

## 3. Components & Native Bridge Modules

| File | Responsibility |
| :--- | :--- |
| `client/src/native/platform.ts` | Exports `isNative()`, `getPlatform()` (`ios` \| `android` \| `web`). |
| `client/src/native/storage.ts` | Async `getSecret(key)`, `setSecret(key, val)`, `removeSecret(key)` backed by Keychain/Keystore on native and `localStorage` on web. |
| `client/src/native/biometrics.ts` | `isBiometricAvailable()`, `promptBiometric(reason)` using Face ID / Touch ID / Android BiometricPrompt. |
| `client/src/services/api.ts` | Boot-time hydration of in-memory token cache from `storage.ts`; `VITE_API_BASE_URL` absolute HTTPS origin for native builds. |
| `client/src/components/LoginModal.tsx` | Adds **"Unlock with Face ID / Fingerprint"** CTA when `trustedDeviceToken` + `biometricEnabled` are present, plus post-OTP biometric enrollment prompt. |
| `client/src/App.tsx` | Listens to `App.addListener('appStateChange')` to lock sensitive clinical views if backgrounded > 5 minutes when biometrics are enabled. |

---

## 4. Wireframe & API Connections

```text
+---------------------------------------+
| [Logo] ElectropathyAI   [EN | हिं | मरा]|
+---------------------------------------+
|  [ Doctor Portal ]  [ Admin Portal ]  |
|                                       |
|  Email or Mobile (+91)                |
|  [ dr.wandhare@clinic.in            ] |
|  Password                             |
|  [ ••••••••••••••••           (eye) ] |
|  [x] Trust this device for 30 days    |
|  [     Sign In & Send OTP  ->       ] |
|                                       |
|  --- Quick Unlock ---                 |
|  [  Unlock with Biometrics (FaceID) ] |
+---------------------------------------+
```

- **Endpoints**:
  - `POST /api/auth/login` (`identifier`, `password`, `portal`, `trustedDeviceToken`)
  - `POST /api/auth/verify-2fa` (`challengeToken`, `otp`, `trustDevice`)
  - `POST /api/auth/resend-2fa`
  - `POST /api/auth/refresh`
  - `GET /api/auth/me`
  - `POST /api/auth/logout`
- **Backend CORS Update (`server/src/index.ts`)**: Allow `capacitor://localhost` (iOS) and `http://localhost` / `https://localhost` (Android) in `corsOptions`.

---

## 5. Production Engineering, Testing & Acceptance

- **Failure Mode — Keychain Unavailable / Biometric Lockout**: Fall back gracefully to Password + 2FA OTP; never crash or leave partial tokens.
- **Failure Mode — Cold Start Network Timeout**: `App.tsx` enters `reconnecting` state, preserves Keychain tokens, and retries every `10s` (pausing when app is backgrounded).
- **Acceptance Criteria**:
  1. Tokens are absent from unencrypted `localStorage` on native iOS/Android.
  2. Biometric unlock restores session in `< 1s` after cold start.
  3. Backgrounding for > configured timeout triggers biometric re-verification on resume.
