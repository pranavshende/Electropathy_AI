# Electropathy AI — Final Product Overview

## 1. Product Purpose & Positioning
Electropathy AI is a **doctor-exclusive Clinical Decision Support System (CDSS) and patient management workspace** paired with an **operational Admin Portal**. It integrates patient charting, longitudinal consultation tracking, hybrid RAG clinical & Electropathy knowledge retrieval, structured differential/treatment drafting, and secure lab report extraction while keeping **clinicians in complete authority** over every medical decision.

## 2. Active Roles (Strictly Enforced)
1. **Doctor (`role: 'doctor'`)**:
   - Registers and manages patients within their own clinical practice (strict BOLA tenant isolation).
   - Conducts consultations with autosaved drafts, AI-assisted differential/treatment drafting, urgent/routine investigation tracking, follow-up scheduling, and PDF summary downloads.
   - Only Doctors explicitly authorized with `Doctor.canVerifyReferences = true` may review, approve, or reject staged Medical Library references.
2. **Administrator (`role: 'admin'`)**:
   - Provisions and verifies Doctor credentials (`autoVerify=false` default), grants/revokes Reference Reviewer authority, suspends compromised accounts (immediately invalidating JWT sessions), and issues single-use 24-hour password recovery links.
   - Uploads medical literature references (`pending_review`), triages Doctor AI feedback & Knowledge Improvement Requests, monitors non-PHI platform adoption & activity analytics, and configures branding/notification defaults.
   - **Strictly blocked** from accessing patient identities, clinical histories, or clinical conversations (`/api/doctor/*`, `/api/admin/patient-cases`, `/api/admin/conversations` return `403`).

## 3. Navigation Architecture
### Doctor Workspace (`6 Primary Items + Profile Menu`)
- **Primary Sidebar**: `Dashboard` · `AI Assistant` · `Patients` · `Consultations` · `Appointments` · `Medical Library`
- **Doctor Profile Menu** (Sidebar Footer / Mobile Drawer): `My Profile`, `Clinic Info`, `Account Security`, `Change Password`, `Language (EN/HI/MR)`, `Appearance (Light/Dark)`, `Sign Out`

### Admin Portal (`6 Primary Items + Profile Menu`)
- **Primary Sidebar**: `Dashboard` · `Doctors` · `Medical Knowledge` · `AI Quality & Feedback` · `Reports` · `Activity & Security`
- **Admin Profile Menu** (Sidebar Footer): `My Profile`, `Branding & Platform Settings`, `Notifications & Privacy`, `Account Security & Password`, `Light/Dark Theme`, `Sign Out`
