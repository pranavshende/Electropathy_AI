# Architecture Decisions Record (ADR)

## ADR-001: Additive-Only Schema Evolution on PostgreSQL + Prisma
- **Decision:** Add new capabilities (`Doctor.canVerifyReferences`, `Patient.isArchived`/`archivedAt`/`archivedByDoctorId`/`archiveReason`, `Consultation.version`/`lastAutosavedAt`, `Investigation` fields, `MedicalDocument.analysisResult`, `ClinicalAmendment`, `KnowledgeImprovementRequest`, `PlatformSetting`, `PasswordResetToken`) solely as additive columns/tables without altering or dropping existing clinical data.
- **Reason:** Preserves 100% of existing clinical records and allows zero-data-loss rollback.

## ADR-002: Capability Flag (`canVerifyReferences`) Over New Primary Role
- **Decision:** Restrict medical library reference review via `Doctor.canVerifyReferences` boolean flag managed by Admins, rather than adding a 3rd primary `reviewer` role.
- **Reason:** Maintains the mandatory 2-role model (`doctor`, `admin`) while enforcing least-privilege clinical governance.

## ADR-003: Authenticated Fetch-Based SSE Streaming for AI Copilot
- **Decision:** Implement AI streaming via `POST` Server-Sent Events (`text/event-stream`) using `fetch` `ReadableStream` + `Authorization` header + `AbortController`, rather than `EventSource` query-string tokens.
- **Reason:** Never leaks JWT bearer tokens in URL query logs while supporting stop/cancel and progressive rendering across Render and browser clients.

## ADR-004: Replace Ordinary Admin Raw Prompt Editor With Structured Governance
- **Decision:** Remove free-text system prompt editing and prompt rollback from ordinary `AdminPortal`, replacing it with structured `AI Quality & Feedback` controls (`defaultLanguage`, `detailLevel`, response style preferences) persisted in `PlatformSetting`. Immutable clinical safety rules stay locked inside backend/DB technical config.
- **Reason:** Prevents accidental disabling of clinical safeguards and aligns Admin UX with non-technical operational management.

## ADR-005: Separate Clinical Amendments Table + Superseded Pointers
- **Decision:** Introduce `clinical_amendments` + preserve `supersededById` / `supersedesId` on finalized diagnoses/treatments/history/observations so finalized clinical data is never silently overwritten.
- **Reason:** Provides unified chronological provenance (`original`, `corrected`, `reason`, `actor`, `timestamp`, `version`) across all clinical entities.
