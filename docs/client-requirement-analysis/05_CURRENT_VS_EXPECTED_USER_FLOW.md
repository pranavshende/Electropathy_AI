# 05 — Current vs Expected User Flow

Comparison of current implemented user journeys against the client's expected journeys from `Electropathy_Questions_and_Answers.xlsx` across **Patients**, **Doctors**, **Administrators**, **Clinic Assistants**, **Students** *(to be removed)*, and **Researchers** *(V2 deferred)*.

---

## 1. Role-by-Role Journey Comparison

### A. Patient User Flow (`FLOW-01`–`FLOW-08`, `UC-02`, `UC-03`, `UI-05`)

* **Current Journey:**
  1. Visits `/` $\to$ forced onto `LoginModal.tsx` (mandatory `+91` OTP/Password login — matches `FLOW-01`, `FLOW-03`).
  2. Immediately lands on `ChatHistoryView` (`App.tsx:67` — matches `FLOW-02`).
  3. Can type text only (no voice input, no report upload, no family member selector).
  4. Sends a short symptom (`"headache"`) $\to$ `patientChatService.ts` immediately retrieves dataset chunks and gives remedy guidance on Turn 1 instead of asking 2–3 follow-up questions first (`FLOW-04` mismatch).
  5. Receives Markdown text (no visual `FourBottleProtocolCard` — `UI-05` gap).
  6. Emergency regex logs `emergencyFlag` on `Message`, but does **not** route high-severity chats into a Doctor review queue (`FLOW-06` gap).
  7. In `Records` tab (`CaseHistoryList.tsx`), sees unapproved self-submitted `PatientCase` forms instead of Doctor-approved prescriptions (`UC-02` mismatch).
  8. Deleting a chat (`DELETE /conversations/:id`) hides the chat, leaving extracted medical facts in `PatientProfile` (`FLOW-08` mismatch).
* **Expected Journey:**
  1. Login with `+91` OTP/Password $\to$ land directly on Chat (`FLOW-01`–`FLOW-03`).
  2. Select active **Family Member Profile** (`Self`, `Child`, `Parent` — `FLOW-07`).
  3. Speak (Hindi/Marathi Voice-to-Text — `UI-08`), type, or upload lab report/X-ray (`FLOW-05`).
  4. Chatbot performs **multi-turn triage (asks 2–3 targeted questions first)** before showing guided remedies (`FLOW-04`), displaying simplified `ThinkingTimeline` (`UI-04`) and visual `FourBottleProtocolCard` (`UI-05`).
  5. If Red Flag / high severity detected, automatically notifies Doctor (`FLOW-06`, `DOCTOR-08`).
  6. Book In-Clinic or Online appointment (`UC-03`).
  7. View **Doctor-approved prescriptions & advice ONLY** in `Records` tab (`UC-02`).
  8. Deleting a conversation purges linked extracted medical facts (`FLOW-08`).

```mermaid
flowchart LR
    subgraph Current_Patient["Current Patient Flow"]
        CP1["Login (+91 OTP/Pass)"] --> CP2["Direct Chat (Single Profile)"]
        CP2 --> CP3["Immediate Remedies on Turn 1 (Text Only)"]
        CP3 --> CP4["No Report Upload / No Voice / No Booking"]
        CP4 --> CP5["Records Tab Shows Unapproved Self-Forms"]
    end

    subgraph Expected_Patient["Expected Patient Flow"]
        EP1["Login (+91 OTP/Pass)"] --> EP2["Direct Chat + Family Member Switcher"]
        EP2 --> EP3["Voice / Text / Lab Report Upload"]
        EP3 --> EP4["AI Triage: 2-3 Questions First -> Remedies + 4-Bottle Card"]
        EP4 --> EP5{"Red Flag / High Severity?"}
        EP5 -- "Yes" --> EP6["Auto-Flag to Doctor Review Queue"]
        EP5 -- "No" --> EP7["Guided Wellness + Optional Appointment Booking"]
        EP6 --> EP8["Records Tab: Doctor-Approved Prescriptions Only"]
        EP7 --> EP8
    end
```

---

### B. Doctor User Flow (`DOCTOR-01`–`DOCTOR-09`, `UC-01`, `UI-07`)

* **Current Journey:**
  1. Logs in via `LoginModal.tsx` as `practitioner` (`role: 'practitioner'`) $\to$ `App.tsx:138-152` renders **the Patient Portal** (`ChatHistoryView` + `CaseHistoryList`)!
  2. Blocked (`403 Forbidden`) from `/admin/patient-profiles`, `/admin/chat`, and `/admin/protocol/evaluate` (`adminMiddleware.ts:17`).
  3. To use clinical tools, Dr. Wandhare must log in separately as `admin` at `/admin`, then switch back and forth between `Patient Cases`, `Patients (Auto-Profiles)` (8-tab dark modal), and `AI Clinical Assistant` (read-only 4-Bottle Card).
