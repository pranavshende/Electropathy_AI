# Final Admin Workflows

## 1. Admin Authentication & Non-PHI Privacy Guarantee
- Administrators authenticate via `POST /api/admin/login` + mandatory SMS 2FA OTP (`POST /api/auth/verify-2fa`).
- Zero patient identities, medical histories, or clinical AI chats are accessible to Admin endpoints (`403` enforced).

## 2. Doctors Governance (`Doctors` View)
- **Provision Doctor**: New accounts default to `pending` verification (`autoVerify=false`). Admins can optionally supply an initial password OR generate a 24-hour single-use setup recovery link (`PasswordResetToken` SHA-256 hashed), optionally mark credentials verified, or grant `Reference Reviewer` authority.
- **Lifecycle Controls**: `Verify`, `Suspend` (immediately revokes JWT access & refresh tokens via `tokenVersion`), `Grant/Revoke Reviewer`, `Activity` drawer (strictly aggregate non-PHI counts), and `Send Recovery Link` (replaces plaintext temporary password resets).

## 3. Medical Knowledge Lifecycle (`Medical Knowledge` View)
- Upload `.xlsx`, `.csv`, `.json`, `.txt` references with `title`, `sourceName`, `publicationDate`, `collectionType`, and `documentType`.
- Staged references start `pending_review` (`Awaiting Review`) and remain invisible to Doctor searches until an explicitly authorized `canVerifyReferences` Reviewer approves them.
- Admins filter by `All`, `Awaiting Review`, `Approved`, `Rejected`, `Archived`, search by title/source, view multi-version history, archive active references, or roll back prior versions back into `Awaiting Review`.

## 4. AI Quality & Feedback (`AI Quality & Feedback` View)
- Raw system prompt textareas have been removed from the ordinary Admin UI and replaced with locked clinical safety indicators and structured `PlatformSetting` preferences (`defaultLanguage`, `responseTone`, `citationRequired`, `includeSafetyWarnings`, `maxReferencesPerReply`).
- Admins triage categorized non-PHI Doctor feedback (`open` -> `reviewed` -> `resolved`) and review `KnowledgeImprovementRequest` submissions (`submitted` -> `under_review` -> `resolved`/`rejected`).

## 5. Date-Filtered Reports & Activity Logs
- **Reports**: Filters by `Today`, `7d`, `30d`, `90d`, `Custom`, or `All Time`; CSV export (`GET /api/admin/analytics/export`) shares the exact filtered backend dataset alongside the non-PHI Doctor Activity table.
- **Activity & Security**: Human-readable operational feed with category (`auth`, `doctor`, `knowledge`, `clinical`, `settings`), search, and date filters plus live database readiness indicator.
- **Admin Profile Menu**: Manages My Profile, Branding & Support Contact, Notification/Consent Defaults (all persisted in `PlatformSetting`), Password rotation, and Theme.
