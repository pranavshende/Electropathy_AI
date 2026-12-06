# Feature Traceability Matrix (`FEAT-001` – `FEAT-085`)

> Final status of all **85** audited features mapped from baseline through Phases 1–15 verification.

| ID | Feature | Disposition | Final Implementation Status | Verified In |
| :--- | :--- | :--- | :--- | :--- |
| `FEAT-001` | Email / Mobile + Password Sign-In | Retained | **Verified** | `phase1SecurityTest`, `playwrightUiE2ETest` |
| `FEAT-002` | Mandatory 6-Digit SMS OTP Verification | Retained | **Verified** | `playwrightUiE2ETest`, `runComprehensiveAudit` |
| `FEAT-003` | Discontinued Role Block (`patient`/`student`/`researcher`) | Retained (`403`/`410`) | **Verified** | `phase1SecurityTest` |
| `FEAT-004` | Verification Pending / Suspended Gate | Retained + Enforced | **Verified** | `redesignE2ETest`, `playwrightUiE2ETest` |
| `FEAT-005` | Legacy `Navbar` Top-Bar Tabs (Hidden) | Removed | **Verified** (`Navbar.tsx` cleaned) | Client build & UI inspection |
| `FEAT-006` | Deprecated Auth `/send-otp` `/verify-otp` `/reset-password` | Retained (`410` tombstone) | **Verified** | `phase1SecurityTest` |
| `FEAT-007` | Doctor Sidebar & Mobile Drawer | Improved (`6` primary items) | **Verified** (`[Dashboard, AI Assistant, Patients, Consultations, Appointments, Medical Library]`) | `playwrightUiE2ETest` |
| `FEAT-008` | Interface Language Switcher (`EN`/`HI`/`MR`) | Relocated to Profile Menu | **Verified** | `ClinicalSidebar.tsx`, `DoctorSettingsPage.tsx` |
| `FEAT-009` | Light / Dark Theme Toggle | Relocated to Profile Menu | **Verified** | `ClinicalSidebar.tsx`, `AdminPortal.tsx` |
| `FEAT-010` | Profile Initials & Sign Out | Unified Profile Menu | **Verified** | `playwrightUiE2ETest` |
| `FEAT-011` | Doctor Overview 4 KPI Cards | Improved (reviewer gate on pending refs) | **Verified** | `DoctorDashboard.tsx` |
| `FEAT-012` | Doctor Overview Quick Actions | Improved (removed standalone History) | **Verified** | `DoctorDashboard.tsx` |
| `FEAT-013` – `016` | Overview Patients, Consults, AI Chats, Follow-ups, Reminders | Retained | **Verified** | `redesignE2ETest` |
| `FEAT-017` – `020` | Persistent AI History, Dual-Mode, Context Selector, Grounded Q&A | Retained + Enhanced | **Verified** | `redesignE2ETest`, `phase4CopilotTest` |
| `FEAT-021` | Promote Suggested Diagnosis & Adopt Treatment | Retained | **Verified** | `phase4CopilotTest`, `redesignE2ETest` |
| `FEAT-022` | Suggested Record Updates Banner | Improved (human-readable editable cards, zero raw JSON) | **Verified** | `ClinicalCopilotPanel.tsx`, `phase4CopilotTest` |
| `FEAT-023` | AI Thumbs Feedback Buttons | Improved (persistent categorized feedback) | **Verified** | `POST /api/doctor/ai/feedback`, `adminController` |
| `FEAT-024` | AI Token-by-Token Streaming Responses | Implemented (SSE + Stop + Regenerate) | **Verified** | `redesignE2ETest`, `playwrightUiE2ETest` |
| `FEAT-025` | Deprecated Chatbot & Conversation Routes | Retained (`410`) | **Verified** | `phase1SecurityTest` |
| `FEAT-026` | Paginated Patient Directory | Improved (Active / Archived filter) | **Verified** | `DoctorPatientsDirectory.tsx`, `redesignE2ETest` |
| `FEAT-027` | Patient Row Clinical Badges | Retained | **Verified** | `DoctorPatientsDirectory.tsx` |
| `FEAT-028` | Patient Registration Modal | Improved (non-prechecked separate clinical & AI consent) | **Verified** | `playwrightUiE2ETest`, `redesignE2ETest` |
| `FEAT-029` | Patient Registration Diet / Sleep Binding | Fixed (separate `diet` & `sleep` fields) | **Verified** | `DoctorPatientRegistrationModal.tsx` |
| `FEAT-030` | Archive / Restore Patient Record | Implemented (blocks writes on archive `409`) | **Verified** | `redesignE2ETest` |
| `FEAT-031` – `032` | Legacy Patient Endpoints / Deprecated Profiles | Isolated / `410` | **Verified** | `phase1SecurityTest` |
| `FEAT-033` – `036` | Patient Profile Header, 8 Tabs, Docs, Appends | Restructured to 8 Tabs | **Verified** | `playwrightUiE2ETest`, `redesignE2ETest` |
| `FEAT-037` | Audited Clinical Record Corrections / Amendments | Implemented (`ClinicalAmendment` + superseded links) | **Verified** | `redesignE2ETest` |
| `FEAT-038` | Patient Investigations & Lifestyle Visibility | Surfaced in Tabs 2 & 5 | **Verified** | `PatientClinicalProfile.tsx` |
| `FEAT-039` – `043` | Consultations List, 3-Panel Workspace, Dx, Plans | Improved (Autosave + optimistic `version` lock) | **Verified** | `redesignE2ETest` |
| `FEAT-044` | Explicit `Reject Plan` Action | Implemented (empty items accepted on rejection) | **Verified** | `redesignE2ETest` |
| `FEAT-045` | Investigation Urgency, Results & Reference Ranges | Implemented + immutable completed amendments | **Verified** | `redesignE2ETest` |
| `FEAT-046` | Consultation & Patient Summary PDF Reports | Implemented (valid `%PDF-1.4` binary downloads) | **Verified** | `redesignE2ETest` |
| `FEAT-047` | Standalone Patient History Page | Merged into Patient Profile Tab 2 + redirect | **Verified** | `App.tsx`, `playwrightUiE2ETest` |
| `FEAT-048` – `049` | Appointments & Follow-ups + Conflict Guard | Improved (`409 APPOINTMENT_CONFLICT`) | **Verified** | `consultationService.ts`, `redesignE2ETest` |
| `FEAT-050` | External SMS/Email/Push Appointment Alerts | Out of Scope (3.2) | **Excluded by Scope** | N/A |
| `FEAT-051` – `053` | Medical Library Search, Pagination, Protocol Tool | Improved (Real pagination >15 records) | **Verified** | `DoctorMedicalLibraryPage.tsx` |
| `FEAT-054` | Reference Verification Queue | Restricted (`Doctor.canVerifyReferences === true`) | **Verified** (`403` ordinary, `200` reviewer) | `phase5RagTest`, `redesignE2ETest`, `playwrightUiE2ETest` |
| `FEAT-055` – `056` | Internal Matrix & Doctor Profile Settings | Relocated to Profile Menu | **Verified** | `ClinicalSidebar.tsx`, `DoctorSettingsPage.tsx` |
| `FEAT-057` – `059` | Admin Portal Shell, 6 Nav Items, Overview KPIs | Restructured (`6` primary items + Profile Menu) | **Verified** | `playwrightUiE2ETest` |
| `FEAT-060` – `063` | Doctor Verification, `autoVerify=false`, 24h Recovery Link, Activity | Implemented (`PasswordResetToken`, `GET /doctors/:id/activity`) | **Verified** | `redesignE2ETest`, `securityAndRecoveryTest` |
| `FEAT-064` – `069` | Admin Knowledge Upload, Metadata, Rejected Tab, Version Rollback | Implemented (`documentType`, `versions`, review-gated rollback) | **Verified** | `AdminPortal.tsx`, `adminController.ts` |
| `FEAT-070` – `074` | AI Quality & Feedback (No Raw Prompt UI, Requests Workflow) | Implemented (`PlatformSetting`, `KnowledgeImprovementRequest`) | **Verified** | `playwrightUiE2ETest`, `redesignE2ETest` |
| `FEAT-075` – `079` | Backend Date-Filtered Reports, CSV Sync, Filtered Activity Logs | Implemented (`Today`/`7d`/`30d`/`90d`/`Custom`/`All`) | **Verified** | `redesignE2ETest`, `playwrightUiE2ETest` |
| `FEAT-080` – `082` | Admin Profile Menu, Persisted Branding & Notification Defaults | Implemented (`PlatformSetting`) | **Verified** | `redesignE2ETest`, `AdminPortal.tsx` |
| `FEAT-083` | Responsive Desktop (`1440x900`) & Mobile (`390x844`) Web UI | Verified (`0` overflow, `0` console errors) | **Verified** | `playwrightUiE2ETest` |
| `FEAT-084` | Native iOS / Android Mobile App | Out of Scope (3.2) | **Excluded by Scope** | N/A |
| `FEAT-085` | Production CORS & Exposure Headers | Verified (`Content-Disposition`, `X-Request-Id`) | **Verified** | `securityAndRecoveryTest`, `server/src/index.ts` |
