# 08 — UI/UX & Screen-by-Screen Analysis

Evaluation of every existing screen and component in `client/src/` against the client's visual, layout, usability, and accessibility expectations (`UI-01`–`UI-08`, `DOCTOR-01`, `ADMIN-01`, `UC-02`).

---

## 1. Visual Design System & Layout Findings

* **Theme Consistency (`UI-01`):**
  * **Finding:** `App.tsx`, `Navbar.tsx`, `LoginModal.tsx`, `ChatHistoryView.tsx`, `CaseHistoryList.tsx`, and `AdminPortal.tsx` use a light clinical theme (`#F8FAFC` background, `#FFFFFF` cards, `#0F4C81` / `#0284C7` blue-teal accents). In contrast, `PatientManagementView.tsx` (embedded inside `AdminPortal.tsx`) renders dark glassmorphism (`bg-slate-900/60`, `bg-slate-950/80`, `text-white`, `border-slate-800`).
  * **Recommendation:** Unify around CSS custom properties (`--bg-surface`, `--text-primary`, `--border-subtle`) supporting both **Clinical Light** and **Modern Dark** with a header Light/Dark toggle (`UI-01`).
* **Navigation Architecture (`UI-03`):**
  * **Finding:** `AdminPortal.tsx:893-930` uses horizontal top pill tabs (`Overview`, `Patients`, `AI Assistant`, `Users`, `Conversations`, `Patient Cases`, `Audit Trail`). Adding Dataset Upload, Prompt Config, and Cure/Failure Analytics will overflow horizontally.
  * **Recommendation:** Implement a **Persistent Left Sidebar** on desktop (collapsible drawer on mobile) for both `AdminPortal` and the new `DoctorDashboard`.
* **Typography & Accessibility (`UI-06`, `UI-08`):**
  * **Finding:** Devanagari (`Noto Sans Devanagari` / system fallback) renders well in `translations.ts`, but the language switcher in `Navbar.tsx:184-200` uses small `EN | हिं | मरा` buttons (`0.72rem`) rather than full native labels (`English`, `हिन्दी`, `मराठी`).
  * **Recommendation:** Replace with a clean dropdown showing `English`, `हिन्दी`, and `मराठी`, increase Devanagari line-height slightly (`1.6`), and add a Hindi/Marathi **Voice-to-Text** mic button in `ChatHistoryView` (`UI-08`).

---

## 2. Screen-by-Screen Disposition Matrix

