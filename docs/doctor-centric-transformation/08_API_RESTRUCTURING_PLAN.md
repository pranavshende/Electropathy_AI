# 08 — API Restructuring Plan

Complete audit and target specification for every REST endpoint across Authentication, Doctor Patient Management, Consultations, AI CDSS, Knowledge Base, and Administration.

---

## 1. Classification of All Existing Endpoints

| Current Endpoint | Handler | Classification | Rationale & Target Action |
|---|---|---|---|
| `POST /api/auth/login` | `authController.loginWithPassword` | **Modify** | Restrict to verified Doctors & Admins only; remove dev synthetic fallback & hardcoded default password (`SEC-02`); block legacy `patient`/`student` accounts with `403`. |
| `POST /api/auth/send-otp` | `authController.sendOtp` | **Remove / Deprecate** | Patient phone OTP registration removed (`Section 3`). Only re-enable for Doctor MFA if confirmed in client clarification (`CQ-06`). |
| `POST /api/auth/verify-otp` | `authController.verifyOtp` | **Remove** | Removes public patient account creation (`createFromMobile`). |
| `POST /api/auth/reset-password` | `authController.resetPasswordWithOtp` | **Replace** | Replace patient phone-OTP password reset with Doctor/Admin email-or-verified-MFA password reset. |
| `POST /api/auth/profile` | `authController.updateProfile` | **Modify** | Remove `userType` escalation (`practitioner`/`student`/`researcher`); allow Doctor/Admin to update own profile & `preferredLang` only. |
| `GET /api/auth/me` & `POST /api/auth/refresh` & `POST /api/auth/logout` | `authController.*` | **Retain & Harden** | Reject legacy `patient` JWTs inside `authenticate` middleware (`403`); wire automatic refresh in `client/src/services/api.ts`. |
| `POST/GET/PUT /api/patients/*` | `patientController.*` | **Replace** | Remove patient self-service `mobileNumber` filtering (`patientController.ts:41,106`); move to strict Doctor-authorized `/api/doctor/patients/*` enforcing `DoctorPatientAccess`. |
| `GET/POST/PATCH/DELETE /api/conversations/*`, `/chat-init`, `/:id/chat` | `conversationController.*` | **Remove (Patient Access)** | Disable public/patient chat endpoints (`410 Gone`). Preserve legacy archive under read-only Doctor endpoint; move AI copilot to `/api/doctor/ai/*`. |
| `POST /api/admin/login` | `adminController.login` | **Modify** | Remove hardcoded credential fallback (`adminController.ts:46-77`); unify or keep hardened Admin-only login with brute-force rate limit. |
| `GET /api/admin/overview`, `/users`, `/users/:id`, `PATCH /users/:id/status`, `/audit-logs` | `adminController.*` | **Modify** | Remove clinical details from `/users/:id` (`ADMIN-03`); add Doctor verification approval (`PATCH /api/admin/doctors/:id/verify`), System Health, & masked operational analytics. |
| `GET /api/admin/conversations*`, `GET /api/admin/patient-cases*` | `adminController.*` | **Remove from Admin / Move to Doctor** | Violates `ADMIN-03` (non-doctor Admins viewing private patient medical records & chats). |
| `POST /api/admin/chat`, `GET /api/admin/patients/*`, `POST /api/admin/protocol/evaluate` | `adminController.*` | **Move to Doctor Routes** | Clinical decision-support belongs exclusively under `/api/doctor/*` (`requireDoctor`). |
| `GET/PATCH/POST /api/admin/patient-profiles*` | `patientProfileController.*` | **Move to Doctor Routes** | Clinical observation verification & medical history edits belong exclusively to `requireDoctor` (`ADMIN-05`). |
| `GET /api/admin/knowledge`, `/protocol/matrix`, `/dual-table-stats` | `adminController.*` | **Modify / Split** | Admin manages Knowledge Base upload/versioning; Doctor queries verified Knowledge & Dual-Table Evidence inside CDSS. |

---

## 2. Newly Required APIs (Doctor-Exclusive CDSS + Admin Operations)

Every `/api/doctor/*` endpoint enforces `authenticate` + `requireDoctor`, and every `:patientId` or `:consultationId` route executes `verifyDoctorPatientAccess(req.user.doctorId, patientId)`.

### A. Doctor Dashboard & Auth
* `GET /api/doctor/dashboard` — Live DB metrics (`totalPatients`, `todaysConsultations`, `recentConsultations`, `upcomingFollowUps`, `pendingDrafts`, recent activity). Zero hardcoded fallbacks.
* `GET/PATCH /api/doctor/me` — Doctor professional profile, council registration, signature, and language preference.

