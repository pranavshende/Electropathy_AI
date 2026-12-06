# Current Admin Dashboard Audit

> **Audit Scope & Constraint:** Strictly read-only product, UI/UX, and full-stack functionality audit of Electropathy AI. No code, features, permissions, or database structures were modified.

---

## 1. Admin Role Summary

| User Role | Login Method | Default Dashboard | Accessible Pages | Permissions | Restrictions |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Admin** | Email or Mobile Number + Password + mandatory 6-digit SMS OTP (`BlackSMS`), via Admin tab on Login screen or `/admin` | **Admin Portal — Overview** | Overview, Doctor Management, Knowledge Library, AI Management, Reports & Analytics, Activity & Security, Settings | View aggregate platform KPIs; search/filter doctors; verify, suspend, add doctors, and issue temporary passwords; upload, filter, archive, and restore medical knowledge references; edit AI guidance prompt and view/restore prompt versions; view anonymized outcome counts, usage summaries, and CSV exports; view audit log & platform health status; update own profile & password | Cannot open Doctor clinical workspace (`Patients`, `Consultations`, patient charts, or raw identifiable patient records); only anonymized/aggregate counts and sanitized feedback are shown |

---

## 2. Page-by-Page Admin Interface Audit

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

## 3. Detailed Feature Purpose & Gaps per Admin Page

### 3.1 Overview
- **Practical Purpose:** Lets an administrator see at a glance whether new doctors are waiting for approval, whether uploaded clinical references need review, and overall platform activity without exposing patient identities.
- **Hidden Backend Metrics:** Backend API returns `decommissionedPatients`, `newLast7Days`, and `knowledgeBase.totalChunks`, which are intentionally omitted from the simplified overview cards.

### 3.2 Doctor Management
- **Practical Purpose:** Controls clinical access (ensuring only legitimate doctors enter the clinic workspace), lets admins onboard doctors directly, suspend compromised accounts, and reset forgotten credentials.
- **Known Limitations:**
  - Newly added doctors created via `+ Add Doctor` default to already verified (`autoVerify=true`).
  - Clicking `Reset Password` sets a temporary password shown to the admin rather than emailing/SMSing a self-service recovery link.
  - Legacy `/api/admin/users*` endpoints (`adminGetUsers` in frontend service) are unused in the active `AdminPortal`.

### 3.3 Knowledge Library
- **Practical Purpose:** Enables curators/admins to expand Electropathy & clinical literature available to doctors and remove outdated references cleanly.
- **Known Gaps:**
  - Upload modal accepts Title, Source, Category, and File, but omits `publicationDate` and `documentType` fields that the backend upload route supports.
  - Status tabs cover `All`, `Awaiting Review`, `Approved`, `Archived` — documents marked `Rejected` have no dedicated filter tab.
  - Backend provides `rollbackDataset` (`POST /api/admin/datasets/:docId/rollback`) and `seed-collections` (`POST /api/admin/datasets/seed-collections`), neither exposed in the UI.

### 3.4 AI Management
- **Practical Purpose:** Lets administrators steer AI clinical tone, depth, language emphasis, rollback bad instruction edits safely, and monitor doctor satisfaction without leaking patient PHI.
- **Known Gaps:**
  - `aiDefaultLang` (`en`) and `aiDetailLevel` (`standard`) dropdowns combine into the saved guidance note string when saved, but `loadAiManagement` only refills the text box on load, resetting the dropdowns on refresh.
  - `Sanitized Doctor Feedback` relies on doctors clicking feedback buttons that persist to the database — currently Doctor Copilot thumbs buttons update local UI state only, leaving this admin feed empty unless called via API directly.
  - Dedicated doctor-submitted "Knowledge improvement requests" tracking does not exist.

### 3.5 Reports & Analytics
- **Practical Purpose:** Gives clinic/platform leadership aggregate outcome metrics (`improved`, `resolved`, `ongoing`, etc.), AI tool adoption, and downloadable CSV reporting.
- **Known Gaps:**
  - Changing the `7d` / `30d` / `all` selector changes only the exported CSV filename (`outcomes-7d.csv`, etc.); the backend analytics endpoint returns all-time totals regardless of range.
  - No time-series graphs for doctor registration growth or daily/weekly active doctors exist.

### 3.6 Activity & Security & Settings
- **Practical Purpose:** Provides basic operational transparency (`Available` status pill + readable audit log) and personal admin credential hygiene.
- **Known Gaps:**
  - Activity log has no search bar or date/category filter.
  - Admin Settings `appBranding` and `supportContact` fields exist only in browser memory (`useState`) and disappear upon refresh.
  - Platform-wide supported language selection and admin email/in-app notification preferences are not built.

---

## 4. Technical Supporting Evidence (Code & API Mapping)

- **Component & Navigation:** `client/src/components/AdminPortal.tsx` defines the 7 sidebar tabs (`overview`, `doctors`, `library`, `ai_management`, `reports`, `activity`, `settings`) and enforces admin-only role isolation.
- **Backend Endpoints:** `server/src/routes/adminRoutes.ts`:
  - Active in UI: `GET /api/admin/overview`, `GET /api/admin/doctors`, `POST /api/admin/doctors`, `PATCH /api/admin/doctors/:id/status`, `POST /api/admin/doctors/:id/reset-password`, `GET/POST /api/admin/datasets*`, `GET/PUT /api/admin/prompts`, `POST /api/admin/prompts/restore`, `GET /api/admin/ai/feedback`, `GET /api/admin/analytics/outcomes`, `GET /api/admin/audit-logs`, `GET /api/admin/system-health`.
  - Backend-only (no UI callers in `AdminPortal.tsx`): `GET /api/admin/users*`, `POST /api/admin/datasets/:docId/rollback`, `POST /api/admin/datasets/seed-collections`.
- **Specific Bugs / Partial Items Confirmed in Code:**
  - `AdminPortal.tsx`: `appBranding` & `supportContact` initialized via `useState` and omitted from `handleSaveSettings` (which calls `api.updateProfile({ fullName, email })` only).
  - `AdminPortal.tsx`: `dateRange` state updates CSV filename client-side while `api.adminGetOutcomeAnalytics()` receives no date filter query parameters.
  - `AdminPortal.tsx`: `loadAiManagement` populates `aiBehaviorNote` only, leaving `aiDefaultLang` / `aiDetailLevel` at default values on reload.
