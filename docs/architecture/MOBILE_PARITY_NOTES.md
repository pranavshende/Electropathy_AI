# Mobile Web Parity & Responsive Design Notes

- **Scope Boundary**: Native iOS/Android applications (`FEAT-084`) are now implemented via **Capacitor** wrapping `client/` (`client/capacitor.config.ts`, `client/src/native/`), sharing 100% of the React 19 UI, translations (`en`/`hi`/`mr`), and Stage 1–6 clinical workflows with the responsive web application.
- **Native Capabilities (`client/src/native/`)**:
  - Hardware-backed Keychain/Keystore token storage (`storage.ts`) + Face ID / Fingerprint biometric unlock (`biometrics.ts`)
  - Native Speech Recognition (`useVoiceInput.ts`), Haptics (`haptics.ts`), Bottom Sheet UI (`MobileBottomSheet.tsx`), Native Share (`share.ts`), Camera Document Scanner with EXIF stripping (`camera.ts`), and FCM/APNs Push Notifications (`push.ts` + `POST /api/auth/device-token`)
- **Unified Responsive Breakpoints (`global.css`, `ClinicalSidebar.tsx`, `AdminPortal.tsx`)**:
  - Desktop (`1440x900`): Sticky dark slate sidebar with **6 primary items** + footer Profile Menu popover.
  - Mobile (`390x844`): Slide-over navigation drawer with all 6 primary destinations + Profile Menu actions (`My Profile`, `Theme`, `Language`, `Password`, `Sign Out`).
- **Browser-Verified Measurements (`playwrightUiE2ETest.ts`, Google Chrome 158)**:
  - Doctor Desktop (`1440x900`) horizontal overflow: **0 px** (`scrollWidth <= innerWidth + 1`)
  - Doctor Mobile (`390x844`) horizontal overflow: **0 px**
  - Admin Mobile (`390x844`) horizontal overflow: **0 px**
