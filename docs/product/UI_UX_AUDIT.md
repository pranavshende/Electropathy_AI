# UI/UX & Non-Technical Usability Audit

> **Audit Scope & Constraint:** Strictly read-only evaluation of clarity, clinical usability, technical clutter, and navigation across the current Electropathy AI web interface.

---

## 1. Overall UI/UX Progress

The current Doctor and Admin portals represent a major step forward over earlier developer-oriented builds:
- Technical infrastructure terminology (vector databases, embeddings, chunk counts, connection pools, raw server logs, API routes, token usage) has been **mostly removed** from visible screens.
- Both Doctor (`ClinicalSidebar`) and Admin (`AdminPortal`) use clean navigation labels, clear role separation, intuitive quick actions on Overview, dedicated Light/Dark themes, and English/Hindi/Marathi translation toggles for doctors.

However, several leftover technical artifacts, misleading non-persisted controls, and clinical workflow friction points remain.

---

## 2. Remaining Technical Exposure & Confusing Terminology

| Location | What the User Currently Sees | Why It Hurts Non-Technical Users | Technical Reference |
| :--- | :--- | :--- | :--- |
| **Login Screen & Public Top Bar** | `"CLINICAL CDSS PORTAL"`, `"Clinical CDSS"`, `"Doctor-Exclusive Clinical Decision Support System"` | Most clinic doctors do not know the acronym `"CDSS"` — plain phrasing such as `"Clinical Assistant Portal"` or `"Doctor Workspace"` is clearer | `LoginModal.tsx`, `Navbar.tsx` |
| **AI Assistant — Record Extraction Banner** | Raw `{JSON.stringify(ext.extractedData)}` text (braces, quotes, property names) | Shows raw software data directly inside a doctor's patient screen instead of clean label/value chips | `ClinicalCopilotPanel.tsx` (line 250) |
| **AI Assistant — Treatment Card Header** | `"10-Part Treatment Draft (Requires Doctor Approval)"` | `"10-Part"` is an internal prompt template label rather than standard medical chart phrasing | `ClinicalCopilotPanel.tsx` (line 377) |
| **AI Assistant — Diagnosis Action Button** | `"Promote to Confirmed Dx"` | Technical/workflow verb `"Promote"` + shorthand `"Dx"` may feel unfamiliar compared to `"Confirm Diagnosis"` | `ClinicalCopilotPanel.tsx` |
| **Dev Mode OTP Banner** *(Non-Production Only)* | Visible test OTP helper banner (`devOtp`) during 2FA when SMS gateway is in dev mode | Helpful in QA/staging, must stay strictly suppressed in production | `LoginModal.tsx` |

---

## 3. Clinical & Administrative UX Friction Points

### 3.1 Misleading Controls That Silently Do Not Save or Filter
1. **Doctor AI Thumbs Up / Down (`ClinicalCopilotPanel.tsx`):** Doctors can click 👍 or 👎 beneath every AI answer and see the icon highlight, giving the impression their clinical rating was recorded — in reality it only changes browser memory and disappears on refresh.
2. **Admin Reports Date Filter (`AdminPortal.tsx`):** Selecting `Last 7 Days` or `Last 30 Days` leaves all displayed numbers identical (all-time totals) and only renames the downloaded CSV file.
3. **Admin AI Settings Dropdowns (`AdminPortal.tsx`):** Selecting default AI Language and Detail Level works only as plain text appended upon Save; reloading the page silently resets both dropdowns back to `English` and `Standard`.
4. **Admin Settings Branding & Support Contact (`AdminPortal.tsx`):** Typing Clinic/App Branding or Support Contact saves nothing when clicking Save (only Admin Name and Email persist).

### 3.2 Incomplete Clinical Workflows
1. **Sleep Notes Lost in Registration (`DoctorPatientRegistrationModal.tsx`):** Input explicitly says `"Diet / Sleep Notes"`, yet only Diet text is bound/captured.
2. **Append-Only Patient Chart (`PatientClinicalProfile.tsx`):** If a doctor accidentally mistypes an allergy, condition, medication, or blood pressure reading, there is no Edit or Remove button in the profile tabs.
3. **Missing Archive Patient Option (`DoctorPatientsDirectory.tsx`):** Test/duplicate patients cannot be archived or deactivated by the doctor.
4. **Investigations Order Lacks Urgency & Result Entry (`ConsultationDetailView.tsx`):** Ordering a test locks urgency to `Routine`, and there is no form in the UI to enter lab values once results arrive; nor is there an `Investigations` tab on the main Patient Clinical Profile.
5. **Medical Library Browse Stops at Page 1 (`DoctorMedicalLibraryPage.tsx`):** Search returns up to 15 results per page, but no Previous/Next buttons appear in the Browse References tab.
6. **Non-Streaming AI Wait (`ClinicalCopilotPanel.tsx`):** Long treatment answers pause behind a `"Analyzing..."` spinner instead of streaming progressively, increasing perceived wait time.

### 3.3 Positive UX Strengths Verified
- **Role Safety:** Automatic blocking of unverified/suspended doctors before entering clinical views, plus strict exclusion of patient logins.
- **Zero-Dead-End Onboarding:** Creating a patient immediately opens their **Patient Clinical Profile** with a visible `Start Consultation` action.
- **Consultation Split Workspace:** Desktop `25% / 45% / 30%` 3-panel layout lets doctors see patient vitals, converse with AI, and approve diagnoses/treatment plans side-by-side without losing context; collapses cleanly into 3 mobile tabs (`Patient Info`, `AI Assistant`, `Docs & Plan`) below `768px`.
- **Clean Typography & High Contrast:** Navy-teal clinical sidebar (`#0B2D3E`), allergy warning banners, status badges, and Dark Mode support reduce eye fatigue.
