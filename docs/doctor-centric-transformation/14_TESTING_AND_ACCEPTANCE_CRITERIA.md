# 14 — Testing & Acceptance Criteria

Verification framework and concrete acceptance gates for validating the Doctor-Exclusive Clinical Decision Support transformation before production release.

---

## 1. Test Categories & Exit Criteria

| Category | Test Focus | Required Exit Criteria |
|---|---|---|
| **1. Patient Access Decommissioning** | Verify `LoginModal`, `/auth/*`, `/conversations/*`, legacy `role: 'patient'`/`'student'` JWTs | Zero patient routes render; legacy patient/student credentials & tokens return `403 Forbidden`; 0 patient self-service endpoints active. |
| **2. Authorization & RBAC Isolation** | Test `doctor`, `admin`, and cross-doctor access across all endpoints | `admin` receives `403` on clinical endpoints (`/api/doctor/*`); `doctor` receives `403` on `/api/admin/doctors/verify`; doctors without `DoctorPatientAccess` cannot read/edit unauthorized patients. |
| **3. Cross-Patient AI Isolation** | Switch rapidly between Patient A and Patient B during active consultations and General Knowledge Mode | Center AI panel clears & loads strictly active patient context; General Knowledge Mode receives zero patient PHI; prompt logs show zero Patient A facts in Patient B queries. |
| **4. Non-Destructive Data Migration** | Dry-run migration script on snapshot of existing `users`, `patient_cases`, `patient_profiles`, `conversations` | 100% row-count parity for medical records and historical chats; zero orphaned clinical items; all legacy records visible under Dr. Wandhare's Doctor Dashboard. |
| **5. Clinical Documentation & Approval Flow** | Create patient with vitals (`BP/HR/Temp/SpO2`), run AI consultation, review DDx, confirm extraction, approve Diagnosis & Treatment Plan | AI recommendations stay `ai_draft` until Doctor saves; AI-extracted facts require Doctor click before entering permanent history; follow-up visit preserves Visit #1 immutably. |
| **6. RAG Citation & Hallucination Testing (`VISION-04`)** | 30–50 representative clinical cases (DDx, investigations, Electropathy protocols, missing info, emergency red flags) | `100%` emergency red-flag detection; zero fabricated citations (`CitationValidator` catches unretrieved IDs); zero arbitrary diagnostic %; explicit abstention when KB lacks evidence; `>= 90%` Doctor sign-off. |
| **7. PII Redaction & Security** | Inspect outbound Gemini HTTP payloads, rate limiters, audit logs, and uploaded document URLs | Zero patient names, mobile numbers, emails, or addresses in outbound LLM payloads; unauthenticated document URLs blocked; brute-force login throttled after threshold; all clinical actions audit-logged. |
| **8. UI Responsiveness & Scale (`VISION-05`)** | Desktop (`1440px` 3-panel) & Mobile (`375px` tabbed workspace); simulated load of 1,000 consultations/day | Clean 3-panel layout on desktop & 3-tab switch on mobile; Light/Dark toggle works across every screen; zero `429` or DB outage fallbacks under target load. |
