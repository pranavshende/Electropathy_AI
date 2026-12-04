# Electropathy AI — Master Full Implementation Plan (Doctor-Exclusive CDSS)

**Version:** 3.0 (Doctor-Centric Transformation Blueprint)  
**Date:** December 4, 2026  
**Client:** Dr. Ashish Wandhare (`ashish.wandhare@gmail.com`)  
**Repository:** `d:\Electropathy_AI` (React 19 + Vite + Express 5 + Prisma 7 + PostgreSQL/pgvector + Gemini)  
**Status:** Ready for Client Clarification Sign-Off & Phase 1 Kickoff  

> **Scope Mandate:** This master plan transforms Electropathy AI into an **exclusively Doctor- and Authorized-Admin-facing Clinical Decision Support System (CDSS)**. All patient-facing logins, registration, dashboards, chatbots, and self-service treatment recommendations are retired at both UI and API layers, while **100% of existing medical records and chat histories are preserved** under Doctor-managed Patient entities.

---

## 1. Pre-Implementation Client Sign-Off Gate (Phase 0)

Before modifying code in Phase 1, confirm these **5 critical decisions** from [`15_CLIENT_CLARIFICATION_QUESTIONS.md`](file:///d:/Electropathy_AI/docs/doctor-centric-transformation/15_CLIENT_CLARIFICATION_QUESTIONS.md):

1. **Doctor Onboarding (`ADMIN-02`):** Confirm disabling public self-registration so only Admin-created or Admin-verified Doctors can log in.
2. **Optional Clinic Assistant Role (`UC-06`):** Confirm whether a non-clinical `Assistant` role (walk-in registration + report upload only) is required in V1 alongside `Doctor` and `Admin`, or if `Doctor` + `Admin` only is final.
3. **Hybrid Semantic RAG (`DATA-05` vs. Sec 13):** Approve enabling `pgvector` semantic search + BM25 + reranking so the AI can handle differential diagnosis and clinical guidelines across 8 collections.
4. **Verified Knowledge Sources (`DATA-01`, `DATA-02`, `DATA-09`):** Provide authoring/licensing plan for clinical disease/guideline/interaction datasets and Doctor review timeline for the 60 unvalidated SPG records (`25` unmatched).
5. **Hosting & External LLM Policy (`VISION-05`, `VISION-06`):** Confirm clinic on-premise server vs. India-region cloud VPC, and confirm whether calling Google's Gemini API with **all identifiable patient PII stripped** is permitted.

---

## 2. Target Architecture Overview

```mermaid
flowchart TB
    subgraph Client ["Frontend Web SPA (React 19 + Vite + Tailwind + Light/Dark Theme)"]
        Login["Clinical Sign-In (/login - Doctor & Admin Only)"]
        Sidebar["Persistent Left Sidebar (Desktop) + Mobile Tabs/Drawer"]
        DocDash["Doctor Dashboard (/doctor - Live DB KPIs, Search, Follow-Ups)"]
        PatProf["Unified Patient Clinical Profile (2-Col Summary + Vitals + Timeline)"]
        Consult["3-Panel Consultation Workspace (Patient | AI Copilot | Docs & Plan)"]
        AdminUI["Admin Portal (/admin - Doctor Verification, Dataset Upload, Audit, Health)"]
    end

    subgraph API ["Express 5 API Gateway & Security Middleware"]
        AuthMW["JWT Auth + Reject Legacy Patient Role + Refresh Rotation"]
        RBAC["Strict RBAC: requireDoctor vs requireOperationalAdmin"]
        ACL["DoctorPatientAccess Guard (Zero Cross-Patient Leakage)"]
        Redact["PII Redaction Gate (Strips Name/Phone/Address Before LLM)"]
    end

    subgraph Core ["Backend Clinical & AI Services"]
        PatSvc["Patient, Vitals, History & Encrypted Document Service"]
        ConsultSvc["Consultation, ConfirmedDiagnosis, TreatmentPlan & FollowUp Service"]
        Copilot["Dual-Mode AI Copilot (Patient Consultation Mode | General Knowledge Mode)"]
        DDx["Structured DDx Engine (No Fake %) + 10-Part Treatment Advisor"]
        Extract["Confirmation-Gated Clinical Extractor (Pending Doctor Approval)"]
        RAG["8-Collection Hybrid RAG (pgvector + BM25 + Reranker + Citation Validator)"]
    end

    subgraph DB ["Persistence Layer"]
        PG["PostgreSQL 16 + pgvector (On-Premise / India VPC + Encrypted Backups)"]
        Files["Encrypted Document Storage (Lab PDFs / X-Rays)"]
    end

    Client --> API
    API --> Core
    Core --> DB
    Copilot --> Redact
```

---

## 3. Database Schema & Non-Destructive Migration Blueprint

### A. Core Structural Changes (`server/prisma/schema.prisma`)
1. **Decouple Auth (`User`) from Medical Records (`Patient`):**
   - `User`: Restrict active roles to `'doctor' | 'admin'`. Add `accountStatus` (`active`, `pending_verification`, `decommissioned_patient_account`).
   - `Doctor`: `id`, `userId @unique`, `registrationNo`, `specialization`, `qualification`, `verificationStatus` (`pending`, `verified`, `suspended`), `clinicName`, `signatureUrl`.
   - `Patient`: **Remove `userId @unique`**. Auto-generated `patientCode` (`PAT-YYYY-XXXX`), `fullName`, `dob`, `age`, `gender`, `phone`, `email`, `address`, `registeredByDoctorId`, `consentStatus`.
   - `DoctorPatientAccess`: `(doctorId, patientId)` unique pair, `accessLevel` (`owner`, `consulting`, `read_only`), `grantedAt`, `revokedAt`.
2. **Clinical Encounter & Longitudinal Entities:**
   - `Consultation`: Replaces/evolves `patient_cases` (`patientId`, `doctorId`, `status: draft|in_progress|completed`, `chiefComplaint`, `clinicalNotes`, `aiSummary`, `outcomeStatus`, `visitDate`).
   - `ClinicalObservation` (Vitals): `consultationId`, `patientId`, `bpSystolic`, `bpDiastolic`, `heartRate`, `temperatureC`, `spo2`, `heightCm`, `weightKg`, `bmi`, `observationsText`.
   - `PatientMedicalHistory`, `Symptom`, `Medication`, `Allergy`: Persist directly in PostgreSQL (fixing the current memory-only bug in `patientProfilingStore.ts`), adding `consultationId`, `sourceType` (`doctor_entered | patient_reported_to_doctor | ai_extracted_confirmed`), `confirmationStatus` (`pending | confirmed | rejected`), `confirmedByDoctorId`, `supersededById` (never overwriting prior history).
   - `DifferentialDiagnosis`: Structured AI DDx rows (`conditionName`, `supportingFindings`, `opposingFindings`, `missingInfo`, `followUpQuestions`, `suggestedInvestigations`, `clinicalUrgency`, `citations`, `limitations`, `doctorStatus`).
   - `ConfirmedDiagnosis`: Immutable Doctor-approved diagnosis (`diagnosisName`, `clinicalJustification`, `confirmedAt`).
   - `TreatmentPlan` & `TreatmentItem`: `approvalStatus` (`ai_draft | doctor_modified | doctor_approved | rejected`), `doctorModificationReason`, `category` (`evidence_based_medical | electropathy_remedy | lifestyle | supportive`), `evidenceLevel`, `contraindications`, `sourceCitation`.
   - `Investigation`, `MedicalDocument` (replaces unused `PatientDocument`), `FollowUp`, `ConsentRecord`, `Notification`, `ApprovalRequest`, `SystemPromptConfig`.
3. **AI & Knowledge Entities:**
   - `AIConversation` & `AIConversationMessage` & `AIRecommendation`: Add `mode` (`patient_consultation | general_knowledge`), strictly requiring `patientId` + `consultationId` in Consultation Mode and forcing `NULL` in General Knowledge Mode.
   - `KnowledgeDocument` & `KnowledgeChunk`: Add `collectionType` (8 collections), `evidenceClass`, `publicationDate`, `version`, `reviewStatus` (`pending_review | verified | deprecated`), `verifiedByDoctorId`, and `embedding vector(768)` (`pgvector`).

### B. Zero-Data-Loss Migration Sequence
1. Take full `pg_dump` snapshot + serialize any in-memory store records.
2. Run additive Prisma migration creating new clinical tables.
3. Backfill `Doctor` records for existing `practitioner`/`admin` clinical users.
4. Migrate every existing `PatientProfile` and `PatientCase` into standalone `Patient` + `Consultation` + `DoctorPatientAccess` rows, keeping all symptoms, allergies, medications, and timeline entries intact.
5. Relink legacy `conversations` to `Patient` with `origin = 'legacy_patient_archive'` (read-only historical context).
6. Disable legacy `patient`/`student` `User` accounts (`isActive = false`, `accountStatus = 'decommissioned_patient_account'`, revoke all `refresh_tokens`) without deleting rows so audit FKs stay intact.

---

## 4. API & Security Transformation Summary

| Action | Endpoints / Middlewares | Exact Implementation Rule |
|---|---|---|
| **Disable / Remove** | `POST /api/auth/send-otp` (patient signup), `POST /api/auth/verify-otp`, `POST /api/auth/reset-password` (patient phone), `/api/conversations/*`, `/conversations/*`, `patientChatService.ts` | Return `410 Gone` / remove routes; reject any legacy `role === 'patient' \| 'student'` JWT in `authMiddleware.ts` with `403`. |
| **Security Hardening** | `authController.ts`, `adminController.ts`, `userService.ts`, `tokenService.ts`, `smsService.ts`, `rateLimiter.ts`, `index.ts` | Delete hardcoded `Password@1234` / admin fallback passwords & synthetic dev login (`authController.ts:202,249`), remove self-escalation (`userService.ts:174`), remove hardcoded SMS keys & plaintext OTP logs (`smsService.ts:30,42`), fail fast on missing JWT secrets, tighten login rate limits (`10/15m`), restrict CORS `ALLOWED_ORIGINS`, wire `401` auto-refresh in `client/src/services/api.ts`. |
| **Admin vs Doctor Split** | `adminRoutes.ts` vs new `doctorRoutes.ts` | Create `requireDoctor` middleware. Move `chat`, `protocol/evaluate`, `patient-cases`, and `patient-profiles` out of `/api/admin/*` into `/api/doctor/*`. Strip identifiable clinical chats/notes from operational Admin responses (`ADMIN-03`). |
| **New Doctor APIs** | `/api/doctor/dashboard`, `/api/doctor/patients/*`, `/api/doctor/consultations/*`, `/api/doctor/ai/*`, `/api/doctor/documents/*`, `/api/doctor/follow-ups` | Every `:patientId` & `:consultationId` route executes `verifyDoctorPatientAccess(doctorId, patientId)`. |
| **New Admin APIs** | `/api/admin/doctors/:id/verify`, `/api/admin/datasets/upload`, `/api/admin/datasets/:id/approve`, `/api/admin/prompts`, `/api/admin/analytics/outcomes`, `/api/admin/health` | Batch `.xlsx/.csv/.pdf/.json` ingestion staging records as `pending_review` until clinical approval (`ADMIN-09`). |

---

## 5. AI Clinical Copilot & 8-Collection RAG Blueprint

### A. 8 Knowledge Collections (`KnowledgeDocument.collectionType`)
1. `diseases_conditions` (`Class I: Clinical Reference`)
2. `symptoms_findings` (`Class I`, multilingual `en`/`hi`/`mr`)
3. `diagnostic_criteria` (`Class I`)
4. `medical_investigations` (`Class I`)
5. `clinical_guidelines` (`Class I: Evidence-Based`)
6. `electropathy_literature` (`Class II-A: Doctor Curated Core/Protocols` vs. `Class II-B: Historical/Unvalidated SPG 60`)
7. `contraindications_interactions` (`Class I / II-A`: Pregnancy, Pediatrics, Electricities `RE/BE/GE/YE/WE`, Drug-Remedy Interactions)
8. `emergency_red_flags` (`Class I: Mandatory Safety`)

### B. Runtime Copilot Pipeline
1. **Context Isolation & PII Redaction:** Load authorized patient history + vitals + allergies + meds (`Consultation Mode`) or zero PHI (`General Knowledge Mode`); strip `name`, `phone`, `email`, `address` before calling external Gemini API.
2. **Hybrid Search + Reranking:** Combine `pgvector` semantic similarity + PostgreSQL `tsvector` BM25 + metadata filtering + reranking across verified chunks (`reviewStatus = 'verified'`, or tagged `Unvalidated` if Doctor inspects historical SPG).
3. **Structured Output Contracts:**
   - **Emergency Red Flag Check:** Always surfaces prominent urgency warnings first.
   - **Targeted Follow-Up Questions:** When entered clinical info is insufficient, ask Doctor focused clarifying questions *instead of guessing*.
   - **Differential Diagnosis Card:** Condition name, supporting findings, opposing findings, missing info, suggested investigations, clinical urgency, citations, explicit uncertainty — **zero arbitrary % confidence scores**.
   - **10-Part Treatment Advisor:** Assessment summary, Evidence-Based vs. Electropathy options (`FourBottleProtocolCard` draft), rationale, evidence quality/citations, risks/contraindications, interactions, monitoring, follow-up, and verification checklist — strictly **Draft** until Doctor approves.
4. **Citation Validator & Confirmation-Gated Extraction:** Verify every cited ID/code exists in retrieved chunks (strip/flag ungrounded citations); stage extracted symptoms/meds/allergies/labs as `pending` until Doctor clicks **Confirm**.

---

## 6. UI/UX Transformation Blueprint

1. **Theme & Shell:** Unified **Light/Dark CSS theme variables** + Persistent Left Sidebar (`Doctor` & `Admin`) + Native Language Dropdown (`English, हिन्दी, मराठी`, subject to confirmation) + Confirmed Clinic Branding.
2. **Doctor Dashboard (`/doctor`):** Live DB counts (`Total Patients`, `Today's Consultations`, `Upcoming Follow-Ups`, `Pending Drafts`), instant patient search, **+ Add Patient**, **Start Consultation**, and incoming activity feed.
3. **Patient Clinical Profile:** **Single Scrollable 2-Column Summary Sheet** unifying Demographics, Consent, Allergies Banner, Medical History, Medications, Latest Vitals, Documents, Longitudinal Timeline, and Side-by-Side Visit Comparison (`DOCTOR-09`).
4. **3-Panel Consultation Workspace (`/doctor/consultations/:id`):**
   - **Left (25%):** Patient Info, History, Vitals, Allergies, Meds, Prior Visits.
   - **Center (45%):** Dual-Mode AI Copilot (`Consultation` | `General Knowledge`), DDx Cards, 10-Part Treatment Drafts, Editable 4-Bottle Card, Pending Extractions `[Confirm / Dismiss]`, Citations & Red Flags.
   - **Right (30%):** Clinical Notes, Symptoms/Vitals Entry, Provisional vs. Confirmed Diagnosis, Investigations, Approved Treatment Plan (`Accept / Edit / Reject + Optional Reason`), Follow-Up Date, `[Save Consultation]` & `[Generate Report]`.
   - **Mobile (`< 1024px`):** Sticky Patient Header + 3-tab switcher (`Patient` | `AI Copilot` | `Docs & Plan`).

---

## 7. Phase-Wise Execution Schedule & Effort

| Phase | Name | Primary Deliverables & Files Modified/Created | Est. Effort | Exit Gate |
|---|---|---|---|---|
| **Phase 0** | Requirement Reconciliation & Sign-Off | Client clarifies `15_CLIENT_CLARIFICATION_QUESTIONS.md` & hosting/datasets. | Gate | Client approval of scope & hosting. |
| **Phase 1** | Auth, Role Transformation & Patient Removal | `schema.prisma`, migration script, `authController.ts`, `authMiddleware.ts`, `doctorMiddleware.ts`, `userService.ts`, `adminRoutes.ts`, `LoginModal.tsx`, `Navbar.tsx`, `App.tsx`, `api.ts` (`401` refresh). | **5 days** | Legacy `patient` tokens return `403`; 100% legacy records preserved; security checks pass. |
| **Phase 2** | Doctor-Managed Patient Management | `doctorPatientController.ts`, `DoctorPatientRegistrationModal` (with vitals & optional fields), `PatientClinicalProfile.tsx` (2-col sheet + timeline), `multer` encrypted `MedicalDocument` upload. | **5 days** | Doctors register patients with vitals; `DoctorPatientAccess` blocks unauthorized access. |
| **Phase 3** | Consultation, Follow-Ups & Live Dashboard | `consultationController.ts`, `DoctorDashboard.tsx` (live DB KPIs), `ConfirmedDiagnosis` + `TreatmentPlan` + `FollowUp` + `Notification` + Outcome tracking + Report export. | **5 days** | Historical visits immutable; Doctor saves confirmed Dx/Plans & prints reports. |
| **Phase 4** | AI Clinical Decision Support Copilot | PII Redaction proxy (`geminiService.ts`), `clinicalCopilotService.ts` (2 modes), Structured DDx engine (no fake %), 10-part Treatment Advisor, confirmation-gated extraction. | **8 days** | Zero PII in outbound LLM logs; strict patient isolation; unconfirmed extractions never auto-save. |
| **Phase 5** | 8-Collection RAG & Dataset Ingestion | `pgvector` embeddings + `tsvector` BM25 + reranker, Citation Validator, 8 collections, safety matrix ingestion, Admin `.xlsx/.csv/.pdf/.json` uploader + Doctor verification gate. | **8 days** | Verified citations only; abstains cleanly when evidence missing; Admin uploads stay staged until verified. |
| **Phase 6** | 3-Panel Workspace, Theme & Admin Polish | `ConsultationWorkspace.tsx` (3-panel desktop / 3-tab mobile), Persistent Left Sidebar, Light/Dark CSS tokens, editable `FourBottleProtocolCard`, non-clinical `AdminPortal` + Prompt UI. | **5 days** | Responsive desktop/mobile E2E pass; Light/Dark toggle works across all screens. |
| **Phase 7** | Clinical Eval, Load & Production Readiness | Automated RBAC/isolation suite, **30–50 Case Doctor Evaluation (`>= 90%`)**, hallucination/citation & red-flag tests, 1,000/day load test, migration dry-run, backup verification. | **5 days** | Doctor UAT sign-off + zero critical security findings + production deployment. |

**Total Estimated Engineering Effort:** **~41 Engineering Days (~8–9 Weeks)** *(1 Full-Stack + 1 AI/Backend Engineer, excluding external dataset authoring lead time)*.

---

## 8. Master Verification Commands (Post-Implementation Targets)

```bash
# Type-check & production builds
npm --prefix server run build
npm --prefix client run build

# Unit, RBAC, Isolation, Migration & Clinical Eval suites (to be updated in Phase 1-7)
npm --prefix server test
```
