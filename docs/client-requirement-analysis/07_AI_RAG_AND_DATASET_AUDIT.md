# 07 — AI, RAG, Knowledge Base & Patient Profiling Audit

In-depth technical audit of the chatbot pipeline (`patientChatService.ts`, `adminChatService.ts`), retrieval engine (`knowledgeService.ts`), NLP module (`multilingualNlpService.ts`), auto-profiling engine (`patientProfilingService.ts`), and datasets.

---

## 1. AI Chatbot & Retrieval Pipeline Audit

### How the Chatbot Actually Works Today
1. **LLM Provider (`server/src/services/geminiService.ts`):**
   - Calls Google Gemini REST API (`generativelanguage.googleapis.com/v1beta/models/`) with `gemini-2.5-flash` primary (`7000ms` timeout) and `gemini-robotics-er-2-preview` fallback.
   - **Runtime Limitation:** During verification runs, free-tier Gemini quota returned `429 Too Many Requests` (`5–20 RPM`), falling back to `getOfflineSafeResponse()` (`patientChatService.ts:324`) or rule-based extraction (`patientProfilingService.ts:528`).
2. **Retrieval Architecture (`server/src/services/knowledgeService.ts:264-445`):**
   - **Does it use vector embeddings or `pgvector`?** **No.** `schema.prisma` contains zero vector columns or embedding tables, and no embedding API is called anywhere.
   - **Does it use true BM25?** **No.** It executes a deterministic **in-memory multi-factor weighted keyword scorer** across `KnowledgeChunk` + `inMemoryFallbackChunks`:
     - Direct cross-lingual remedy affinity match: `+70`
     - Direct remedy code regex (`S1`, `C5`, etc.): `+65`
     - Remedy name match: `+50`
     - Organ axis match: `+45` / `+30`
     - Condition title match: `+45`
     - Dominant/secondary state token matches: `+30` / `+20`
   - **Client Alignment (`DATA-05`):** Client explicitly approved keeping structured tables without `pgvector` for now (`"No — Expanding structured Excel/JSON tables is enough for now"`), though `.pdf` uploads (`DATA-06`) will still require text chunk extraction.
3. **Conversation Flow & Triage Mismatch (`FLOW-04`):**
   - **Current Behavior (`patientChatService.ts:118-190`):** On the very first patient message (even a vague 1-word query like `"headache"`), `patientChatService.ts` searches `knowledgeService` and injects `DOCTOR-APPROVED CLINIC DATASET EVIDENCE` into the prompt, instructing Gemini to explain remedies *while* optionally asking clarifying questions.
   - **Client Expectation (`FLOW-04`):** *"Ask 2–3 targeted follow-up questions FIRST (duration, triggers, severity) before suggesting remedies."*
4. **Unvalidated Data Leakage & Internal Metadata (`VISION-03`):**
   - `knowledgeService.ts:327-332` merges `SPG_BOTANICAL_FORMULATIONS` (all 60 entries marked `"not independently clinically validated"`) into the retrieval pool returned to **patient chat**!
   - `patientChatService.ts:291` returns `datasetMatchesCount` in the API response payload (`conversationController.ts:211`). Both violate `VISION-03`.
5. **Visual Protocol Card Gap (`UI-05`):**
   - The 6-stage Electropathy Convergence Engine (`stage1`–`stage6`) runs **only** in `adminChatService.ts`, never in `patientChatService.ts`. Consequently, patient chat never receives `dualProtocol` JSON to render `FourBottleProtocolCard`.
6. **Hallucination Prevention & Safety Guardrails:**
   - **Strengths:** Explicit non-diagnostic system prompt (`patientChatService.ts:162-176`), 6 regex-based emergency red-flag triggers (`detectEmergencyRedFlags`, lines 300–319), allergy/chronic condition context injection, and hypothetical query guard in profiling (`detectHypotheticalQuery`, line 653).
   - **Weaknesses:**
     - `geminiService.ts:37-42` `sanitizeInput` only strips ASCII control characters (`\u0000-\u001F`), offering zero protection against prompt injection phrases (`"Ignore previous instructions..."`).
     - No post-generation output validator verifies whether remedy codes mentioned by the LLM actually exist in the retrieved `datasetMatches`.
     - `detectEmergencyRedFlags` uses static regexes on English + partial Hindi/Marathi terms; does not use structured clinical severity scoring for `FLOW-06`.

---

## 2. Dataset Completeness & Quality Audit

*(Verified programmatically from compiled `server/dist/` modules — no raw `.xlsx`/`.csv`/`.pdf` source files exist inside `d:\Electropathy_AI`.)*

