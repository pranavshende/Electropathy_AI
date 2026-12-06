# Threat Model & OWASP Audit

## 1. Key Threats & Mitigations Verified
| Threat / OWASP Risk | Control Implemented | Verification Result |
| :--- | :--- | :--- |
| **Broken Object Level Authorization (A01)** | `verifyDoctorPatientAccess` / `doctorId` scoping on every Patient, Consultation, Appointment, Document & AI Chat query | `403` enforced across Doctor A/B in `phase2`, `phase3`, `phase4`, `redesignE2ETest` |
| **Privilege Escalation / Horizontal Trust (A01)** | Ordinary Doctors receive `403` on Reference Verification; Admins receive `403` on patient clinical endpoints; `discontinued` roles receive `403`/`410` | Verified in `phase1`, `phase5RagTest`, `playwrightUiE2ETest` |
| **Session Fixation & Stale JWTs After Suspension/Reset (A07)** | `User.tokenVersion` validated on every request (`401 SESSION_REVOKED`) & incremented on logout, suspension, password change, or admin reset link | Verified in `redesignE2ETest` & `securityAndRecoveryTest` |
| **Plaintext Admin Recovery Password (A07)** | Replaced static temp passwords with 24h single-use SHA-256 hashed `PasswordResetToken` + replay block | Verified in `securityAndRecoveryTest` (`200` first use, `400` replay) |
| **SQL Injection (A03)** | Parameterized Prisma ORM + sanitized `pgvector` binding | 3 SQLi payloads tested across 3 search endpoints -> `200 OK`, zero errors |
| **Malicious File / Scripted PDF Uploads (A04/A05)** | `validateMedicalFileSignature` checks magic bytes, blocks PE (`MZ`), `ELF`, `ZIP`, path traversal, and `/JavaScript`, `/JS`, `/Launch`, `/OpenAction`, `/AA` in PDFs | Disguised `.exe` as `.pdf` rejected (`400`); scripted `/JavaScript` PDF rejected (`400`) |
| **Prompt Injection & PII Exposure (LLM01/LLM06)** | `sanitizeInput` + `piiRedactionService` strips identifiers before Gemini calls; locked clinical rules cannot be overridden | Injection probe passed cleanly without system prompt leak (`securityAndRecoveryTest`) |
| **CORS & Security Headers (A05)** | Origin allowlist + `exposedHeaders: ['Content-Disposition', 'X-Request-Id']` + `helmet()` (`X-Content-Type-Options: nosniff`) | Verified preflight & headers (`securityAndRecoveryTest`) |