| Screen / Component | File Path | Client Expectation Alignment | Disposition | Specific Changes Required |
|---|---|---|---|---|
| **Login & Registration** | `LoginModal.tsx` | Matches `+91` OTP/Password (`FLOW-01`) & mandatory login (`FLOW-03`), **conflicts** on `student`/`researcher` options (`UC-04`, `UC-08`) & clinic branding (`UI-02`). | **Modify** | Remove `student` & `researcher` from active V1 signup; add `assistant` provisioning/clarification; update branding (`UI-02`). |
| **Navbar** | `Navbar.tsx` | Responsive mobile drawer works; **contradicts** `UI-06` (pills vs. dropdown) & lacks Light/Dark toggle (`UI-01`), family switcher (`FLOW-07`), and Doctor/Assistant tabs. | **Modify** | Convert language pills to full-name dropdown (`English`, `हिन्दी`, `मराठी`); add Light/Dark toggle & notification bell (for Doctor). |
| **Patient Consultation Chat** | `ChatHistoryView.tsx` | Matches direct chat entry (`FLOW-02`) & optimistic non-reloading UX; **missing** family profile selector (`FLOW-07`), report upload (`FLOW-05`), voice mic (`UI-08`), 4-Bottle Card (`UI-05`), persistent disclaimer (`VISION-02`). | **Modify** | Add family member switcher pill, voice mic button, report attachment upload, 4-Bottle Card rendering (`FourBottleProtocolCard`), and sticky compact disclaimer. |
| **Thinking Timeline** | `ThinkingTimeline.tsx` | Client wants simplified non-technical steps (`UI-04`). | **Modify** | Provide patient-friendly localized text (`"Understanding your symptoms..."`, `"Checking safety..."`) while keeping clinical labels for Doctor Copilot. |
| **Patient Records Tab** | `CaseHistoryList.tsx` | Currently exposes raw self-submitted `PatientCase` forms (`UC-02` violation) and lacks Appointment Booking (`UC-03`). | **Modify / Split** | Show **Doctor-approved Prescriptions & Advice ONLY** (`UC-02`) + **Appointment Booking** view (`UC-03`) + **Report Uploads** (`FLOW-05`). |
| **Patient Intake Wizard** | `PatientIntakeWizard.tsx` | Works cleanly with print (`window.print()`); missing file upload (`FLOW-05`) and family member tag (`FLOW-07`). | **Retain & Extend** | Add `PatientDocument` report upload step & family relationship selector; reuse in Assistant Desk for walk-in registration (`UC-06`). |
| **Doctor Dashboard** | *(Missing)* | Client expects dedicated single-doctor live OPD workspace (`DOCTOR-01`–`09`, `UC-01`, `UI-07`). | **Add (New Screen)** | Build `DoctorDashboard.tsx` with Persistent Left Sidebar, New Patient Registrations queue, In-App Alerts, Unified 2-Column Patient Summary Sheet (`UI-07`), AI Brief (`DOCTOR-04`), Visit Comparator (`DOCTOR-09`), & Interactive 4-Bottle Prescription Editor (`DOCTOR-05`). |
| **Assistant Desk** | *(Missing)* | Client expects Clinic Assistant portal (`UC-06`, `UC-07`). | **Add (New Screen)** | Build `AssistantPortal.tsx` for walk-in registration, report upload, appointment scheduling, & Doctor queue assignment (no diagnosis/prescription controls). |
| **Admin Portal** | `AdminPortal.tsx` | Currently exposes private medical chats (`ADMIN-03`) and clinical edits (`ADMIN-05`); lacks Dataset Upload (`ADMIN-06`), Prompt Editor (`ADMIN-07`), Cure/Failure Analytics (`ADMIN-08`), & Approval Queue (`ADMIN-09`). | **Redesign** | Convert to Persistent Left Sidebar (`UI-03`), Light/Dark theme (`UI-01`), mask clinical details from non-doctor Admins (`ADMIN-03`), add Dataset Uploader, Prompt Editor, Cure %/Failure Analytics, and Approval Queue. |
| **Admin Patient Mgmt** | `PatientManagementView.tsx` | Dark theme clashes with `AdminPortal.tsx`; uses 8-tab modal instead of 2-col sheet (`UI-07`); accessible to Admin instead of Doctor-only clinical control (`ADMIN-05`). | **Refactor & Relocate** | Move clinical editing/verification into Doctor Portal as a **2-column scrollable summary sheet** (`UI-07`) unifying `PatientCase` + `PatientProfile`; limit Admin view to contact demographics only (`ADMIN-05`). |
| **Admin AI Copilot** | `AdminAIChatbot.tsx` | Works well for 4-Bottle Protocol synthesis; lacks Edit/Approve/Save Prescription actions (`DOCTOR-05`) and Core vs. SPG side-by-side panel (`DATA-04`). | **Modify & Move to Doctor** | Move clinical AI copilot to Doctor Dashboard; add Accept/Edit/Reject + Save Prescription & Core vs. SPG side-by-side drawer. |
| **4-Bottle Protocol Card** | `FourBottleProtocolCard.tsx` | High visual quality (`Option A / Option B`), currently dark-themed and read-only. | **Modify** | Support Light/Dark theme tokens, localize bottle headers in `en`/`hi`/`mr`, wire into Patient Chat (read-only view, `UI-05`) and Doctor Dashboard (editable mode, `DOCTOR-05`). |
