# 03 — Client Requirement Analysis (Question-by-Question)

**Source:** `Electropathy_Questions_and_Answers.xlsx`  
**Respondent:** `ashish.wandhare@gmail.com` (`2026-11-28 20:39:13`)  
**Total Questions:** 60 (UI: 8, Admin: 9, Doctor: 9, Flow: 8, Use Cases: 8, Data: 9, Vision: 9)

Each question is analyzed in its original bilingual context (English & हिन्दी), mapping business intent, affected roles, current implementation comparison, and ambiguities/contradictions.

---

## Section 1: UI/UX & Design (`UI-01` to `UI-08`)

* **UI-01 — Theme:** *"Both with a Light/Dark Toggle Switch"*
  * **Meaning:** Client wants a unified, user-selectable Light/Dark theme across the entire platform.
  * **Current State:** **Partially Implemented.** `AdminPortal.tsx` and main patient views are Light, whereas `PatientManagementView.tsx` is hardcoded Dark (`bg-slate-900/60`), with no theme toggle anywhere.
* **UI-02 — Clinic Name, Contact & Branding:** *"Electropathy "*
  * **Meaning:** Incomplete answer; omits clinic full title, helpline/WhatsApp number, address, and logo/signature files.
  * **Current State:** **Requires Clarification.** Generic "ElectropathyAI v2026 Engine" and demo labels appear in `Navbar.tsx:66-75` and `LoginModal.tsx`.
* **UI-03 — Navigation Layout:** *"Persistent Left Sidebar (Best for many sections)"*
  * **Meaning:** Admin and Doctor dashboards should use a permanent left vertical sidebar rather than top pill tabs.
  * **Current State:** **Not Implemented.** `AdminPortal.tsx:893-930` uses a top horizontal pill bar; Doctor dashboard does not exist.
* **UI-04 — Thinking Timeline Visibility:** *"Yes, show simplified patient-friendly steps (e.g., Analyzing symptoms...)"*
  * **Meaning:** Keep the animated progress card in patient chat, but replace technical jargon (`Dual-Table Materia Medica`, `Count Mattei D1-D30`) with simple patient-friendly steps.
  * **Current State:** **Requires Improvement.** `ThinkingTimeline.tsx:27-84` displays technical terms to patients and uses simulated timing (`setInterval`).
* **UI-05 — Remedy Display in Patient Chatbot:** *"Visual 4-Bottle Protocol Card (Morning/Noon/Evening/Night)"*
  * **Meaning:** Patients should see structured visual 4-Bottle Protocol Cards in the chat interface when remedies are discussed.
  * **Current State:** **Partially Implemented.** `FourBottleProtocolCard.tsx` exists and renders in `AdminAIChatbot.tsx`, but `patientChatService.ts` / `ChatHistoryView.tsx` only output Markdown text. *(Note: Needs clinical guardrail check with `VISION-02`.)*
* **UI-06 — Language Switcher Design:** *"Dropdown with full native names (English, हिन्दी, मराठी)"*
  * **Meaning:** Replace compact `EN | हिं | मरा` pills with a clear dropdown displaying full native script names.
  * **Current State:** **Incorrectly Implemented.** `Navbar.tsx:184-200` renders abbreviated 3-button pills.
* **UI-07 — Patient Profile Layout for Doctors:** *"Single scrollable 2-column Clinical Summary Sheet"*
  * **Meaning:** Doctors prefer all key patient data (demographics, symptoms, meds, allergies, timeline) on one 2-column scrollable sheet instead of clicking 8 separate tabs.
  * **Current State:** **Incorrectly Implemented.** `PatientManagementView.tsx:444-533` uses an 8-tab modal inside `/admin`.
* **UI-08 — Extra UI Features:** *"Voice-to-Text Input for Hindi & Marathi Patients"*
  * **Meaning:** Microphone voice dictation supporting Hindi and Marathi in the chat input bar is requested; PDF export, emergency button, notification bell, and charts were not selected.
  * **Current State:** **Not Implemented.** `ChatHistoryView.tsx` has text `<textarea>` input only.