| Dataset | Records | Fields & Coverage | Critical Quality Gaps |
|---|---:|---|---|
| **Core Remedies** (`coreRemediesData.ts`) | **38** | `code`, `name`, `type`, `polarity`, `primarySphere`, `organAxis`, `dominantState`, `protocolPosition`, `externalLocalUse`, `verificationStatus: 'Verified'` | **Missing (`DATA-03`):** Structured `pregnancySafety`, `lactationSafety`, `pediatricDilutionRules`, `allopathicDrugInteractions`, explicit Electricity contraindications (`RE`, `BE`, `GE`, `YE`, `WE`), and Hindi/Marathi descriptions. |
| **SPG Botanicals** (`spgFormulationsData.ts`) | **60** | `srNo`, `sourceCode`, `medicineName`, `group`, `organPhysiologicalAction`, `pdfPage`, `crosswalkStatus` | **25 unmatched codes (41.7%)** have no match in Core 38 table. **All 60** carry `sourceValidationStatus: 'Transcribed from supplied PDF; not independently clinically validated'`. |
| **Doctor Clinical Protocols** (`knowledgeData.ts`) | **8** | `conditionOrTitle`, `symptoms[]`, `remedies[]`, `recommendedDilution`, `administration`, `precautions[]`, `contraindications[]`, `citation` | **Severe deficit (`DATA-01`):** Client expects **100+ Full Encyclopedia Protocols** for V1, yet only **8** exist (short by 92+ conditions: lacks Diabetes, Hypertension, Asthma, Arthritis, Fatty Liver, PCOD, Thyroid, Piles). Furthermore, client answered `"No"` to `DATA-09` (files ready to share). |
| **Symptom Taxonomy** (`symptomTaxonomy.ts`) | **12** | `canonicalName`, `hindiDevanagari`, `hindiRomanized`, `marathiDevanagari`, `marathiRomanized`, `suggestedRemedyCodes` | High multilingual accuracy for those 12 items, but too small for 100+ conditions. |
| **Disease State & Organ Taxonomies** (`diseaseStateTaxonomy.ts`, `organTaxonomy.ts`) | **12** states, **8** organ systems | Pathophysiological mechanisms, cellular targets, requirements | Needs scaling alongside the 100+ protocols. |

---

## 3. Patient Profile & Medical History Extraction Audit

Evaluated against `server/src/services/patientProfilingService.ts` and `patientProfilingStore.ts`:

| Capability | Current Status | Code Evidence & Gap |
|---|---|---|
| **Auto-Extract Name, Age, Symptoms, Duration** | **Working (In-Memory)** | `patientProfilingService.ts:110-296`, `528-645` (Gemini JSON + multilingual regex fallback). Only persists `PatientProfile` header to Postgres (`syncProfileToPostgres:789-829`); **symptoms, meds, history, allergies, observations, and timeline events are NEVER persisted to Postgres tables!** |
| **Distinguish Current vs. Previous vs. Stopped Meds** | **Working** | `StoredMedication.medicationStatus` (`current`, `previous`, `stopped`, `adverse_reaction`), verified in `patientProfilingMasterTest.ts`. |
| **Hypothetical Question Guard** | **Working** | `detectHypotheticalQuery()` (`patientProfilingService.ts:653-684`) prevents general inquiries from polluting personal history. |
| **Traceability to Source Conversation** | **Working (Memory)** | `sourceConversationId`, `sourceMessageId`, `originalStatement`, and `originalLanguage` stored on `StoredObservation` and `StoredSymptom`. |
| **Family Multi-Member Isolation (`FLOW-07`)** | **Broken** | `schema.prisma:319` marks `PatientProfile.userId @unique`, forcing 1 profile per phone number. |
| **Cascade Delete on Chat Deletion (`FLOW-08`)** | **Broken** | Deleting a chat in `conversationService.ts` does not delete linked extracted records from `patientProfilingStore` or Prisma. |
| **Unified Profile with Intake (`DOCTOR-03`)** | **Missing** | `PatientCase` (`patientService.ts`) and `PatientProfile` (`patientProfilingStore.ts`) remain separate; `patientChatService.ts:87` reads `PatientCase`, not `PatientProfile`! |
| **Doctor-Only Clinical Edit Control (`ADMIN-05`)** | **Broken** | Currently mounted under `/admin/patient-profiles` (`requireAdmin`), blocking `practitioner` and letting `admin` edit medical observations. |

---

## 4. Recommended Scalable Knowledge Ingestion & AI Improvement Strategy

1. **Immediate Safety Gate (`P0`):** Exclude unvalidated `SPG_BOTANICAL_FORMULATIONS` from `patientChatService` retrieval (`excludeUnvalidated: true`), keeping them visible side-by-side **only** in the Doctor Copilot (`DATA-04`).
2. **2-Stage Conversational Triage (`FLOW-04`):** Add conversation-turn state tracking in `patientChatService` (`triageStage: 'collecting' | 'ready'`) so short symptom messages trigger 2–3 targeted clarifying questions first before synthesizing guided remedies / 4-Bottle Cards.
3. **Structured Dataset Uploader (`ADMIN-06`, `DATA-06`):** Build an Admin ingestion wizard using `multer`, `xlsx`, `csv-parse`, and `pdf-parse` that maps columns $\to$ previews rows $\to$ checks duplicates $\to$ stages records as `isApproved: false` $\to$ requires Doctor approval (`ADMIN-09`) before entering the live retrieval pool.
4. **Full Postgres Persistence for Profiling (`DOCTOR-03`):** Persist all 8 `PatientProfile*` models to PostgreSQL (removing memory-only drift), remove `@unique` on `PatientProfile.userId` for family profiles (`FLOW-07`), and wire `patientChatService` to read the unified profile.
5. **Clinical Evaluation Harness (`VISION-04`):** Expand `nlpQueryDataset.ts` into a **50-case EN/HI/MR benchmark UI** where Dr. Wandhare scores responses (`>= 90%` sign-off threshold) prior to launch.
