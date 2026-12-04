# 15 — Client Clarification Questions (Doctor-Exclusive Pivot)

Focused set of **12 critical clarification questions** for the upcoming client meeting to resolve conflicts between `Electropathy_Questions_and_Answers.xlsx` and the new **Doctor-Exclusive CDSS** directive, plus unanswered items.

---

## 1. Role, Access & Authentication Clarifications

1. **Doctor Account Onboarding (`ADMIN-02` Conflict):**  
   In the Excel form, you selected *"Keep open self-registration"*, whereas the revised architecture restricts access strictly to authorized Doctors and Administrators. Should public self-registration be removed completely so **only the Admin can create/approve Doctor accounts**—or should Doctors be able to submit a registration request that remains blocked until Admin approves their medical council credentials?  
   *Why it matters:* Prevents unauthorized individuals from registering and gaining clinical access.

2. **Clinic Assistant / Receptionist Role (`UC-06`, `UC-07` Conflict):**  
   In the Excel form, you asked for a **Clinic Assistant** role to register walk-in patients and upload lab reports, whereas the revised specification defines only **Doctor** and **Administrator** roles. Do you want a limited non-clinical `Assistant` role included, or will Doctors handle patient registration directly?  
   *Why it matters:* Determines whether to build a 3rd portal (`Assistant Desk`) and RBAC tier in Phase 1.

3. **Doctor Login Method (`FLOW-01`, `VISION-07`):**  
   With patient phone OTP removed, how should Doctors and Admins log in—**Email + Password** (like the current `/admin` login), **Mobile Number + Password**, or **Password + SMS/Email 2FA OTP**?  
   *Why it matters:* Determines whether BlackSMS OTP (`smsService.ts`) is retained for Doctor MFA or removed completely.

4. **Multi-Doctor / Shared Access (`DOCTOR-02` vs. Section 4):**  
   You confirmed a single-doctor clinic (only Dr. Ashish Wandhare reviews all cases), while Section 4 mentions *"shared patient access"* and *"organization-level permissions"* needing confirmation. Should we build for a **single clinic with Dr. Wandhare as primary Doctor** right now while keeping `DoctorPatientAccess` ready for adding associate doctors later?  
   *Why it matters:* Avoids unnecessary multi-organization UI complexity in Phase 1 while keeping the DB scalable.

5. **Admin Overview & Doctor Profile Actions (`ADMIN-01`, `DOCTOR-07` — Unanswered):**  
   Both questions were left blank in the Excel sheet. Please confirm:  
   - **Admin Overview (`ADMIN-01`):** Which top KPIs do you want Admins to see (e.g., Total Doctors, Verified/Pending KB Documents, System Health, Audit Alerts)?  
   - **Doctor Actions (`DOCTOR-07`):** Beyond notes, vitals, diagnoses, treatment plans, follow-ups, and report generation, do Doctors need private non-printable clinical notes or an AI error-flagging button?

---

## 2. AI, RAG & Dataset Clarifications

6. **Hybrid Semantic Search (`DATA-05` vs. Section 13 Conflict):**  
   In the Excel sheet, you answered *"No — Expanding structured Excel/JSON tables is enough for now"*, whereas Section 13 specifies **Hybrid semantic (`pgvector`) + keyword search + reranking** to support disease identification, differential diagnosis, and clinical guidelines. Do you approve implementing `pgvector` semantic + keyword hybrid search so the AI can accurately retrieve from medical reference texts as well as structured remedy tables?  
   *Why it matters:* Keyword matching over 38 remedy tables cannot perform clinical differential diagnosis.

7. **Source of Verified Clinical & Electropathy Datasets (`DATA-01`, `DATA-02`, `DATA-09` Blocker):**  
   You requested **100+ protocols (`DATA-01`)**, left SPG validation blank (`DATA-02`), and answered **"No"** to having ready files (`DATA-09`). Since Section 13 requires 8 verified collections (including Diseases, Diagnostic Criteria, Investigations, Clinical Guidelines, and Drug Interactions) without fabricating medical knowledge:  
   - Which verified clinical reference sources/guidelines will you provide or license for disease diagnosis and investigations?  
   - How will the 60 unvalidated SPG entries (`25` unmatched) be reviewed by Dr. Wandhare?

8. **Dataset Upload Validation Rules (`DATA-07`, `DATA-08`):**  
   `DATA-07` was left blank, and `DATA-08` said *"Super Admin can do everything"* while `ADMIN-09` required Doctor approval before publishing medical datasets. Should Admin uploads always stage as `Pending Clinical Review` until Dr. Wandhare verifies and publishes them?

9. **Doctor Multilingual Requirement (`UI-06`, Section 11):**  
   With patient chat removed, do Doctors actually need **English, Hindi, and Marathi** across the Doctor UI and AI Copilot, or should the Doctor clinical workspace default to **English** while keeping **Hindi/Marathi translation** specifically for patient symptom input interpretation and printable patient handouts?  
   *Why it matters:* Focuses UI localization effort and clinical prompt accuracy.

10. **Patient Handout / Consultation Report & Optional Voice (`UI-05`, `UI-08`, `UC-02`):**  
    Now that patients cannot log into a portal, will Doctors print/download a **Consultation Summary & Treatment Report** (`PDF` / `Print`) to hand or send to the patient manually? And do Doctors want **voice dictation** (`UI-08`) inside the clinical notes or AI chat?

---

## 3. Infrastructure, Hosting & Commercial Scope Clarifications

11. **On-Premise Local Server vs. Cloud Gemini API & Multi-Clinic Scale (`VISION-05`, `VISION-06`):**  
    You chose **Clinic Local Server / On-Premise** alongside **100–1,000 consultations/day Multi-Clinic scale**. Please clarify:  
    - Will the clinic run a dedicated on-premise server with static IP/VPN for multi-clinic access, or would an **India-region (Mumbai) Cloud Server** with encrypted daily local backups be preferred?  
    - Is calling Google's external **Gemini API with all patient identifiers (`Name`, `Phone`, `Address`) strictly stripped** acceptable, or does your clinic require a 100% offline local LLM?

12. **Doctor Licensing / Launch Timeline & V1 Cutline (`VISION-08`, `VISION-09`):**  
    With the free patient tool discontinued, is the platform an **internal clinic tool** for Dr. Wandhare's practice or a **subscription product for external Electropathy doctors**—and what is your target launch timeline (`VISION-09`) for Phases 1–7?