---

## Section 2: Admin Dashboard (`ADMIN-01` to `ADMIN-09`)

* **ADMIN-01 — Admin Overview Screen:** *(Blank)*
  * **Current State:** **Requires Clarification.** Currently `AdminPortal.tsx` shows 4 counts + Recent Platform Activities. Need client confirmation on whether role counts, system health, or pending approvals are needed.
* **ADMIN-02 — Account Creation & Verification:** *"Keep open self-registration (Not recommended for clinical safety)"*
  * **Meaning:** Client opted to keep open self-registration for Doctor/Student/Assistant accounts.
  * **Current State:** **Requires Improvement / Flagged Contradiction.** Code currently allows self-selecting `practitioner` (`authController.ts:394`, `userService.ts:174-175`), which clashes with `DOCTOR-02` (Single-doctor clinic: only Dr. Ashish Wandhare reviews cases) and `UC-07` (Assistant restrictions). Must confirm verification gates in client meeting.
* **ADMIN-03 — Non-Doctor Admin Privacy:** *"No — Mask/hide confidential medical details from non-doctor Admins"*
  * **Meaning:** Non-doctor administrators must NOT read patient symptoms, diagnoses, or private chat transcripts.
  * **Current State:** **Incorrectly Implemented.** `adminRoutes.ts` gives `role === 'admin'` full unmasked access to `/admin/conversations/:id`, `/admin/patient-cases/:id`, and `/admin/patient-profiles/:id`.
* **ADMIN-04 — Admin Permission Levels:** *"No, one single Admin role is sufficient"*
  * **Current State:** **Fully Implemented** (`adminMiddleware.ts:17` checks `role !== 'admin'`). *(Contradicts `ADMIN-07`/`DATA-08` selecting "Super Admin" and `ADMIN-03`/`ADMIN-05` assuming non-doctor Admin vs. Doctor split.)*
* **ADMIN-05 — Admin Editing Clinical Facts:** *"No — Only Doctors can edit/verify clinical facts; Admins edit contact details only"*
  * **Current State:** **Incorrectly Implemented.** `patientProfileController.ts` allows `admin` to verify/edit observations (`VERIFY_PATIENT_OBSERVATION`) and denies `practitioner`.
* **ADMIN-06 — Medical Dataset Upload Section:** *"Yes, Essential (Upload CSV/Excel/PDF without a developer)"*
  * **Current State:** **Not Implemented.** Only a read-only Knowledge Base viewer exists in `AdminAIChatbot.tsx`.
* **ADMIN-07 — Edit Chatbot Prompts & Greetings:** *"Yes, allow Super Admin to edit prompts and greetings"*
  * **Current State:** **Not Implemented.** System prompts are hardcoded in `patientChatService.ts:156-176` and `adminChatService.ts`.
* **ADMIN-08 — Analytics & Reports:** *"Patients cure % and failure reports "*
  * **Meaning:** Client wants outcome analytics showing patient recovery/cure percentage and treatment failure reports.
  * **Current State:** **Not Implemented** (and needs clarification on how cure/failure outcomes are captured).
* **ADMIN-09 — Dual-Approval Actions:** *"Publishing new medical datasets to live chatbot, Deleting a patient profile or medical record, Exporting bulk patient data"*
  * **Meaning:** All three high-risk operations require Doctor or Super Admin approval before execution.
  * **Current State:** **Not Implemented.** None of these three features have a dual-approval queue.

---

## Section 3: Doctor Dashboard (`DOCTOR-01` to `DOCTOR-09`)

* **DOCTOR-01 — Doctor Landing View:** *"New patient registration "*
  * **Meaning:** Upon opening the Doctor Dashboard, newly registered/incoming patients should be immediately visible (though needs clarification on pending review queues and red flags).
  * **Current State:** **Not Implemented.** No dedicated Doctor Dashboard exists (`App.tsx` treats `practitioner` identically to `patient`).
