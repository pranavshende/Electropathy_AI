# 11 — Proposed System Architecture

Recommended architectural evolution extending the existing React + Express + Prisma + Gemini stack to fulfill all verified client requirements (`UI`, `ADMIN`, `DOCTOR`, `FLOW`, `UC`, `DATA`, `VISION`) without unnecessary rewrites.

---

## 1. Existing vs. Proposed Architecture Comparison

```mermaid
flowchart TB
    subgraph Existing ["Existing Architecture (Audit Baseline)"]
        E_Client["React 19 Web SPA (/ & /admin)"]
        E_Auth["OTP/Password + Single Admin Check"]
        E_Chat["PatientChatService (Turn-1 Remedies + Unvalidated SPG)"]
        E_Prof["PatientProfilingService (Memory-Only Child Tables, 1:1)"]
        E_DB["Unreachable Cloud Supabase -> In-Memory Fallback"]
        E_Client --> E_Auth --> E_Chat --> E_Prof --> E_DB
    end

    subgraph Proposed ["Proposed Architecture (Target State)"]
        P_Web["Unified React SPA (Light/Dark + Left Sidebar + EN/HI/MR + Voice STT)"]
        P_Portals["4 Strict Portals: Patient | Assistant | Doctor (Dr. Wandhare) | Admin (Non-Clinical)"]
        P_GW["Express API Gateway (RBAC Guards + Brute-Force Rate Limits + Multer Upload)"]
        P_AI["2-Stage Triage Chatbot (Follow-ups First -> Approved Protocols + 4-Bottle Card)"]
        P_Prof["Family-Aware Profiler (1:Many Profiles + Cascade Chat Delete + Report OCR)"]
        P_Data["Self-Service Dataset Ingestion (Excel/CSV/PDF/JSON -> Doctor Approval Gate)"]
        P_DB["On-Premise / Local Clinic PostgreSQL (Full Persistence + Automated Backups)"]

        P_Web --> P_Portals --> P_GW
        P_GW --> P_AI --> P_DB
        P_GW --> P_Prof --> P_DB
        P_GW --> P_Data --> P_DB
    end
```

---

## 2. Layer-by-Layer Architecture Design

### A. Frontend Architecture (`client/src/`)
* **Theme & Shell (`UI-01`, `UI-03`, `UI-06`):** Global CSS theme provider (`Light` / `Dark`) + persistent collapsible Left Sidebar for `DoctorPortal`, `AssistantPortal`, and `AdminPortal` + native-script Language Dropdown (`English`, `हिन्दी`, `मराठी`) synced to `/auth/profile`.
* **4 Role-Isolated Portals:**
  1. **Patient Portal (`role: 'patient'`):** Direct Chat (`ChatHistoryView`) with Family Member Switcher (`FLOW-07`), Hindi/Marathi Voice-to-Text (`UI-08`), Lab Report Upload (`FLOW-05`), simplified `ThinkingTimeline` (`UI-04`), visual `FourBottleProtocolCard` (`UI-05`), Appointment Booking (`UC-03`), and `My Records` showing **Doctor-approved prescriptions only** (`UC-02`).
  2. **Doctor Portal (`role: 'practitioner'` — Dr. Ashish Wandhare):** Home view of New Patient Registrations & Urgent Red-Flag Alerts (`DOCTOR-01`, `DOCTOR-08`), **Single Scrollable 2-Column Unified Patient Summary Sheet** (`UI-07`, `DOCTOR-03`), AI Concise Chat Brief (`DOCTOR-04`), Side-by-Side Visit Comparison + Timeline (`DOCTOR-09`), Core vs. SPG Side-by-Side Knowledge Panel (`DATA-04`), and Interactive 4-Bottle Prescription Editor (`Accept / Edit / Reject + Optional Reason` — `DOCTOR-05`, `DOCTOR-06`).
  3. **Clinic Assistant Desk (`role: 'assistant'` — `UC-06`, `UC-07`):** Walk-in registration, family profile linking, lab report upload, appointment management, and Doctor queue assignment—strictly blocked from prescriptions/diagnoses.
  4. **Admin Portal (`role: 'admin'` — `ADMIN-03`–`09`):** Non-clinical operations only (medical chats/symptoms masked per `ADMIN-03`). Includes System Health monitor, User Management, **Dataset Upload & Staging Wizard** (`.xlsx`, `.csv`, `.pdf`, `.json`), **Prompt & Greeting Configurator**, **Cure % & Failure Analytics**, and **Approval Queue** (publish dataset, delete profile, bulk export).
