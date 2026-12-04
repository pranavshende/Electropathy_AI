# 07 — Revised Database Architecture & Non-Destructive Migration Plan

Audit of `server/prisma/schema.prisma`, revised normalized ER design separating patient medical records from user authentication, and zero-data-loss migration steps.

---

## 1. Revised Entity-Relationship Architecture

```mermaid
erDiagram
    User ||--o| Doctor : "authenticates as"
    User ||--o{ AuditLog : performs
    User ||--o{ RefreshToken : holds

    Doctor ||--o{ DoctorPatientAccess : granted
    Patient ||--o{ DoctorPatientAccess : accessed_by

    Patient ||--o{ ConsentRecord : signs
    Patient ||--o{ Consultation : undergoes
    Doctor ||--o{ Consultation : conducts

    Patient ||--o{ PatientMedicalHistory : has_permanent
    Patient ||--o{ Allergy : has_permanent
    Patient ||--o{ Medication : has_longitudinal
    Patient ||--o{ MedicalDocument : owns

    Consultation ||--o{ Symptom : records
    Consultation ||--o{ ClinicalObservation : measures_vitals
    Consultation ||--o{ DifferentialDiagnosis : evaluates
    Consultation ||--o{ ConfirmedDiagnosis : finalizes
    Consultation ||--o{ TreatmentPlan : prescribes
    Consultation ||--o{ Investigation : orders
    Consultation ||--o{ FollowUp : schedules
    Consultation ||--o| AIConversation : assisted_by

    TreatmentPlan ||--o{ TreatmentItem : contains
    AIConversation ||--o{ AIConversationMessage : logs
    AIConversation ||--o{ AIRecommendation : generates

    KnowledgeDocument ||--o{ KnowledgeChunk : splits_into
```

---

## 2. Evaluation of Existing vs. Proposed Entities (Reuse vs. New)