* **DOCTOR-02 — Patient Assignment Model:** *"Single-doctor clinic (Only Dr. Ashish Wandhare reviews all cases)"*
  * **Current State:** **Partially Implemented.** Single admin account exists, but `patientController.ts:99-101` filters practitioner cases by creator (`practitionerId`) rather than giving Dr. Wandhare clinic-wide review access on a Doctor portal.
* **DOCTOR-03 — Unified Patient Profile:** *"Yes — Merge into one Unified Patient Profile"*
  * **Current State:** **Not Implemented.** `PatientCase` (intake form) and `PatientProfile` (chat-extracted) live in separate tables, endpoints, and UI tabs.
* **DOCTOR-04 — AI Chat Summary:** *"Yes — Show concise clinical brief (Complaints, Duration, Red Flags, Meds)"*
  * **Current State:** **Not Implemented.** `PatientManagementView.tsx` shows individual raw tags and full chat links without a synthesized clinical brief.
* **DOCTOR-05 — 4-Bottle Protocol Actions:** *"Accept, Edit Remedies/Dilutions, or Reject & Save as Official Prescription"*
  * **Current State:** **Not Implemented.** `FourBottleProtocolCard.tsx` is read-only; there is no Prescription model or edit/save flow.
* **DOCTOR-06 — Rejection / Modification Reason:** *"Yes, quick dropdown reason (e.g., Wrong dilution, Contraindication) — Optional"*
  * **Current State:** **Not Implemented.** Depends on `DOCTOR-05`.
* **DOCTOR-07 — Doctor Clinical Actions on Profile:** *(Blank)*
  * **Current State:** **Requires Clarification.** Client skipped this checkbox list (private notes, request missing info, mark case status, flag AI error).
* **DOCTOR-08 — Doctor Notifications:** *"In-App Dashboard Notification Only"*
  * **Current State:** **Not Implemented.** No notification service or UI badge exists.
* **DOCTOR-09 — Visit Comparison & Timeline:** *"Yes, Side-by-Side Visit Comparison + Timeline"*
  * **Current State:** **Partially Implemented.** Chronological timeline exists in `PatientManagementView.tsx:763-795`, but side-by-side comparison of visits/prescriptions does not.

---

## Section 4: Application User Flow (`FLOW-01` to `FLOW-08`)

* **FLOW-01 — Auth Scope:** *"Indian Mobile Numbers (+91) OTP & Password only"*
  * **Current State:** **Fully Implemented** (`utils/phone.ts`, `authController.ts`, `LoginModal.tsx`).
* **FLOW-02 — Post-Login Entry:** *"Keep current direct Chat entry"*
  * **Current State:** **Fully Implemented** (`App.tsx:67`). *(Note: Needs coordination with `FLOW-07` family profile selection.)*
* **FLOW-03 — Guest Access:** *"No — Login must remain mandatory for privacy & safety"*
  * **Current State:** **Fully Implemented** (`App.tsx:138-142`, `conversationRoutes.ts:8`).
* **FLOW-04 — Short Symptom Handling:** *"Ask 2–3 targeted follow-up questions FIRST (duration, triggers, severity) before suggesting remedies"*
  * **Current State:** **Incorrectly Implemented.** `patientChatService.ts` retrieves remedies and provides suggestions on Turn 1 while appending optional clarifying questions afterward.
* **FLOW-05 — Lab Report / X-ray Upload & AI Reading:** *"Yes — Allow upload in Intake & Chat, and let AI read values for the Doctor"*
  * **Current State:** **Not Implemented.** `PatientDocument` schema model exists, but zero upload routes/UI or OCR/multimodal report parsing exist.
* **FLOW-06 — Escalation to Doctor:** *"Only flag for Doctor review if Red Flags or high severity are detected"*
  * **Current State:** **Partially Implemented.** `patientChatService.ts:300-319` detects 6 emergency red flags and stores `emergencyFlag` on `Message`, but no high-severity classifier or Doctor review queue flag is triggered.
