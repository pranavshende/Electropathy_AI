# 05 — Doctor & Patient Clinical Workflows

End-to-end operational workflows for the Doctor-Exclusive Electropathy AI Clinical Decision Support System (CDSS), covering authentication, patient registration, AI-assisted consultation, diagnosis/treatment approval, follow-ups, and administration.

---

## 1. Doctor & Admin Authentication Workflow

```mermaid
sequenceDiagram
    actor User as Doctor / Admin
    participant UI as Clinical Login Portal
    participant API as Auth API (/api/auth)
    participant DB as PostgreSQL (users + doctors)

    User->>UI: Enter Credentials (Email/Phone + Password)
    UI->>API: POST /api/auth/login
    API->>DB: Verify User & Account Status
    alt Role is patient or student or Unverified
        API-->>UI: 403 Forbidden (Authorized clinicians only)
    else Verified Doctor or Admin
        API->>DB: Store hashed RefreshToken + AuditLog
        API-->>UI: 200 OK (AccessToken + RefreshToken + Role)
        alt Role == doctor
            UI->>User: Redirect to Doctor Dashboard (/doctor)
        else Role == admin
            UI->>User: Redirect to Admin Portal (/admin)
        end
    end
```

---

## 2. Doctor-Managed Patient Registration & Consent Flow

1. Doctor clicks **"+ Add New Patient"** from the **Doctor Dashboard** (`DoctorDashboard`) or **Patient Directory**.
2. Enters Basic Information (auto-generated `PAT-YYYY-XXXX` Patient ID, Full Name, Age/DOB, optional Gender, Contact, Address), optional baseline Medical History (existing conditions, allergies, current/past meds, family/surgical history, lifestyle), optional **Clinical Measurements** (BP, Heart Rate, Temp, SpO2, Height, Weight, Labs), and records **Patient Consent** (`ConsentRecord`).
3. Only minimal identifying fields (e.g., Full Name + Age/DOB or Contact) are required—doctors are not blocked by mandatory non-applicable fields.
4. System creates `Patient` + `DoctorPatientAccess` + initial `PatientMedicalHistory` / `ClinicalObservation` + Audit Log, then routes directly to the **Patient Clinical Profile** or **"Start Consultation"**.

```mermaid
flowchart LR
    D1["Doctor Clicks Add Patient"] --> D2["Generate Auto ID (PAT-2026-XXXX)"]
    D2 --> D3["Enter Basic Info + Optional History + Vitals + Consent"]
    D3 --> D4["POST /api/doctor/patients"]
    D4 --> D5["Create Patient + DoctorPatientAccess + Baseline Timeline"]
    D5 --> D6["Open Patient Clinical Profile or Start New Consultation"]
```

---

## 3. Patient-Specific AI Consultation Workflow (18-Step Clinical Loop)

Directly implements Section 8 of the Revised Client Requirements:

```mermaid
flowchart TD
    S1["1. Doctor Logs In -> Doctor Dashboard"] --> S2["2. Select Existing Patient or Register New Patient"]
    S2 --> S3["3. Review Unified Patient History & Longitudinal Timeline"]
    S3 --> S4["4. Click 'Start New Consultation' (Binds DoctorID + PatientID + ConsultationID)"]
    S4 --> S5["5. Enter Symptoms, Duration, Vitals & Observations (Free Text or Structured)"]
    S5 --> S6["6. AI Retrieves Authorized Patient Context Only (Zero Cross-Patient Data)"]
    S6 --> S7["7. Hybrid RAG Searches 8 Verified Knowledge Collections"]
    S7 --> S8{"8. Clinically Critical Info Missing?"}
    S8 -- "Yes" --> S9["9. AI Asks Doctor Targeted Follow-Up Questions"]
    S9 --> S10["10. Doctor Supplies Additional Clinical Findings"]
    S10 --> S7
    S8 -- "No / Sufficient" --> S11["11. AI Generates Structured Differential Diagnoses + Reasoning"]
    S11 --> S12["12. AI Suggests Investigations & Emergency Red Flags (If Present)"]
    S12 --> S13["13. AI Retrieves Treatment Options (Evidence-Based vs Electropathy) as DRAFT"]
    S13 --> S14["14. Doctor Reviews AI-Extracted Facts -> Confirm or Reject Staging Updates"]
    S14 --> S15["15. Doctor Reviews, Edits, Approves or Rejects Diagnosis & Treatment Plan"]
    S15 --> S16["16. Record Final ConfirmedDiagnosis, Approved TreatmentPlan & Follow-Up Date"]
    S16 --> S17["17. Save Consultation + Generate Printable Patient Report + Audit Log"]
```

### Strict Cross-Patient & Clinical Authority Rules
* Every AI message is tied strictly to `(doctorId, patientId, consultationId)`. Switching patients clears/reloads the Center AI panel from that patient's DB records—**never** sharing in-memory context across patients.
* **Two Copilot Modes:**
  * **Patient Consultation Mode:** Grounded in the selected patient's medical profile, vitals, allergies, and medications.
  * **General Knowledge Mode:** Stateless research mode for general medical or Electropathy queries with **zero** patient PHI attached.
* **Doctor Confirmation Gate:** Any structured symptom, allergy, medication, or lab value extracted by AI from the chat appears in a confirmation banner (*"1 allergy & 2 symptoms detected — Confirm to add to Patient Record?"*) and is **never** written silently to permanent patient history.

---

## 4. Longitudinal Progress & Follow-Up Workflow

1. When the patient returns for Visit #2, the Doctor opens the **Doctor Dashboard** $\to$ **Upcoming Follow-Ups** (or searches the patient).
2. The **Left Panel** of the Consultation Workspace displays Visit #1's **Confirmed Diagnosis**, **Approved Treatment Plan**, **Baseline Vitals**, and **Clinical Timeline**.
3. The Doctor enters updated vitals and symptom progress (and optionally marks clinical outcome: `Improved`, `Resolved`, `Unchanged`, `Worsened` for longitudinal tracking and `ADMIN-08` anonymized analytics).
4. Historical consultations, diagnoses, and treatment plans remain **immutable** (never overwritten); Visit #2 creates a new `Consultation` entry appended chronologically to the patient's timeline, enabling **Side-by-Side Visit Comparison** (`DOCTOR-09`).

---

## 5. Administrator Workflow (Non-Clinical Operations)

1. Admin logs into `/admin` (`role === 'admin'`).
2. Reviews **Doctor Accounts** (verify credentials, approve pending doctor accounts if enabled, activate/deactivate accounts).
3. Uploads & validates **Medical & Electropathy Datasets** (`.xlsx`, `.csv`, `.pdf`, `.json`) into the 8 knowledge collections (`ADMIN-06`, `DATA-06`) as `pending_clinical_review` drafts—never bypassing Doctor/clinical approval before going live (`ADMIN-09`).
4. Monitors **System Health** (PostgreSQL, LLM API latency/quota, error logs), **Security Audit Trails** (redacted of clinical symptom text per `ADMIN-03`), and **Anonymized Outcome Aggregates**.