### B. Doctor-Managed Patient Management
* `GET /api/doctor/patients` — Search by name, auto-generated `patientCode`, phone, or symptom (paginated, scoped by `DoctorPatientAccess`).
* `POST /api/doctor/patients` — Manual registration (Basic Info + optional Medical History + optional baseline Vitals + `ConsentRecord`).
* `GET /api/doctor/patients/:patientId` — Unified Patient Clinical Profile (Demographics, Permanent History, Allergies, Meds, Vitals Timeline, Diagnoses, Treatment Plans, Documents, AI Summaries).
* `PATCH /api/doctor/patients/:patientId` — Non-destructive profile update (writes immutable audit/history diff).
* `POST /api/doctor/patients/:patientId/medical-history` / `/allergies` / `/medications` — Add/update baseline clinical records with Doctor confirmation status.
* `GET /api/doctor/patients/:patientId/timeline` — Chronological longitudinal health timeline.
* `POST /api/doctor/patients/:patientId/documents` & `GET /api/doctor/documents/:docId` — Secure authenticated upload & authorized streaming of lab reports/medical PDFs/images (never exposed as public static URLs).

### C. Consultation, Vitals, Diagnosis & Treatment Approval
* `POST /api/doctor/patients/:patientId/consultations` — Start new consultation (`draft` / `in_progress`).
* `GET /api/doctor/consultations/:consultationId` — Load 3-panel consultation state (Patient context + AI conversation + Clinical docs).
* `PATCH /api/doctor/consultations/:consultationId` — Update symptoms, clinical notes, vitals (`ClinicalObservation`), or consultation status.
* `GET /api/doctor/patients/:patientId/consultations/compare?a=:id1&b=:id2` — Side-by-side visit comparison (`DOCTOR-09`).
* `POST /api/doctor/consultations/:consultationId/confirm-diagnosis` — Record final `ConfirmedDiagnosis` (immutable record, Doctor-only).
* `POST /api/doctor/consultations/:consultationId/treatment-plan` — Accept, Modify, or Reject AI treatment draft and save official `TreatmentPlan` + `TreatmentItems` (with optional modification reason).
* `POST /api/doctor/consultations/:consultationId/investigations` — Record suggested/ordered lab investigations & results.
* `POST /api/doctor/consultations/:consultationId/follow-ups` & `GET /api/doctor/follow-ups` — Schedule and view follow-ups.
* `GET /api/doctor/consultations/:consultationId/report` — Generate structured/printable PDF Consultation Report & Treatment Summary.

### D. Dual-Mode AI Clinical Copilot & Confirmation-Gated Extraction
* `POST /api/doctor/consultations/:consultationId/ai/message` — **Patient Consultation Mode** (strictly scoped to active `patientId`; runs context retrieval + DDx + investigations + safety checks + treatment drafts).
* `POST /api/doctor/consultations/:consultationId/ai/extractions/:extractionId/confirm` (or `/reject`) — Doctor reviews AI-extracted clinical facts before committing to `Symptom`/`Medication`/`Allergy`/`MedicalHistory`.
* `POST /api/doctor/ai/general-knowledge` — **General Knowledge Mode** (zero patient PHI context; medical & Electropathy literature lookup).
* `POST /api/doctor/ai/recommendations/:recId/feedback` — Optional Doctor feedback (`accuracy`, `reason`) for continuous evaluation.

### E. Admin Knowledge Base, Dataset Ingestion & Governance
* `GET /api/admin/doctors` & `PATCH /api/admin/doctors/:id/verify` & `PATCH /api/admin/users/:id/status` — Manage and verify Doctor accounts.
* `POST /api/admin/datasets/upload` — Batch upload (`.xlsx`, `.csv`, `.pdf`, `.json`) into staged `KnowledgeDocument` (`pending_review`).
* `POST /api/admin/datasets/:docId/approve` & `POST /api/admin/datasets/:docId/rollback` — Clinical verification & version rollback (`ADMIN-09`).
* `GET/PUT /api/admin/prompts` — Edit CDSS prompt templates with locked clinical safety preamble (`ADMIN-07`).
* `GET /api/admin/health` & `GET /api/admin/audit-logs` & `GET /api/admin/analytics/outcomes` — Live DB/LLM health, masked audit trail, and anonymized cure/outcome aggregates (`ADMIN-08`).
