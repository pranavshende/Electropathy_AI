# Current Page-Wise Feature Inventory & Application Summary

> **Audit Scope & Constraint:** Strictly read-only audit of the existing Electropathy AI application (`client/` and `server/`). Every feature ID (`FEAT-001` through `FEAT-085`) matches the Feature Review Matrix in [`FEATURE_REVIEW_MATRIX.md`](./FEATURE_REVIEW_MATRIX.md) 1-for-1.

---

## Status Classification Key

- **Working:** Accessible in the UI, properly connected to the backend/database, and delivers expected end-user functionality.
- **Partially Working:** Visible in the UI and works in part, but misses key actions, fails to persist part of its inputs, or has incomplete behavior.
- **Frontend Only:** Rendered in the UI, but operates strictly in local browser memory with no backend persistence.
- **Backend / API Only:** Implemented in backend routes/services/database (or `api.ts`), with no UI calling it.
- **Hidden:** UI code exists in the repository, but current routing/rendering prevents normal users from seeing it.
- **Broken:** UI control is present and intended to work, but contains an implementation bug preventing intended capture/behavior.
- **Missing:** Expected feature or capability not implemented anywhere in active UI or backend.
- **Deprecated:** Legacy route or code kept only as a `410 Gone` tombstone or obsolete test artifact.

---

## 1. Page-Wise Feature Inventory (85 Features)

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

## 2. Current Application Summary

### High-Level Totals
- **Total User Roles:** **2 active roles** (`Doctor` with Verified vs Unverified/Suspended gate states, and `Admin`); **3 discontinued roles** (`patient`, `student`, `researcher` blocked with `403`); **1 legacy alias** (`practitioner` normalized to `Doctor`).
- **Doctor Pages:** **8 top-level navigation pages** + **1 verification gate screen** + **5 nested clinical modals/views**.
- **Admin Pages:** **7 navigation tabs/pages**.
- **Unauthenticated Shell:** **2 components** (`LoginModal` + unauthenticated `Navbar` holding 1 hidden legacy nav block).
- **Native Mobile Apps:** **0** (responsive web application only).

### Exact Feature Count by Status (Total = 85 Features)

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
