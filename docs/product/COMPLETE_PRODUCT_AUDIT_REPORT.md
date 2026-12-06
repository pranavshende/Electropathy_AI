  # Electropathy AI — Complete Product, UI/UX & Full-Stack Audit Report

  > **Consolidated Single-Document Report:** Combines all 8 audit reports from `docs/product/` into one master Markdown document.  
  > **Audit Constraint:** Strictly read-only inspection of the current `client/`, `server/`, and deployed production state (`https://electropathyai.pranavshende.online` & `https://electropathy-ai.onrender.com`). No application code, routes, permissions, or database structures were modified.

  ## Table of Contents

  - [1. Current Doctor Dashboard Audit](#1-current-doctor-dashboard-audit)
  - [2. Current Admin Dashboard Audit](#2-current-admin-dashboard-audit)
  - [3. Current Page-Wise Feature Inventory & Application Summary](#3-current-page-wise-feature-inventory-application-summary)
  - [4. Current End-to-End User Workflows](#4-current-end-to-end-user-workflows)
  - [5. Hidden, Partial, Frontend-Only, Backend-Only, Missing & Deprecated Features](#5-hidden-partial-frontend-only-backend-only-missing-deprecated-features)
  - [6. UI/UX & Non-Technical Usability Audit](#6-uiux-non-technical-usability-audit)
  - [7. Desktop Web vs. Mobile Web vs. Native Mobile App Comparison](#7-desktop-web-vs-mobile-web-vs-native-mobile-app-comparison)
  - [8. Feature Review Matrix](#8-feature-review-matrix)

  ---

  ## 1. Current Doctor Dashboard Audit

  > **Audit Scope & Constraint:** Strictly read-only product, UI/UX, and full-stack functionality audit of Electropathy AI. No code, features, permissions, or database structures were modified.  
  > **Deployment Verification Note:** Local workspace (`client/`, `server/`) and live production (`https://electropathyai.pranavshende.online` + `https://electropathy-ai.onrender.com`) both serve the redesigned Doctor/Admin workspace (confirmed via `GET /health`, `OPTIONS /api/auth/login` CORS preflight, and live frontend bundle chunk inspection). Interactive browser clicking via Playwright was not run (`playwright` is not installed); frontend claims are grounded in direct source-file audit plus verified local E2E (`22/22`) and Phase 1–5/7 backend test runs.

  ---

  ### 1. Doctor & Related User Roles Overview

  | User Role | Login Method | Default Dashboard | Accessible Pages | Permissions | Restrictions |
  | :--- | :--- | :--- | :--- | :--- | :--- |
  | **Doctor (Verified & Active)** | Email or Mobile Number + Password, followed by mandatory 6-digit SMS OTP (`BlackSMS`) | **Overview** (Doctor Workspace) | Overview, AI Assistant, Patients, Consultations, Patient History, Appointments, Medical Library, My Profile & Settings (+ nested Patient Clinical Profile, Consultation Workspace, Reference Review, Protocol Reference) | Register & edit patients; record vitals, history, allergies, medications; start consultations; ask General & Patient AI Assistant; confirm diagnoses; adopt/approve treatment plans; order investigations; upload/view patient documents; schedule/manage follow-ups; verify pending library references; use Electropathy Treatment Reference; update own profile & password | Cannot access Admin Portal; cannot delete/archive patients; cannot edit/delete appended conditions, allergies, meds, or vitals; cannot confirm AI feedback to backend DB (thumbs buttons update UI only) |
  | **Doctor (Pending / Unverified or Suspended)** | Email or Mobile Number + Password + 6-digit SMS OTP | **Verification Gate Screen** | Single status gate screen only (`Check Approval Status`, `Sign Out`) | Re-check verification status; sign out | Blocked from all 8 clinical pages and clinical APIs until Admin verifies/activates account |
  | **Admin** | Email or Mobile + Password + 6-digit SMS OTP (same login modal using Admin tab, or `/admin`) | **Admin Overview** (`AdminPortal`) | Overview, Doctor Management, Knowledge Library, AI Management, Reports & Analytics, Activity & Security, Settings | Verify/suspend/create/reset-password for Doctors; upload/archive/restore medical references; edit AI behavior instructions & restore versions; view anonymized AI usage/feedback & clinical outcome counts; update own profile/password | Zero access to identifiable individual patient records (`Patient`, `Consultation` notes) |
  | **Patient / Student / Researcher** *(Decommissioned)* | Blocked at login & API token checks (`403 Forbidden`) | None | None | None | Completely removed from active access; patients are managed solely by authorized doctors |
  | **Practitioner** *(Legacy alias)* | Mapped automatically to `Doctor` on login | Follows Doctor rules | Same as Doctor | Same as Doctor | Transparently normalized to `doctor` role |

  #### Role & Access Verification Checks
  - **Separate Dashboards:** Yes. Verified doctors enter the navy-teal **Doctor Workspace** (`ClinicalSidebar`), while admins enter the **Admin Portal** (`AdminPortal`).
  - **Post-Login Redirect:** Verified doctors default to `Overview`; admins default to `Admin Overview`; unverified/suspended doctors are intercepted before entering the clinical workspace.
  - **Patient Removal:** Standalone patient login, self-registration, and patient-facing chatbots are removed from the UI and blocked (`403` / `410 Gone`) on the backend.

  ---

  ### 2. Doctor Navigation & Workspace Shell

  - **Desktop Navigation:** Left collapsible navy-teal sidebar displaying `Electropathy AI — Doctor workspace`, 8 navigation items, language switcher (`EN` / `HI` / `MR`), Light/Dark theme switch, doctor initials badge (shortcut to Settings), and `Sign out`.
  - **Mobile Navigation (`<860px`):** Compact top header bar with hamburger menu opening a slide-over drawer containing the same 8 links, language/theme toggles, and sign-out action.
  - **Hidden Legacy Header:** An older `Navbar` component still exists in the codebase with old tab pills (`Dashboard`, `Clinical Copilot`, `Patient Records`), visible only in code because authenticated doctors are routed directly to `ClinicalSidebar` instead of `Navbar`.

  ---

  ### 3. Page-by-Page Doctor Interface Audit

  #### 3.1 Top-Level Navigation Pages (8 Pages + Gate Screen)

  | Page Name | Visible in Navigation? | Current Features | Available Actions | Data Displayed | Functional Status |
  | :--- | :--- | :--- | :--- | :--- | :--- |
  | **Verification Pending / Suspended Gate** | Automatic gate when unverified/suspended | Account approval status screen explaining Admin verification requirement | `Check Approval Status`, `Sign Out` | Doctor status message (`Pending Verification` or `Suspended`) | **Working** |
  | **Overview** | Yes (`Overview`) | 4 KPI cards (`Total patients`, `Today's visits`, `Follow-ups`, `Pending reviews`), 5 Quick Actions, Recent Patients, Recent Consultations, AI Clinical Assistant card, Upcoming Follow-ups (with overdue warning), Recent AI Conversations, Reminders (`unreadNotifications`) | Register patient, Start consultation, Ask AI Assistant, View Patient History, Schedule Appointment, Open patient profile/visit/chat, Mark reminder as read | Real counts and lists fetched from Doctor Overview API | **Working** |
  | **AI Assistant** | Yes (`AI Assistant`) | Dual-mode clinical chat (`General Medical Assistant` vs `Patient Consultation Assistant`), persistent conversation sidebar (`+ New Chat`, search, rename, delete), patient & consultation selector, `+ New Consultation Visit`, structured treatment draft card, Suggested Record Updates banner, feedback thumbs | Start/load/rename/delete chat, switch General vs Patient Consultation mode, ask clinical questions, promote suggested diagnosis, adopt treatment plan, confirm/dismiss extracted record updates, click thumbs up/down | AI conversation list, chat turns, patient clinical context (in Consultation mode), pending extractions, **partial UI glitches** (raw JSON inside pending extraction banner, technical label `"10-Part Treatment Draft"`), **local-only feedback thumbs**, non-streaming response wait | **Partially Working** *(Core chat works; thumbs feedback is Frontend Only; Suggested Record Updates shows raw JSON; no token streaming)* |
  | **Patients** | Yes (`Patients`) | Patient Directory with live search (name, `PAT-YYYY-XXXX`, phone), gender filter (`All`/`Male`/`Female`/`Other`), pagination (15/page), patient status pills & summary badges, `+ Add Patient` CTA | Search/filter patients, change page, open Patient Clinical Profile, register new patient (auto-opens new patient profile with consultation prompt) | Full name, patient code (`PAT-...`), age/gender/city, last consultation date, follow-up date, active/consent pill, allergy count, BP/vitals pill, report count | **Working** *(No Archive/Delete patient option exists)* |
  | **Consultations** | Yes (`Consultations`) | Consultations directory with status filters, visit summaries, and ability to launch a new visit for any patient | Filter consultations, open Consultation Workspace, start new consultation | Patient name, patient code, visit date, chief complaint/diagnosis, status, outcome | **Working** |
  | **Patient History** | Yes (`Patient History`) | Dedicated patient lookup feeding a longitudinal clinical history view (chronological consultations, confirmed diagnoses, vitals, documents, follow-ups) | Select/search patient, inspect full longitudinal medical record, jump into Profile or Consultation | Chronological multi-visit clinical timeline per selected patient | **Working** |
  | **Appointments** | Yes (`Appointments`) | List view and Month Calendar view across status buckets (`Today`, `Upcoming`, `Pending`, `Overdue`, `Completed`) | Schedule new follow-up, switch List/Calendar view, filter by bucket, reschedule, mark completed, cancel | Appointment date/time, reason/notes, patient details, status badge, overdue alerts | **Working** *(In-app overview reminders only; no SMS/email/push alerts)* |
  | **Medical Library** | Yes (`Medical Library`) | 3 sub-tabs: Browse References (search + 8 clinical category filters), **Electropathy Treatment Reference** interactive calculator, and **Review Medical References** verification queue | Search library, filter by category, run protocol calculation (`evaluateProtocol` + Four-Bottle Protocol Card), approve/reject pending references | Verified references (`limit: 15`), interactive dosage/remedy output, pending reference items | **Partially Working** *(Search, Protocol Reference, and Verification queue work; Browse pagination Next/Prev buttons are missing from UI even though `page` state exists)* |
  | **My Profile & Settings** | Yes (`Settings`) | Doctor profile editor, clinic & registration fields, interface language (`EN`/`HI`/`MR`), Dark/Light theme toggle, password change form | Edit name, clinic name, specialization, phone, medical registration number; change language; toggle dark mode; change password | Logged-in doctor profile details | **Working** |

  ---

  #### 3.2 Nested Pages, Dialogs & Embedded Views (5 Views)

  | Nested Page / Dialog | How Reached | What the Doctor Sees & Forms Available | Available Actions & Redirects | Backend Connection & Status |
  | :--- | :--- | :--- | :--- | :--- |
  | **New Patient Registration Modal** (`DoctorPatientRegistrationModal`) | `+ Add Patient` from Overview or Patients Directory | **Section 1 (Basic Information & Consent):** `Full Name *` (req), `Age (years)`, `Date of Birth`, `Gender` (`male`/`female`/`other`), `Phone`, `City`, `Email`, `Occupation`, `Address`, `Consent` checkbox (defaults checked).<br>**Section 2 (Collapsible Medical History, Allergies & Medications):** `Primary Chief Complaint`, `Known Conditions` (comma-separated), `Known Allergies`, `Current Medications`, `Diet / Sleep Notes` *(Bug: binds `diet` only; `sleep` input is missing)*.<br>**Section 3 (Collapsible Clinical Measurements & Vitals):** `BP Systolic`, `BP Diastolic`, `Heart Rate`, `Temp (°C)`, `SpO2 (%)`, `Height (cm)`, `Weight (kg)`, read-only auto-computed `BMI`, `Additional Exam / Lab Notes`. | Submit registration -> redirects straight into the new patient's **Patient Clinical Profile** with a `Start Consultation` banner | **Working** *(except `sleep` field binding bug -> **Broken** for sleep capture)* |
  | **Patient Clinical Profile** (`PatientClinicalProfile`) | Click any patient in Overview, Patients, or History | Patient header with inline edit (`Name`, `Age`, `Phone`, `City`), red Allergy alert banner, `Start Consultation` and `Ask AI About Patient` CTAs, and **9 Tabs**:<br>1. `Overview` (6 quick actions, Clinical Snapshot, Recent Consultations, Upcoming Follow-ups)<br>2. `Medical History` (add condition, add allergy)<br>3. `Consultations` (list + start visit)<br>4. `Diagnoses` (confirmed diagnoses)<br>5. `Treatments & Medications` (add medication, saved treatment plans)<br>6. `Vitals` (record vitals + history)<br>7. `Reports & Documents` (encrypted PDF/image upload + View file)<br>8. `AI Conversations` (patient chat history)<br>9. `Follow-ups` (list + Quick Schedule modal) | Edit summary fields, append conditions/allergies/medications/vitals, upload/view encrypted documents, start consultation, launch AI about patient, schedule follow-up | **Working** *(Cannot edit/delete existing appended records; Patient Profile lacks an `Investigations` tab and `PatientLifestyle` fields stored in DB)* |
  | **Consultation Workspace** (`ConsultationDetailView`) | Start or open any consultation | Sticky top bar (`Back`, patient badge, Dark mode, `Report`, `Save Consultation`).<br>Desktop 3-panel layout (`25% / 45% / 30%`) / Mobile 3 tabs (`Patient Info`, `AI Assistant`, `Docs & Plan`):<br>- **Left (`Patient Info`):** Vitals, medical summary, Provisional Diagnosis, Visit Status (`In Progress`/`Follow-up Required`/`Completed`), Outcome Status (`ongoing`/`improved`/`resolved`/`unchanged`/`worsened`).<br>- **Center (`AI Assistant`):** Embedded `ClinicalCopilotPanel` pre-locked to this consultation.<br>- **Right (`Docs & Plan`):** Confirmed Diagnosis form (immutable), Treatment Plan builder (`Approve Plan`, `Save Modified`, `Adopt Protocol`), Investigations order form (`testName` only — urgency UI selector missing), Follow-up scheduler, `Report` printable modal. | Save visit state, chat with patient AI, promote/record confirmed diagnosis, approve/modify/adopt treatment plan, order investigations, schedule follow-up, open printable report | **Partially Working** *(Core consultation works; missing urgency selector on investigations, missing lab result entry UI, missing explicit `Reject Plan` button)* |
  | **Review Medical References** (`DoctorKnowledgeVerifyView`) | Medical Library -> `Review Medical References` tab | Queue of pending knowledge documents awaiting medical accuracy review | Approve or reject reference items with doctor review | **Working** |
  | **Electropathy Treatment Reference Card** (`FourBottleProtocolCard`) | Medical Library -> `Electropathy Treatment Reference` tab | Interactive clinical protocol calculator & Four-Bottle Electropathy remedy guide | Select patient/condition inputs, compute protocol output (`evaluateProtocol`) | **Working** |

  ---

  ### 4. Technical Supporting Evidence (Code & API Mapping)

  - **Workspace & Routing:** `client/src/App.tsx` renders `<Navbar>` only when `user === null`, renders `<AdminPortal>` when `user.role === 'admin'`, blocks unverified/suspended doctors at `verificationStatus !== 'verified' || status !== 'active'`, and mounts `<ClinicalSidebar>` with 8 lazy pages (`DoctorDashboard`, `DoctorAiAssistantPage`, `DoctorPatientsDirectory`, `DoctorConsultationsPage`, `DoctorPatientHistoryPage`, `DoctorAppointmentsPage`, `DoctorMedicalLibraryPage`, `DoctorSettingsPage`).
  - **Role Enforcement:** `server/src/middleware/authMiddleware.ts` and `authController.ts` block `DISCONTINUED_ROLES = ['patient', 'student', 'researcher']` with HTTP `403`, while `server/src/services/userService.ts` maps legacy `'practitioner'` to `'doctor'`.
  - **Specific Doctor Bugs / Disconnections Confirmed in Code:**
    - `client/src/components/ClinicalCopilotPanel.tsx:455-471`: `ThumbsUp` / `ThumbsDown` update local `feedbackGiven` state only; `api.submitAiFeedback` (`client/src/services/api.ts:701`) has no caller.
    - `client/src/components/ClinicalCopilotPanel.tsx:250, 377`: Pending extractions display `{JSON.stringify(ext.extractedData)}`; card header renders `"10-Part Treatment Draft (Requires Doctor Approval)"`.
    - `client/src/components/DoctorPatientRegistrationModal.tsx:40, 104, 384-387`: `sleep` state exists, but `Diet / Sleep Notes` input binds only `diet`.
    - `client/src/components/ConsultationDetailView.tsx:60`: `testUrgency` state defaults to `'routine'` with no `<select>` control rendered; no explicit Reject button or lab-result entry form is rendered.
    - `client/src/components/DoctorMedicalLibraryPage.tsx:39`: `page` state initialized (`1`, `limit: 15`) with no rendered pagination controls.
    - Legacy endpoints (`GET/POST /api/patients*` via `patientRoutes.ts`, `GET /api/doctor/knowledge`, `/api/doctor/protocol/matrix`, `/api/doctor/protocol/dual-table-stats`, `POST /api/doctor/ai/recommendations/:recId/feedback`, `GET /api/doctor/notifications`) exist in backend routes without active UI consumers.

  ---

  ## 2. Current Admin Dashboard Audit

  > **Audit Scope & Constraint:** Strictly read-only product, UI/UX, and full-stack functionality audit of Electropathy AI. No code, features, permissions, or database structures were modified.

  ---

  ### 1. Admin Role Summary

  | User Role | Login Method | Default Dashboard | Accessible Pages | Permissions | Restrictions |
  | :--- | :--- | :--- | :--- | :--- | :--- |
  | **Admin** | Email or Mobile Number + Password + mandatory 6-digit SMS OTP (`BlackSMS`), via Admin tab on Login screen or `/admin` | **Admin Portal — Overview** | Overview, Doctor Management, Knowledge Library, AI Management, Reports & Analytics, Activity & Security, Settings | View aggregate platform KPIs; search/filter doctors; verify, suspend, add doctors, and issue temporary passwords; upload, filter, archive, and restore medical knowledge references; edit AI guidance prompt and view/restore prompt versions; view anonymized outcome counts, usage summaries, and CSV exports; view audit log & platform health status; update own profile & password | Cannot open Doctor clinical workspace (`Patients`, `Consultations`, patient charts, or raw identifiable patient records); only anonymized/aggregate counts and sanitized feedback are shown |

  ---

  ### 2. Page-by-Page Admin Interface Audit

  The Admin Portal runs inside a dedicated shell (`AdminPortal`) with 7 sidebar navigation tabs.

  | Page Name | Visible in Navigation? | Current Features | Available Actions | Data Displayed | Functional Status |
  | :--- | :--- | :--- | :--- | :--- | :--- |
  | **Overview** | Yes (`Overview`) | 8 KPI cards (`Total Doctors`, `Verified Doctors`, `Active Doctors`, `Pending Approvals`, `Total Patients (Aggregate)`, `Total Consultations`, `Available References`, `Awaiting Review`), 4 Quick Action buttons, `Items Requiring Attention` panel, `Recent Administrative Activity` list | Jump to Doctor Management, Knowledge Library, AI Management, or Reports via quick actions; spot unverified doctors & pending references | Live aggregate counts across doctors, visits, references, and recent audit events *(API also returns `decommissionedPatients`, `newLast7Days`, and `totalChunks`, kept hidden from UI)* | **Working** |
  | **Doctor Management** | Yes (`Doctor Management`) | Doctor directory with search and status filters (`All`, `Verified`, `Pending`, `Suspended`), verification/suspension controls, `+ Add Doctor` modal (`autoVerify` default active), and `Reset Password` modal | Search doctors, filter by status, approve/verify pending doctor, suspend/reactivate doctor, create new doctor account, generate temporary password | Doctor name, email, phone, registration/clinic metadata, verification & account status badges | **Working** *(No per-doctor activity filter shortcut on cards; temporary password sets password directly rather than sending an email/SMS reset link)* |
  | **Knowledge Library** | Yes (`Knowledge Library`) | Reference uploader (`.json`, `.csv`, `.xlsx`, `.xls`, `.txt` with Title, Source Name, Category), status filters (`All`, `Awaiting Review`, `Approved`, `Archived`), Archive & Restore controls | Upload reference document, filter by status tab, archive approved reference, restore archived reference | Reference title, source, category, status, summary/verification state | **Partially Working** *(`publicationDate` & `documentType` inputs exist on backend only; no `Rejected` filter tab; version rollback UI missing)* |
  | **AI Management** | Yes (`AI Management`) | Language & Detail dropdowns, clinical guidance note editor (`Save Guidance`), Prompt Version History list with `Restore Version`, and `Sanitized Doctor Feedback` viewer | Edit & save AI guidance prompt, browse prompt history, restore previous prompt version, inspect sanitized feedback | Current instruction text, prompt version timestamps, anonymized AI feedback list *(currently empty because Doctor Copilot thumbs buttons don't persist)* | **Partially Working** *(Language & Detail dropdowns reset to defaults on reload because only plain text is parsed back; feedback stays empty due to Doctor UI disconnect; no "Knowledge Improvement Requests" workflow)* |
  | **Reports & Analytics** | Yes (`Reports & Analytics`) | Date range selector (`7d` / `30d` / `all`), clinical outcome summary cards, AI usage bars, reference coverage summary, and CSV export button | Pick date range label, review aggregate outcomes/AI counts, export CSV report | Aggregate consultation outcomes, AI request breakdowns, reference totals | **Partially Working** *(`dateRange` only changes the downloaded CSV filename — backend returns all-time totals; time-series Doctor registration & active usage charts are missing)* |
  | **Activity & Security** | Yes (`Activity & Security`) | Platform availability status card (`Available` / `Temporarily Unavailable` / `Maintenance Required`) and human-readable administrative activity log | Check platform health pill, read chronological audit trail | Actor, readable action summary, timestamp, system operational pill | **Working** *(No search, actor filter, or date filter on activity log)* |
  | **Settings** | Yes (`Settings`) | Admin account profile editor (`Full Name`, `Email`), Password change form, plus `App Branding` & `Support Contact` inputs | Save profile (`fullName`, `email`), change password, type branding/support values | Admin name, email, branding/support text inputs | **Partially Working** *(Profile & password save to DB; `App Branding` and `Support Contact` are **Frontend Only** local React state lost on reload; Supported Languages & Admin notification prefs are missing)* |

  ---

  ### 3. Detailed Feature Purpose & Gaps per Admin Page

  #### 3.1 Overview
  - **Practical Purpose:** Lets an administrator see at a glance whether new doctors are waiting for approval, whether uploaded clinical references need review, and overall platform activity without exposing patient identities.
  - **Hidden Backend Metrics:** Backend API returns `decommissionedPatients`, `newLast7Days`, and `knowledgeBase.totalChunks`, which are intentionally omitted from the simplified overview cards.

  #### 3.2 Doctor Management
  - **Practical Purpose:** Controls clinical access (ensuring only legitimate doctors enter the clinic workspace), lets admins onboard doctors directly, suspend compromised accounts, and reset forgotten credentials.
  - **Known Limitations:**
    - Newly added doctors created via `+ Add Doctor` default to already verified (`autoVerify=true`).
    - Clicking `Reset Password` sets a temporary password shown to the admin rather than emailing/SMSing a self-service recovery link.
    - Legacy `/api/admin/users*` endpoints (`adminGetUsers` in frontend service) are unused in the active `AdminPortal`.

  #### 3.3 Knowledge Library
  - **Practical Purpose:** Enables curators/admins to expand Electropathy & clinical literature available to doctors and remove outdated references cleanly.
  - **Known Gaps:**
    - Upload modal accepts Title, Source, Category, and File, but omits `publicationDate` and `documentType` fields that the backend upload route supports.
    - Status tabs cover `All`, `Awaiting Review`, `Approved`, `Archived` — documents marked `Rejected` have no dedicated filter tab.
    - Backend provides `rollbackDataset` (`POST /api/admin/datasets/:docId/rollback`) and `seed-collections` (`POST /api/admin/datasets/seed-collections`), neither exposed in the UI.

  #### 3.4 AI Management
  - **Practical Purpose:** Lets administrators steer AI clinical tone, depth, language emphasis, rollback bad instruction edits safely, and monitor doctor satisfaction without leaking patient PHI.
  - **Known Gaps:**
    - `aiDefaultLang` (`en`) and `aiDetailLevel` (`standard`) dropdowns combine into the saved guidance note string when saved, but `loadAiManagement` only refills the text box on load, resetting the dropdowns on refresh.
    - `Sanitized Doctor Feedback` relies on doctors clicking feedback buttons that persist to the database — currently Doctor Copilot thumbs buttons update local UI state only, leaving this admin feed empty unless called via API directly.
    - Dedicated doctor-submitted "Knowledge improvement requests" tracking does not exist.

  #### 3.5 Reports & Analytics
  - **Practical Purpose:** Gives clinic/platform leadership aggregate outcome metrics (`improved`, `resolved`, `ongoing`, etc.), AI tool adoption, and downloadable CSV reporting.
  - **Known Gaps:**
    - Changing the `7d` / `30d` / `all` selector changes only the exported CSV filename (`outcomes-7d.csv`, etc.); the backend analytics endpoint returns all-time totals regardless of range.
    - No time-series graphs for doctor registration growth or daily/weekly active doctors exist.

  #### 3.6 Activity & Security & Settings
  - **Practical Purpose:** Provides basic operational transparency (`Available` status pill + readable audit log) and personal admin credential hygiene.
  - **Known Gaps:**
    - Activity log has no search bar or date/category filter.
    - Admin Settings `appBranding` and `supportContact` fields exist only in browser memory (`useState`) and disappear upon refresh.
    - Platform-wide supported language selection and admin email/in-app notification preferences are not built.

  ---

  ### 4. Technical Supporting Evidence (Code & API Mapping)

  - **Component & Navigation:** `client/src/components/AdminPortal.tsx` defines the 7 sidebar tabs (`overview`, `doctors`, `library`, `ai_management`, `reports`, `activity`, `settings`) and enforces admin-only role isolation.
  - **Backend Endpoints:** `server/src/routes/adminRoutes.ts`:
    - Active in UI: `GET /api/admin/overview`, `GET /api/admin/doctors`, `POST /api/admin/doctors`, `PATCH /api/admin/doctors/:id/status`, `POST /api/admin/doctors/:id/reset-password`, `GET/POST /api/admin/datasets*`, `GET/PUT /api/admin/prompts`, `POST /api/admin/prompts/restore`, `GET /api/admin/ai/feedback`, `GET /api/admin/analytics/outcomes`, `GET /api/admin/audit-logs`, `GET /api/admin/system-health`.
    - Backend-only (no UI callers in `AdminPortal.tsx`): `GET /api/admin/users*`, `POST /api/admin/datasets/:docId/rollback`, `POST /api/admin/datasets/seed-collections`.
  - **Specific Bugs / Partial Items Confirmed in Code:**
    - `AdminPortal.tsx`: `appBranding` & `supportContact` initialized via `useState` and omitted from `handleSaveSettings` (which calls `api.updateProfile({ fullName, email })` only).
    - `AdminPortal.tsx`: `dateRange` state updates CSV filename client-side while `api.adminGetOutcomeAnalytics()` receives no date filter query parameters.
    - `AdminPortal.tsx`: `loadAiManagement` populates `aiBehaviorNote` only, leaving `aiDefaultLang` / `aiDetailLevel` at default values on reload.

  ---

  ## 3. Current Page-Wise Feature Inventory & Application Summary

  > **Audit Scope & Constraint:** Strictly read-only audit of the existing Electropathy AI application (`client/` and `server/`). Every feature ID (`FEAT-001` through `FEAT-085`) matches the Feature Review Matrix in [`FEATURE_REVIEW_MATRIX.md`](./FEATURE_REVIEW_MATRIX.md) 1-for-1.

  ---

  ### Status Classification Key

  - **Working:** Accessible in the UI, properly connected to the backend/database, and delivers expected end-user functionality.
  - **Partially Working:** Visible in the UI and works in part, but misses key actions, fails to persist part of its inputs, or has incomplete behavior.
  - **Frontend Only:** Rendered in the UI, but operates strictly in local browser memory with no backend persistence.
  - **Backend / API Only:** Implemented in backend routes/services/database (or `api.ts`), with no UI calling it.
  - **Hidden:** UI code exists in the repository, but current routing/rendering prevents normal users from seeing it.
  - **Broken:** UI control is present and intended to work, but contains an implementation bug preventing intended capture/behavior.
  - **Missing:** Expected feature or capability not implemented anywhere in active UI or backend.
  - **Deprecated:** Legacy route or code kept only as a `410 Gone` tombstone or obsolete test artifact.

  ---

  ### 1. Page-Wise Feature Inventory (85 Features)

  | ID | User Role | Page | Feature | What It Does | How the User Accesses It | Current Status |
  | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
  | `FEAT-001` | Shared | Login | Email / Mobile + Password Sign-In | Authenticates Doctor or Admin credentials and initiates 2FA step | Open app -> select `Doctor` or `Admin` tab -> submit form | **Working** |
  | `FEAT-002` | Shared | Login | Mandatory 6-Digit SMS OTP Verification | Verifies login via BlackSMS 6-digit code with 15s resend timer (shows `devOtp` helper in non-prod) | Automatic step 2 after valid credentials | **Working** |
  | `FEAT-003` | Shared | Login | Legacy Role Blocking & Mapping | Blocks `patient`, `student`, `researcher` accounts (`403`) and maps legacy `practitioner` accounts to `Doctor` | Automatic during login / session checks | **Working** |
  | `FEAT-004` | Doctor | Verification Gate | Pending Approval / Suspended Gate | Prevents unverified or suspended doctors from viewing clinical data; allows checking approval status or signing out | Automatic screen after login when doctor is pending/suspended | **Working** |
  | `FEAT-005` | Shared | Unauthenticated Header (`Navbar`) | Legacy Top-Bar Nav Pills (`Dashboard`, `Clinical Copilot`, `Patient Records`) | Old top navigation links inside `Navbar` guarded for doctors, never rendered because signed-in doctors load `ClinicalSidebar` | Code-only (`Navbar` only mounts when signed out) | **Hidden** |
  | `FEAT-006` | Shared | Auth API | Legacy OTP & Password Reset Routes (`/send-otp`, `/verify-otp`, `/reset-password`) | Obsolete password-recovery endpoints returning `410 Gone` | Direct API call only | **Deprecated** |
  | `FEAT-007` | Doctor | Global Workspace | Collapsible Desktop Sidebar & Mobile Drawer | Persistent navigation across 8 doctor pages on desktop (`#0B2D3E`) and `<860px` mobile slide-over drawer | Left sidebar / mobile menu button | **Working** |
  | `FEAT-008` | Doctor | Global Workspace | Language Switcher (`EN` / `HI` / `MR`) | Switches UI labels across English, Hindi, and Marathi | Sidebar bottom or Settings | **Working** |
  | `FEAT-009` | Doctor | Global Workspace | Light / Dark Theme Toggle | Switches light and dark visual themes across clinical screens | Sidebar bottom, Consultation top bar, or Settings | **Working** |
  | `FEAT-010` | Doctor | Global Workspace | Profile Initials Badge & Sign Out | Opens Doctor Settings via avatar badge or clears active session | Sidebar footer | **Working** |
  | `FEAT-011` | Doctor | Overview | 4 Clinic KPI Cards | Displays `Total patients`, `Today's visits`, `Follow-ups`, and `Pending reviews` | Overview landing page | **Working** |
  | `FEAT-012` | Doctor | Overview | 5 Quick Action Buttons | One-click shortcuts for `+ Add patient`, `Start consultation`, `Ask AI Assistant`, `View Patient History`, `Schedule Appointment` | Overview -> Quick Actions | **Working** |
  | `FEAT-013` | Doctor | Overview | Recent Patients & Recent Consultations | Lists recent patients and recent visits with direct links to Profile or Consultation | Overview main panels | **Working** |
  | `FEAT-014` | Doctor | Overview | AI Clinical Assistant Card & Recent AI Chats | Shortcut card to open AI Assistant plus quick-resume list of recent AI conversations | Overview right column | **Working** |
  | `FEAT-015` | Doctor | Overview | Upcoming Follow-ups Card | Displays scheduled follow-ups and highlights overdue visits | Overview right column | **Working** |
  | `FEAT-016` | Doctor | Overview | Reminders Card (`unreadNotifications`) | Displays unread clinical reminders with one-click Mark as Read | Overview -> Reminders | **Working** |
  | `FEAT-017` | Doctor | AI Assistant | Persistent Conversation History Sidebar | Lets doctors start `+ New Chat`, search past chats, rename titles, delete chats, and reload transcripts | AI Assistant -> Left sidebar | **Working** |
  | `FEAT-018` | Doctor | AI Assistant | Dual-Mode Switcher (`General` vs `Patient Consultation`) | Switches between general Electropathy/medical Q&A and patient-specific consultation assistant | AI Assistant -> Top mode toggle | **Working** |
  | `FEAT-019` | Doctor | AI Assistant | Patient & Consultation Picker + New Visit Shortcut | Selects patient and visit context or creates a new consultation directly from AI Assistant | AI Assistant (Patient Consultation mode) | **Working** |
  | `FEAT-020` | Doctor | AI Assistant | Evidence-Grounded Clinical Q&A & Structured Treatment Card | Answers doctor questions with source context and structured 10-part treatment draft card | AI Assistant chat composer | **Working** |
  | `FEAT-021` | Doctor | AI Assistant | Promote Diagnosis & Adopt Treatment Draft | Saves AI-suggested differential diagnosis as Confirmed Diagnosis or adopts draft into Consultation Treatment Plan | Buttons inside Consultation AI reply | **Working** |
  | `FEAT-022` | Doctor | AI Assistant | Suggested Record Updates Banner (Confirm / Dismiss Extractions) | Extracts structured symptoms/allergies/medications for review; displays raw JSON payload (`JSON.stringify`) to doctor | Banner inside Consultation AI chat | **Partially Working** |
  | `FEAT-023` | Doctor | AI Assistant | Thumbs Up / Thumbs Down Feedback Buttons | Lets doctor click useful/needs-review on AI messages; updates browser state only and never calls backend API | Below AI message bubble | **Frontend Only** |
  | `FEAT-024` | Doctor | AI Assistant | Token-by-Token Streaming Responses | Live streaming text output as AI writes (currently shows spinner until complete HTTP JSON response) | Not available | **Missing** |
  | `FEAT-025` | Doctor | AI API (Legacy) | Old Patient Chatbot & Standalone Conversation Routes (`/api/conversations*`, `/api/doctor/chat`) | Legacy conversation/patient-chat endpoints returning `410 Gone` + unused test-only services | Direct API / server files only | **Deprecated** |
  | `FEAT-026` | Doctor | Patients | Paginated Patient Directory, Search & Gender Filter | Lists patients (15/page) with live search by name, `PAT-...` code, or phone, plus gender filter | Sidebar -> Patients | **Working** |
  | `FEAT-027` | Doctor | Patients | Patient Clinical Status Indicators | Displays last visit date, follow-up date, Active/Consent badge, allergy count, BP/vitals pill, and report count per row | Patients Directory list/cards | **Working** |
  | `FEAT-028` | Doctor | Patients | New Patient Registration Modal (Demographics, Consent, History, Vitals, BMI) | Multi-section form creating patient record, consent, chief complaint, conditions, allergies, meds, vitals & computed BMI; opens new Patient Profile | `+ Add Patient` CTA | **Working** |
  | `FEAT-029` | Doctor | Patients | Patient Registration `Diet / Sleep Notes` Input | Field label promises both Diet and Sleep notes, but input binds `diet` only while `sleep` state has no UI input | Patient Registration Modal -> Section 2 | **Broken** |
  | `FEAT-030` | Doctor | Patients | Archive or Soft-Delete Patient Record | Allows doctor to deactivate or archive duplicate/inactive patient charts | Not available | **Missing** |
  | `FEAT-031` | Doctor | Patients API (Legacy) | Legacy `PatientCase` CRUD (`/api/patients*`) | Older case endpoints still routed on backend and wrapped in `api.ts` with zero active UI callers | Direct API only | **Backend / API Only** |
  | `FEAT-032` | Doctor | Patients API (Legacy) | Deprecated Patient Profile Routes (`/api/doctor/patient-profiles*`) | Replaced profile routes returning `410 Gone` | Direct API only | **Deprecated** |
  | `FEAT-033` | Doctor | Patient Profile | Patient Summary Header, Allergy Banner, Inline Edit & Visit/AI CTAs | Edits basic demographics inline, highlights allergies prominently, and opens Consultation or AI chat for patient | Click any patient | **Working** |
  | `FEAT-034` | Doctor | Patient Profile | 9-Tab Longitudinal Chart Workspace | Navigates across Overview, Medical History, Consultations, Diagnoses, Treatments & Meds, Vitals, Reports & Docs, AI Chats, Follow-ups | Patient Clinical Profile tab bar | **Working** |
  | `FEAT-035` | Doctor | Patient Profile | Encrypted Document Upload & In-Browser Viewer | Uploads PDF/image lab reports securely and opens decrypted blob preview | Patient Profile -> Reports & Documents | **Working** |
  | `FEAT-036` | Doctor | Patient Profile | Append History, Allergies, Medications, Vitals & Quick Schedule Follow-up | Appends new clinical data points directly to patient timeline and creates follow-up appointments | Forms inside Patient Profile tabs | **Working** |
  | `FEAT-037` | Doctor | Patient Profile | Edit or Delete Existing History, Allergies, Medications, or Vitals | Corrects or removes erroneous entries after submission (currently append-only) | Not available | **Missing** |
  | `FEAT-038` | Doctor | Patient Profile | Patient-Level `Investigations` View & Lifestyle Data (`physicalActivity`, `substanceUse`, `stressFactors`, `sleep`) | Stored in database and Consultation records, but omitted from Patient Profile's 9 tabs | Database / Consultation level only | **Backend / API Only** |
  | `FEAT-039` | Doctor | Consultations | Consultations List, Status Filters & New Visit Launcher | Lists clinic consultations with status filters and creates new visits per patient | Sidebar -> Consultations | **Working** |
  | `FEAT-040` | Doctor | Consultations | 3-Panel Consultation Workspace (Desktop & Mobile Tab Switcher) | Displays `Patient Info` (25%), `AI Assistant` (45%), and `Docs & Plan` (30%) on desktop, or 3 mobile tabs | Open any consultation | **Working** |
  | `FEAT-041` | Doctor | Consultations | Provisional Diagnosis, Visit Status, Outcome Status & Save Visit | Updates provisional diagnosis, visit workflow state, and clinical outcome, persisted via `Save Consultation` | Consultation Left Panel & Top Bar | **Working** |
  | `FEAT-042` | Doctor | Consultations | Immutable Confirmed Diagnosis Entry | Records official confirmed diagnosis (immutable clinical audit rule) | Consultation Right Panel -> Docs & Plan | **Working** |
  | `FEAT-043` | Doctor | Consultations | Treatment Plan Builder (`Approve Plan`, `Save Modified`, `Adopt Protocol`) & Follow-up Form | Creates/approves/modifies consultation treatment plans and schedules follow-up visits | Consultation Right Panel -> Docs & Plan | **Working** |
  | `FEAT-044` | Doctor | Consultations | Explicit `Reject Plan` Action on Treatment Draft | Handler defines `'rejected'` option, but UI renders only `Approve Plan` and `Save Modified` buttons | Consultation Right Panel -> Treatments | **Partially Working** |
  | `FEAT-045` | Doctor | Consultations | Investigations Order Form (Urgency Selector & Result Entry Missing) | Lets doctor enter test name (urgency always sent as `'routine'`); no urgency dropdown or lab result entry UI exists | Consultation Right Panel -> Investigations | **Partially Working** |
  | `FEAT-046` | Doctor | Consultations | Printable Consultation Report Modal | Formats consultation summary, diagnosis, vitals, and plan for printing | Consultation Top Bar -> `Report` | **Working** |
  | `FEAT-047` | Doctor | Patient History | Dedicated Patient Clinical Timeline Page | Select any patient to review longitudinal consultations, diagnoses, vitals, and attached documents in one screen | Sidebar -> Patient History | **Working** |
  | `FEAT-048` | Doctor | Appointments | List & Month Calendar Views with Status Buckets | Shows appointments organized across Today, Upcoming, Pending, Overdue, and Completed | Sidebar -> Appointments | **Working** |
  | `FEAT-049` | Doctor | Appointments | Schedule, Reschedule, Complete & Cancel Appointments | Full appointment lifecycle management linked to patients and optional consultations | Appointments page controls | **Working** |
  | `FEAT-050` | Doctor | Appointments | Automated SMS / Email / Push Appointment Notifications | Sends external reminders to doctors or patients (currently only updates in-app Overview reminder list) | Not available | **Missing** |
  | `FEAT-051` | Doctor | Medical Library | Search & Browse Verified References Across 8 Clinical Categories | Searches approved Electropathy and medical literature across friendly topic filters | Sidebar -> Medical Library -> Browse | **Working** |
  | `FEAT-052` | Doctor | Medical Library | Browse Library Pagination Buttons | API queries `limit: 15` using `page` state, but Previous/Next page buttons are not rendered in the UI | Medical Library -> Browse | **Partially Working** |
  | `FEAT-053` | Doctor | Medical Library | Electropathy Treatment Reference Calculator (`FourBottleProtocolCard`) | Interactive protocol lookup and dosage calculator backed by `evaluateProtocol` | Medical Library -> Treatment Reference | **Working** |
  | `FEAT-054` | Doctor | Medical Library | Doctor Reference Review Queue (`DoctorKnowledgeVerifyView`) | Lets doctors review and verify/reject pending knowledge library submissions for clinical accuracy | Medical Library -> Review References | **Working** |
  | `FEAT-055` | Doctor | Medical Library API | Standalone Knowledge, Protocol Matrix & Dual-Table Stats Endpoints | Extra backend endpoints (`/knowledge`, `/protocol/matrix`, `/protocol/dual-table-stats`) unused by active UI | Direct API only | **Backend / API Only** |
  | `FEAT-056` | Doctor | Settings | Profile, Clinic Info, Language, Theme & Password Management | Updates name, clinic, specialization, phone, registration number, UI language, theme, and password | Sidebar -> My Profile & Settings | **Working** |
  | `FEAT-057` | Admin | Global Workspace | Dedicated Admin Portal Shell & 7 Navigation Tabs | Isolates admin operations from patient PHI with 7 dedicated admin pages | Automatic on Admin login / `/admin` | **Working** |
  | `FEAT-058` | Admin | Overview | 8 Platform KPIs, 4 Quick Actions, Attention Queue & Audit Summary | Displays doctor counts, aggregate patient/visit counts, reference counts, pending items, and recent actions | Admin -> Overview | **Working** |
  | `FEAT-059` | Admin | Overview API | Hidden Overview Counts (`decommissionedPatients`, `newLast7Days`, `totalChunks`) | Returned in overview JSON payload and kept hidden from simplified Admin Overview cards | Overview API payload only | **Backend / API Only** |
  | `FEAT-060` | Admin | Doctor Management | Search, Filter (`All`/`Verified`/`Pending`/`Suspended`), Verify & Suspend | Controls which doctors are verified and permitted to use clinical workspace | Admin -> Doctor Management | **Working** |
  | `FEAT-061` | Admin | Doctor Management | Add Doctor Account Modal | Creates new doctor user directly (`autoVerify=true` by default) | Doctor Management -> `+ Add Doctor` | **Working** |
  | `FEAT-062` | Admin | Doctor Management | Temporary Password Reset Modal | Generates/sets temporary doctor password directly on backend (no self-service recovery link sent) | Doctor card -> `Reset Password` | **Working** |
  | `FEAT-063` | Admin | Doctor Management | Per-Doctor Activity View Shortcut | Filters activity audit logs straight from a doctor card (logs only shown globally on Activity tab) | Not available | **Missing** |
  | `FEAT-064` | Admin | Doctor Management API | Legacy Generic User Management Endpoints (`/api/admin/users*`) | Older admin user CRUD endpoints & `adminGetUsers` helper unused in redesigned `AdminPortal` | Direct API only | **Backend / API Only** |
  | `FEAT-065` | Admin | Knowledge Library | Upload Reference Document (`.json`, `.csv`, `.xlsx`, `.xls`, `.txt`) | Uploads clinical reference files with Title, Source Name, and Category | Admin -> Knowledge Library | **Working** |
  | `FEAT-066` | Admin | Knowledge Library | Filter References (`All`, `Awaiting Review`, `Approved`, `Archived`), Archive & Restore | Manages reference publication status across lifecycle | Admin -> Knowledge Library | **Working** |
  | `FEAT-067` | Admin | Knowledge Library | `publicationDate` / `documentType` Inputs & `Rejected` Filter Tab | Upload route supports publication date & document type, and items can be rejected, but neither is shown in UI filters/form | Admin -> Knowledge Library | **Partially Working** |
  | `FEAT-068` | Admin | Knowledge Library API | Knowledge Version Rollback (`POST /api/admin/datasets/:docId/rollback`) | Backend rollback endpoint with no Admin Knowledge Library UI button/version viewer | Direct API only | **Backend / API Only** |
  | `FEAT-069` | Admin | Knowledge Library API | Built-in Collection Seeder (`POST /api/admin/datasets/seed-collections`) | Backend seeding endpoint with no Admin UI trigger | Direct API only | **Backend / API Only** |
  | `FEAT-070` | Admin | AI Management | Guidance Note Save, Prompt Version History & Restore | Updates system AI behavior guidance text and rolls back to saved historical prompt versions | Admin -> AI Management | **Working** |
  | `FEAT-071` | Admin | AI Management | Default Language & Detail Level Dropdown Persistence | Dropdowns append choices into guidance note on Save, but reset to defaults (`EN` / `Standard`) upon page reload | Admin -> AI Management | **Partially Working** |
  | `FEAT-072` | Admin | AI Management | Sanitized Doctor Feedback Viewer | Displays anonymized AI ratings from DB; stays empty because Doctor Copilot thumbs buttons don't persist to backend | Admin -> AI Management | **Partially Working** |
  | `FEAT-073` | Admin | AI Management API | Doctor AI Recommendation Feedback Endpoint (`POST /api/doctor/ai/recommendations/:recId/feedback`) | Working backend endpoint for storing ratings, never invoked by `ClinicalCopilotPanel` | Backend endpoint / `api.ts` only | **Backend / API Only** |
  | `FEAT-074` | Admin | AI Management | Knowledge Improvement Requests Workflow | Track doctor-submitted requests for missing library topics or protocol updates | Not available | **Missing** |
  | `FEAT-075` | Admin | Reports & Analytics | Aggregate Outcomes, AI Usage, Reference Coverage & CSV Export | Displays aggregate non-PHI clinical outcome totals, AI usage bars, reference stats, and exports CSV | Admin -> Reports & Analytics | **Working** |
  | `FEAT-076` | Admin | Reports & Analytics | Date Range Selector (`7d` / `30d` / `all`) Filtering | Dropdown updates CSV export filename only; backend ignores range and returns all-time totals | Admin -> Reports & Analytics | **Partially Working** |
  | `FEAT-077` | Admin | Reports & Analytics | Time-Series Doctor Registration & Active Usage Charts | Visual trend charts tracking doctor growth and weekly clinic activity over time | Not available | **Missing** |
  | `FEAT-078` | Admin | Activity & Security | Human-Readable Audit Log & Platform Status Indicator | Lists sanitized administrative events and displays `Available` / `Temporarily Unavailable` / `Maintenance Required` health pill | Admin -> Activity & Security | **Working** |
  | `FEAT-079` | Admin | Activity & Security | Search, Actor & Date Filters on Activity Feed | Filter audit events by admin, action type, or date range | Not available | **Missing** |
  | `FEAT-080` | Admin | Settings | Admin Profile Update (`Full Name`, `Email`) & Password Change | Updates own admin identity and changes login password | Admin -> Settings | **Working** |
  | `FEAT-081` | Admin | Settings | App Branding & Support Contact Inputs | Displays branding and support contact fields, stored in local React state only and discarded on refresh | Admin -> Settings | **Frontend Only** |
  | `FEAT-082` | Admin | Settings | Platform Supported Languages & Admin Notification Preferences | Persistent settings controlling available clinic languages and admin alert notifications | Not available | **Missing** |
  | `FEAT-083` | Shared | Mobile / Responsive | Responsive Mobile & Tablet Browser Layout (`860px` / `768px` / `1023px`) | Adapts Doctor Sidebar into mobile drawer and Consultation 3-panel workspace into 3 mobile tabs | Open site on phone or tablet browser | **Working** |
  | `FEAT-084` | Shared | Mobile App | Native iOS / Android Application | Dedicated mobile binary or React Native / Flutter project | Does not exist | **Missing** |
  | `FEAT-085` | Shared | Deployment | Live Production Frontend & Backend with Verified CORS | Production site (`electropathyai.pranavshende.online`) and Render API (`electropathy-ai.onrender.com`) live with HTTP 204 CORS preflight passing | Public HTTPS URLs | **Working** |

  ---

  ### 2. Current Application Summary

  #### High-Level Totals
  - **Total User Roles:** **2 active roles** (`Doctor` with Verified vs Unverified/Suspended gate states, and `Admin`); **3 discontinued roles** (`patient`, `student`, `researcher` blocked with `403`); **1 legacy alias** (`practitioner` normalized to `Doctor`).
  - **Doctor Pages:** **8 top-level navigation pages** + **1 verification gate screen** + **5 nested clinical modals/views**.
  - **Admin Pages:** **7 navigation tabs/pages**.
  - **Unauthenticated Shell:** **2 components** (`LoginModal` + unauthenticated `Navbar` holding 1 hidden legacy nav block).
  - **Native Mobile Apps:** **0** (responsive web application only).

  #### Exact Feature Count by Status (Total = 85 Features)

  | Current Status | Count | Feature IDs |
  | :--- | :---: | :--- |
  | **Working** | **52** | `FEAT-001`–`004`, `007`–`021`, `026`–`028`, `033`–`036`, `039`–`043`, `046`–`049`, `051`, `053`, `054`, `056`–`058`, `060`–`062`, `065`, `066`, `070`, `075`, `078`, `080`, `083`, `085` |
  | **Partially Working** | **8** | `FEAT-022`, `044`, `045`, `052`, `067`, `071`, `072`, `076` |
  | **Frontend Only** | **2** | `FEAT-023`, `081` |
  | **Backend / API Only** | **8** | `FEAT-031`, `038`, `055`, `059`, `064`, `068`, `069`, `073` |
  | **Hidden** | **1** | `FEAT-005` |
  | **Broken** | **1** | `FEAT-029` |
  | **Missing** | **10** | `FEAT-024`, `030`, `037`, `050`, `063`, `074`, `077`, `079`, `082`, `084` |
  | **Deprecated** | **3** | `FEAT-006`, `025`, `032` |
  | **Total Audited Features** | **85** | `FEAT-001` through `FEAT-085` |

  ---

  ## 4. Current End-to-End User Workflows

  > **Audit Scope & Constraint:** Strictly read-only workflow audit describing what happens today in the current Doctor and Admin workspaces.

  ---

  ### 1. Doctor Workflows (15 Workflows)

  #### Workflow 1: Doctor Login & Two-Factor SMS Verification
  1. Doctor opens `https://electropathyai.pranavshende.online` (or local app) and sees the two-column login card with `Doctor` and `Admin` role tabs.
  2. Doctor stays on `Doctor`, enters Email or Mobile Number and Password, and submits.
  3. App validates credentials (`POST /api/auth/login`) and advances to Step 2: **6-digit SMS OTP Verification** (`BlackSMS`; in non-production environments, a helper `devOtp` banner displays the test code). Doctor may resend after a 15-second cooldown.
  4. Doctor submits the 6-digit OTP (`POST /api/auth/verify-login-otp`).
  5. **Verified & Active Doctor:** Lands directly on **Overview**. **Unverified or Suspended Doctor:** Lands on the **Verification Gate** screen.

  #### Workflow 2: Unverified / Pending Doctor Verification Check
  1. Unverified doctor logs in and sees the Verification Gate screen explaining that an Admin must approve their medical credentials.
  2. Doctor clicks **`Check Approval Status`** to re-query profile status, or clicks **`Sign Out`**.
  3. Once Admin verifies the account in Admin Portal, clicking `Check Approval Status` (or signing in again) opens the Doctor **Overview** workspace.

  #### Workflow 3: Doctor Dashboard Overview & Reminders
  1. Doctor lands on **Overview** (`Welcome, Doctor`).
  2. Sees 4 metric cards (`Total patients`, `Today's visits`, `Follow-ups`, `Pending reviews`), 5 quick actions, Recent Patients, Recent Consultations, AI Clinical Assistant card, Upcoming Follow-ups (with overdue alerts), Recent AI Conversations, and Reminders.
  3. Clicking any quick action, patient, visit, or AI chat navigates straight to that screen; clicking mark-as-read clears a reminder notification.

  #### Workflow 4: Register New Patient
  1. Doctor clicks **`+ Add patient`** (Overview) or **`+ Add Patient`** (Patients page) to open the registration modal.
  2. Completes required `Full Name` and optional demographics (`Age`, `DOB`, `Gender`, `Phone`, `City`, `Email`, `Occupation`, `Address`, `Consent` checked by default).
  3. Optionally expands Section 2 (`Primary Chief Complaint`, `Known Conditions`, `Known Allergies`, `Current Medications`, `Diet / Sleep Notes` — *note: sleep notes are not stored because the input binds diet only*) and Section 3 (`BP Systolic/Diastolic`, `Heart Rate`, `Temp`, `SpO2`, `Height`, `Weight` with live auto-computed `BMI`, `Exam/Lab Notes`).
  4. Submits (`POST /api/doctor/patients`).
  5. **Actual Redirect:** Modal closes and opens the newly created **Patient Clinical Profile** with a prompt banner to **`Start Consultation`**.

  #### Workflow 5: Search Patient Directory & Open Clinical Profile
  1. Doctor opens **Patients** from the left sidebar.
  2. Types name, `PAT-YYYY-XXXX` code, or phone number into search, or filters by Gender (`All`/`Male`/`Female`/`Other`). Directory paginates at 15 patients per page.
  3. Doctor clicks a patient row/card to open **Patient Clinical Profile** with 9 clinical tabs.
  4. *Limitation:* There is no option to archive or delete a patient record.

  #### Workflow 6: Update Demographics & Add Medical History / Vitals / Documents
  1. Inside **Patient Clinical Profile**, doctor clicks inline Edit on the header to update `Name`, `Age`, `Phone`, or `City`.
  2. Switches tabs to append new records:
    - `Medical History`: Add known condition or allergy.
    - `Treatments & Medications`: Add medication.
    - `Vitals`: Record BP, HR, Temp, SpO2, Height/Weight.
    - `Reports & Documents`: Upload PDF or image file (`multipart`) and open decrypted preview in browser.
  3. *Limitation:* Existing appended conditions, allergies, medications, and vitals cannot be edited or deleted once added; `Investigations` and `PatientLifestyle` fields are not displayed in Profile tabs.

  #### Workflow 7: Start & Manage a Consultation
  1. Doctor clicks **`Start Consultation`** from Overview, Consultations page, or Patient Clinical Profile.
  2. Opens the **Consultation Workspace** (`25% Patient Info | 45% AI Assistant | 30% Docs & Plan` on desktop; 3 tabs on mobile).
  3. Doctor reviews patient vitals and medical summary in the left panel, types `Provisional Diagnosis`, selects `Visit Status` (`In Progress`, `Follow-up Required`, `Completed`) and `Outcome Status` (`ongoing`, `improved`, `resolved`, `unchanged`, `worsened`), and clicks **`Save Consultation`** (`PATCH /api/doctor/consultations/:id`).

  #### Workflow 8: Ask AI Assistant — General Clinical Mode
  1. Doctor opens **AI Assistant** from sidebar (or Overview card) and stays in **General Medical Assistant** mode.
  2. Types an Electropathy or clinical reference question and sends (no streaming; shows `"Analyzing..."` spinner until complete response arrives).
  3. Reads evidence-grounded reply with reference context.
  4. Conversation auto-saves in the left history sidebar where the doctor can search, rename, reload, or delete conversations.
  5. *Limitation:* Clicking Thumbs Up / Thumbs Down changes local icon state only and does not save feedback to the server.

  #### Workflow 9: Ask AI Assistant — Patient Consultation Mode & Record Adoption
  1. In **AI Assistant** (switching to `Patient Consultation Assistant` and picking a patient + visit, or clicking `+ New Consultation Visit`), OR directly in the middle panel of an open **Consultation Workspace**, doctor asks a patient-specific clinical question.
  2. AI uses patient demographics, allergies, vitals, history, and library references to return differential insights and a structured **10-Part Treatment Draft**.
  3. Doctor may click **`Promote to Confirmed Dx`** to record a suggested diagnosis, or click **`Adopt Protocol`** / approve the draft into the Consultation's Treatment Plan.
  4. If the AI detects clinical facts in conversation, a **Suggested Record Updates** banner appears where the doctor can Confirm or Dismiss items (*displays raw JSON key-value payload*).

  #### Workflow 10: Confirm Diagnosis, Approve Treatment Plan & Order Investigations
  1. In the **Docs & Plan** right panel of **Consultation Workspace**:
    - Doctor records an **Immutable Confirmed Diagnosis**.
    - Doctor reviews/edits medicines or remedies and clicks **`Approve Plan`** or **`Save Modified`** *(no dedicated Reject button is rendered)*.
    - Doctor types a lab/test name under **Investigations** and submits (`routine` urgency is sent automatically because no urgency dropdown is rendered; lab results cannot be entered in UI).
  2. Doctor can click **`Report`** in the top bar to preview/print a clean Consultation Report modal.

  #### Workflow 11: View Patient History Timeline
  1. Doctor opens **Patient History** from the left sidebar.
  2. Selects a patient to inspect longitudinal consultations, confirmed diagnoses, vital sign trends, documents, and follow-ups in one consolidated view.

  #### Workflow 12: Schedule & Manage Appointments / Follow-Ups
  1. Doctor schedules a follow-up from Overview (`Schedule Appointment`), Patient Profile (`Follow-ups` tab), Consultation (`Docs & Plan`), or **Appointments** page.
  2. On **Appointments**, doctor toggles between **List View** and **Month Calendar View**, filters by `Today`, `Upcoming`, `Pending`, `Overdue`, or `Completed`, and clicks **Reschedule**, **Complete**, or **Cancel**.
  3. Reminders appear on the doctor's **Overview** Reminders card; no SMS/email/push alerts are sent to patients or doctors externally.

  #### Workflow 13: Browse Medical Library & Use Electropathy Treatment Reference
  1. Doctor opens **Medical Library** from the left sidebar.
  2. In **Browse References**, searches by keyword and filters across 8 clinical category tabs (*pagination controls are missing after the first 15 results*).
  3. Switches to **Electropathy Treatment Reference** tab to select parameters and compute protocol guidance (`FourBottleProtocolCard` via `evaluateProtocol`).

  #### Workflow 14: Review Pending Medical References (Doctor Verification Queue)
  1. Inside **Medical Library**, doctor opens the **Review Medical References** tab (`DoctorKnowledgeVerifyView`).
  2. Reviews unverified documents submitted into the library and approves or rejects them for clinical use.

  #### Workflow 15: Manage Doctor Profile, Language, Theme & Password
  1. Doctor opens **My Profile & Settings** from sidebar footer avatar or Settings link.
  2. Updates full name, clinic name, specialization, phone, or medical registration number; toggles `EN` / `HI` / `MR` and Light/Dark mode; or changes login password.

  ---

  ### 2. Admin Workflows (2 Multi-Part Admin Workflows)

  #### Workflow 16: Admin Login, Overview & Doctor Lifecycle Management
  1. Admin switches login card tab to **`Admin`** (or navigates to `/admin`), authenticates with Email/Mobile + Password + 6-digit SMS OTP, and lands on **Admin Portal — Overview**.
  2. Reviews 8 non-PHI platform KPIs, `Items Requiring Attention`, and `Recent Administrative Activity`.
  3. Navigates to **Doctor Management** via sidebar or quick action:
    - Searches or filters by `All`, `Verified`, `Pending`, or `Suspended`.
    - Approves pending doctors (`Verify`), suspends/reactivates doctors, clicks **`+ Add Doctor`** to onboard a new verified doctor directly, or clicks **`Reset Password`** to issue a temporary password.

  #### Workflow 17: Admin Knowledge Library, AI Management, Reports, Activity & Settings
  1. **Knowledge Library:** Admin uploads `.json`, `.csv`, `.xlsx`, `.xls`, or `.txt` files with Title, Source Name, and Category (`publicationDate` & `documentType` inputs omitted); filters by `All`, `Awaiting Review`, `Approved`, `Archived` (`Rejected` filter and version rollback UI absent); archives or restores documents.
  2. **AI Management:** Admin picks guidance dropdowns + edits behavioral note and saves prompt (`PUT /api/admin/prompts`), views version history, restores a past prompt version, and inspects Sanitized Feedback *(currently empty because Doctor feedback buttons are local-only; dropdown choices also reset on reload)*.
  3. **Reports & Analytics:** Views aggregate outcomes and AI counts, exports CSV *(note: `7d` / `30d` / `all` affects only the downloaded filename, not queried numbers; no time-series trend charts exist)*.
  4. **Activity & Security:** Reviews human-readable audit events and verifies `Platform Status` pill (`Available`).
  5. **Settings:** Updates Admin `Full Name`, `Email`, and Password *(note: `App Branding` and `Support Contact` fields do not persist after refresh)*.

  ---

  ## 5. Hidden, Partial, Frontend-Only, Backend-Only, Missing & Deprecated Features

  > **Audit Scope & Constraint:** Strictly read-only gap classification across `client/` and `server/`. All feature IDs correspond directly to [`CURRENT_FEATURE_INVENTORY.md`](./CURRENT_FEATURE_INVENTORY.md) and [`FEATURE_REVIEW_MATRIX.md`](./FEATURE_REVIEW_MATRIX.md).

  ---

  ### 1. Partially Working Features (8 Features)

  | ID | Area | What Works Today | What Is Incomplete / Inconsistent | Technical Evidence |
  | :--- | :--- | :--- | :--- | :--- |
  | `FEAT-022` | Doctor -> AI Assistant | Suggested Record Updates banner lets doctors Confirm or Dismiss AI-extracted symptoms/allergies/medications | Displays raw JSON (`JSON.stringify`) directly to the user instead of readable labels | `ClinicalCopilotPanel.tsx:250` |
  | `FEAT-044` | Doctor -> Consultations | Treatment plan supports `Approve Plan`, `Save Modified`, and `Adopt Protocol` | Handler recognizes `'rejected'` status, but no explicit `Reject Plan` button is rendered in UI | `ConsultationDetailView.tsx` |
  | `FEAT-045` | Doctor -> Consultations | Doctor can submit a lab/investigation test name | Urgency selector UI is omitted (`testUrgency` locked to `'routine'`) and lab result entry/edit UI is missing | `ConsultationDetailView.tsx:60` |
  | `FEAT-052` | Doctor -> Medical Library | Search and 8 category filters fetch matching verified references | `page` state (`limit: 15`) exists, but no Previous/Next pagination controls are rendered in Browse tab | `DoctorMedicalLibraryPage.tsx:39` |
  | `FEAT-067` | Admin -> Knowledge Library | Reference upload (`.json/.csv/.xlsx/.xls/.txt`), status tabs (`All`, `Awaiting Review`, `Approved`, `Archived`), Archive & Restore work | Upload form omits `publicationDate` & `documentType` supported by backend; no `Rejected` filter tab exists | `AdminPortal.tsx`, `adminRoutes.ts` |
  | `FEAT-071` | Admin -> AI Management | Guidance note editor, Save, version list, and Restore work | Language & Detail dropdowns reset to defaults (`EN`/`Standard`) upon page reload because only free text is parsed back | `AdminPortal.tsx` |
  | `FEAT-072` | Admin -> AI Management | Sanitized Feedback UI + `GET /api/admin/ai/feedback` endpoint work | Feed remains empty in normal usage because Doctor Copilot feedback buttons do not call backend | `AdminPortal.tsx`, `ClinicalCopilotPanel.tsx` |
  | `FEAT-076` | Admin -> Reports | Outcomes summary cards, AI counts, and CSV download work | Date range selector (`7d` / `30d` / `all`) only modifies exported CSV filename; backend returns all-time totals | `AdminPortal.tsx` |

  ---

  ### 2. Frontend-Only Features (2 Features — Local Browser State Only)

  | ID | Area | Visible Behavior | Why It Is Frontend Only | Technical Evidence |
  | :--- | :--- | :--- | :--- | :--- |
  | `FEAT-023` | Doctor -> AI Assistant | Thumbs Up / Thumbs Down highlight when clicked under AI answers | Updates `feedbackGiven` local state only; `api.submitAiFeedback(...)` is defined in `api.ts` but never called | `ClinicalCopilotPanel.tsx:455-471`, `api.ts:701` |
  | `FEAT-081` | Admin -> Settings | `App Branding` and `Support Contact` inputs can be typed into | Stored only in local `useState`; `handleSaveSettings` sends only `fullName` & `email` to `api.updateProfile` | `AdminPortal.tsx` |

  ---

  ### 3. Broken Functionality (1 Feature)

  | ID | Area | Visible Control | Failure Behavior | Technical Evidence |
  | :--- | :--- | :--- | :--- | :--- |
  | `FEAT-029` | Doctor -> Patient Registration | `Diet / Sleep Notes` input inside Collapsible Section 2 | Input reads and updates `diet` state only; `sleep` state initialized at top of modal has no UI input rendered | `DoctorPatientRegistrationModal.tsx:40, 104, 384-387` |

  ---

  ### 4. Hidden UI Code (1 Feature)

  | ID | Area | Hidden Component / Code | Why Users Never See It | Technical Evidence |
  | :--- | :--- | :--- | :--- | :--- |
  | `FEAT-005` | Unauthenticated Header (`Navbar`) | Legacy top-bar doctor navigation (`Dashboard`, `Clinical Copilot`, `Patient Records`) | Component renders those buttons only if `user.role === 'doctor'`, while `App.tsx` never mounts `Navbar` once signed in | `Navbar.tsx`, `App.tsx:169` |

  ---

  ### 5. Backend / API-Only Capabilities (8 Features — No Active UI Caller)

  | ID | Area | What Exists on Server / `api.ts` | Gap Status | Technical Evidence |
  | :--- | :--- | :--- | :--- | :--- |
  | `FEAT-031` | Doctor -> Patients | Legacy `PatientCase` CRUD endpoints (`/api/patients*`) & `api.ts` functions | Unused by active Doctor Patients Directory | `patientRoutes.ts`, `patientController.ts` |
  | `FEAT-038` | Doctor -> Patient Profile | Stored `Investigation` lab records & `PatientLifestyle` (`physicalActivity`, `substanceUse`, `stressFactors`, `sleep`) | Stored in DB / Consultations but omitted from Patient Profile's 9 tabs | `PatientClinicalProfile.tsx`, `server/prisma/schema.prisma` |
  | `FEAT-055` | Doctor -> Medical Library | `GET /api/doctor/knowledge`, `/protocol/matrix`, `/protocol/dual-table-stats` | Active endpoints on server with no UI screen calling them | `doctorRoutes.ts` |
  | `FEAT-059` | Admin -> Overview | `decommissionedPatients`, `newLast7Days`, `knowledgeBase.totalChunks` returned by API | Returned in JSON payload, omitted from UI cards | `adminRoutes.ts`, `AdminPortal.tsx` |
  | `FEAT-064` | Admin -> Doctors | Legacy generic user routes `/api/admin/users*` & `api.adminGetUsers` | Replaced by `Doctor Management` endpoints; old routes remain unused | `adminRoutes.ts`, `api.ts` |
  | `FEAT-068` | Admin -> Knowledge Library | Knowledge version rollback (`POST /api/admin/datasets/:docId/rollback`) | Backend endpoint exists with no UI button or version history view in Knowledge Library | `adminRoutes.ts`, `AdminPortal.tsx` |
  | `FEAT-069` | Admin -> Knowledge Library | Seed built-in reference collections (`POST /api/admin/datasets/seed-collections`) | Backend utility route with no Admin UI trigger | `adminRoutes.ts` |
  | `FEAT-073` | Admin -> AI Management | Recommendation feedback endpoint (`POST /api/doctor/ai/recommendations/:recId/feedback`) | Working DB endpoint waiting for Doctor UI thumbs buttons to call it | `doctorRoutes.ts`, `api.ts:701` |

  ---

  ### 6. Missing Features (10 Features)

  | ID | Area | Missing Capability | Clinical / Admin Impact |
  | :--- | :--- | :--- | :--- |
  | `FEAT-024` | Doctor -> AI Assistant | Token-by-token streaming AI responses | Doctors wait behind spinner on longer answers |
  | `FEAT-030` | Doctor -> Patients | Archive / Soft-delete patient record | Doctors cannot hide test or duplicate patient profiles |
  | `FEAT-037` | Doctor -> Patient Profile | Edit / Delete existing conditions, allergies, meds, vitals | Profile tabs are append-only; typos cannot be corrected or removed in UI |
  | `FEAT-050` | Doctor -> Appointments | External SMS / Email / Push appointment reminders | Follow-ups generate Overview card reminders only |
  | `FEAT-063` | Admin -> Doctor Management | Per-doctor activity shortcut on Doctor cards | Admins must switch to Activity & Security tab and scan manually |
  | `FEAT-074` | Admin -> AI Management | Knowledge improvement requests workflow | Doctors have no formal in-app channel to request missing references |
  | `FEAT-077` | Admin -> Reports | Time-series doctor registration & usage trend charts | Only static aggregate counts and bar metrics exist |
  | `FEAT-079` | Admin -> Activity & Security | Search, actor & date filters on Activity feed | Chronological feed cannot be filtered |
  | `FEAT-082` | Admin -> Settings | Platform supported languages & admin notification prefs | No persisted platform-wide settings for these preferences |
  | `FEAT-084` | Mobile Platform | Native iOS / Android Mobile App | Responsive mobile browser only; `project_Structure/` has docs/scripts only |

  ---

  ### 7. Deprecated Endpoints & Legacy Code (3 Features)

  | ID | Endpoint / Service | Current Behavior | Notes |
  | :--- | :--- | :--- | :--- |
  | `FEAT-006` | `/api/auth/send-otp`, `/verify-otp`, `/reset-password` | Returns HTTP `410 Gone` | Replaced by 2FA login OTP + Admin temporary password reset |
  | `FEAT-025` | `/api/conversations*`, `/api/doctor/chat` (+ legacy chat services on disk) | Returns HTTP `410 Gone` | Replaced by General & Consultation AI sessions (`patientChatService.ts`, `conversationService.ts`, `adminChatService.ts` retained only for legacy server tests) |
  | `FEAT-032` | `/api/doctor/patient-profiles*` | Returns HTTP `410 Gone` | Replaced by `/api/doctor/patients*` (`patientProfileController.ts` / `patientProfilingService.ts` legacy artifacts) |

  ---

  ## 6. UI/UX & Non-Technical Usability Audit

  > **Audit Scope & Constraint:** Strictly read-only evaluation of clarity, clinical usability, technical clutter, and navigation across the current Electropathy AI web interface.

  ---

  ### 1. Overall UI/UX Progress

  The current Doctor and Admin portals represent a major step forward over earlier developer-oriented builds:
  - Technical infrastructure terminology (vector databases, embeddings, chunk counts, connection pools, raw server logs, API routes, token usage) has been **mostly removed** from visible screens.
  - Both Doctor (`ClinicalSidebar`) and Admin (`AdminPortal`) use clean navigation labels, clear role separation, intuitive quick actions on Overview, dedicated Light/Dark themes, and English/Hindi/Marathi translation toggles for doctors.

  However, several leftover technical artifacts, misleading non-persisted controls, and clinical workflow friction points remain.

  ---

  ### 2. Remaining Technical Exposure & Confusing Terminology

  | Location | What the User Currently Sees | Why It Hurts Non-Technical Users | Technical Reference |
  | :--- | :--- | :--- | :--- |
  | **Login Screen & Public Top Bar** | `"CLINICAL CDSS PORTAL"`, `"Clinical CDSS"`, `"Doctor-Exclusive Clinical Decision Support System"` | Most clinic doctors do not know the acronym `"CDSS"` — plain phrasing such as `"Clinical Assistant Portal"` or `"Doctor Workspace"` is clearer | `LoginModal.tsx`, `Navbar.tsx` |
  | **AI Assistant — Record Extraction Banner** | Raw `{JSON.stringify(ext.extractedData)}` text (braces, quotes, property names) | Shows raw software data directly inside a doctor's patient screen instead of clean label/value chips | `ClinicalCopilotPanel.tsx` (line 250) |
  | **AI Assistant — Treatment Card Header** | `"10-Part Treatment Draft (Requires Doctor Approval)"` | `"10-Part"` is an internal prompt template label rather than standard medical chart phrasing | `ClinicalCopilotPanel.tsx` (line 377) |
  | **AI Assistant — Diagnosis Action Button** | `"Promote to Confirmed Dx"` | Technical/workflow verb `"Promote"` + shorthand `"Dx"` may feel unfamiliar compared to `"Confirm Diagnosis"` | `ClinicalCopilotPanel.tsx` |
  | **Dev Mode OTP Banner** *(Non-Production Only)* | Visible test OTP helper banner (`devOtp`) during 2FA when SMS gateway is in dev mode | Helpful in QA/staging, must stay strictly suppressed in production | `LoginModal.tsx` |

  ---

  ### 3. Clinical & Administrative UX Friction Points

  #### 3.1 Misleading Controls That Silently Do Not Save or Filter
  1. **Doctor AI Thumbs Up / Down (`ClinicalCopilotPanel.tsx`):** Doctors can click 👍 or 👎 beneath every AI answer and see the icon highlight, giving the impression their clinical rating was recorded — in reality it only changes browser memory and disappears on refresh.
  2. **Admin Reports Date Filter (`AdminPortal.tsx`):** Selecting `Last 7 Days` or `Last 30 Days` leaves all displayed numbers identical (all-time totals) and only renames the downloaded CSV file.
  3. **Admin AI Settings Dropdowns (`AdminPortal.tsx`):** Selecting default AI Language and Detail Level works only as plain text appended upon Save; reloading the page silently resets both dropdowns back to `English` and `Standard`.
  4. **Admin Settings Branding & Support Contact (`AdminPortal.tsx`):** Typing Clinic/App Branding or Support Contact saves nothing when clicking Save (only Admin Name and Email persist).

  #### 3.2 Incomplete Clinical Workflows
  1. **Sleep Notes Lost in Registration (`DoctorPatientRegistrationModal.tsx`):** Input explicitly says `"Diet / Sleep Notes"`, yet only Diet text is bound/captured.
  2. **Append-Only Patient Chart (`PatientClinicalProfile.tsx`):** If a doctor accidentally mistypes an allergy, condition, medication, or blood pressure reading, there is no Edit or Remove button in the profile tabs.
  3. **Missing Archive Patient Option (`DoctorPatientsDirectory.tsx`):** Test/duplicate patients cannot be archived or deactivated by the doctor.
  4. **Investigations Order Lacks Urgency & Result Entry (`ConsultationDetailView.tsx`):** Ordering a test locks urgency to `Routine`, and there is no form in the UI to enter lab values once results arrive; nor is there an `Investigations` tab on the main Patient Clinical Profile.
  5. **Medical Library Browse Stops at Page 1 (`DoctorMedicalLibraryPage.tsx`):** Search returns up to 15 results per page, but no Previous/Next buttons appear in the Browse References tab.
  6. **Non-Streaming AI Wait (`ClinicalCopilotPanel.tsx`):** Long treatment answers pause behind a `"Analyzing..."` spinner instead of streaming progressively, increasing perceived wait time.

  #### 3.3 Positive UX Strengths Verified
  - **Role Safety:** Automatic blocking of unverified/suspended doctors before entering clinical views, plus strict exclusion of patient logins.
  - **Zero-Dead-End Onboarding:** Creating a patient immediately opens their **Patient Clinical Profile** with a visible `Start Consultation` action.
  - **Consultation Split Workspace:** Desktop `25% / 45% / 30%` 3-panel layout lets doctors see patient vitals, converse with AI, and approve diagnoses/treatment plans side-by-side without losing context; collapses cleanly into 3 mobile tabs (`Patient Info`, `AI Assistant`, `Docs & Plan`) below `768px`.
  - **Clean Typography & High Contrast:** Navy-teal clinical sidebar (`#0B2D3E`), allergy warning banners, status badges, and Dark Mode support reduce eye fatigue.

  ---

  ## 7. Desktop Web vs. Mobile Web vs. Native Mobile App Comparison

  > **Audit Scope & Constraint:** Strictly read-only inspection of responsive layout behavior across `client/` and repository folders (`project_Structure/`, `client/`, `server/`).

  ---

  ### 1. Native Mobile Application Status

  - **Does a Native iOS or Android App Exist?** **No.**
  - **Repository Check:** There is no React Native, Flutter, Swift, Kotlin, or Expo mobile codebase in `/Volumes/Projects/Electropathy_AI`. The `project_Structure/` folder contains planning documents and helper form/documentation markdown/scripts only.
  - **Actual Mobile Experience:** Doctors and Admins access Electropathy AI through a **responsive web browser** (`https://electropathyai.pranavshende.online`).

  ---

  ### 2. Feature & Layout Comparison Table

  | Experience / Capability | Desktop Web (`>= 1024px`) | Tablet Web (`768px – 1023px`) | Mobile Web (`< 768px` / `< 860px`) | Native Mobile App |
  | :--- | :--- | :--- | :--- | :--- |
  | **Doctor Navigation** | Persistent collapsible left navy-teal sidebar (`#0B2D3E`) with 8 links, language toggle, theme toggle, profile badge, Sign Out | Sidebar transitions below `860px` to compact top header + slide-over drawer | Compact mobile top bar + full slide-over drawer with all 8 Doctor items | **Missing** (Not built) |
  | **Doctor Overview** | Multi-column KPI grid (`4` cards), `5` quick action buttons, 2-column content layout | Condensed responsive multi-column grids (`<1023px` media queries) | Stacked single-column KPIs, scrollable/wrapped quick actions, stacked cards | **Missing** |
  | **AI Assistant** | Persistent left chat history sidebar + main chat area side-by-side | Narrower sidebar + chat workspace | Stacked / toggleable history & chat composer (`ClinicalCopilotPanel`) | **Missing** |
  | **Patients Directory & Registration** | Table/list rows with badges + centered multi-section modal | Adapted responsive rows + centered modal | Card/compact row view + scrollable modal sections | **Missing** |
  | **Patient Clinical Profile (9 Tabs)** | Full header + horizontal 9-tab bar + multi-column clinical cards | Horizontal scrollable tabs + compact cards | Stacked header actions + scrollable horizontal tabs + single-column forms | **Missing** |
  | **Consultation Workspace** | Simultaneous **3-panel split view** (`25% Patient Info` \| `45% AI Assistant` \| `30% Docs & Plan`) | Compact 3-panel layout above `768px`; switches to tabs below `768px` | **3-Tab Switcher** (`Patient Info`, `AI Assistant`, `Docs & Plan`) so only one panel is on screen at a time | **Missing** |
  | **Appointments** | Full List + Month Calendar grid side-by-side / wide calendar | Responsive month calendar grid + action buttons | Tighter mobile calendar cells / List view preferred for small screens | **Missing** |
  | **Medical Library & Protocol Card** | Wide search bar, 8 category tabs, verification queue, Four-Bottle calculator | Responsive stacked filters + protocol card | Stacked search/filters + single-column protocol calculator | **Missing** |
  | **Admin Portal (7 Tabs)** | Persistent Admin sidebar + 8 KPI cards (`Overview`) + 2-column management grids | Condensed responsive grids | Responsive stacked cards and tables; Admin Portal shares same web shell | **Missing** |
  | **Offline Access / Push Alerts** | Requires internet; Reminders only inside Overview card | Requires internet; in-app only | Requires internet; no OS-level push notifications or SMS reminders (`FEAT-050`, `FEAT-084`) | **Missing** |

  ---

  ### 3. Summary Assessment

  - **What Works Well on Mobile Web:** Core clinical parity is preserved — doctors do **not** lose pages on mobile browsers (`<860px` slide-over drawer preserves all 8 pages, and Consultation Workspace's 3-tab mobile switcher at `<=768px` keeps AI chat, patient summary, and diagnosis/treatment editing usable on phones).
  - **Main Mobile Gaps:**
    1. No native iOS/Android app (`FEAT-084`), offline mode, or camera-native scanner UX beyond standard browser file upload (`Reports & Documents`).
    2. No mobile push or SMS notifications for upcoming/overdue appointments (`FEAT-050`).
    3. Month Calendar grid (`Appointments`) and dense clinical tables feel tighter on narrow screens compared with dedicated mobile list cards.

  ---

  ## 8. Feature Review Matrix

  > **Audit Scope & Constraint:** Strictly read-only product review matrix covering all **85** audited features (`FEAT-001` through `FEAT-085`), aligned 1-for-1 with [`CURRENT_FEATURE_INVENTORY.md`](./CURRENT_FEATURE_INVENTORY.md).  
  > **Review Instruction:** The **`Future Decision`** column is intentionally left **blank** for product/leadership decisions.

  ### Usefulness Key
  - **Essential:** Core clinical or administrative workflow required for safe daily operation.
  - **Useful:** Practical productivity, governance, or reporting value for doctors or admins.
  - **Nice to Have:** Helpful enhancement, not strictly mandatory for core clinic visits.
  - **Incomplete:** Intended feature exists partially, is broken, or lacks backend persistence / key UI controls.
  - **Confusing:** Exposes internal wording, raw JSON, or misleading non-saved controls to non-technical users.
  - **Technical Clutter:** Internal developer/legacy implementation artifact not meant for users.
  - **Unnecessary:** Redundant or obsolete capability already replaced by the current Doctor/Admin architecture.

  ---

  ### Complete Feature Review Matrix (85 Features)

  | Feature ID | Role | Page / Area | Feature Name | Current Status | User Usefulness | Future Decision |
  | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
  | `FEAT-001` | Shared | Login | Email / Mobile + Password Sign-In | Working | Essential | |
  | `FEAT-002` | Shared | Login | Mandatory 6-Digit SMS OTP Verification (BlackSMS) | Working | Essential | |
  | `FEAT-003` | Shared | Login | Discontinued Role Block (`patient`, `student`, `researcher`) & Legacy `practitioner` Mapping | Working | Essential | |
  | `FEAT-004` | Doctor | Verification Gate | Pending Approval / Suspended Gate + Status Check | Working | Essential | |
  | `FEAT-005` | Shared | Unauthenticated Header (`Navbar`) | Legacy Top-Bar Nav Pills (`Dashboard`, `Clinical Copilot`, `Patient Records`) | Hidden | Unnecessary | |
  | `FEAT-006` | Shared | Auth API (Legacy) | Legacy OTP & Password Reset Endpoints (`/send-otp`, `/verify-otp`, `/reset-password`) | Deprecated | Unnecessary | |
  | `FEAT-007` | Doctor | Global Workspace | Collapsible Desktop Sidebar & `<860px` Mobile Drawer (8 Pages) | Working | Essential | |
  | `FEAT-008` | Doctor | Global Workspace | Interface Language Switcher (`EN` / `HI` / `MR`) | Working | Useful | |
  | `FEAT-009` | Doctor | Global Workspace | Light / Dark Theme Toggle | Working | Nice to Have | |
  | `FEAT-010` | Doctor | Global Workspace | Profile Initials Shortcut & Sign Out | Working | Essential | |
  | `FEAT-011` | Doctor | Overview | 4 Clinic KPI Cards (`Total patients`, `Today's visits`, `Follow-ups`, `Pending reviews`) | Working | Useful | |
  | `FEAT-012` | Doctor | Overview | 5 Quick Action Buttons (`+ Add patient`, `Start consultation`, `Ask AI`, `History`, `Schedule`) | Working | Essential | |
  | `FEAT-013` | Doctor | Overview | Recent Patients & Recent Consultations Lists | Working | Essential | |
  | `FEAT-014` | Doctor | Overview | AI Clinical Assistant Card & Recent AI Chats List | Working | Useful | |
  | `FEAT-015` | Doctor | Overview | Upcoming Follow-ups Card (with Overdue Highlight) | Working | Essential | |
  | `FEAT-016` | Doctor | Overview | Reminders Card (`unreadNotifications` Mark Read) | Working | Useful | |
  | `FEAT-017` | Doctor | AI Assistant | Persistent Conversation History Sidebar (`+ New Chat`, Search, Rename, Delete) | Working | Essential | |
  | `FEAT-018` | Doctor | AI Assistant | Dual-Mode Switcher (`General Medical` vs `Patient Consultation`) | Working | Essential | |
  | `FEAT-019` | Doctor | AI Assistant | Patient & Consultation Selector + `+ New Consultation Visit` Shortcut | Working | Essential | |
  | `FEAT-020` | Doctor | AI Assistant | Evidence-Grounded Clinical Q&A & Structured Treatment Draft Card | Working | Essential | |
  | `FEAT-021` | Doctor | AI Assistant | Promote Diagnosis to Confirmed & Adopt Treatment Draft | Working | Essential | |
  | `FEAT-022` | Doctor | AI Assistant | Suggested Record Updates Banner (renders raw JSON `extractedData`) | Partially Working | Confusing | |
  | `FEAT-023` | Doctor | AI Assistant | Thumbs Up / Thumbs Down Feedback Buttons (local React state only) | Frontend Only | Incomplete | |
  | `FEAT-024` | Doctor | AI Assistant | Token-by-Token Streaming AI Output | Missing | Useful | |
  | `FEAT-025` | Doctor | AI API (Legacy) | Old Patient Chatbot & Standalone Conversation Routes (`/api/conversations*`, `/api/doctor/chat`) | Deprecated | Unnecessary | |
  | `FEAT-026` | Doctor | Patients | Paginated Patient Directory (15/page), Search & Gender Filter | Working | Essential | |
  | `FEAT-027` | Doctor | Patients | Patient Row Badges (Last Visit, Follow-up, Consent Pill, Allergies, Vitals, Reports) | Working | Useful | |
  | `FEAT-028` | Doctor | Patients | New Patient Registration Modal (Demographics, Consent, History, Vitals, BMI) | Working | Essential | |
  | `FEAT-029` | Doctor | Patients | Registration `Diet / Sleep Notes` Input (misses `sleep` state binding) | Broken | Incomplete | |
  | `FEAT-030` | Doctor | Patients | Archive / Soft-Delete Patient Record | Missing | Useful | |
  | `FEAT-031` | Doctor | Patients API (Legacy) | Legacy `PatientCase` CRUD (`/api/patients*`) | Backend / API Only | Technical Clutter | |
  | `FEAT-032` | Doctor | Patients API (Legacy) | Deprecated Patient Profile Routes (`/api/doctor/patient-profiles*`) | Deprecated | Unnecessary | |
  | `FEAT-033` | Doctor | Patient Profile | Header Summary, Allergy Alert Banner, Inline Edit & Consultation/AI CTAs | Working | Essential | |
  | `FEAT-034` | Doctor | Patient Profile | 9 Clinical Profile Tabs (`Overview` through `Follow-ups`) | Working | Essential | |
  | `FEAT-035` | Doctor | Patient Profile | Encrypted Document Upload & In-Browser Blob Viewer | Working | Essential | |
  | `FEAT-036` | Doctor | Patient Profile | Append Conditions, Allergies, Medications, Vitals & Quick Schedule Follow-up | Working | Essential | |
  | `FEAT-037` | Doctor | Patient Profile | Edit / Delete Existing Conditions, Allergies, Medications, or Vitals | Missing | Essential | |
  | `FEAT-038` | Doctor | Patient Profile | Patient-Level `Investigations` Tab & Lifestyle Fields (`physicalActivity`, `substanceUse`, `stressFactors`, `sleep`) | Backend / API Only | Incomplete | |
  | `FEAT-039` | Doctor | Consultations | Consultations List, Status Filters & Start New Visit | Working | Essential | |
  | `FEAT-040` | Doctor | Consultations | 3-Panel Consultation Workspace (Desktop Split / Mobile 3-Tab Switcher) | Working | Essential | |
  | `FEAT-041` | Doctor | Consultations | Provisional Diagnosis, Visit Status, Outcome Status & Save Consultation | Working | Essential | |
  | `FEAT-042` | Doctor | Consultations | Immutable Confirmed Diagnosis Entry | Working | Essential | |
  | `FEAT-043` | Doctor | Consultations | Treatment Plan Builder (`Approve Plan`, `Save Modified`, `Adopt Protocol`) & Follow-up Form | Working | Essential | |
  | `FEAT-044` | Doctor | Consultations | Explicit `Reject Plan` Action Button | Partially Working | Incomplete | |
  | `FEAT-045` | Doctor | Consultations | Investigations Order Form (Missing Urgency Dropdown & Result Entry UI) | Partially Working | Incomplete | |
  | `FEAT-046` | Doctor | Consultations | Printable Consultation Report Modal (`Report`) | Working | Essential | |
  | `FEAT-047` | Doctor | Patient History | Dedicated Longitudinal Patient History Timeline Page | Working | Essential | |
  | `FEAT-048` | Doctor | Appointments | List & Month Calendar Views with Status Buckets (`Today` through `Completed`) | Working | Essential | |
  | `FEAT-049` | Doctor | Appointments | Schedule, Reschedule, Complete & Cancel Appointments | Working | Essential | |
  | `FEAT-050` | Doctor | Appointments | Automated SMS / Email / Push Appointment Reminders | Missing | Useful | |
  | `FEAT-051` | Doctor | Medical Library | Search & Browse Verified References Across 8 Clinical Categories | Working | Useful | |
  | `FEAT-052` | Doctor | Medical Library | Browse Library Previous/Next Pagination Controls | Partially Working | Incomplete | |
  | `FEAT-053` | Doctor | Medical Library | Electropathy Treatment Reference Interactive Calculator (`FourBottleProtocolCard`) | Working | Essential | |
  | `FEAT-054` | Doctor | Medical Library | Doctor Clinical Verification Queue (`DoctorKnowledgeVerifyView`) | Working | Useful | |
  | `FEAT-055` | Doctor | Medical Library API | Standalone `/knowledge`, `/protocol/matrix` & `/protocol/dual-table-stats` Endpoints | Backend / API Only | Technical Clutter | |
  | `FEAT-056` | Doctor | Settings | Doctor Profile, Clinic Metadata, Language, Theme & Password Update | Working | Essential | |
  | `FEAT-057` | Admin | Global Workspace | Dedicated Admin Portal Shell & 7 Navigation Tabs | Working | Essential | |
  | `FEAT-058` | Admin | Overview | 8 Non-PHI Platform KPIs, 4 Quick Actions, Attention Queue & Recent Activity | Working | Essential | |
  | `FEAT-059` | Admin | Overview API | Hidden Overview Fields (`decommissionedPatients`, `newLast7Days`, `totalChunks`) | Backend / API Only | Technical Clutter | |
  | `FEAT-060` | Admin | Doctor Management | Search, Filter (`All`/`Verified`/`Pending`/`Suspended`), Verify & Suspend Doctors | Working | Essential | |
  | `FEAT-061` | Admin | Doctor Management | Add New Doctor Account Modal (`autoVerify=true` default) | Working | Useful | |
  | `FEAT-062` | Admin | Doctor Management | Temporary Password Reset Modal | Working | Essential | |
  | `FEAT-063` | Admin | Doctor Management | Per-Doctor Activity Filter Shortcut on Doctor Cards | Missing | Nice to Have | |
  | `FEAT-064` | Admin | Doctor Management API | Legacy Generic User Endpoints (`/api/admin/users*`) | Backend / API Only | Technical Clutter | |
  | `FEAT-065` | Admin | Knowledge Library | Upload Reference Document (`.json`, `.csv`, `.xlsx`, `.xls`, `.txt`) | Working | Essential | |
  | `FEAT-066` | Admin | Knowledge Library | Reference Filters (`All`, `Awaiting Review`, `Approved`, `Archived`), Archive & Restore | Working | Essential | |
  | `FEAT-067` | Admin | Knowledge Library | `publicationDate` / `documentType` Form Inputs & `Rejected` Filter Pill | Partially Working | Incomplete | |
  | `FEAT-068` | Admin | Knowledge Library API | Version History & Reference Rollback (`POST /datasets/:docId/rollback`) | Backend / API Only | Incomplete | |
  | `FEAT-069` | Admin | Knowledge Library API | Built-in Collection Seeder (`POST /datasets/seed-collections`) | Backend / API Only | Technical Clutter | |
  | `FEAT-070` | Admin | AI Management | Guidance Note Save, Prompt Version History & Version Restore | Working | Essential | |
  | `FEAT-071` | Admin | AI Management | Default Language & Detail Level Dropdown Persistence on Reload | Partially Working | Confusing | |
  | `FEAT-072` | Admin | AI Management | Sanitized Doctor Feedback Viewer (currently empty due to Doctor UI disconnect) | Partially Working | Incomplete | |
  | `FEAT-073` | Admin | AI Management API | Doctor AI Recommendation Feedback Endpoint (`/ai/recommendations/:recId/feedback`) | Backend / API Only | Incomplete | |
  | `FEAT-074` | Admin | AI Management | Knowledge Improvement Requests Workflow | Missing | Useful | |
  | `FEAT-075` | Admin | Reports & Analytics | Aggregate Outcomes, AI Usage Summary, Reference Coverage & CSV Export | Working | Useful | |
  | `FEAT-076` | Admin | Reports & Analytics | Date Range Selector (`7d` / `30d` / `all`) Backend Filtering | Partially Working | Confusing | |
  | `FEAT-077` | Admin | Reports & Analytics | Time-Series Doctor Registration & Active Usage Trend Charts | Missing | Nice to Have | |
  | `FEAT-078` | Admin | Activity & Security | Human-Readable Administrative Activity Feed & Platform Status Indicator | Working | Essential | |
  | `FEAT-079` | Admin | Activity & Security | Search, Actor & Date Filters on Activity Feed | Missing | Useful | |
  | `FEAT-080` | Admin | Settings | Admin Profile (`fullName`, `email`) Update & Password Change | Working | Essential | |
  | `FEAT-081` | Admin | Settings | App Branding & Support Contact Inputs (local React state only) | Frontend Only | Incomplete | |
  | `FEAT-082` | Admin | Settings | Platform Supported Languages & Admin Notification Preferences | Missing | Nice to Have | |
  | `FEAT-083` | Shared | Mobile / Responsive | Responsive Mobile & Tablet Browser Layout (`860px` / `768px` / `1023px`) | Working | Essential | |
  | `FEAT-084` | Shared | Mobile App | Native iOS / Android Mobile App | Missing | Nice to Have | |
  | `FEAT-085` | Shared | Deployment | Deployed Production Web App (`electropathyai.pranavshende.online`) & Render API (`electropathy-ai.onrender.com`) with CORS | Working | Essential | |

  ---

  ### Matrix Summary Breakdown

  - **Total Features Reviewed:** **85** (`FEAT-001` to `FEAT-085`)
  - **By Usefulness Classification:**
    - `Essential`: **43** (`FEAT-001`–`004`, `007`, `010`, `012`–`013`, `015`, `017`–`021`, `026`, `028`, `033`–`037`, `039`–`043`, `046`–`049`, `053`, `056`–`058`, `060`, `062`, `065`–`066`, `070`, `078`, `080`, `083`, `085`)
    - `Useful`: **14** (`FEAT-008`, `011`, `014`, `016`, `024`, `027`, `030`, `050`–`051`, `054`, `061`, `074`–`075`, `079`)
    - `Nice to Have`: **5** (`FEAT-009`, `063`, `077`, `082`, `084`)
    - `Incomplete`: **11** (`FEAT-023`, `029`, `038`, `044`–`045`, `052`, `067`–`068`, `072`–`073`, `081`)
    - `Confusing`: **3** (`FEAT-022`, `FEAT-071`, `FEAT-076`)
    - `Technical Clutter`: **5** (`FEAT-031`, `FEAT-055`, `FEAT-059`, `FEAT-064`, `FEAT-069`)
    - `Unnecessary`: **4** (`FEAT-005`, `FEAT-006`, `FEAT-025`, `FEAT-032`)
  - **`Future Decision` Column:** Left intentionally blank for stakeholder review.

  ---

