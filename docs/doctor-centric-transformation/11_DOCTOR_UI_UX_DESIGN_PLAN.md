# 11 — Doctor-Centric UI/UX Design Plan

Complete screen architecture, 3-panel Consultation Workspace design, responsive mobile workflow, theme unification, and component reuse plan aligned with the client's UI preferences (`UI-01`, `UI-03`, `UI-06`, `UI-07`, `Section 5`, `Section 14`).

---

## 1. Global Navigation & Visual System

* **Unified Theme Engine (`UI-01`):** Replace the current light-vs-dark mismatch (`AdminPortal.tsx` light vs. `PatientManagementView.tsx` dark) with CSS custom properties (`--bg-app`, `--bg-card`, `--text-primary`, `--border-color`) supporting a global **Light / Dark Toggle** in the top header.
* **Persistent Left Sidebar (`UI-03`):**
  * **Doctor Portal Sidebar (`/doctor`):** `Dashboard`, `Patients`, `Consultations` *(active workspace)*, `Follow-Ups`, `General AI Research`, `Knowledge Base`.
  * **Admin Portal Sidebar (`/admin`):** `Overview`, `Doctor Accounts`, `Dataset Upload & KB`, `AI Prompt Config`, `Outcome Analytics`, `System Health`, `Audit Logs`.
* **Language Switcher (`UI-06`):** Native-name dropdown (`English`, `हिन्दी`, `मराठी`) in the top bar (if multilingual Doctor UI is confirmed by client), persisted to `localStorage` and `PATCH /api/auth/profile`.
* **Official Branding (`UI-02`):** Clinic header, council registration credentials, and printable report footer populated from confirmed client branding assets (removing `"Demo Patient"` and `"Verified Patient"` labels).

---

## 2. Screen Architecture & Reusable Component Mapping

### Screen 1: Clinical Portal Login (`/login`)
* **Reused from:** `LoginModal.tsx` (visual card grid), stripping all patient login/OTP signup/demo patient buttons.
* **Layout:** Clean Doctor & Administrator Sign-In (`Email / Mobile + Password`, plus Doctor registration request if Admin-verified onboarding is enabled).

### Screen 2: Doctor Dashboard (`/doctor`) — Section 5
Designed for rapid clinical action rather than decorative charts, populated 100% from live database queries:
* **Top KPI Strip (Live DB):** `Total Registered Patients`, `Today's Consultations`, `Upcoming Follow-Ups (Today/Week)`, `Pending Consultation Drafts`.
* **Quick Action Bar:** Search Patient (Name / `PAT-ID` / Phone / Symptom), **"+ Add New Patient"** CTA, **"Start New Consultation"** CTA, **"Open AI Knowledge Mode"** CTA.
* **Operational Queues:** `Today's & Recent Consultations`, `Upcoming Follow-Ups`, `Pending Drafts`, and `Recent Patient Activity` (`New patient registrations`, `DOCTOR-01`).

### Screen 3: Doctor-Managed Patient Registration & Unified Profile (`/doctor/patients/:id`) — Sections 6 & 7
* **Registration Form (`PatientIntakeWizard.tsx` refactored):** Non-mandatory fields across 3 collapsible groups: *Basic Info* (Auto ID, Name, Age/DOB, Gender, Contact, Address), *Medical History* (Complaints, Illnesses, Meds, Allergies, Family/Surgical History, Lifestyle), and *Clinical Measurements* (**BP, HR, Temp, SpO2, Height, Weight, Labs**).
* **Patient Clinical Profile (`PatientManagementView.tsx` refactored per `UI-07`):**
  * Replaces the 8-tab dark modal with a **Single Scrollable 2-Column Clinical Summary Sheet**:
    * **Left Column:** Demographics & Consent Status, Active Allergies Alert Banner, Permanent Medical History, Current & Historical Medications, Baseline Lifestyle.
    * **Right Column:** Latest Vitals & Trends, Confirmed Diagnoses, Active Treatment Plans, Uploaded Medical Documents (`FLOW-05`), Longitudinal Medical Timeline, and **Side-by-Side Visit Comparison** (`DOCTOR-09`).

### Screen 4: 3-Panel Clinical Consultation Workspace (`/doctor/consultations/:id`) — Section 14

```
+---------------------------------------------------------------------------------------------------+
| Top Bar: [← Back] | Active Patient: Rahul Sharma (PAT-2026-0042, 26M) | Status: In Progress | [Light/Dark] |
+--------------------------+-------------------------------------------+----------------------------+
| LEFT PANEL (25%)         | CENTER PANEL (45%)                        | RIGHT PANEL (30%)          |
| Patient Information      | AI Clinical Assistant                     | Clinical Documentation     |
|                          | [Consultation Mode | General Knowledge]   |                            |
| • Demographics & Vitals  |                                           | • Consultation Notes       |
| • Allergies (Highlighted)| • Doctor Natural Language Chat            | • Symptoms & Vitals Input  |
| • Medical History        | • AI Clinical Brief & Missing Info        | • Provisional Diagnosis    |
| • Current Medications    | • Targeted Follow-Up Questions            | • Confirmed Diagnosis (*)  |
| • Previous Consultations | • Structured Differential Diagnosis Cards | • Ordered Investigations   |
|   (1-click compare)      | • 10-Part Treatment Draft + Evidence Tags | • Approved Treatment Plan  |
|                          | • 4-Bottle Card (Editable Draft)          |   (Accept / Edit / Reject) |
|                          | • Pending AI Extractions [Confirm/Dismiss]| • Follow-Up Schedule       |
|                          | • Citations & Clinical Warnings           | [Save] [Generate Report]   |
+--------------------------+-------------------------------------------+----------------------------+
```

* **Mobile Responsive Equivalent (`< 1024px`):** Single sticky Patient Header bar + 3-tab horizontal switcher (`Patient Info` | `AI Assistant` | `Documentation & Plan`) with a persistent `[Save Consultation]` action bar—avoiding cramped 3-column squishing on tablets/phones.
* **Component Reuse:**
  * Center Panel reuses `MarkdownMessage.tsx`, `ThinkingTimeline.tsx` (updated to CDSS stages), and chat scroll logic from `ChatHistoryView.tsx`/`AdminAIChatbot.tsx`.
  * Right Panel integrates an interactive, editable version of `FourBottleProtocolCard.tsx` (`DOCTOR-05`, `DOCTOR-06`) alongside evidence-based clinical plan items.
  * Report export upgrades `CaseHistoryList.tsx`'s `window.print()` into a formatted **Consultation Summary & Prescription Report** (`UC-02`).

### Screen 5: Admin Portal (`/admin`)
* Retains `AdminPortal.tsx` operations with Persistent Left Sidebar (`UI-03`), stripped of patient clinical chats/records (`ADMIN-03`, `ADMIN-05`).
* Includes: **Overview & System Health**, **Doctor Account Verification & Management**, **Multi-Format Dataset Upload & Approval Queue** (`ADMIN-06`, `DATA-06`), **CDSS Prompt Configurator** (`ADMIN-07`), **Anonymized Outcome Analytics** (`ADMIN-08`), and **Masked Security Audit Logs**.
