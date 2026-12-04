# 10 — RAG & Knowledge Base Enhancement Plan

Audit of existing Electropathy datasets against Disease Identification, Differential Diagnosis, Investigations, and Contraindication requirements, plus a scalable **8-Collection Hybrid RAG Pipeline**.

---

## 1. Critical Finding: Sufficiency of Existing Datasets

Audit of all data files in `server/src/data/` and `server/src/services/knowledgeData.ts` reveals:

| Existing File | Records | What It Covers | Why It Is INSUFFICIENT for Doctor CDSS |
|---|---:|---|---|
| `coreRemediesData.ts` | **38** | Count Mattei remedy polarities, organ axes, functional keywords, basic remarks | **Remedy-centric only.** Contains zero disease diagnostic criteria, zero laboratory reference ranges, zero standard medical guidelines, and lacks structured pregnancy/pediatric/drug-interaction fields. |
| `spgFormulationsData.ts` | **60** | Botanical labels + short PDF-transcribed organ action notes | **25 of 60 (41.7%)** do not match the Core 38 table (`unmatchedSpg: 25`), and **all 60** are marked `"not independently clinically validated"`. Cannot be treated as validated clinical evidence. |
| `knowledgeData.ts` (`DOCTOR_APPROVED_DATASET`) | **8** | 8 Electropathy treatment protocols (`Renal Colic`, `Headache`, `Lymphatic Stasis`, `Dermatitis`, `Dyspepsia`, etc.) | Client requested **100+ protocols** (`DATA-01`) yet answered **"No"** to ready files (`DATA-09`). **8 protocols cannot support broad primary-care differential diagnosis or treatment.** |
| `symptomTaxonomy.ts` & `diseaseStateTaxonomy.ts` | **12** each | Trilingual synonyms (`en`, `hi`, `mr`) for 12 symptoms and 12 Electropathy states | Too narrow for clinical differential diagnosis across cardiology, endocrinology, respiratory, GI, neurology, and infectious diseases. |

**Conclusion:** The existing codebase only supports **remedy lookup & basic Electropathy protocol matching**—it does **NOT** contain the clinical knowledge required for **disease identification, differential diagnosis, investigation planning, or allopathic drug-interaction checking**.

---

## 2. Proposed 8-Collection Knowledge Architecture (Section 13)

Replaces the current flat `KnowledgeChunk` pool (`knowledgeService.ts:320-333`) with 8 metadata-tagged collections (`KnowledgeDocument.collectionType`):

| Collection ID | Purpose & Contents | Source Provenance & Evidence Classification |
|---|---|---|
| **1. `diseases_conditions`** | Condition definitions, epidemiology, typical presentations, differential clues | Verified clinical medical encyclopedias / peer-reviewed texts (`Class I: Clinical Reference`) |
| **2. `symptoms_findings`** | Multilingual clinical symptoms (`en`, `hi`, `mr`), red-flag indicators, clinical signs | Expanded `symptomTaxonomy` + standard semiology (`Class I`) |
| **3. `diagnostic_criteria`** | Formal diagnostic criteria, clinical scoring rules, exclusion findings | Published clinical criteria / medical guidelines (`Class I`) |
| **4. `medical_investigations`** | Recommended lab tests, imaging, normal reference ranges, interpretation notes | Standard clinical pathology & diagnostic handbooks (`Class I`) |
| **5. `clinical_guidelines`** | Established evidence-based medical management & escalation pathways | Licensed/open authoritative medical guidelines (`Class I: Evidence-Based`) |
| **6. `electropathy_literature`** | Reconciled Core 38 Remedies, Doctor-approved 100+ protocols, & separately tagged SPG 60 historical botanical texts | Dr. Wandhare approved protocols (`Class II-A: Practitioner Curated`) vs. Historical SPG PDF (`Class II-B: Traditional / Unvalidated`) |
| **7. `contraindications_interactions`** | Pregnancy/lactation flags, pediatric/geriatric dosing rules, Electricity (`RE/BE/GE/YE/WE`) blocks, & drug-remedy interaction warnings | Verified pharmacological safety tables + Doctor rules (`Class I / II-A`) |
| **8. `emergency_red_flags`** | High-risk symptom combinations requiring immediate emergency hospital referral | Clinical triage protocols (`Class I: Mandatory Safety`) |

Every `KnowledgeDocument` must store: `collectionType`, `title`, `sourceName`, `publicationDate`, `licenseOrPermission`, `evidenceClass`, `version`, and `reviewStatus` (`pending_review` $\to$ `verified` $\to$ `deprecated`).

---

## 3. Redesigned Hybrid RAG & Citation Validation Pipeline

*(Reconciling `DATA-05`: While the client previously answered structured Excel/JSON tables were enough, Section 13 explicitly requires differential diagnosis + medical literature retrieval using hybrid semantic & keyword search + reranking.)*

```mermaid
flowchart LR
    Query["Doctor Query + Clinical Findings"] --> Expand["1. Entity Extraction & EN/HI/MR Normalization"]
    Expand --> Filter["2. Metadata Filtering (collectionType, verified only, exclusions)"]
    Filter --> Sem["3a. Semantic Search (pgvector cosine similarity)"]
    Filter --> KW["3b. Keyword Search (PostgreSQL tsvector BM25 / exact code match)"]
    Sem --> Merge["4. Reciprocal Rank Fusion (RRF) + Cross-Encoder Reranking"]
    KW --> Merge
    Merge --> Cred["5. Source Credibility Tagging (Class I Evidence vs Class II Traditional)"]
    Cred --> LLM["6. Structured LLM Synthesis (Gemini 2.5 Flash)"]
    LLM --> Cite["7. Post-Generation Citation & Dose Validator"]
    Cite -- "Missing Evidence" --> Abstain["Explicitly State Evidence Unavailable"]
    Cite -- "Verified" --> Out["Render Cited Draft to Doctor"]
```

### Key Safeguards in the Pipeline
1. **Citation Validator (`Step 7`):** Parses every citation ID and remedy code emitted by the LLM and verifies it exists in the retrieved `KnowledgeChunk` set for that request. Any ungrounded claim or hallucinated citation is stripped or flagged before display.
2. **Knowledge Abstention:** If zero chunks meet the relevance threshold across `diseases_conditions` or `clinical_guidelines`, the assistant must explicitly state: *"Insufficient verified knowledge base evidence for this presentation—rely on standard clinical evaluation."*
3. **Admin Multi-Format Ingestion (`ADMIN-06`, `DATA-06`):** Admin uploads `.xlsx`, `.csv`, `.pdf`, or `.json` $\to$ parser validates schema/provenance/duplicates $\to$ stages as `pending_review` $\to$ Doctor/Clinical Reviewer verifies before `pgvector` embeddings are generated and published to live search (`ADMIN-09`).
