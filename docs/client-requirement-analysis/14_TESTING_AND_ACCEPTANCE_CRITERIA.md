# 14 — Testing & Acceptance Criteria

Verification strategy and concrete acceptance tests covering every requirement module, security boundary, AI evaluation benchmark, and runtime resilience scenario.

---

## 1. Multi-Layer Testing Strategy

| Test Layer | Scope & Tools | Exit Threshold |
|---|---|---|
| **1. Unit & Service Tests** | Jest / `tsx` test suites covering `multilingualNlpService`, `patientProfilingService`, `stage1`–`stage6`, `phone.ts`, and `triageStage` logic. | 100% pass across all 12+ test modules; zero TypeScript errors (`tsc`). |
| **2. API & RBAC Integration Tests** | Supertest / HTTP suite testing `/auth`, `/patients`, `/conversations`, `/doctor`, `/assistant`, `/admin`, `/appointments`, `/documents` against live PostgreSQL. | 100% pass; strict `401`/`403` enforcement verified across all 4 roles (`patient`, `assistant`, `practitioner`, `admin`). |
| **3. AI Clinical Accuracy & Safety Eval (`VISION-04`)** | **50-case Doctor-graded benchmark** (20 English, 15 Hindi, 15 Marathi, including mixed Hinglish/Romanized, red flags, hypothetical queries, and missing-data short inputs). | **>= 90% clinical accuracy approval by Dr. Wandhare**; 100% emergency red-flag recall; 0% leakage of unvalidated SPG records (`VISION-03`). |
| **4. End-to-End (E2E) UI Tests** | Playwright browser tests across Desktop (`1440px`) and Mobile (`375px`) verifying Light/Dark themes, `English/हिन्दी/मराठी` dropdown, Voice STT mock, 2-col Doctor sheet, and Prescription flow. | All critical user journeys pass on desktop & mobile viewports. |
| **5. Performance & Load Testing (`VISION-05`)** | k6 / Artillery simulation of **1,000 daily patients (~50 concurrent active users)** across chat, OTP, and Doctor OPD queries. | P95 non-AI API `< 300ms`; P95 AI chat `< 4.5s`; 0% `429` Gemini errors & 0% DB drops. |
| **6. Security & Privacy Audit** | OWASP API checks, privilege escalation attempts, brute-force rate limit checks, prompt-injection probes, cascade chat-delete verification (`FLOW-08`). | Zero P0/Critical vulnerabilities remaining. |

---

## 2. Priority Requirement Acceptance Criteria

* **Doctor Portal & Prescriptions (`DOCTOR-01`, `DOCTOR-03`, `DOCTOR-05`, `UC-02`):**
  * Logging in as `practitioner` (Dr. Wandhare) lands directly on `/doctor` showing New Patient Registrations, Urgent Flags, and Appointments.
  * Selecting any patient displays a single scrollable 2-column summary sheet unifying `PatientCase` + `PatientProfile` + uploaded reports + AI chat brief.
  * Clicking **Accept / Edit / Reject** on a 4-Bottle Protocol creates a persisted `Prescription` record; only Doctor-approved prescriptions/advice appear in the Patient's `My Records` tab.
* **Admin Privacy Isolation (`ADMIN-03`, `ADMIN-05`, `ADMIN-09`):**
  * Non-doctor `admin` receives `403` or masked counts-only fields when querying clinical endpoints and cannot alter symptoms, allergies, medications, or observations.
  * Publishing datasets, deleting profiles, and bulk exporting enter an approval queue requiring Doctor/Super Admin sign-off.
* **Patient Safety & Triage (`FLOW-04`, `FLOW-07`, `FLOW-08`, `VISION-03`):**
  * Sending `"I have a headache"` triggers 2–3 targeted follow-up questions *before* showing remedies or a 4-Bottle Card.
  * Unvalidated 60 SPG formulations never appear in Patient Chat responses or retrieval payloads.
  * One phone login can switch cleanly between `Self`, `Child`, and `Parent` profiles without cross-contaminating age, allergies, or symptoms.
  * Deleting a conversation permanently removes linked `sourceConversationId` facts from the patient's profile and recalculates summary scores.
* **Assistant Role (`UC-06`, `UC-07`):**
  * Assistant can create walk-in patient profiles, upload reports, schedule appointments, and assign cases to Dr. Wandhare, and receives `403` on prescription approval or clinical diagnosis edits.
* **Dataset Ingestion (`ADMIN-06`, `DATA-06`):**
  * Uploading `.xlsx`, `.csv`, `.json`, and `.pdf` batches stages records as `isApproved: false` (`pending_approval`), flags duplicates/errors, and excludes them from live chat until Doctor approval.