* **FLOW-07 — Family Member Profiles:** *"Yes — Support Family Member Profiles (Self, Child, Parent) under one phone login"*
  * **Current State:** **Not Implemented.** `PatientProfile.userId` is `@unique` (`schema.prisma:319`), forcing 1:1 User-to-Profile mapping.
* **FLOW-08 — Chat Deletion vs. Medical Facts:** *"Delete extracted medical facts linked to that deleted chat"*
  * **Current State:** **Incorrectly Implemented.** `conversationService.ts` sets `isDeleted: true` on `Conversation`, leaving linked `PatientSymptom`, `PatientMedication`, `PatientMedicalHistory`, and `PatientProfileObservation` intact.

---

## Section 5: User Roles & Use Cases (`UC-01` to `UC-08`)

* **UC-01 — Doctor Setting:** *"Mainly Live inside Clinic OPD"*
  * **Current State:** **Partially Implemented.** AI Copilot works, but lacks a fast live-OPD single-screen Doctor workflow.
* **UC-02 — Patient `My Records` Visibility:** *"Doctor-approved Prescriptions/Advice ONLY (Hide AI-extracted internal profiles)"*
  * **Current State:** **Incorrectly Implemented.** `CaseHistoryList.tsx` shows self-submitted/unapproved `PatientCase` forms, and no Doctor-approved prescription entity exists.
* **UC-03 — Appointment Booking:** *"Yes — In-Clinic & Online Consultation Booking in Version 1"*
  * **Current State:** **Not Implemented.** No booking, slot, or calendar module exists.
* **UC-04 — Student Role:** *"Not needed at all — Remove Student role"*
  * **Current State:** **Incorrectly Implemented.** `student` still appears in `LoginModal.tsx`, `authController.ts:394`, `userService.ts:176`, and `schema.prisma:22`.
* **UC-05 — Student Portal Features:** *"Not needed"*
  * **Current State:** **Not Applicable.** Confirmed unnecessary per `UC-04`.
* **UC-06 — Clinic Assistant / Receptionist Role:** *"Yes — Assistants register walk-in patients, upload reports & assign cases to Doctors"*
  * **Current State:** **Not Implemented.** Role does not exist in schema, auth, or frontend.
* **UC-07 — Assistant Restrictions:** *"Can register & upload reports ONLY; CANNOT approve remedies or edit medical diagnoses"*
  * **Current State:** **Not Implemented.** Depends on `UC-06`.
* **UC-08 — Researcher Role:** *"Keep for V2 Anonymized Research Analytics"*
  * **Current State:** **Not Implemented.** Currently exposed as a signup label in `LoginModal.tsx`; should be hidden from active clinical signup or gated as V2-pending.

---

## Section 6: Dataset & Knowledge Base (`DATA-01` to `DATA-09`)

* **DATA-01 — V1 Protocol Count:** *"100+ Full Encyclopedia Protocols"*
  * **Current State:** **Partially Implemented.** Only **8** protocols exist in `DOCTOR_APPROVED_DATASET` (`knowledgeData.ts`).
* **DATA-02 — Unmatched / Unvalidated SPG Entries:** *(Blank)*
  * **Current State:** **Requires Clarification.** 25 of 60 SPG formulations are unmatched and all 60 are unvalidated (`spgFormulationsData.ts`), yet `knowledgeService.ts` currently returns them in searches.
* **DATA-03 — Missing Safety Fields:** *"Pregnancy & Lactation Safety Flags, Pediatric / Age-based Dilution & Drop Rules, Strict Contraindications for Electricities (RE, BE, GE, YE, WE)"*
  * **Current State:** **Partially Implemented.** Basic `contraindications` strings exist on the 8 protocols; structured pregnancy/lactation flags, pediatric drop rules, and full Electricity safety matrices are missing across the 38 core remedies.
