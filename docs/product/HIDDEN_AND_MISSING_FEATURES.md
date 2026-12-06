# Hidden, Partial, Frontend-Only, Backend-Only, Missing & Deprecated Features

> **Audit Scope & Constraint:** Strictly read-only gap classification across `client/` and `server/`. All feature IDs correspond directly to [`CURRENT_FEATURE_INVENTORY.md`](./CURRENT_FEATURE_INVENTORY.md) and [`FEATURE_REVIEW_MATRIX.md`](./FEATURE_REVIEW_MATRIX.md).

---

## 1. Partially Working Features (8 Features)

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

## 2. Frontend-Only Features (2 Features — Local Browser State Only)

| ID | Area | Visible Behavior | Why It Is Frontend Only | Technical Evidence |
| :--- | :--- | :--- | :--- | :--- |
| `FEAT-023` | Doctor -> AI Assistant | Thumbs Up / Thumbs Down highlight when clicked under AI answers | Updates `feedbackGiven` local state only; `api.submitAiFeedback(...)` is defined in `api.ts` but never called | `ClinicalCopilotPanel.tsx:455-471`, `api.ts:701` |
| `FEAT-081` | Admin -> Settings | `App Branding` and `Support Contact` inputs can be typed into | Stored only in local `useState`; `handleSaveSettings` sends only `fullName` & `email` to `api.updateProfile` | `AdminPortal.tsx` |

---

## 3. Broken Functionality (1 Feature)

| ID | Area | Visible Control | Failure Behavior | Technical Evidence |
| :--- | :--- | :--- | :--- | :--- |
| `FEAT-029` | Doctor -> Patient Registration | `Diet / Sleep Notes` input inside Collapsible Section 2 | Input reads and updates `diet` state only; `sleep` state initialized at top of modal has no UI input rendered | `DoctorPatientRegistrationModal.tsx:40, 104, 384-387` |

---

## 4. Hidden UI Code (1 Feature)

| ID | Area | Hidden Component / Code | Why Users Never See It | Technical Evidence |
| :--- | :--- | :--- | :--- | :--- |
| `FEAT-005` | Unauthenticated Header (`Navbar`) | Legacy top-bar doctor navigation (`Dashboard`, `Clinical Copilot`, `Patient Records`) | Component renders those buttons only if `user.role === 'doctor'`, while `App.tsx` never mounts `Navbar` once signed in | `Navbar.tsx`, `App.tsx:169` |

---

## 5. Backend / API-Only Capabilities (8 Features — No Active UI Caller)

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

## 6. Missing Features (10 Features)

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

## 7. Deprecated Endpoints & Legacy Code (3 Features)

| ID | Endpoint / Service | Current Behavior | Notes |
| :--- | :--- | :--- | :--- |
| `FEAT-006` | `/api/auth/send-otp`, `/verify-otp`, `/reset-password` | Returns HTTP `410 Gone` | Replaced by 2FA login OTP + Admin temporary password reset |
| `FEAT-025` | `/api/conversations*`, `/api/doctor/chat` (+ legacy chat services on disk) | Returns HTTP `410 Gone` | Replaced by General & Consultation AI sessions (`patientChatService.ts`, `conversationService.ts`, `adminChatService.ts` retained only for legacy server tests) |
| `FEAT-032` | `/api/doctor/patient-profiles*` | Returns HTTP `410 Gone` | Replaced by `/api/doctor/patients*` (`patientProfileController.ts` / `patientProfilingService.ts` legacy artifacts) |
