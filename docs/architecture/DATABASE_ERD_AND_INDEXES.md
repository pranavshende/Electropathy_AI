# Database ERD & Indexes (`server/prisma/schema.prisma`)

## 1. Entity Relationship Overview

```mermaid
erDiagram
  User ||--o| Doctor : has
  User ||--o{ PasswordResetToken : resets
  Doctor ||--o{ DoctorPatientAccess : manages
  Doctor ||--o{ Patient : registers
  Patient ||--o{ ConsentRecord : grants
  Patient ||--o{ Consultation : visits
  Patient ||--o{ MedicalDocument : uploads
  Patient ||--o{ ClinicalAmendment : audits
  Consultation ||--o{ ConfirmedDiagnosis : confirms
  Consultation ||--o{ TreatmentPlan : prescribes
  Consultation ||--o{ Investigation : orders
  Consultation ||--o{ FollowUp : schedules
  Consultation ||--o{ AIConversation : hosts
  AIConversation ||--o{ AIConversationMessage : contains
  AIConversation ||--o{ AIRecommendation : suggests
  KnowledgeDocument ||--o{ KnowledgeChunk : splits
  Doctor ||--o{ KnowledgeImprovementRequest : requests
```

## 2. Core Enhancements Added
- `User.tokenVersion` (`Int @default(1)`): Atomic revocation of all active JWTs on password change, reset, or suspension.
- `Doctor.canVerifyReferences` (`Boolean @default(false)`): Explicit reviewer permission governing Medical Library approvals.
- `Patient`: `isArchived`, `archivedAt`, `archivedByDoctorId`, `archiveReason` with `@@index([isArchived])`.
- `ConsentRecord`: `consentVersion` (`"v2.0"`), `revokedAt` distinguishing `clinical_treatment` vs `ai_assisted_analysis`.
- `Consultation`: `version` (`@default(1)`), `lastAutosavedAt` for optimistic concurrency control.
- `Investigation`: `urgency`, `resultSummary`, `units`, `referenceRange`, `attachmentDocumentId`, `supersededById`, `amendedAt`.
- `MedicalDocument`: `aiAnalysisStatus`, `aiAnalysisResult`, `aiAnalyzedAt`, `aiAnalyzedByDoctorId`.
- `AIRecommendation`: `feedbackCategory`, `resolutionStatus`, `resolutionNotes`, `resolvedByAdminId`.
- `KnowledgeDocument`: `documentType`, `publicationDate`, `reviewComments`, `reviewedByDoctorId`.
- New tables: `clinical_amendments`, `knowledge_improvement_requests`, `platform_settings`, `password_reset_tokens`, `ai_telemetry_logs`.

## 3. Verified Query Plan Check (`EXPLAIN ANALYZE`)
- Measured query on `patients` (`registeredByDoctorId = ... AND isArchived = false ORDER BY createdAt DESC LIMIT 20`) executed in **`198 ms`** over remote Supabase PostgreSQL pool (`securityAndRecoveryTest.ts`).
