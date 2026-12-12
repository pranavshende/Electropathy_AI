# Electropathy AI — Client Presentation & Live Demo Walkthrough

This guide provides a structured, step-by-step walkthrough of **both the Doctor Portal and the Admin Portal** for a live client presentation. Every step uses verified workflows, live database data, and the pre-seeded full-fledged test patient.

---

## 1. Pre-Demo Checklist & Credentials

Before starting the meeting:
1. Ensure **Backend** (`server`) and **Frontend** (`client`) are running.
2. Point to the **Topbar System Services Status** (`Backend: Active`, `Database: Active`, `RAG Model: Active`) visible on every screen to demonstrate real-time infrastructure health.
3. Demonstrate the **Language Switcher** (`EN` / `हिं` / `मरा`) and **Dark/Light Theme Toggle** in the top bar.

### Demo Sign-In Credentials
| Portal | Identifier | Password | Notes |
| :--- | :--- | :--- | :--- |
| **Doctor Login** | Mobile: `9823888801` | `Password@1234` | Verified Practitioner (`Dr. Test Practitioner`) |
| **Admin Login** | Email: `admin@electropathy.ai` (or Mobile: `9999999999`) | `Admin@Electropathy2026!` | System Administrator |

> **2FA Note:** Both logins use 2-Step Verification (Password → 6-digit OTP). In local/dev mode, `devOtp` is displayed in the UI for instant demo sign-in.

---

## 2. Part 1 — Doctor Portal Walkthrough (~12–15 Minutes)

Sign in on the **Doctor Login** tab using `9823888801` / `Password@1234` and enter the 2FA OTP.

### Step 1: Doctor Dashboard (`Overview`)
- **What to show:**
  - Live clinic KPIs (Active Patients, Consultations, Upcoming Follow-Ups, Unread Notifications).
  - Sticky left sidebar (`ClinicalSidebar`) that stays fixed while scrolling the main panel, plus the sticky topbar showing **Backend / Database / RAG Model** live status.
- **Talking point:** *"Doctors get an immediate daily clinical command center without clutter or administrative noise."*

### Step 2: Patient Directory & Full Clinical Chart (`Patients`)
- **What to show:**
  - Open the pre-seeded full-fledged test patient: **`Aarav Rajesh Sharma` (`PAT-2026-0106`)**.
  - Walk through each tab inside the Patient Profile:
    - **Demographics & Consents:** Age `42`, Male, Pune, Clinical & AI-assisted analysis consents granted.
    - **Vitals & Labs:** `BP 138/86`, `HR 84`, `Temp 37.1°C`, `SpO2 98%`, `BMI 25.0`, plus lab markers (`HbA1c 7.1%`, `FBS 134 mg/dL`, `Hb 13.4 g/dL`, `SGPT 38 U/L`).
    - **Confirmed Symptoms (4):** Epigastric burning & sour belching (`3 weeks`), post-prandial bloating, fatigue, and mild occipital headache.
    - **Medical History & Medications:** Type 2 Diabetes (`Metformin 500 mg BD`), Mild Hypertension, `Pantoprazole 40 mg OD`.
    - **Allergies:** `Penicillin` (moderate urticarial rash) — highlighted clearly for safety.
    - **Lifestyle & Timeline:** Diet, sleep, sedentary job, stress factors, and chronological profile history.
    - **Encrypted Documents:** Show ability to upload and securely stream patient PDFs/images.
- **Talking point:** *"Every patient record is strictly isolated to the treating Doctor—even Clinic Admins cannot view individual patient charts."*

### Step 3: Active Consultation & AI Clinical Copilot (`Consultations` / `AI Assistant`)
- **What to show:**
  1. Open `Aarav Rajesh Sharma`'s active consultation.
  2. Click **AI Clinical Assistant** (or open `AI Assistant` → Patient Consultation Mode).
  3. Ask a clinical query (e.g., *"Evaluate epigastric burning and bloating with Type 2 Diabetes and mild HTN; suggest safe Electropathy and evidence-based options"*).
  4. Highlight the **4 key AI safety & clinical features** in the response:
     - **Zero-PII Redaction:** Patient name, phone, and email are stripped before calling the LLM.
     - **Grounded Differential Diagnoses (`ai_draft`):** Shows supporting/opposing findings, suggested investigations, and **verified citations** (zero fabricated `%` confidence scores).
     - **10-Part Treatment Draft & 4-Bottle Electropathy Protocol:** Displays dual-table convergence (`S1`, `C15`, etc.), dilutions, and **automatic safety gates** (e.g., Red Electricity `R.E.` is automatically blocked in severe HTN `>= 160/100`, pregnancy, or high fever; pediatric `< 12y` enforces `D3–D4`).
     - **Confirmation-Gated Extractions:** Any newly detected symptom/allergy/medication is staged as `Pending`—it never mutates the permanent chart until the Doctor clicks **Confirm**.
  5. Show **Multilingual Chatbot** capability: Switch to **हिन्दी** or **मराठी** (or type directly in Hindi/Marathi) and show the Copilot responding in Devanagari.
  6. Show **Confirm Diagnosis** (creates an immutable confirmed diagnosis) and **Consultation Report** generation.

