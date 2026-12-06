# Electropathy AI — Feature Review Matrix

> **Audit Scope & Constraint:** Strictly read-only product review matrix covering all **85** audited features (`FEAT-001` through `FEAT-085`), aligned 1-for-1 with [`CURRENT_FEATURE_INVENTORY.md`](./CURRENT_FEATURE_INVENTORY.md).  
> **Review Instruction:** The **`Future Decision`** column is intentionally left **blank** for product/leadership decisions.

## Usefulness Key
- **Essential:** Core clinical or administrative workflow required for safe daily operation.
- **Useful:** Practical productivity, governance, or reporting value for doctors or admins.
- **Nice to Have:** Helpful enhancement, not strictly mandatory for core clinic visits.
- **Incomplete:** Intended feature exists partially, is broken, or lacks backend persistence / key UI controls.
- **Confusing:** Exposes internal wording, raw JSON, or misleading non-saved controls to non-technical users.
- **Technical Clutter:** Internal developer/legacy implementation artifact not meant for users.
- **Unnecessary:** Redundant or obsolete capability already replaced by the current Doctor/Admin architecture.

---

## Complete Feature Review Matrix (85 Features)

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

## Matrix Summary Breakdown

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
