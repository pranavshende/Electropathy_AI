# Current End-to-End User Workflows

> **Audit Scope & Constraint:** Strictly read-only workflow audit describing what happens today in the current Doctor and Admin workspaces.

---

## 1. Doctor Workflows (15 Workflows)

### Workflow 1: Doctor Login & Two-Factor SMS Verification
1. Doctor opens `https://electropathyai.pranavshende.online` (or local app) and sees the two-column login card with `Doctor` and `Admin` role tabs.
2. Doctor stays on `Doctor`, enters Email or Mobile Number and Password, and submits.
3. App validates credentials (`POST /api/auth/login`) and advances to Step 2: **6-digit SMS OTP Verification** (`BlackSMS`; in non-production environments, a helper `devOtp` banner displays the test code). Doctor may resend after a 15-second cooldown.
4. Doctor submits the 6-digit OTP (`POST /api/auth/verify-login-otp`).
5. **Verified & Active Doctor:** Lands directly on **Overview**. **Unverified or Suspended Doctor:** Lands on the **Verification Gate** screen.

### Workflow 2: Unverified / Pending Doctor Verification Check
1. Unverified doctor logs in and sees the Verification Gate screen explaining that an Admin must approve their medical credentials.
2. Doctor clicks **`Check Approval Status`** to re-query profile status, or clicks **`Sign Out`**.
3. Once Admin verifies the account in Admin Portal, clicking `Check Approval Status` (or signing in again) opens the Doctor **Overview** workspace.

### Workflow 3: Doctor Dashboard Overview & Reminders
1. Doctor lands on **Overview** (`Welcome, Doctor`).
2. Sees 4 metric cards (`Total patients`, `Today's visits`, `Follow-ups`, `Pending reviews`), 5 quick actions, Recent Patients, Recent Consultations, AI Clinical Assistant card, Upcoming Follow-ups (with overdue alerts), Recent AI Conversations, and Reminders.
3. Clicking any quick action, patient, visit, or AI chat navigates straight to that screen; clicking mark-as-read clears a reminder notification.

### Workflow 4: Register New Patient
1. Doctor clicks **`+ Add patient`** (Overview) or **`+ Add Patient`** (Patients page) to open the registration modal.
2. Completes required `Full Name` and optional demographics (`Age`, `DOB`, `Gender`, `Phone`, `City`, `Email`, `Occupation`, `Address`, `Consent` checked by default).
3. Optionally expands Section 2 (`Primary Chief Complaint`, `Known Conditions`, `Known Allergies`, `Current Medications`, `Diet / Sleep Notes` — *note: sleep notes are not stored because the input binds diet only*) and Section 3 (`BP Systolic/Diastolic`, `Heart Rate`, `Temp`, `SpO2`, `Height`, `Weight` with live auto-computed `BMI`, `Exam/Lab Notes`).
4. Submits (`POST /api/doctor/patients`).
5. **Actual Redirect:** Modal closes and opens the newly created **Patient Clinical Profile** with a prompt banner to **`Start Consultation`**.

### Workflow 5: Search Patient Directory & Open Clinical Profile
1. Doctor opens **Patients** from the left sidebar.
2. Types name, `PAT-YYYY-XXXX` code, or phone number into search, or filters by Gender (`All`/`Male`/`Female`/`Other`). Directory paginates at 15 patients per page.
3. Doctor clicks a patient row/card to open **Patient Clinical Profile** with 9 clinical tabs.
4. *Limitation:* There is no option to archive or delete a patient record.

### Workflow 6: Update Demographics & Add Medical History / Vitals / Documents
1. Inside **Patient Clinical Profile**, doctor clicks inline Edit on the header to update `Name`, `Age`, `Phone`, or `City`.
2. Switches tabs to append new records:
   - `Medical History`: Add known condition or allergy.
   - `Treatments & Medications`: Add medication.
   - `Vitals`: Record BP, HR, Temp, SpO2, Height/Weight.
   - `Reports & Documents`: Upload PDF or image file (`multipart`) and open decrypted preview in browser.
3. *Limitation:* Existing appended conditions, allergies, medications, and vitals cannot be edited or deleted once added; `Investigations` and `PatientLifestyle` fields are not displayed in Profile tabs.

### Workflow 7: Start & Manage a Consultation
1. Doctor clicks **`Start Consultation`** from Overview, Consultations page, or Patient Clinical Profile.
2. Opens the **Consultation Workspace** (`25% Patient Info | 45% AI Assistant | 30% Docs & Plan` on desktop; 3 tabs on mobile).
3. Doctor reviews patient vitals and medical summary in the left panel, types `Provisional Diagnosis`, selects `Visit Status` (`In Progress`, `Follow-up Required`, `Completed`) and `Outcome Status` (`ongoing`, `improved`, `resolved`, `unchanged`, `worsened`), and clicks **`Save Consultation`** (`PATCH /api/doctor/consultations/:id`).

### Workflow 8: Ask AI Assistant — General Clinical Mode
1. Doctor opens **AI Assistant** from sidebar (or Overview card) and stays in **General Medical Assistant** mode.
2. Types an Electropathy or clinical reference question and sends (no streaming; shows `"Analyzing..."` spinner until complete response arrives).
3. Reads evidence-grounded reply with reference context.
4. Conversation auto-saves in the left history sidebar where the doctor can search, rename, reload, or delete conversations.
5. *Limitation:* Clicking Thumbs Up / Thumbs Down changes local icon state only and does not save feedback to the server.

