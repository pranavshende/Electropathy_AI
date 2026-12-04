# 13 — Client Clarification Questions (Next Meeting Agenda)

Targeted clarification questions arising from **unanswered items**, **contradictions**, **incomplete strings**, and **architectural trade-offs** observed in `Electropathy_Questions_and_Answers.xlsx`.

---

## 1. Critical Blockers & Contradictions (Must Resolve Before Coding)

### CQ-01 — 100+ Protocols Target vs. Zero Files Ready (`DATA-01` vs. `DATA-09`)
* **Context:** You selected **"100+ Full Encyclopedia Protocols"** for Version 1 (`DATA-01`), yet answered **"No"** to having any Excel, CSV, PDF, or case archives ready to share (`DATA-09`). Currently only **8** protocols exist in `knowledgeData.ts`.
* **Question:** How and when will Dr. Wandhare supply or author the remaining 92+ verified treatment protocols, and should V1 launch with a realistic initial batch (e.g., Top 25–30 diseases) while using the new Admin Dataset Uploader to add the rest over time?
* **Implementation Impact:** Blocks `P2-03` (`DATA-01`) and `P5-01` (50-case clinical accuracy testing).

### CQ-02 — Unvalidated 60 SPG Formulations & 25 Unmatched Codes (`DATA-02` — Unanswered)
* **Context:** `DATA-02` was left blank. In `spgFormulationsData.ts`, 25 of 60 entries do not match the Core 38 table, and all 60 are marked `"not independently clinically validated"`. Meanwhile, `VISION-03` says *"Never show unverified datasets to patients"*.
* **Question:** Should we completely hide all 60 SPG formulations from the **Patient Chatbot** (keeping them visible side-by-side **only** in the Doctor Dashboard per `DATA-04`) until Dr. Wandhare validates them?
* **Implementation Impact:** Immediately governs `P0-03` patient retrieval filtering.

### CQ-03 — Open Self-Registration vs. Clinical Safety & Single-Doctor Clinic (`ADMIN-02` vs. `DOCTOR-02` & `UC-07`)
* **Context:** In `ADMIN-02`, you selected **"Keep open self-registration"** for Doctor/Student/Assistant accounts. However, in `DOCTOR-02` you confirmed this is a **Single-doctor clinic (only Dr. Ashish Wandhare reviews all cases)**, and in `UC-07` Assistants must be restricted from diagnoses/remedies.
* **Question:** If anyone can self-register and pick "Doctor" or "Assistant" via mobile OTP, a stranger could gain clinic privileges. Do you agree to restrict public OTP signup to **Patients only**, while Doctor and Assistant accounts are created/approved by Dr. Wandhare / Admin?
* **Implementation Impact:** Determines `P0-02` auth rules and RBAC security.

### CQ-04 — Guided Wellness vs. Direct 4-Bottle Card in Patient Chat (`VISION-01`, `VISION-02` vs. `UI-05`, `FLOW-06`, `UC-02`)
* **Context:** You selected **"Guided Wellness: Explain doctor-approved general remedies"** (`VISION-02`) and **"Visual 4-Bottle Protocol Card"** in Patient Chat (`UI-05`), while setting `My Records` to **Doctor-approved Prescriptions ONLY** (`UC-02`) and escalating only Red Flags/high severity (`FLOW-06`).
* **Question:** When the AI shows a visual 4-Bottle Protocol Card directly in Patient Chat (without Doctor review), should it show **general supportive combinations only** (labeled clearly as *"Educational Suggestion — Not a Final Prescription"*) while reserving personalized dilutions/dosages strictly for Doctor-signed prescriptions in `My Records`?
* **Implementation Impact:** Defines `patientChatService` prompt & `FourBottleProtocolCard` patient-mode UI (`P2-01`).

### CQ-05 — Single Admin Role vs. "Super Admin" & Doctor Approval (`ADMIN-04`, `ADMIN-03`, `ADMIN-05`, `ADMIN-09`, `DATA-08`)
* **Context:** You selected **"one single Admin role is sufficient"** (`ADMIN-04`), non-doctor Admins must **not** see medical records/chats (`ADMIN-03`) or edit clinical facts (`ADMIN-05`), yet `DATA-08` says **"Super Admin can do everything"** and `ADMIN-09` requires Doctor/Super Admin approval for publishing datasets, deleting profiles, and bulk export.
* **Question:** In practice, will **Dr. Ashish Wandhare** act as both the Chief Doctor AND the approving "Super Admin" for dataset publishing/deletions/exports, while an operational Admin handles non-medical IT/user tasks?
* **Implementation Impact:** Sets exact permission checks for `P0-04` and `P2-05`.

