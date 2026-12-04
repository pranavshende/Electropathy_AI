# 09 — AI Clinical Decision Support System (CDSS) Design

Redesign of the existing chatbot (`patientChatService.ts`, `adminChatService.ts`, `patientProfilingService.ts`) into a **Doctor-Facing Clinical Decision Support Copilot** supporting Differential Diagnosis, Evidence-Grounded Treatment Exploration, Dual-Mode Conversations, and Confirmation-Gated Clinical Extraction.

---

## 1. AI Consultation Processing Pipeline

```mermaid
flowchart TD
    Q["Doctor Clinical Query / Findings"] --> Mode{"Chatbot Mode?"}
    Mode -- "General Knowledge Mode" --> GenCtx["Stateless Context (Zero Patient PHI)"]
    Mode -- "Patient Consultation Mode" --> PatCtx["Load Verified Patient Context (History, Vitals, Allergies, Meds, Prior Visits)"]

    PatCtx --> Redact["PII Redaction Gate (Strip Name/Phone/Address)"]
    Redact --> NLP["Multilingual Clinical NLP & Entity Normalization (EN/HI/MR)"]
    GenCtx --> NLP

    NLP --> RAG["Hybrid RAG Search across 8 Verified Knowledge Collections + Rerank"]
    RAG --> Urgency{"Emergency Red Flags Detected?"}
    Urgency -- "Yes" --> Warn["Inject Prominent Urgent Clinical Warning"]
    Urgency -- "No" --> InfoCheck{"Clinically Critical Details Missing?"}
    Warn --> InfoCheck

    InfoCheck -- "Insufficient Info" --> FollowUp["Generate Targeted Follow-Up Questions (Do NOT Guess)"]
    InfoCheck -- "Sufficient" --> DDx["Structured Differential Diagnosis Engine (No Arbitrary %)"]
    DDx --> Treat["10-Part Treatment Advisor (Evidence-Based vs Electropathy Draft)"]

    FollowUp --> CiteCheck["Citation Validator & Safety Check"]
    Treat --> CiteCheck
    CiteCheck --> Extract["Extract New Symptoms/Meds/Labs -> Pending Doctor Confirmation"]
    Extract --> Render["Render in Center Panel (Draft Only Until Doctor Approves)"]
```

---

## 2. Two Chatbot Modes (Evaluation & Architecture)

| Mode | Purpose | Patient PHI Scope | Recommendation |
|---|---|---|---|
| **1. Patient Consultation Mode** | Assists the Doctor during an active consultation (`doctorId + patientId + consultationId`), automatically factoring in age, vitals, allergies, comorbidities, prior diagnoses, and lab findings without re-typing history. | Strictly bound to the single active patient; zero cross-patient context mixing. | **Mandatory (Primary OPD Mode).** |
| **2. General Knowledge Mode** | Allows Doctors to explore general diseases, differential workups, Electropathy Materia Medica, or literature without creating dummy patients or polluting any patient's record. | **Zero patient PHI.** Completely stateless from patient tables. | **Recommended & Necessary** to prevent Doctors from opening real patient charts for general medical lookup. |

---

## 3. AI-Assisted Differential Diagnosis Structure (Section 9)

Rather than asserting an unverified disease as confirmed, every differential diagnosis response follows a strict structured JSON schema rendered as interactive review cards:

* **Urgency & Red-Flag Banner:** Highlights acute warning signs (`chest pain`, `neurological deficit`, `hemorrhage`, `anaphylaxis`, `severe hypoxia`, `acute abdomen`) requiring immediate emergency management.
* **Structured Differential List (For Each Possibility):**
  1. **Condition Name** *(never assigned an arbitrary confidence % unless produced by a calibrated diagnostic model)*
  2. **Supporting Clinical Findings** *(mapped directly to entered symptoms, vitals, and patient history)*
  3. **Findings That Do Not Support / Opposing Factors**
  4. **Missing Information & Targeted Follow-Up Questions** *(asked instead of guessing when clinical facts are sparse)*
  5. **Suggested Investigations / Examinations** *(labs, imaging, physical exams)*
  6. **Clinical Urgency Level** (`Routine`, `Priority`, `Urgent`, `Emergency`)
  7. **Supporting Citations & Explicit Limitations / Uncertainty**
* **Authority Rule:** A `ConfirmedDiagnosis` record is created **only** when the Doctor explicitly promotes or records it in the Right Documentation Panel.

---

## 4. 10-Part Treatment Recommendation Structure (Section 10)

Once differential or confirmed diagnoses are established, the Treatment Recommendation Engine synthesizes **Draft** recommendations checked against patient allergies, current medications, vitals, pregnancy/lactation, and pediatric age rules:

1. **Clinical Assessment Summary**
2. **Relevant Treatment Options** *(clearly grouped into **A. Evidence-Based Standard Medical Care** vs. **B. Traditional Electropathy Literature Options**)*
3. **Supporting Rationale**
4. **Relevant Electropathy Remedy Information** *(grounded strictly in retrieved verified `Core` / validated `SPG` records — never fabricated dosages or combinations)*
5. **Evidence Quality & Source References** *(e.g., `Class I: Clinical Guideline` vs. `Class II: Traditional Electropathy Text / Unvalidated PDF`)*
6. **Known Risks & Contraindications** *(including `RE`, `BE`, `GE`, `YE`, `WE` and comorbid blocks)*
7. **Potential Drug / Remedy Interactions** *(only where supported by reliable sources)*
8. **Monitoring Considerations** *(what vitals or labs to re-check)*
9. **Follow-Up Recommendations** *(suggested reassessment window)*
10. **Information Requiring Doctor Verification** *(explicit checklist of unverified assumptions)*

**Strict Safety Rule:** Never present Electropathy remedies as clinically proven medical cures unless backed by reliable clinical evidence, and never suggest stopping established allopathic treatment in favor of unverified remedies.

---

## 5. Confirmation-Gated Clinical Information Extraction (Section 12)

Replacing the legacy `patientProfilingService.ts` silent auto-save:
1. During Consultation Mode chat, the extractor identifies newly mentioned **symptoms, durations, vital observations, current/past medications, allergies, medical history, lab values, and follow-up plans**.
2. Extracted entities are saved initially as `confirmationStatus: 'pending'` (`PendingExtraction` tray in Center/Right panel) clearly tagged as **`AI-Extracted (Unconfirmed)`**.
3. The Doctor clicks **Confirm**, **Edit & Confirm**, or **Dismiss** on each extracted item.
4. Only confirmed items are promoted into permanent patient records (`sourceType: 'ai_extracted_confirmed'`, preserving timestamp, `consultationId`, and `confirmedByDoctorId`). AI hypotheses are **never** silently written as patient medical facts.
