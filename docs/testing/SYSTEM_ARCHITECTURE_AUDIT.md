# System Architecture Audit (Baseline)

**Audit Date:** December 5, 2026  
**Repository:** `/Volumes/Projects/Electropathy_AI`  

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client ["Frontend SPA (React 19 + Vite 8 + Tailwind v4)"]
        AuthUI["LoginModal (Doctor & Admin Password + BlackSMS 2FA)"]
        Sidebar["ClinicalSidebar (Light/Dark + EN/HI/MR)"]
        DocDash["DoctorDashboard (/api/doctor/dashboard)"]
        PatDir["DoctorPatientsDirectory + PatientClinicalProfile"]
        ConsultWS["3-Panel ConsultationDetailView (Left Context | Center Copilot | Right Docs)"]
        AdminUI["AdminPortal (Doctors, 8-Collection Datasets, Prompts, Outcomes, Health, Audits)"]
    end

    subgraph Express ["Express 5 API Server (server/src/index.ts)"]
        SecMW["helmet + CORS allowlist + loginLimiter/otpLimiter"]
        AuthMW["authenticate + requireDoctor / requireAdmin"]
        DocRoutes["/api/doctor/* (doctorRoutes.ts)"]
        AdminRoutes["/api/admin/* (adminRoutes.ts)"]
        LegacyRoutes["/api/conversations/* (410 Gone) | /api/patients/* (requireDoctor)"]
    end

    subgraph Services ["Backend Services"]
        AuthSvc["authController + tokenService + otpService (in-memory Map!) + smsService"]
        PatSvc["doctorPatientService + documentStorageService (AES-256-GCM)"]
        ConsSvc["consultationService"]
        CopilotSvc["clinicalCopilotService + piiRedactionService + Stage 3-6 Convergence"]
        RagSvc["ragService (pgvector + tsvector RRF) + datasetIngestionService"]
        LegacySvc["DEAD/UNISOLATED: adminChatService, patientContextService, patientProfileController, patientChatService"]
    end

    subgraph Data ["Persistence & External APIs"]
        PG["Supabase PostgreSQL + pgvector (vector 768)"]
        Disk["Local Encrypted Storage (server/storage/encrypted_docs)"]
        Gemini["Google Gemini API (gemini-2.5-flash / gemini-embedding-001)"]
        BlackSMS["BlackSMS Gateway (blacksms.in)"]
    end

    Client --> Express
    AuthRoutes["/api/auth/*"] --> AuthSvc
    DocRoutes --> PatSvc & ConsSvc & CopilotSvc & RagSvc & LegacySvc
    AdminRoutes --> AuthSvc & RagSvc
    PatSvc --> PG & Disk
    ConsSvc --> PG
    CopilotSvc --> PG & Gemini
    RagSvc --> PG & Gemini
    AuthSvc --> PG & BlackSMS
```

---

## 2. Database Entity-Relationship Summary (`server/prisma/schema.prisma`)

- **Identity & Access:** `User` (1:1 `Doctor`, 1:N `RefreshToken`, 1:N `AuditLog`) ↔ `DoctorPatientAccess` ↔ `Patient` (`PAT-YYYY-XXXX`).
- **Patient Clinical Records:** `Patient` 1:N `ConsentRecord`, `ClinicalObservation`, `MedicalDocument`, `PatientSymptom`, `PatientMedicalHistory`, `PatientMedication`, `PatientAllergy`, `PatientLifestyle`, `PatientProfileHistory`.
- **Consultations & Decisions:** `Consultation` 1:N `ConfirmedDiagnosis` (immutable), `TreatmentPlan` (1:N `TreatmentItem`), `Investigation`, `FollowUp`, `DifferentialDiagnosis`, `PendingExtraction`.
- **AI & Knowledge:** `AIConversation` (`patient_consultation` | `general_knowledge`) 1:N `AIConversationMessage` & `AIRecommendation`; `KnowledgeDocument` (8 `collectionType`s) 1:N `KnowledgeChunk` (`vector(768)`).
- **Governance:** `SystemPromptConfig`, `Notification`, `OtpVerification`.
- **Legacy Tables Retained Non-Destructively:** `PatientCase`, `PatientDocument`, `Conversation` (`origin = 'legacy_patient_archive'`), `Message`, `PatientProfile`, `PatientProfileObservation`, plus Dual-Table Stage 1 models (`RemedyIdentity`, `SourceRegistry`, `CoreRemedyState`, `OrganActionRecord`, `RemedyMapping`).

---

## 3. Baseline Codebase Findings (Before Fixes)

| ID | Severity | Component / File | Finding Description |
|---|---|---|---|
| **BUG-01** | **P0 (Critical)** | `server/src/routes/doctorRoutes.ts`, `adminChatService.ts`, `patientContextService.ts` | Legacy endpoints `POST /api/doctor/chat`, `GET /api/doctor/patients/search`, `GET /api/doctor/patients/:id/summary` bypass `DoctorPatientAccess` and send **unredacted patient PII** (`patientName`, `contactNumber`) to `geminiService.generateText`! |
| **BUG-02** | **P0 (Critical)** | `server/src/routes/doctorRoutes.ts`, `patientProfileController.ts`, `patientProfilingStore.ts` | Legacy `/api/doctor/patient-profiles*` exposes a global in-memory store across all doctors without `DoctorPatientAccess` isolation. |
| **BUG-03** | **P1 (High)** | `server/src/services/otpService.ts` | 2FA OTPs are stored in an in-memory `Map` (`otpStore`) instead of PostgreSQL `otp_verifications` — breaks multi-instance scaling and loses OTPs on restart. |
| **BUG-04** | **P1 (High)** | `server/src/db/prisma.ts` | Uses `DIRECT_URL || DATABASE_URL`, preferring Session Pooler (`5432`) with default `pg.Pool` instead of Transaction Pooler (`6543`) for runtime traffic. |
| **BUG-05** | **P1 (High)** | `server/prisma/schema.prisma` / PostgreSQL | `knowledge_chunks` lacks `pgvector` HNSW index and GIN `to_tsvector` index, causing sequential scans on every RAG query. |
| **BUG-06** | **P1 (High)** | `server/src/index.ts` | Missing `x-request-id` correlation IDs, structured JSON logging, `/readyz` probe, global Express error handler (CORS error returns 500 HTML instead of 403 JSON), and `SIGTERM` graceful shutdown. |
| **BUG-07** | **P1 (High)** | `server/package.json` (`npm audit`) | 8 production dependency vulnerabilities (`cross-spawn` critical, `body-parser`, `follow-redirects`, `fast-uri`, `xlsx` prototype pollution/ReDoS). |
| **BUG-08** | **P2 (Medium)** | `server/src/services/geminiService.ts`, `clinicalCopilotService.ts` | `usageMetadata` token counts are discarded; prompts resend verbose schema instructions & full un-summarized histories; no General Knowledge semantic cache or per-doctor token budget. |
| **BUG-09** | **P2 (Medium)** | `server/src/services/patientChatService.ts`, `client/src/components/{AdminAIChatbot,PatientIntakeWizard,PatientManagementView,ThinkingTimeline}.tsx` | Unused legacy files remain in tree; `setExistingUserPasswords.ts` still contains legacy `'Password@1234'` reference. |
| **BUG-10** | **P2 (Medium)** | Repository root | No `.github/workflows/` CI/CD pipeline enforcing build, lint, security, and test gates. |
