# Phase M7: Production QA, Clinical Safety Audit & Store Release

> **Goal:** Validate the complete Android & iOS mobile application against clinical safety, OWASP MASVS mobile security, 60fps performance budgets, and execute staged Play Store & App Store releases.

---

## 1. System Design: Production Verification & Release Pipeline

```mermaid
flowchart LR
    PR["Feature Branch -> Testing"] --> CI["CI Gate: Lint + TypeScript + Server Stage 1-6 Tests"]
    CI --> Build["Vite Prod Build + Capacitor Sync (iOS & Android)"]
    Build --> Matrix["Device Matrix QA (360px-430px, Light/Dark, EN/HI/MR)"]
    Matrix --> Security["OWASP MASVS & Zero-PHI Audit"]
    Security --> Internal["Internal Track (Play Console Internal + TestFlight)"]
    Internal --> Prod["Staged Rollout (10% -> 50% -> 100%)"]
```

---

## 2. Production Quality, Security & Performance Budgets

### 2.1 Performance & Battery SLIs
| Metric | Target Budget | Verification Method |
| :--- | :--- | :--- |
| **Cold Start to Interactive Shell** | `< 1.5s` (cached session) | Android Profiler / Xcode Instruments |
| **UI Frame Rate** | `60fps` (zero dropped frames on sheet/chat scroll) | Chrome DevTools / Safari Web Inspector |
| **Bundle Chunking** | Lazy-loaded `AdminPortal`, `DoctorAiAssistantPage`, `DoctorMedicalLibraryPage` | `vite build` chunk size report |
| **Horizontal Overflow** | `0px` (`scrollWidth <= innerWidth + 1`) | Automated Playwright `390×844` + `360×800` |

### 2.2 OWASP MASVS & Clinical Safety Checklist
- **MASVS-STORAGE**: Zero JWTs, refresh tokens, or patient PHI in unencrypted `localStorage`, `sw.js`, or WebView HTTP cache.
- **MASVS-AUTH**: Biometric prompt backed by Keychain/Keystore; `401/403` and `ACCOUNT_SUSPENDED` immediately wipe Keychain and return to Login.
- **MASVS-NETWORK**: TLS 1.3 enforced (`cleartextTrafficPermitted="false"` in Android `network_security_config.xml`; ATS enabled on iOS).
- **Clinical Safety**:
  - Stage 1–6 deterministic safety intercepts (red flags, pediatric/R.E. blocks) verified on mobile `FourBottleProtocolCard`.
  - `MedicalDisclaimer` visible on auth & workspace footer; App Store medical disclaimer metadata prepared.

---

## 3. Store Release & Rollout Plan

1. **Android (Google Play Console)** — *First Release*:
   - Build signed `.aab` with ProGuard/R8 enabled.
   - Internal Testing → Closed Beta with Dr. Ashish Wandhare & pilot clinicians → Production staged rollout (`10% -> 50% -> 100%`).
2. **iOS (App Store Connect)**:
   - Build signed `.ipa` via Xcode Cloud / Fastlane.
   - TestFlight Beta → App Store Review (include demo clinician credentials + 2FA test instructions + clinical decision support disclaimer) → Production release.
3. **Post-Release Observability**:
   - Monitor API `5xx` rates, token refresh failure spikes, push delivery rates, and crash-free sessions (`> 99.5%` target).

---

## 4. Final Acceptance Criteria
- [ ] All Phase M1–M6 acceptance criteria pass on physical Android & iOS devices in `en`, `hi`, and `mr` (Light & Dark themes).
- [ ] Zero-PHI-at-rest and TLS-only audits pass.
- [ ] Signed `.aab` and `.ipa` approved and live in Internal/TestFlight and ready for staged production rollout.