| Proposed Entity (Prompt Sec 15) | Existing Prisma Table (`schema.prisma`) | Decision | Schema Changes Needed |
|---|---|---|---|
| `Users` | `users` (`User`) | **Reuse & Tighten** | Restrict active login roles to `'doctor' \| 'admin'` (`accountStatus` marks legacy `'patient'` rows disabled/archived). |
| `Doctors` | *(None — embedded in `User`)* | **Create (`doctors`)** | Stores `userId @unique`, `registrationNo` (medical council), `specialization`, `qualification`, `verificationStatus` (`pending`, `verified`, `suspended`), `clinicName`, `signatureUrl`. |
| `Organizations` | *(None)* | **Defer / Optional** | Client confirmed single-doctor clinic (`DOCTOR-02`) for V1; leave lightweight `clinicId` nullable or introduce in multi-clinic V2 (`VISION-05`, `VISION-08`). |
| `Patients` | `patient_profiles` + `patient_cases` (split!) | **Unify into `patients`** | Remove `userId @unique`! Auto-generated `patientCode` (`PAT-YYYY-XXXX`), `fullName`, `dob`, `age`, `gender`, `phone`, `email`, `address`, `consentStatus`, `registeredByDoctorId`, `createdAt`. |
| `DoctorPatientAccess` | *(Implicit `practitionerId`)* | **Create (`doctor_patient_access`)** | `(doctorId, patientId)` unique pair, `accessLevel` (`owner`, `consulting`, `read_only`), `grantedAt`, `revokedAt`. Supports both single-clinic access and multi-doctor strict isolation. |
| `Consultations` | `patient_cases` (`PatientCase`) | **Migrate & Refactor (`consultations`)** | Replaces `patient_cases` for visit-level clinical encounters: `patientId`, `doctorId`, `status` (`draft`, `in_progress`, `completed`), `chiefComplaint`, `clinicalNotes`, `aiSummary`, `outcomeStatus` (`ongoing`, `improved`, `resolved`, `unchanged`, `worsened`), `visitDate`. |
| `PatientMedicalHistory`, `Symptoms`, `Medications`, `Allergies` | `patient_medical_history`, `patient_symptoms`, `patient_medications`, `patient_allergies` | **Reuse & Extend** | Add `consultationId` (nullable for baseline history), `sourceType` (`doctor_entered`, `patient_reported_to_doctor`, `ai_extracted_confirmed`), `confirmationStatus` (`pending`, `confirmed`, `rejected`), `confirmedByDoctorId`, `supersededById` (preserving immutable timeline!). |
| `ClinicalObservations` | *(Missing)* | **Create (`clinical_observations`)** | `consultationId`, `patientId`, `bloodPressureSys`, `bloodPressureDia`, `heartRate`, `temperatureC`, `spo2`, `heightCm`, `weightKg`, `bmi`, `additionalFindings`. |
| `DifferentialDiagnoses` | *(Missing)* | **Create (`differential_diagnoses`)** | `consultationId`, `conditionName`, `supportingFindings` (JSON), `opposingFindings` (JSON), `missingInfo` (JSON), `followUpQuestions` (JSON), `suggestedInvestigations` (JSON), `clinicalUrgency` (`routine`, `urgent`, `emergency`), `citations` (JSON), `limitations`, `doctorStatus` (`ai_draft`, `under_review`, `rejected`, `promoted_to_confirmed`). |
| `ConfirmedDiagnoses` | *(Missing)* | **Create (`confirmed_diagnoses`)** | `consultationId`, `patientId`, `doctorId`, `diagnosisName`, `icdOrCategoryCode`, `clinicalJustification`, `confirmedAt`. Immutable once finalized (amendments create linked revision). |
| `TreatmentPlans` & `TreatmentItems` | *(Missing)* | **Create (`treatment_plans`, `treatment_items`)** | Plan: `consultationId`, `patientId`, `doctorId`, `approvalStatus` (`ai_draft`, `doctor_modified`, `doctor_approved`, `rejected`), `doctorModificationReason`, `monitoringNotes`. Items: `category` (`evidence_based_medical`, `electropathy_remedy`, `lifestyle`, `supportive`), `itemName`, `remedyCode`, `dilution`, `dosage`, `frequency`, `duration`, `evidenceLevel`, `contraindications`, `sourceCitation`. |
| `Investigations` & `MedicalDocuments` | `patient_documents` (`PatientDocument`) | **Extend (`investigations`, `medical_documents`)** | `MedicalDocument` links to `patientId` + optional `consultationId` (`fileKey`, `checksum`, `mimeType`, `aiExtractedFindings`, `doctorVerified`). `Investigation` tracks ordered/completed lab tests & results. |
| `FollowUps` | *(Missing)* | **Create (`follow_ups`)** | `consultationId`, `patientId`, `doctorId`, `scheduledDate`, `purpose`, `instructions`, `status` (`scheduled`, `completed`, `missed`, `cancelled`). |
| `AIConversations`, `AIConversationMessages`, `AIRecommendations` | `conversations`, `messages` | **Extend (`ai_conversations`, `ai_messages`, `ai_recommendations`)** | Add `mode` (`patient_consultation` \| `general_knowledge`), `patientId` (required when mode = consultation, `NULL` when general!), `consultationId`, `doctorId`, `origin` (`doctor_copilot` \| `legacy_patient_archive`). `AIRecommendation` stores structured JSON outputs & provenance separate from chat text. |
| `KnowledgeDocuments` & `KnowledgeChunks` | `knowledge_documents`, `knowledge_chunks`, + Stage 1 dual tables | **Reuse & Upgrade** | Add `collectionType` (8 collections from Section 13), `evidenceClass`, `publicationDate`, `version`, `licenseInfo`, `reviewStatus` (`pending_review`, `verified`, `deprecated`), `verifiedByDoctorId`, and **`embedding vector(768)`** (`pgvector`). Keep `remedy_identities`, `core_remedy_states`, `organ_action_records`, `remedy_mappings` inside the `electropathy_literature` collection! |
| `ConsentRecords` & `AuditLogs` | `audit_logs` (`AuditLog`) | **Extend & Add `consent_records`** | `ConsentRecord` tracks `patientId`, `consentType`, `recordedByDoctorId`, `granted`, `recordedAt`. `AuditLog` adds `patientId`, `actorRole`, `maskedSummary` for non-clinical Admin visibility. |

---

## 3. Non-Destructive Migration Strategy

1. **Pre-Migration Snapshot:** Full `pg_dump` backup + export of any active in-memory fallback records (`patientProfilingStore.ts`, `patientService.ts`, `conversationService.ts`).
2. **Additive Schema Migration (`Prisma Migrate`):** Add new tables (`doctors`, `patients`, `doctor_patient_access`, `consultations`, `clinical_observations`, `differential_diagnoses`, `confirmed_diagnoses`, `treatment_plans`, `treatment_items`, `investigations`, `follow_ups`, `consent_records`, `ai_recommendations`) **before** deprecating legacy columns.
3. **Data Backfill Script (Idempotent Transaction):**
   - For each `User` with `role IN ('practitioner', 'admin')` acting clinically $\to$ create `Doctor` row (`verificationStatus = 'verified'`).
   - For each existing `PatientProfile` and `PatientCase` $\to$ create consolidated `Patient` record with auto-generated `patientCode` (`PAT-2026-XXXX`), **preserving all symptoms, allergies, medications, history, lifestyle, and timeline entries**.
   - Map each `PatientCase` to a `Consultation` linked to its `Patient` and creator `Doctor`, and grant `DoctorPatientAccess`.
   - Relink legacy `conversations` (and messages) to `Patient` + `Doctor` with `origin = 'legacy_patient_archive'`.
   - Mark `User` rows with `role = 'patient'` or `'student'` as `isActive = false`, `accountStatus = 'decommissioned_patient_account'`, and revoke all `RefreshToken` rows—without deleting `users` rows yet so historical audit foreign keys stay valid.
4. **Post-Migration Verification:** Assert 0 orphaned records (`SELECT COUNT(*) WHERE patientId IS NULL`), 100% row-count parity for medical history/cases/messages, and verify `role = 'patient'` returns `403` on login.