* **DATA-04 — Dataset Priority / Display:** *"Always show both Core & SPG side-by-side to Doctors"*
  * **Current State:** **Partially Implemented.** Backend links `spgSources` in metadata (`knowledgeService.ts:126`), but `AdminAIChatbot.tsx` renders flat text instead of a side-by-side Core vs. SPG comparison view.
* **DATA-05 — Vector / Semantic Search:** *"No — Expanding structured Excel/JSON tables is enough for now"*
  * **Current State:** **Fully Implemented.** Current structured keyword scoring aligns with deferring `pgvector` for now. *(Tension with `.pdf` uploads in `DATA-06`.)*
* **DATA-06 — Supported Upload Formats:** *"Excel (.xlsx / .xls), CSV (.csv), PDF Documents (.pdf), JSON (.json), Multiple-File Batch Upload"*
  * **Current State:** **Not Implemented.** No upload parser or batch endpoint exists.
* **DATA-07 — Dataset Upload Validation Controls:** *(Blank)*
  * **Current State:** **Requires Clarification.** Client skipped selecting preview, column-mapping, duplicate checks, or rollback controls.
* **DATA-08 — Dataset Permissions:** *"Super Admin can do everything"*
  * **Current State:** **Not Implemented.** *(Contradicts `ADMIN-04` single Admin role and `ADMIN-09` Doctor approval on publish.)*
* **DATA-09 — Files Ready to Share:** *"No"*
  * **Current State:** **Requires Clarification.** Critical blocker contradicting `DATA-01`'s 100+ protocols target.

---

## Section 7: Platform Vision & Safety (`VISION-01` to `VISION-09`)

* **VISION-01 — #1 Primary Purpose:** *"Public Patient Wellness & Educational Chatbot"*
  * **Current State:** **Partially Implemented.** Works as a wellness chatbot, though OPD Assistant/Booking/Prescription Card requirements pull toward a full clinic system.
* **VISION-02 — Remedy Guidance Policy:** *"Guided Wellness: Explain doctor-approved general remedies with clear disclaimer"*
  * **Current State:** **Fully Implemented** (`patientChatService.ts:162-176` + `MedicalDisclaimer.tsx`). *(Must ensure `UI-05` 4-Bottle Card doesn't imply individualized prescribing without Doctor sign-off.)*
* **VISION-03 — Hard AI Boundaries:** *"Never show internal AI confidence scores or unverified datasets to patients"*
  * **Current State:** **Incorrectly Implemented.** `knowledgeService.ts:327-332` injects unvalidated 60 SPG chunks into patient chat retrieval!
* **VISION-04 — Clinical Accuracy Sign-Off:** *"Test against 30–50 real sample cases across EN/HI/MR until Doctor signs off (>90% accuracy)"*
  * **Current State:** **Not Implemented.** No 30–50 doctor-graded benchmark harness exists.
* **VISION-05 — Expected Volume:** *"Growing Multi-Clinic Platform (100–1,000 patients/day)"*
  * **Current State:** **Requires Improvement.** Free-tier Gemini `429` limits and offline remote DB fallback cannot sustain 100–1,000/day.
* **VISION-06 — Hosting & Data Residency:** *"Clinic Local Server / On-Premise"*
  * **Current State:** **Requires Clarification.** Currently configured for Supabase cloud + cloud Gemini API; on-premise hosting conflicts with multi-clinic 1,000/day access and external LLM calls.
* **VISION-07 — External Integrations:** *"None right now (Keep SMS OTP only for Version 1)"*
  * **Current State:** **Fully Implemented** (`smsService.ts` BlackSMS only).
* **VISION-08 — Business Model:** *"Completely Free Clinic Tool for Patients"*
  * **Current State:** **Fully Implemented** (no paywalls).
* **VISION-09 — Timeline & V1 Exclusions:** *"We will talk about it "*
  * **Current State:** **Requires Clarification.** To be finalized in the next client meeting.