* **Expected Journey (Single-Doctor Live OPD Workspace — `DOCTOR-02`, `UC-01`):**
  1. Logs in and lands on dedicated **Doctor Dashboard** with persistent left sidebar (`UI-03`), showing **New Patient Registrations** (`DOCTOR-01`) and **In-App Notifications** for red flags/reports (`DOCTOR-08`).
  2. Clicks a patient $\to$ opens **Unified Patient Profile** (`DOCTOR-03`) in a **Single Scrollable 2-Column Clinical Summary Sheet** (`UI-07`) with **AI Concise Clinical Brief** (`DOCTOR-04`), uploaded lab reports + AI values (`FLOW-05`), and **Side-by-Side Visit Comparison + Timeline** (`DOCTOR-09`).
  3. Runs AI 4-Bottle Optimizer (viewing Core vs. SPG side-by-side — `DATA-04`), then **Accepts, Edits, or Rejects** (`DOCTOR-05`) with optional modification reason (`DOCTOR-06`), saving an **Official Prescription** pushed directly to the Patient's `Records` tab (`UC-02`).

```mermaid
flowchart LR
    subgraph Current_Doctor["Current Doctor Flow"]
        CD1["Login as Practitioner"] --> CD2["Wrongly Shown Patient Chat & Case List"]
        CD3["Login as Admin (/admin)"] --> CD4["Fragmented: Cases Tab vs 8-Tab Dark Profile vs Read-Only AI Chat"]
    end

    subgraph Expected_Doctor["Expected Doctor Flow (Dr. Wandhare)"]
        ED1["Login to Doctor Dashboard (Left Sidebar)"] --> ED2["See New Registrations, Red-Flag Alerts & Appointments"]
        ED2 --> ED3["Open Unified 2-Column Summary Sheet + AI Brief + Lab Values"]
        ED3 --> ED4["Side-by-Side Visit Comparison & Core/SPG View"]
        ED4 --> ED5["Accept / Edit / Reject 4-Bottle Protocol (+ Optional Reason)"]
        ED5 --> ED6["Save Official Prescription -> Visible in Patient Records"]
    end
```

---

### C. Administrator User Flow (`ADMIN-01`–`ADMIN-09`, `DATA-06`–`DATA-08`)

* **Current Journey:** Logs into `/admin`, sees unmasked medical chats, patient profiles, and clinical observation verification controls (`ADMIN-03`, `ADMIN-05` violations); has no Dataset Upload tab (`ADMIN-06`), no Prompt editor (`ADMIN-07`), and no Cure/Failure analytics (`ADMIN-08`).
* **Expected Journey:**
  1. Logs into Admin Dashboard with **Persistent Left Sidebar** (`UI-03`).
  2. Cannot read confidential patient chats/clinical diagnoses (`ADMIN-03`) or edit clinical facts (`ADMIN-05` — contact details only).
  3. Manages **Dataset Uploads** (Excel/CSV/PDF/JSON batch — `ADMIN-06`, `DATA-06`), **Prompt/Greeting settings** (`ADMIN-07`), **Cure % & Failure Reports** (`ADMIN-08`), and **Dual-Approval Queue** for dataset publish, profile delete, and bulk export (`ADMIN-09`).

---

### D. Clinic Assistant / Receptionist Flow (`UC-06`, `UC-07`)

* **Current Journey:** **Not Implemented.** Role does not exist.
* **Expected Journey:**
  1. Logs into **Assistant Desk** (`role: 'assistant'`).
  2. Registers walk-in patients (including family profiles), books/manages In-Clinic appointments (`UC-03`), uploads physical lab reports/prescriptions (`FLOW-05`), and assigns cases to Dr. Wandhare (`UC-06`).
  3. Strictly blocked (`403`) from approving remedies, editing diagnoses, or modifying prescriptions (`UC-07`).

---

### E. Student & Researcher Roles (`UC-04`, `UC-05`, `UC-08`)

* **Current Journey:** Both `student` and `researcher` appear in `LoginModal.tsx` signup and act as normal patients.
* **Expected Journey:**
  * **Student:** Completely removed from UI, API validation, and schema (`UC-04`, `UC-05`).
  * **Researcher:** Removed from active V1 public signup; reserved as V2 anonymized analytics tier (`UC-08`).

---

## 2. Required Backend & Database Changes to Support Expected Flows

1. **Schema Restructuring (`server/prisma/schema.prisma`):**
   - Remove `@unique` from `PatientProfile.userId`; add `relationship` (`self`, `child`, `parent`, `spouse`) and `isDefault` (`FLOW-07`).
   - Link `PatientCase.patientProfileId` to `PatientProfile` (`DOCTOR-03`).
   - Add models: `Prescription` (`DOCTOR-05`, `UC-02`), `Appointment` (`UC-03`), `Notification` (`DOCTOR-08`), `ApprovalRequest` (`ADMIN-09`), `SystemConfig` (`ADMIN-07`), `DatasetUploadBatch` (`ADMIN-06`).
   - Update `User.role` enum/values to `'patient' | 'assistant' | 'practitioner' | 'admin'` and drop `'student'` from V1 registration (`UC-04`, `UC-06`).
2. **RBAC Split (`server/src/middlewares/`):** Replace monolithic `requireAdmin` clinical access with `requireDoctor`, `requireAssistantOrDoctor`, and `requireOperationalAdmin` (non-clinical PII masking per `ADMIN-03`, `ADMIN-05`, `UC-07`).
3. **API Endpoints:** Add `/api/doctor/*`, `/api/assistant/*`, `/api/appointments/*`, `/api/prescriptions/*`, `/api/documents/upload`, `/api/admin/datasets/upload`, and `/api/admin/prompts`.
