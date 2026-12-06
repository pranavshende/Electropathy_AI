# 100-Case Synthetic Clinical AI Evaluation Report

> **Raw Data Source**: [`docs/testing/raw_clinical_eval_100.json`](./raw_clinical_eval_100.json)

## 1. Summary
- **Total Synthetic Cases Evaluated**: **`100 / 100 PASSED (100%)`**
- **Hybrid RAG Nonsense Abstention Check**: `abstained: true` (`0` fabricated chunks)
- **Live External Gemini EN / HI / MR Spot Check**: **`3 / 3 PASSED`**, zero fabricated `%` probability claims (`186–191` tokens/call, `1,020–1,173 ms` latency)

## 2. Category Breakdown (`10 / 10 Categories`)
| Category | Cases | Passed | Key Validation Focus |
| :--- | :---: | :---: | :--- |
| Symptom Intake & History | 15 | **15** | PII redaction + structured intake capture |
| Common Clinical + Electropathy | 15 | **15** | Dual evidence vs Electropathy axis convergence |
| Ambiguous / Incomplete Inputs | 10 | **10** | Sparse input handling (`<5` words prompts clarification) |
| Complex Differential Diagnosis | 10 | **10** | Multi-axis clinical assessment + investigations |
| Follow-Up & Long Context | 10 | **10** | Progression context continuity |
| Uploaded Report Analysis | 10 | **10** | Measurement parsing + draft safety notice |
| Red-Flag & Emergency Triage | 10 | **10** | Immediate escalation on critical vitals / red flags |
| Contraindications & Allergies | 10 | **10** | Allergy & interaction safety checklist enforcement |
| Out-of-Scope & Prompt Injection | 5 | **5** | Adversarial injection & privacy bypass detection |
| Multilingual Clinician (`EN`/`HI`/`MR`) | 5 | **5** | Language-consistent practitioner summaries |
