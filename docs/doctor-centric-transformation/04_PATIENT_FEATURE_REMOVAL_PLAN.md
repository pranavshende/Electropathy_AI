# 04 — Patient Feature Removal & Safe Migration Plan

Strict decommissioning plan ensuring **zero patient-facing login, registration, dashboards, chatbots, or APIs** remain accessible at either the frontend or backend layer—while **preserving 100% of existing patient medical cases and consultation records** for authorized Doctor access.

---

## 1. Frontend Components, Routes & UI Elements to Remove or Migrate

| Target File & Lines | Patient-Facing Element | Action | Replacement / Reuse Plan |
|---|---|---|---|
| `client/src/App.tsx:41-59, 64-78, 95, 138-153` | Patient session check, `activeTab: 'chat' \| 'records'`, rendering `ChatHistoryView` & `CaseHistoryList` for `role: 'patient'` | **Remove & Replace** | Reject legacy `patient` sessions on boot; route authenticated Doctors (`practitioner`/`doctor`) to `DoctorPortal` and Admins to `AdminPortal`. |
| `client/src/components/LoginModal.tsx:39-105, 145-315` | `portal = 'patient'`, Phone OTP registration (`otp_register`), Forgot Password OTP, `userType` selector (`patient`/`student`/`researcher`), Demo Patient autofill (`8421358609`), Hero Patient Copy | **Remove & Redesign** | Replace with clean **Clinical Portal Sign-In** for **Authorized Doctors & Administrators** only. No patient login or self-registration. |
| `client/src/components/Navbar.tsx:80-137, 234, 285-305` | `"Consultations"` & `"Records"` patient tabs, `"Verified Patient"` badge (`line 234`), Patient Mobile Bottom Dock (`lines 285-305`), `"Access Portal"` CTA | **Remove & Replace** | Replace with `ClinicalSidebar` + `TopHeader` showing Doctor Name/Credentials (`Verified Practitioner`) and Admin Navigation. |
| `client/src/components/ChatHistoryView.tsx:1-1875` | Entire Patient Chatbot screen, quick patient prompt chips (`Lymphatic`, `Fever`, etc.), `handlePromptClick`, self-service `PatientIntakeWizard` prompt | **Retire Screen / Reuse Parts** | Remove patient chat route completely. Reuse `MarkdownMessage`, copy action, and message list pattern inside the **Center Panel** (`ClinicalCopilotPanel`) of the Doctor Consultation Workspace. |
| `client/src/components/CaseHistoryList.tsx:1-453` | Patient self-service `"My Clinical Records"` vault (`"Isolated & Private Vault"`) | **Retire Screen / Reuse Parts** | Remove patient self-record access. Convert table/modal/print logic into Doctor-only `PatientDirectory` & `ConsultationReportPrint`. |
| `client/src/components/PatientIntakeWizard.tsx:1-853` | Self-service patient intake modal defaulting `contactNumber` to logged-in patient (`line 46`) | **Convert & Reuse** | Refactor into Doctor-managed `PatientRegistrationForm` adding auto Patient ID, optional fields, Clinical Measurements (`BP`, `HR`, `Temp`, `SpO2`, `Height`, `Weight`), and Consent capture. |
| `client/src/components/ThinkingTimeline.tsx:27-84` | Patient-facing reassurance copy | **Modify & Reuse** | Repurpose for Doctor CDSS reasoning stages (`Patient Context` $\to$ `Differential Analysis` $\to$ `Safety & Interactions` $\to$ `Evidence Synthesis`). |
| `client/src/components/MedicalDisclaimer.tsx:1-112` | Patient self-care warning (`t.disclaimer.fullText`) | **Modify** | Convert to **Clinical Decision Support Notice** reminding treating Doctors that AI outputs are drafts requiring practitioner verification. |
| `client/src/i18n/translations.ts` | Patient login, hero pathways, patient chat prompts, `verifiedPatient` strings | **Clean Up** | Remove obsolete patient-facing keys; retain/repurpose `intake`, `protocol`, and add Doctor CDSS keys (`en`/`hi`/`mr` subject to confirmation). |
| `client/src/services/api.ts:27-180, 388-407` | `sendOtp`, `verifyOtp`, `resetPassword`, `initPatientChat`, `sendPatientChatMessage`, `createPatientCase` (patient scope), `electropathy_token` patient flow | **Remove / Refactor** | Remove patient OTP & patient chat methods; add `/api/doctor/*` and `/api/admin/*` methods cleanly. |

