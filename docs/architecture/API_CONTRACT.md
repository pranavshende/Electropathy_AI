# REST & Streaming API Contract

## 1. Authentication (`/api/auth`)
| Endpoint | Method | Access | Purpose |
| :--- | :---: | :--- | :--- |
| `/api/auth/login` | `POST` | Public | Doctor password check + 2FA OTP dispatch (pending doctors allowed to login; clinical APIs return `403`) |
| `/api/auth/verify-2fa` | `POST` | Public | 6-digit OTP verification -> JWT access + refresh tokens (`tokenVersion` embedded) |
| `/api/auth/complete-password-reset` | `POST` | Public | Consumes single-use SHA-256 `PasswordResetToken`, hashes new password, increments `tokenVersion` |
| `/api/auth/refresh` | `POST` | Token | Rotates refresh token; rejects reuse and mismatched `tokenVersion` (`401`) |
| `/api/auth/change-password` | `POST` | Auth | Changes password, revokes prior sessions, issues fresh rotated tokens |
| `/api/auth/me` & `/api/auth/profile` | `GET`/`POST` | Auth | Returns or updates non-privilege profile fields |
| `/api/auth/logout` | `POST` | Auth | Revokes refresh token and increments `tokenVersion` |

## 2. Doctor Clinical Endpoints (`/api/doctor`)
| Endpoint | Method | Gate | Purpose |
| :--- | :---: | :--- | :--- |
| `/api/doctor/dashboard` | `GET` | Verified Doctor | Practice KPIs, recent patients, consultations, AI chats |
| `/api/doctor/patients` | `GET`/`POST` | Verified Doctor | Paginated Active/Archived search; registers patient w/ separate consents (`v2.0`) |
| `/api/doctor/patients/:id` | `GET`/`PATCH` | Assigned Doctor | Full 8-tab profile load; profile edits (blocks archived writes with `409`) |
| `/api/doctor/patients/:id/archive` & `/restore` | `POST` | Assigned Doctor | Non-destructive patient archive/restore |
| `/api/doctor/patients/:id/consents` | `POST` | Assigned Doctor | Records or revokes `clinical_treatment` / `ai_assisted_analysis` consent |
| `/api/doctor/patients/:id/amendments` | `POST` | Assigned Doctor | Creates audited `ClinicalAmendment` preserving original record |
| `/api/doctor/patients/:id/lifestyle` | `POST` | Assigned Doctor | Saves structured diet, sleep, physical activity, stress, substance history |
| `/api/doctor/patients/:id/documents` | `POST` | Assigned Doctor | Magic-byte & PDF script validated encrypted upload |
| `/api/doctor/documents/:docId/analyze` | `POST` | Assigned Doctor | Consent-gated AI lab report extraction draft (clinician review required) |
| `/api/doctor/patients/:id/report?format=pdf\|json` | `GET` | Assigned Doctor | Patient clinical summary JSON or `%PDF-1.4` download |
| `/api/doctor/consultations/:id` | `GET`/`PATCH` | Assigned Doctor | Saves/autosaves draft with `expectedVersion` (`409 CONFLICT_VERSION_MISMATCH`) |
| `/api/doctor/consultations/:id/treatment-plan` | `POST` | Assigned Doctor | Saves `doctor_approved`, `doctor_modified`, or `rejected` (empty items allowed on reject) |
| `/api/doctor/consultations/:id/investigations/:invId` | `PATCH` | Assigned Doctor | Updates urgency, results, units, range (immutable amendment if already completed) |
| `/api/doctor/consultations/:id/report?format=pdf\|json` | `GET` | Assigned Doctor | Consultation report JSON or `%PDF-1.4` download |
| `/api/doctor/ai/general-knowledge` & `/stream` | `POST` | Verified Doctor | General clinical/Electropathy Q&A JSON or SSE (`started`, `reference`, `content`, `completed`) |
| `/api/doctor/consultations/:id/ai/message/stream` | `POST` | Assigned Doctor | Context-isolated SSE clinical consultation assistant with optional attached report |
| `/api/doctor/ai/feedback` | `POST` | Verified Doctor | Persists categorized Doctor feedback (`AIRecommendation`) |
| `/api/doctor/knowledge-requests` | `GET`/`POST` | Verified Doctor | Submits & tracks `KnowledgeImprovementRequest` |
| `/api/doctor/medical-library` | `GET` | Verified Doctor | Paginated search over approved references |
| `/api/doctor/knowledge/pending` & `/:docId/verify` | `GET`/`POST` | **Reviewer Only** | Requires `Doctor.canVerifyReferences === true` (`403` otherwise) |

## 3. Admin Governance Endpoints (`/api/admin`)
| Endpoint | Method | Purpose |
| :--- | :---: | :--- |
| `/api/admin/overview` | `GET` | Operational KPIs (zero patient PII) |
| `/api/admin/doctors`, `/:id/verify`, `/:id/reviewer`, `/:id/activity` | `GET`/`POST`/`PATCH` | Non-auto-verified provisioning, status, reviewer toggle, non-PHI activity metrics |
| `/api/admin/doctors/:id/reset-password` | `POST` | Issues single-use 24h recovery link + revokes active sessions |
| `/api/admin/datasets`, `/upload`, `/:docId/versions`, `/:docId/rollback`, `/:docId/archive` | `GET`/`POST`/`PATCH` | Reference staging, metadata filters, version history & rollback |
| `/api/admin/ai/feedback`, `/ai/feedback/:id`, `/knowledge-requests*` | `GET`/`PATCH` | Triage sanitized feedback & doctor knowledge requests |
| `/api/admin/settings` | `GET`/`PUT` | Persisted `ai_quality_preferences`, `platform_branding`, `notification_defaults` |
| `/api/admin/analytics/outcomes` & `/analytics/export` | `GET` | Synchronized date-filtered (`today`/`7d`/`30d`/`90d`/`custom`/`all`) JSON + CSV |
| `/api/admin/audit-logs` | `GET` | Filterable (`search`, `category`, `actorId`, `dateFrom`, `dateTo`) masked activity log |
