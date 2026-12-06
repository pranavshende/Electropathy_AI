# Final Doctor Workflows

## 1. Authentication & Credential Gate
- Doctor signs in via Email/Mobile + Password -> receives mandatory 6-digit SMS 2FA OTP (`POST /api/auth/login` -> `/api/auth/verify-2fa`).
- Unverified (`pending`) doctors land on **Doctor Account Awaiting Verification** and receive `403` on all clinical APIs until an Administrator verifies their registration.
- Suspended (`suspended`) doctors are blocked at sign-in and active tokens are immediately invalidated via `User.tokenVersion` increment.

## 2. Patient Registration, 8-Tab Clinical Profile, Archive & Amendments
- `+ Add patient` captures demographics, age/DOB validation, **distinct `diet` / `sleep` / physical activity / stress / substance lifestyle fields**, vitals, allergies, and **non-prechecked separate consents** (`clinical_treatment` and `ai_assisted_analysis` `v2.0`).
- Opening a patient opens the **8-Tab Patient Clinical Profile** (`PatientClinicalProfile`):
  1. `Overview` (demographics, allergies banner, consent status, quick actions, Download Summary PDF)
  2. `Medical History` (absorbed standalone History page: chronic conditions, medications, lifestyle editor, chronological clinical timeline, and `Amend` modal)
  3. `Consultations`
  4. `Treatments & Meds`
  5. `Vitals & Investigations` (ordered tests, `routine`/`urgent`/`immediate` priority badges, numeric results, units, reference ranges)
  6. `Reports & Documents` (magic-byte/script-validated encrypted uploads + `Analyze Report` AI assistant)
  7. `AI Conversations`
  8. `Follow-ups`
- Archiving a patient (`POST /api/doctor/patients/:id/archive`) hides them from active lists and enforces `409 PATIENT_ARCHIVED` on new clinical writes until restored.
- Corrections to historical allergies, medications, conditions, or completed investigation results create immutable `ClinicalAmendment` records preserving original history.

## 3. Consultation Workspace, Autosave & PDF Export
- `ConsultationDetailView` debounces clinical note, chief complaint, and provisional diagnosis drafts every 1.5s using optimistic locking (`expectedVersion` -> `409 CONFLICT_VERSION_MISMATCH` if edited concurrently).
- Doctors promote AI differential cards to `ConfirmedDiagnosis`, save/modify/`Reject` AI treatment plans, order urgent investigations, enter lab results, schedule follow-ups, and download clean multi-page `%PDF-1.4` Consultation & Patient Summary reports distinguishing **Doctor Decisions** vs **Advisory AI Drafts**.

## 4. Dual-Mode AI Assistant & Streaming
- **General Medical Assistant**: patient-free clinical & Electropathy Q&A with SSE token streaming (`Stop`, `Regenerate`, `Copy`), searchable conversation sidebar, persistent categorized feedback (`useful`, `not_helpful`), and `Request Knowledge Improvement`.
- **Patient Consultation Assistant**: de-identified patient context (last vitals, recent labs, last 4 turns), optional attached lab report analysis, human-readable editable Suggested Record Updates (zero raw JSON), and Emergency Red Flag banners.
- **Medical Library Governance**: paginated reference browser (`>15` items supported); `Review Medical References` queue appears **only** when `Doctor.canVerifyReferences === true`.
