# 01 — Revised Client Requirements & Strategic Pivot Analysis

**Audit & Transformation Date:** December 4, 2026  
**Previous Discovery Baseline:** `Electropathy_Questions_and_Answers.xlsx` (`2026-11-28`, `ashish.wandhare@gmail.com`)  
**Superseding Directive:** Client-approved **Doctor-Exclusive Clinical Decision Support System (CDSS)** pivot

---

## 1. Fundamental Strategic Pivot

Following direct client alignment, **Electropathy AI** is shifting from a hybrid *patient-facing wellness chatbot + admin console* to an **exclusively Doctor- and Authorized-Clinical-Professional-facing Clinical Decision Support System (CDSS)**.

### Core Architectural Mandate
1. **Zero Patient-Facing Access:** Patients must **not** log in, register, reset passwords, view dashboards, submit self-service intakes, or chat directly with an AI bot.
2. **Patients as Clinical Entities:** Patients exist solely as medical records (`Patient` entities) registered and managed by authorized doctors, decoupled from authentication accounts (`User`).
3. **Doctor Authority & AI Copilot Role:** The AI assists doctors with differential diagnoses, follow-up questions, investigation suggestions, medical/Electropathy literature retrieval, clinical summarization, and treatment exploration—**never** acting as an autonomous diagnostic or prescribing authority. All final diagnoses and treatment plans require explicit Doctor confirmation.

---

## 2. Conflicts Identified Between Excel Discovery & Latest Client Directive

| Conflict Area | Previous Excel Answer (`Electropathy_Questions_and_Answers.xlsx`) | Latest Doctor-Exclusive Directive | Resolution Decision |
|---|---|---|---|
| **Primary Product Purpose (`VISION-01`, `VISION-02`, `UI-05`)** | Public Patient Wellness & Educational Chatbot (`VISION-01`) showing 4-Bottle Cards in Patient Chat (`UI-05`) with guided disclaimers (`VISION-02`). | **Exclusively for Doctors & authorized clinical professionals** (Sections 1, 2). Zero patient chatbot or patient self-service recommendations. | **Superseded.** Remove patient chat completely; convert `FourBottleProtocolCard` into Doctor-reviewed Treatment Plan Builder. |
| **Patient Login & `My Records` (`FLOW-01`–`03`, `UC-02`, `UC-03`)** | `+91` OTP/password patient login, direct patient chat entry, `My Records` showing approved prescriptions, and V1 patient appointment booking. | **Remove all patient authentication, OTP login, dashboards, and patient portals** (Section 3). Doctors schedule follow-ups and generate consultation reports for patients. | **Superseded.** Decommission patient auth flows (`LoginModal` patient portal, `/auth/send-otp` for patients); retain/generate printable reports for Doctor handoff. |
| **Family Multi-Member Profiles (`FLOW-07`)** | Support multiple family profiles (`Self`, `Child`, `Parent`) under one patient phone login. | Patients do not have phone logins; each patient is an independent Doctor-registered medical record (Section 6). | **Superseded.** Drop user-account family switcher; use independent `Patient` records (with optional emergency/family contact metadata). |
| **Deleted Chat Fact Purge (`FLOW-08`)** | Deleting a patient chat deletes linked extracted medical facts. | Patients never delete chats. Doctors confirm AI-extracted facts *before* saving to permanent clinical records, preserving immutable audit history (Sections 7, 12). | **Superseded.** Replace with Doctor Confirmation Gate + audit-logged clinical corrections. |
| **Chatbot Voice-to-Text (`UI-08`)** | Hindi & Marathi Voice-to-Text for patients. | No patients interact with the chatbot. | **No Longer Applicable** *(unless Doctor wants voice dictation—flagged in Clarifications)*. |
| **Patient Data & Vector RAG (`DATA-05`)** | *"No — Expanding structured Excel/JSON tables is enough for now."* | Section 13 explicitly mandates disease identification, differential diagnosis, hybrid semantic + keyword search, reranking, citation validation, and 8 separate knowledge collections. | **Requires Clarification / Modification.** Structured remedy tables alone cannot support differential diagnosis; hybrid RAG over curated clinical literature is required. |
| **Open Self-Registration (`ADMIN-02`)** | *"Keep open self-registration"* for Doctor/Student/Assistant. | Section 4 & 17 restrict access strictly to **authorized Doctors and Admins** with account verification; `student` is removed (`UC-04`). | **Superseded / Security Fix.** Remove public self-registration; require Admin approval/creation for Doctor accounts. |
| **Clinic Assistant Role (`UC-06`, `UC-07`)** | Add Clinic Assistant role for walk-in registration, report uploads, and doctor assignment. | Section 4 specifies **Doctor** and **Administrator** roles only (patients removed; assistants omitted). | **Requires Clarification.** Confirm whether an optional `Assistant` role is still wanted or excluded. |
| **Patient AI Triage vs. Doctor Copilot (`FLOW-04`, `FLOW-06`, `VISION-08`)** | Ask patient 2–3 questions before remedies; flag red flags to doctor; free tool for patients. | Doctor-driven consultation workflow (Sections 8–11): AI supports differential diagnosis, investigations, dual-mode chat (Consultation vs. General Knowledge), and safety checks. | **Superseded.** Re-target all triage, red-flag, and pricing/access flows to Doctors. |