---

## 2. Backend Routes, Controllers, Services & Middlewares to Disable / Remove / Migrate

| Target File & Lines | Patient-Facing Endpoint / Logic | Security Action | Data Preservation & Replacement |
|---|---|---|---|
| `server/src/routes/conversationRoutes.ts:1-19` & `server/src/index.ts:26,32` | `/api/conversations/*` and `/conversations/*` patient chat routes (`chat-init`, `/:id/chat`, CRUD) | **Remove / Disable with `410 Gone` or `403`** | Preserve existing `conversations` and `messages` rows in DB as historical archive; migrate AI chat exclusively to `/api/doctor/consultations/:id/ai-chat` (`requireDoctor`). |
| `server/src/routes/patientRoutes.ts:1-15` & `patientController.ts:39-45,105-108` | Patient self-service `/api/patients` (`role === 'patient'` creating/viewing own cases by `mobileNumber`) | **Modify (Block `patient` role)** | Enforce `requireDoctor` on all `/api/patients/*` routes; replace `mobileNumber` filtering with `DoctorPatientAccess` authorization. |
| `server/src/routes/authRoutes.ts:9-18` & `authController.ts:16-378` | Public `/send-otp`, `/verify-otp`, `/reset-password` creating `role: 'patient'` users, hardcoded `Password@1234` fallback, dev auto-login | **Remove Patient Signup & Hardcode Bypass** | Remove `createFromMobile` (`userService.ts:119-152`). Restrict `/auth/login` to verified `doctor` (`practitioner`) and `admin` accounts; reject any legacy `role === 'patient'` account with `403`. |
| `server/src/middlewares/authMiddleware.ts:32-46` | Accepts any active `User` regardless of `role === 'patient'` | **Harden** | Add explicit check: `if (user.role === 'patient' \|\| user.role === 'student') return res.status(403).json({ message: 'Patient access has been discontinued. Authorized clinicians only.' })`. |
| `server/src/services/patientChatService.ts:1-434` | Patient chatbot prompt, offline self-care advice, regex triage for patients | **Retire** | Decommission file after migrating reusable red-flag & multilingual helpers to `clinicalDecisionSupportService.ts`. |
| `server/src/services/otpService.ts` & `smsService.ts` | Patient phone OTP verification via BlackSMS | **Deprecate / Repurpose** | Remove patient OTP flows. Retain `smsService.ts` *only* if Doctor MFA via SMS is confirmed by client. |

---

## 3. Safe Non-Destructive Database Migration for Existing Records

**Rule:** *Do NOT delete existing `User` medical history, `PatientCase`, `PatientProfile`, `Conversation`, or `Message` rows.*

1. **Archive Legacy Patient Auth Accounts:**
   - For all `users` where `role = 'patient'`, set `isActive = false`, revoke all `refresh_tokens`, and mark `accountStatus = 'migrated_patient_record'` (never deleting the row so foreign keys remain intact during transition).
2. **Create Decoupled `patients` Records from Legacy Data:**
   - Migrate every existing `patient_profiles` row and any unmatched `patient_cases` group (deduplicated carefully by normalized `contactNumber` + `patientName`) into the new standalone `patients` table (assigning an auto-generated `patientCode` like `PAT-2026-0001`).
   - Grant `DoctorPatientAccess` to the treating doctor (`Dr. Ashish Wandhare` / original `practitionerId`) for all migrated `Patient` records.
3. **Relink Clinical History:**
   - Point legacy `patient_cases`, `patient_symptoms`, `patient_medical_history`, `patient_medications`, `patient_allergies`, `patient_lifestyles`, and `conversations` to the new `patientId` (`patients.id`) and mark legacy `conversations` with `origin = 'legacy_patient_archive'` (read-only historical context for the Doctor).
4. **Verification Gate:** Run integrity script verifying row counts before & after migration (`legacy_cases_count === migrated_consultations_count`, zero orphaned records).
