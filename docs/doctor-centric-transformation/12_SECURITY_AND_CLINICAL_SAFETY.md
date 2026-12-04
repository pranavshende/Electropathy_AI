# 12 — Clinical Security, Privacy & Regulatory Safety Assessment

Security, privacy, data-governance, and clinical-safety evaluation aligned with Indian healthcare privacy norms (Digital Personal Data Protection Act / ABDM principles), practitioner-only access, and external AI data protection. *(Zero secrets or raw credentials are disclosed.)*

---

## 1. Security Audit Summary & Remediation Requirements

| Domain | Current Vulnerability / Gap | Target Security Control (Doctor-Exclusive CDSS) |
|---|---|---|
| **Authentication & Passwords** | `authController.ts:202,249-269` & `adminController.ts:46-77` contain hardcoded fallback passwords & dev bypasses; `tokenService.ts:7-8` has default JWT secret strings. | Remove all fallback passwords & dev bypasses; fail fast on missing `JWT_SECRET`/`JWT_REFRESH_SECRET`; enforce bcrypt (`>=12` rounds) & account lockout (`10 failed attempts / 15m`). |
| **Role-Based Access Control (RBAC)** | Legacy `role: 'patient'` & `student` exist; `userService.ts:174-175` allows self-escalation to `practitioner`; `adminMiddleware` exposes clinical records to non-doctor Admins. | Strictly allow `doctor` and `admin` roles only; reject any legacy `patient` token (`403`); require Admin verification (`Doctor.verificationStatus === 'verified'`) before Doctor login; separate `requireDoctor` from `requireAdmin`. |
| **Patient-Level Access Isolation** | `AdminAIChatbot` shares one `messages[]` array across patients; `PatientCase` filters only by `practitionerId` without `DoctorPatientAccess`. | Every `/api/doctor/patients/:id/*` & `/consultations/:id/*` endpoint verifies `DoctorPatientAccess`; AI conversations bind immutably to `(doctorId, patientId, consultationId)`. |
| **Third-Party AI Provider Data Handling** | `adminChatService.ts:83-85` sends raw `patientName` and `contactNumber` directly to Google's external Gemini REST API! | Implement **PII Redaction Layer (`Section 17`)**: strip `fullName`, `phone`, `email`, `address`, and `patientCode` from every outbound LLM prompt, replacing with anonymized context (`Age 45, Male, Allergies: [...]`). Confirm with client if on-premise LLM is preferred over redacted cloud Gemini (`CQ-06`). |
| **Encryption in Transit & At Rest** | Local dev runs HTTP; Postgres SSL/encryption at rest depends on host config; `PatientDocument` storage not yet implemented. | Enforce TLS 1.3 (`HTTPS`) via reverse proxy (Nginx/Caddy); enable PostgreSQL disk encryption / column-level encryption for sensitive PII if on-premise; store uploaded `MedicalDocuments` outside webroot using randomized UUIDs streamed only via authorized endpoints. |
| **Prompt Injection & AI Output Validation** | `geminiService.ts:37-42` only strips ASCII control characters; LLM output is not validated against retrieved sources. | Delimit untrusted inputs (`<CLINICAL_INPUT>`); add injection detection; run **Citation & Remedy Code Validator** ensuring LLM outputs only cite retrieved chunks and never fabricate dosages or confirmed diagnoses. |
| **Rate Limiting & CORS** | `rateLimiter.ts` limits only OTP at `100 req/15m`; `/login` and `/chat` unthrottled; `index.ts:18` sets `cors({ origin: '*' })`. | Restrict CORS to explicit `ALLOWED_ORIGINS`; enforce strict rate limits on `/auth/login` (`10/15m`), `/admin/login` (`5/15m`), and AI endpoints (`60/15m` per doctor). |
| **Logging & Audit Trails** | `smsService.ts:42-45` logs plaintext OTPs; `auditService.ts` lacks in-memory buffering during DB outage and does not mask clinical PII from Admin logs. | Never log OTPs, tokens, or patient clinical text to stdout; log all `VIEW_PATIENT`, `UPDATE_PATIENT`, `CONFIRM_DIAGNOSIS`, `APPROVE_TREATMENT`, `UPLOAD_DOCUMENT`, `EXPORT_REPORT` events with actor ID, IP, and timestamp. |
| **Consent, Retention & Backups** | `PatientProfile.consentStatus` defaults to `'consented'` automatically without recorded consent. | Record explicit `ConsentRecord` (Doctor records patient verbal/written consent for digital clinical record & AI-assisted support); implement encrypted automated daily backups (`pg_dump` + document archive) and defined retention/erasure workflows. |

---

## 2. Clinical & Regulatory Governance Requirements (Pre-Production Review)

Before deploying to real patients/clinic OPD (`Phase 7`), obtain expert clinical & legal sign-off on:
1. **Professional Scope & CDSS Classification:** Ensure all UI banners, consultation reports, and prompts explicitly classify Electropathy AI as a **Clinical Decision Support reference tool** assisting the licensed practitioner—not a Software as a Medical Device (SaMD) autonomous diagnostician.
2. **Evidence Segregation:** Enforce visible UI separation between **Established Medical Clinical Guidelines** (`Class I`) and **Traditional / Practitioner-Curated Electropathy Remedies** (`Class II`), with unvalidated historical texts clearly marked `Unvalidated`.
3. **Emergency Interception Protocol:** Verify red-flag trigger rules and escalation messages with Dr. Wandhare so urgent presentations always prioritize emergency medical intervention.
4. **Indian Healthcare Privacy Alignment:** Confirm consent wording, local/India data residency (`DPDP Act 2023` & Telemedicine/EHR guidelines), and medical record retention duration (minimum statutory retention for adult/pediatric clinical records).