---

## 3. Summary of Revised Requirements Scope

1. **Authentication & RBAC (Section 3, 4):** Doctors (`role: 'doctor'` / `'practitioner'`) and Administrators (`role: 'admin'`) only. Zero patient auth. Operational Admins remain restricted from identifiable patient records unless explicitly authorized (`ADMIN-03`).
2. **Doctor Dashboard & Patient Management (Sections 5–7):** Real database KPIs (no mock fallbacks masking real counts), Doctor-managed Patient Registration (Demographics + Medical History + **Vitals/Clinical Measurements**: BP, HR, Temp, SpO2, Height, Weight, Labs), and longitudinal Medical Timeline separating permanent history from consultation-specific entries.
3. **3-Panel Clinical Consultation Workspace (Section 14):** Left Panel (Patient Profile & History) | Center Panel (Dual-Mode AI Clinical Assistant) | Right Panel (Clinical Documentation: Notes, Provisional vs. Confirmed Diagnosis, Investigations, Treatment Plan, Follow-Up, Save Consultation) — with responsive mobile tabbed equivalent.
4. **AI Clinical Decision Support (Sections 8–12):**
   - **Differential Diagnosis Engine:** Structured possibilities with supporting/non-supporting findings, missing info, follow-up questions, suggested investigations, clinical urgency, citations, explicit uncertainty, and **no arbitrary confidence percentages**.
   - **Treatment Recommendation Engine:** Distinguishes evidence-based clinical guidelines from traditional Electropathy literature, never fabricates dosages/references, and keeps all AI outputs as **Drafts** until Doctor approval.
   - **Confirmation-Gated Extraction:** AI extracts symptoms, meds, allergies, and lab findings from Doctor chat and presents them for **Doctor confirmation** before modifying the patient's medical record.
5. **RAG & Knowledge Architecture (Section 13):** Hybrid semantic + keyword retrieval, reranking, citation validation, and 8 distinct knowledge collections (Diseases, Symptoms, Diagnostic Criteria, Investigations, Clinical Guidelines, Electropathy Literature, Contraindications/Interactions, Emergency Red Flags).

---

## 4. Non-Destructive Preservation Guarantee

While removing all patient-facing access, **existing patient case records (`PatientCase`), conversation histories (`Conversation`/`Message`), and extracted profiles (`PatientProfile` and child tables) will NOT be deleted**. Existing records will be safely decoupled from login accounts (`User`) and migrated to Doctor-managed `Patient` records.