### CQ-06 — On-Premise Local Server vs. 1,000 Patients/Day & Cloud Gemini API (`VISION-05`, `VISION-06`)
* **Context:** You selected **"Clinic Local Server / On-Premise"** (`VISION-06`) alongside **"Growing Multi-Clinic Platform (100–1,000 patients/day)"** (`VISION-05`).
* **Question:**
  1. Will your clinic local server have a static public IP / dedicated fiber internet & UPS backup to serve 1,000 external web patients/day, OR would an **India-region (Mumbai) Cloud Server** be more reliable for public patient access while backing up daily to the clinic?
  2. Our AI currently calls Google's Gemini Cloud API (which leaves the local server, though we can strip patient names/phones first). Is anonymized cloud Gemini API acceptable, or is a 100% offline local LLM required?
* **Implementation Impact:** Determines hosting topology (`P0-01`) and data residency architecture.

---

## 2. Unanswered & Incomplete Discovery Questions

### CQ-07 — Admin Overview KPIs (`ADMIN-01` — Unanswered)
* **Question:** When an Administrator opens the Overview dashboard, which top metrics should appear immediately (e.g., Total Patients vs. Assistants, Daily Active Consultations, Pending Dataset Approvals, System Health / DB Status)?

### CQ-08 — Doctor Actions on Patient Profile (`DOCTOR-07` — Unanswered)
* **Question:** Inside a Patient Profile on the Doctor Dashboard, which direct tools do you need: (a) Verify/edit AI-extracted symptoms & meds, (b) Private Doctor clinical notes hidden from patients, (c) Request missing lab reports/info from patient, (d) Update Case Status (`Pending / Under Review / Follow-up / Completed`), (e) Flag an incorrect AI response?

### CQ-09 — Dataset Upload Validation Controls (`DATA-07` — Unanswered)
* **Question:** When uploading Excel/CSV/PDF datasets in Admin, which safety checks are mandatory: data preview table, interactive column mapping, duplicate record detection, row error report, mandatory Doctor approval before live publish, and 1-click version rollback?

### CQ-10 — Official Clinic Branding & Contact Assets (`UI-02` — Incomplete `"Electropathy "`)
* **Question:** Please confirm the exact clinic title, helpline/WhatsApp number, physical clinic address, and high-resolution logo/doctor signature image to use on headers and PDF prescriptions.

### CQ-11 — Definition of "Cure % and Failure Reports" (`ADMIN-08`)
* **Question:** How should the system measure "cure %" and "failure" (e.g., Doctor marks visit outcome as `Cured / Improved / No Change / Discontinued`, or patient feedback poll after X days)?

### CQ-12 — Direct Chat Entry vs. Family Member Selector (`FLOW-02` vs. `FLOW-07`)
* **Question:** Since you want direct Chat entry after login (`FLOW-02`) AND multiple family profiles (`Self`, `Child`, `Parent` under 1 login — `FLOW-07`), is a lightweight *"Consulting for: [Self v]"* switcher pill right above the chat box acceptable so AI profiling never mixes parent and child records?

### CQ-13 — PDF Uploads Without Vector Search (`DATA-05` vs. `DATA-06`)
* **Question:** You opted to keep structured Excel/JSON tables without `pgvector` (`DATA-05`), while requesting `.pdf` uploads (`DATA-06`). Are uploaded PDFs meant as reference attachments for Doctors, or should the uploader parse structured protocol tables out of PDFs into JSON chunks?

### CQ-14 — Doctor Dashboard Landing View (`DOCTOR-01` — Brief `"New patient registration "`)
* **Question:** Besides newly registered patients, should the Doctor's home screen also show Urgent Red-Flag alerts (`FLOW-06`), Today's Appointments (`UC-03`), and Pending Lab Reports (`FLOW-05`)?

### CQ-15 — Launch Timeline & V1 Scope Cutline (`VISION-09` — `"We will talk about it "`)
* **Question:** What is your target launch date for Version 1, and which larger features (e.g., Appointment Booking, Voice-to-Text, Lab Report OCR, Cure % Analytics, Dataset PDF Parser) can be staged into a post-launch V1.1 update so V1 ships faster?
