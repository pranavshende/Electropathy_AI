# System Architecture

## 1. High-Level Topology

```mermaid
flowchart LR
  Doctor["Verified Doctor Browser (Desktop & Mobile Web)"] --> CDN["React 19 + Vite SPA (Vercel)"]
  Admin["Operational Admin Browser"] --> CDN
  CDN -->|"HTTPS JSON + SSE + PDF/CSV"| API["Node.js + Express 5 API (Render)"]
  API -->|"Auth / 2FA OTP"| SMS["BlackSMS Gateway"]
  API -->|"Hybrid RAG + Clinical State"| DB["PostgreSQL + pgvector (Supabase Pool)"]
  API -->|"Zero-PHI Redacted Context"| Gemini["Google Gemini API"]
  API -->|"AES-256 Encrypted Files"| Disk["Encrypted Document Store"]
```

## 2. Backend Layers (`server/src/`)
- **Routes (`routes/`)**: Strict role separation across `authRoutes.ts`, `doctorRoutes.ts` (`requireAuth`, `requireDoctor`), `adminRoutes.ts` (`requireAuth`, `requireAdmin`), plus `410 Gone` tombstones on legacy patient routes (`patientRoutes.ts`, `conversationRoutes.ts`).
- **Middlewares (`middlewares/authMiddleware.ts`)**: Verifies JWT signature, rejects suspended/deactivated accounts (`403 ACCOUNT_SUSPENDED`), validates `User.tokenVersion` against the token claim (`401 SESSION_REVOKED`), and enforces `Doctor.verificationStatus === 'verified'`.
- **Services (`services/`)**:
  - `clinicalCopilotService.ts`: Dual-mode AI (General Q&A vs Patient Consultation), SSE streaming, PII redaction (`piiRedactionService.ts`), consent gate (`ai_assisted_analysis`), persistent feedback & `KnowledgeImprovementRequest`.
  - `ragService.ts` + `datasetIngestionService.ts`: 8-collection Hybrid RAG (`pgvector` + `tsvector`), confidence abstention, citation validator, reviewer approval gate (`canVerifyReferences`).
  - `doctorPatientService.ts` & `consultationService.ts`: BOLA-protected charting, archive/restore write-block (`409`), optimistic draft version locking (`409 CONFLICT_VERSION_MISMATCH`), `ClinicalAmendment`, appointment conflict prevention (`409 APPOINTMENT_CONFLICT`), `buildClinicalPdf` PDF generation.
  - `documentAnalysisService.ts`: Magic-byte + active PDF script validation (`validateMedicalFileSignature`), encrypted storage (`documentStorageService.ts`), non-auto-saved report draft extraction.
  - `geminiService.ts`: `generateText`, `generateStructuredJson`, `streamText` (AbortSignal + `ttftMs`), `analyzeInlineDocument`, and asynchronous `AITelemetryLog` token/cost tracking.

## 3. Frontend Architecture (`client/src/`)
- **Lazy Code Splitting (`App.tsx`)**: Main entry bundle optimized to **`321.26 kB`** (`90.51 kB` gzip) by lazy-loading Doctor pages and `AdminPortal.tsx`.
- **Unified API Layer (`services/api.ts`)**: Automatic token refresh queue, `'electropathy:session-ended'` broadcast on unrecoverable revocation, fetch SSE reader with `AbortController`, and Blob downloads (`?format=pdf`, CSV exports).