### Step 4: General Knowledge Mode (Zero-PHI Reference Chat)
- **What to show:**
  - Switch the AI Assistant to **General Knowledge Mode**.
  - Ask: *"Explain the clinical scope of Scrofoloso 1 (S1) and when Red Electricity (R.E.) is contraindicated."*
  - Point out real-time **SSE token streaming**, retrieved **Class I / Class II-A** citations, and clean abstention on out-of-scope/nonsense queries.

### Step 5: Investigations, Follow-Ups & Medical Library
- **What to show:**
  - **Consultations → Investigations:** Show completed (`HbA1c & Fasting Blood Glucose`) vs ordered (`CBC & LFT`) tests.
  - **Appointments / Follow-Ups:** Show the scheduled 7-day follow-up for `Aarav Rajesh Sharma`.
  - **Medical Library:** Search across the **8 verified clinical & Electropathy collections** (`337` verified pgvector-indexed chunks).
  - **Doctor Settings:** Show language preference (`EN / HI / MR`), theme, and profile management.

---

## 3. Part 2 — Admin Portal Walkthrough (~8–10 Minutes)

Sign out of the Doctor Portal and sign in on the **Admin Login** tab using `admin@electropathy.ai` / `Admin@Electropathy2026!` + 2FA OTP.

### Step 1: Admin Dashboard (`Overview`)
- **What to show:**
  - Aggregate clinic KPIs: Total/Verified/Pending Doctors, Active Accounts, Aggregate Patient & Consultation counts (strictly non-PII), Approved References.
  - Topbar **Service Status Bar** (`Backend`, `Database`, `RAG Model`) + **System Health**.
- **Talking point:** *"Admins see operational clinic health and aggregates—zero individual patient names, notes, or clinical conversations."*

### Step 2: Doctor Onboarding & Governance (`Doctors`)
- **What to show:**
  - List of Doctors with verification status (`verified` / `pending` / `suspended`).
  - Demonstrate **Provision New Doctor**, **Verify / Suspend**, **Grant Reference Reviewer Permission** (`canVerifyReferences`), and **Password Recovery Reset**.

### Step 3: Medical Library & Dataset Ingestion (`Medical Library`)
- **What to show:**
  - Multi-format dataset upload (`JSON`, `TXT`, `MD`, `CSV`, `XLSX`) staged strictly as `pending_review` (never live until reviewed by an authorized Doctor reviewer).
  - **8-Collection Seeding**, **Version History**, **Rollback**, and **Archive/Restore** controls.
  - Point out that historical unvalidated SPG entries remain safely quarantined as `pending_review`.

### Step 4: AI Quality & Prompt Governance (`AI Quality`)
- **What to show:**
  - Global AI preferences (detail level, max citations per reply, strict citation enforcement).
  - System prompt editor with **locked clinical safety preamble** and **version rollback**.
  - Doctor-submitted **AI Feedback** and **Knowledge Improvement Requests**.

### Step 5: Anonymized Outcome Analytics & Audit Logs (`Reports` & `Activity`)
- **What to show:**
  - **Reports:** De-identified outcome analytics across diagnoses/treatments + **CSV Export**.
  - **Activity:** Immutable security & governance audit trail (2FA logins, doctor verifications, dataset uploads, prompt updates, account status changes).

---

## 4. Key Takeaways to Emphasize in Closing
1. **Clinical Safety First:** Deterministic Stage 3–6 guardrails (`SpO2 < 90%`, `BP >= 180/100`, `R.E.` blocks, pediatric dilutions, allergy alerts) protect patients independently of the LLM.
2. **Zero Hallucinated Citations:** Hybrid RAG (`pgvector` + English/Devanagari FTS) with strict post-generation citation validation and nonsense abstention.
3. **Strict Privacy & Role Isolation:** Zero-PHI redaction before external AI calls; Admins cannot access patient records.
4. **Full Multilingual Readiness:** End-to-end **English, Hindi (हिन्दी), and Marathi (मराठी)** across the UI and AI Copilot.