* **Mobile App Architecture:** Client confirmed web-first with no native app request (`VISION-07`, `FLOW-01`). Responsive mobile layout + PWA manifest + Web Speech API cover mobile clinic and patient needs cleanly.

### B. Backend & RBAC Architecture (`server/src/`)
* **Middleware Guards:**
  * `authenticate` (JWT verification + user session cache + auto refresh token rotation in `client/src/services/api.ts`).
  * `requireDoctor` (exclusively for clinical views, observation edits, prescription saving, and dataset clinical approvals).
  * `requireAssistantOrDoctor` (walk-in patient registration, document uploads, appointments).
  * `requireOperationalAdmin` (non-clinical system management, dataset staging upload, prompts, masked analytics).
* **API Namespaces:** `/api/auth`, `/api/patients`, `/api/conversations`, `/api/documents`, `/api/appointments`, `/api/doctor`, `/api/assistant`, `/api/admin`.

### C. Database Architecture (`server/prisma/schema.prisma`)
* **Hosting (`VISION-06`):** Local/On-Premise PostgreSQL instance (`localhost` / Clinic LAN PostgreSQL 16+) with encrypted daily local + offsite backups, removing dependency on unreachable external poolers.
* **Schema Extensions:**
  * `PatientProfile`: Drop `@unique` on `userId`; add `relationship`, `isDefault`, `consentAcceptedAt`, `clinicalBrief`.
  * `PatientCase`: Add `patientProfileId` FK + `outcomeStatus` (`ongoing`, `cured`, `improved`, `failed` for `ADMIN-08`).
  * `Conversation`: Add `patientProfileId` FK, `triageStage` (`collecting_symptoms`, `ready_for_guidance`), `needsDoctorReview`, `maxSeverity`.
  * New Tables: `Prescription`, `Appointment`, `Notification`, `DatasetUploadBatch`, `ApprovalRequest`, `SystemPromptConfig`.
  * Persist all 7 child profiling tables (`PatientSymptom`, `PatientMedicalHistory`, `PatientMedication`, `PatientAllergy`, `PatientLifestyle`, `PatientProfileObservation`, `PatientProfileHistory`) directly in PostgreSQL.

### D. AI, Triage & Knowledge Ingestion Pipeline
1. **2-Stage Patient Triage (`FLOW-04`):** When a patient initiates a symptom query with missing duration/severity/triggers, `patientChatService` conducts 2–3 structured follow-up turns *before* invoking approved protocol retrieval and rendering the 4-Bottle Card (`UI-05`).
2. **Verified Retrieval Boundary (`VISION-03`, `DATA-05`):** Keep structured keyword/taxonomy scoring (no `pgvector` per `DATA-05`), strictly filtering `isApproved: true` and `verificationStatus: 'Verified'` for patient queries.
3. **PII Stripping Before Cloud Gemini Calls (`VISION-06`):** Strip patient names, phone numbers, and emails before calling `generativelanguage.googleapis.com`, and upgrade from free tier to paid Gemini API tier to support 100–1,000 patients/day (`VISION-05`).
4. **Dataset Ingestion Pipeline (`ADMIN-06`, `DATA-06`, `ADMIN-09`):** `multer` $\to$ `xlsx` / `csv-parse` / `pdf-parse` / JSON parser $\to$ validation & duplicate check $\to$ `KnowledgeDocument` (`status: 'pending_approval'`) $\to$ Doctor Review & Publish (`isApproved: true`).
5. **Cascade Fact Deletion (`FLOW-08`):** Deleting a conversation runs a DB transaction deleting all `PatientSymptom`, `PatientMedication`, `PatientMedicalHistory`, `PatientAllergy`, `PatientProfileObservation`, and `PatientProfileHistory` rows matching `sourceConversationId`.
