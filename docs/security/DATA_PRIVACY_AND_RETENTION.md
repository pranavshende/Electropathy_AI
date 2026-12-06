# Data Privacy & Retention

## 1. Implemented Technical Privacy Controls
- **Explicit Consent Separation (`ConsentRecord` `v2.0`)**: Separate non-preselected `clinical_treatment` and `ai_assisted_analysis` consents recorded with timestamp, doctor ID (`recordedByDoctorId`), and revocation support (`POST /api/doctor/patients/:id/consents`).
- **Pre-LLM De-Identification**: Outbound Gemini payloads strip patient names, mobile numbers, emails, patient codes, and street addresses via `piiRedactionService.redact()`.
- **Encrypted Medical Document Storage**: Uploaded clinical reports are AES-256 encrypted at rest with per-file IV and SHA-256 checksums (`documentStorageService.ts`) and served with `Cache-Control: no-store`.
- **Non-Destructive Archiving & Immutable Provenance**: Archiving a patient preserves records read-only while blocking new clinical writes (`409`); amendments create audited `ClinicalAmendment` records preserving original entries; AI consultation chats linked to confirmed diagnoses/plans cannot be arbitrarily deleted (`409`).

## 2. Regulatory Notice
- **Important Compliance Boundary**: Automated security and privacy controls implemented in code support confidentiality and integrity safeguards, **but do not constitute legal certification under HIPAA, GDPR, or India's DPDP Act**. Formal legal review, BAAs with external cloud/AI vendors (Render, Supabase, Google Gemini, BlackSMS), organization data-retention schedules, and patient grievance workflows are required prior to regulated clinical deployment.
