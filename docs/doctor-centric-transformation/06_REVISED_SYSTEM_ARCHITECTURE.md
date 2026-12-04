# 06 — Revised System Architecture (Doctor-Exclusive CDSS)

Proposed production architecture transforming Electropathy AI into a secure, non-diagnostic, Doctor-exclusive Clinical Decision Support System (CDSS) by extending the existing React 19 + Express 5 + Prisma 7 + PostgreSQL + Gemini stack.

---

## 1. High-Level Target Architecture

```mermaid
flowchart TB
    subgraph Presentation ["Frontend Layer (React 19 + Vite + Tailwind CSS)"]
        AuthUI["Clinical Auth Portal (/login - Doctors & Admins Only)"]
        DocDash["Doctor Dashboard (/doctor - Live DB KPIs, Search, Follow-Ups)"]
        ConsultUI["3-Panel Consultation Workspace (Patient Info | AI Copilot | Clinical Docs)"]
        PatProfile["Patient Clinical Profile (2-Col Summary + Timeline + Side-by-Side Visits)"]
        AdminUI["Admin Portal (/admin - Doctor Mgmt, Dataset Ingestion, System Health, Audit)"]
    end

    subgraph Security ["API Gateway & Security Layer (Express 5)"]
        AuthMW["JWT Auth + Doctor/Admin RBAC + Legacy Patient Role Rejection"]
        AccessMW["DoctorPatientAccess Verifier (Strict Cross-Patient Isolation)"]
        RateMW["Brute-Force & Per-Doctor AI Rate Limiters"]
        Redactor["PII Redaction Proxy (Strips Name/Phone/Address Before Cloud LLM)"]
    end

    subgraph Services ["Clinical Intelligence & Application Services"]
        PatSvc["Patient, Vitals, History & Document Service"]
        ConsultSvc["Consultation, Diagnosis, Treatment Plan & Follow-Up Service"]
        CDSS["AI Clinical Copilot (Consultation Mode & General Knowledge Mode)"]
        DDxEng["Differential Diagnosis & Investigation Engine (Structured JSON + Red Flags)"]
        TreatEng["Treatment Recommendation Advisor (Evidence-Based vs Electropathy Drafts)"]
        ExtractSvc["Confirmation-Gated Clinical Extractor (Pending Doctor Approval)"]
        ReportSvc["Consultation Summary & Printable/PDF Report Generator"]
    end

    subgraph RAG ["8-Collection Hybrid RAG Pipeline"]
        Hybrid["Hybrid Search (pgvector Semantic + BM25 Keyword) + Reranker"]
        CiteVal["Citation Validator & Evidence Class Filter"]
        Ingest["Admin Multi-Format Dataset Ingestion (Excel/CSV/PDF/JSON + Versioning)"]
    end

    subgraph Storage ["Persistence & External Services"]
        PG["PostgreSQL 16 + pgvector (On-Premise / Clinic Server or Private India VPC)"]
        DocStore["Encrypted Local / Private File Storage (MedicalDocuments)"]
        LLM["Gemini 2.5 Flash (Paid Tier, Redacted Payloads) / Optional Local LLM"]
    end

    Presentation --> Security
    Security --> Services
    Services --> RAG
    Services --> Storage
    RAG --> Storage
    CDSS --> Redactor --> LLM
```

---

## 2. Architecture Decisions & Technology Justification

| Component | Decision | Technical Justification |
|---|---|---|
| **Frontend Stack** | Retain React 19 + Vite + Tailwind + `lucide-react` | Avoids unnecessary rewrite; responsive CSS handles both desktop 3-panel OPD layout and mobile tabbed layout without maintaining a separate React Native codebase. |
| **Routing & State** | Add lightweight route structure (`/login`, `/doctor`, `/doctor/patients/:id`, `/doctor/consultations/:id`, `/admin`) | Replaces fragile `?admin` / `#admin` / `activeTab` toggling in `client/src/App.tsx` so Doctors can bookmark patients/consultations cleanly. |
| **Backend & ORM** | Retain Express 5 + TypeScript + Prisma 7 | Clean typed models; already built and tested in `server/`. |
| **Database & Persistence** | Restore live **PostgreSQL 16 with `pgvector` extension**; disable silent RAM fallbacks for clinical writes | Clinical records, diagnoses, and audit trails **must never** silently fall back to non-persistent RAM (`circuitBreaker.ts`)—if PostgreSQL is down, clinical writes must fail loudly with safe retry rather than losing records on restart! |
| **RAG Upgrade (`DATA-05` Reconciliation)** | Add `pgvector` embeddings + `tsvector` BM25 + reranking | Directly required by Section 13 to support **disease identification, diagnostic criteria, investigations, and clinical guidelines** across 8 collections, where simple keyword tables fail. |
| **Document Storage** | Local encrypted disk / S3-compatible MinIO on clinic server (`FLOW-05`) | Supports on-premise data residency (`VISION-06`) for uploaded `MedicalDocuments` (lab PDFs/X-rays) without exposing patient files to public URLs. |
| **External AI Gateway** | Mandatory **PII Redaction Middleware** before calling Gemini (`VISION-06`, Sec 17) | Strips `fullName`, `mobileNumber`, `email`, `address` and sends only anonymized clinical tokens (`[PATIENT_REF], Age 45, Male, Symptoms...`), protecting patient privacy regardless of cloud LLM usage. |

---

## 3. Multilingual Architecture (`en`, `hi`, `mr`)

1. **Subject to Client Confirmation (`Section 11`, `UI-06`):** Confirm in next meeting whether Doctors require the clinical UI & AI responses in English only, or in English + Hindi + Marathi (e.g., for regional clinical notes or bilingual patient handouts).
2. **Centralized UI i18n:** Extend `client/src/i18n/translations.ts` with Doctor Dashboard, Vitals, DDx, Treatment Plan, and Admin Dataset namespaces, switched via a native-name dropdown (`English, हिन्दी, मराठी`) synced to `User.preferredLang`.
3. **Bilingual Clinical Output Capability:** Retain `multilingualNlpService.ts` for parsing regional Hindi/Marathi patient complaints entered by the Doctor, normalizing symptoms into canonical English medical concepts for accurate RAG retrieval across the 8 collections, and formatting Doctor-requested patient instruction sheets in `en`, `hi`, or `mr`.