### Workflow 9: Ask AI Assistant — Patient Consultation Mode & Record Adoption
1. In **AI Assistant** (switching to `Patient Consultation Assistant` and picking a patient + visit, or clicking `+ New Consultation Visit`), OR directly in the middle panel of an open **Consultation Workspace**, doctor asks a patient-specific clinical question.
2. AI uses patient demographics, allergies, vitals, history, and library references to return differential insights and a structured **10-Part Treatment Draft**.
3. Doctor may click **`Promote to Confirmed Dx`** to record a suggested diagnosis, or click **`Adopt Protocol`** / approve the draft into the Consultation's Treatment Plan.
4. If the AI detects clinical facts in conversation, a **Suggested Record Updates** banner appears where the doctor can Confirm or Dismiss items (*displays raw JSON key-value payload*).

### Workflow 10: Confirm Diagnosis, Approve Treatment Plan & Order Investigations
1. In the **Docs & Plan** right panel of **Consultation Workspace**:
   - Doctor records an **Immutable Confirmed Diagnosis**.
   - Doctor reviews/edits medicines or remedies and clicks **`Approve Plan`** or **`Save Modified`** *(no dedicated Reject button is rendered)*.
   - Doctor types a lab/test name under **Investigations** and submits (`routine` urgency is sent automatically because no urgency dropdown is rendered; lab results cannot be entered in UI).
2. Doctor can click **`Report`** in the top bar to preview/print a clean Consultation Report modal.

### Workflow 11: View Patient History Timeline
1. Doctor opens **Patient History** from the left sidebar.
2. Selects a patient to inspect longitudinal consultations, confirmed diagnoses, vital sign trends, documents, and follow-ups in one consolidated view.

### Workflow 12: Schedule & Manage Appointments / Follow-Ups
1. Doctor schedules a follow-up from Overview (`Schedule Appointment`), Patient Profile (`Follow-ups` tab), Consultation (`Docs & Plan`), or **Appointments** page.
2. On **Appointments**, doctor toggles between **List View** and **Month Calendar View**, filters by `Today`, `Upcoming`, `Pending`, `Overdue`, or `Completed`, and clicks **Reschedule**, **Complete**, or **Cancel**.
3. Reminders appear on the doctor's **Overview** Reminders card; no SMS/email/push alerts are sent to patients or doctors externally.

### Workflow 13: Browse Medical Library & Use Electropathy Treatment Reference
1. Doctor opens **Medical Library** from the left sidebar.
2. In **Browse References**, searches by keyword and filters across 8 clinical category tabs (*pagination controls are missing after the first 15 results*).
3. Switches to **Electropathy Treatment Reference** tab to select parameters and compute protocol guidance (`FourBottleProtocolCard` via `evaluateProtocol`).

### Workflow 14: Review Pending Medical References (Doctor Verification Queue)
1. Inside **Medical Library**, doctor opens the **Review Medical References** tab (`DoctorKnowledgeVerifyView`).
2. Reviews unverified documents submitted into the library and approves or rejects them for clinical use.

### Workflow 15: Manage Doctor Profile, Language, Theme & Password
1. Doctor opens **My Profile & Settings** from sidebar footer avatar or Settings link.
2. Updates full name, clinic name, specialization, phone, or medical registration number; toggles `EN` / `HI` / `MR` and Light/Dark mode; or changes login password.

---

## 2. Admin Workflows (2 Multi-Part Admin Workflows)

### Workflow 16: Admin Login, Overview & Doctor Lifecycle Management
1. Admin switches login card tab to **`Admin`** (or navigates to `/admin`), authenticates with Email/Mobile + Password + 6-digit SMS OTP, and lands on **Admin Portal — Overview**.
2. Reviews 8 non-PHI platform KPIs, `Items Requiring Attention`, and `Recent Administrative Activity`.
3. Navigates to **Doctor Management** via sidebar or quick action:
   - Searches or filters by `All`, `Verified`, `Pending`, or `Suspended`.
   - Approves pending doctors (`Verify`), suspends/reactivates doctors, clicks **`+ Add Doctor`** to onboard a new verified doctor directly, or clicks **`Reset Password`** to issue a temporary password.

### Workflow 17: Admin Knowledge Library, AI Management, Reports, Activity & Settings
1. **Knowledge Library:** Admin uploads `.json`, `.csv`, `.xlsx`, `.xls`, or `.txt` files with Title, Source Name, and Category (`publicationDate` & `documentType` inputs omitted); filters by `All`, `Awaiting Review`, `Approved`, `Archived` (`Rejected` filter and version rollback UI absent); archives or restores documents.
2. **AI Management:** Admin picks guidance dropdowns + edits behavioral note and saves prompt (`PUT /api/admin/prompts`), views version history, restores a past prompt version, and inspects Sanitized Feedback *(currently empty because Doctor feedback buttons are local-only; dropdown choices also reset on reload)*.
3. **Reports & Analytics:** Views aggregate outcomes and AI counts, exports CSV *(note: `7d` / `30d` / `all` affects only the downloaded filename, not queried numbers; no time-series trend charts exist)*.
4. **Activity & Security:** Reviews human-readable audit events and verifies `Platform Status` pill (`Available`).
5. **Settings:** Updates Admin `Full Name`, `Email`, and Password *(note: `App Branding` and `Support Contact` fields do not persist after refresh)*.
