import { CORE_ELECTROPATHY_REMEDIES } from '../electropathy/coreRemediesData.js';
import { DISEASE_STATE_TAXONOMY, PHYSIOLOGICAL_REQUIREMENTS } from '../taxonomies/diseaseStateTaxonomy.js';
import { DOCTOR_APPROVED_DATASET } from '../../services/knowledgeData.js';
import { StructuredClinicalChunkSpec } from './diseasesSymptomsCorpus.js';

/**
 * Full-Field Verified Electropathy Corpus (Class II-A Doctor Curated)
 * Preserves ALL Materia Medica fields instead of truncating to 1-line summaries.
 */
const CORE_REMEDY_FULL_CHUNKS: StructuredClinicalChunkSpec[] = CORE_ELECTROPATHY_REMEDIES.map((r) => ({
  category: 'MateriaMedica',
  code: r.code,
  citation: `Class II-A: Electropathy Core [${r.code}]`,
  content: [
    `Electropathy Remedy ${r.name} (${r.code}) [${r.type}, Polarity: ${r.polarity}].`,
    `Organ Axis: ${r.organAxis}; Primary Sphere: ${r.primarySphere}; Secondary Sphere: ${r.secondarySphere}; Tissue Affinity: ${r.tissueAffinity}.`,
    `Dominant Disease State: ${r.dominantState}; Secondary States: ${r.secondaryStates}.`,
    `Core Physiological Action: ${r.corePhysiologicalRole} (${r.coreAction}). Pathophysiological Targets: ${r.pathophysiologicalTarget}.`,
    `Clinical Summary & Focus: ${r.physiologicalEffectSummary}. Therapeutic Focus: ${r.therapeuticFocus}. Electro-Physiological Effect: ${r.electroPhysiologicalEffect}.`,
    `Protocol Role: ${r.protocolPosition} (${r.suggestedProtocolRole}; Stage: ${r.preferredStage}). External/Local Use: ${r.externalLocalUse || 'Internal oral use primarily'}. Remarks: ${r.remarks}.`,
  ].join(' '),
}));

const CURATED_PROTOCOL_CHUNKS: StructuredClinicalChunkSpec[] = DOCTOR_APPROVED_DATASET.map((d) => ({
  category: d.category,
  citation: d.citation,
  content: [
    `Clinical Electropathy Protocol — ${d.conditionOrTitle}.`,
    `Target Symptoms: ${d.symptoms.join(', ')}.`,
    `Remedies: ${d.remedies.map((rem) => `${rem.name} (${rem.code}: ${rem.role})`).join('; ')}.`,
    `Dilution & Dosing: ${d.recommendedDilution}. Administration: ${d.administration}.`,
    d.externalApplication ? `External Application: ${d.externalApplication}.` : '',
    d.temperamentConsiderations ? `Constitutional Temperament: ${d.temperamentConsiderations}.` : '',
    `Precautions: ${d.precautions.join(' ')} Contraindications: ${d.contraindications.join(' ')}`,
  ]
    .filter(Boolean)
    .join(' '),
}));

const DISEASE_STATE_CHUNKS: StructuredClinicalChunkSpec[] = DISEASE_STATE_TAXONOMY.map((ds) => ({
  category: 'DiseaseStateTaxonomy',
  code: ds.stateId,
  citation: `Class II-A: Electropathy Disease State [${ds.stateId}]`,
  content: `Electropathy Disease State: ${ds.stateName} (Typical Stage: ${ds.stage}; Organ Axis: ${ds.associatedOrganAxis}). Mechanism: ${ds.pathophysiologicalMechanism} Representative Symptoms: ${ds.representativeSymptoms.join(', ')}. Required Physiological Actions: ${ds.physiologicalRequirements.join(', ')}.`,
}));

const PHYSIOLOGICAL_REQ_CHUNKS: StructuredClinicalChunkSpec[] = PHYSIOLOGICAL_REQUIREMENTS.map((req) => ({
  category: 'PhysiologicalRequirement',
  code: req.requirementId,
  citation: `Class II-A: Electropathy Therapeutic Axis [${req.requirementId}]`,
  content: `Physiological Requirement: ${req.requirementName} (${req.category}). Target Biological Process: ${req.targetBiologicalProcess}. Recommended Electropathy Dilution Range: ${req.recommendedDilutionRange}.`,
}));

const GOVERNANCE_FOUNDATION_CHUNKS: StructuredClinicalChunkSpec[] = [
  {
    category: 'MatteiPrinciples',
    code: 'EP-MATTEI-LAW',
    citation: 'Class II-A: Mattei Constitutional Law [EP-MATTEI-01]',
    content: 'Count Cesare Mattei Core Principle ("Like cures like through bioelectric balance of Blood and Lymph"): Lymphatic fluid equilibrium (Scrofoloso S-series) and Arterial/Blood equilibrium (Angioitico A-series) govern cellular nutrition; chronic degenerative or cellular structural lesions add Canceroso (C-series).',
  },
  {
    category: 'MatteiPrinciples',
    code: 'EP-DILUTION-LAW',
    citation: 'Class II-A: Electropathy Dilution Law [EP-DIL-01]',
    content: 'Electropathy Dilution Potency Principles: 1st Dilution (D1 = 1:10) exerts positive stimulating action in sluggish/chronic asthenic states; 2nd Dilution (D2 = 1:100) balances subacute functional imbalance; 3rd Dilution (D3 = 1:1000) exerts calming/negative action in acute hyper-irritable, spasmodic, or hypersensitive states.',
  },
  {
    category: 'MatteiPrinciples',
    code: 'EP-4BOTTLE-RULE',
    citation: 'Class II-A: Four-Bottle Protocol Rules [EP-4BOT-01]',
    content: '4-Bottle Protocol Structure: Bottle 1 Constitutional Terrain (Lymph/Blood foundation); Bottle 2 Primary Organ & Pathology Target; Bottle 3 Synergistic / Drainage Regulator; Bottle 4 Neurological / Symptomatic Support. Max 2 remedies + max 1 Electricity per bottle; zero duplicate remedies or electricities across bottles.',
  },
  {
    category: 'MatteiPrinciples',
    code: 'EP-TEMPERAMENT-RULE',
    citation: 'Class II-A: Constitutional Temperament Rules [EP-TEMP-01]',
    content: 'Electropathy Temperament Selection: Lymphatic constitution responds best to Scrofoloso (S1/S2/S5) baseline; Sanguine/plethoric constitution requires Angioitico (A1/A2/A3) and Blue Electricity (BE) vascular regulation; Nervous/Bilious constitution prioritizes Febrifugo (F1/F2) and White/Yellow Electricity balancing.',
  },
  {
    category: 'MatteiPrinciples',
    code: 'EP-APP-LOCAL',
    citation: 'Class II-A: A.P.P. & External Nerve Point Compress [EP-APP-01]',
    content: 'External Nerve-Point & Compress Application: Anti-Psorico / Anti-Pettorale / A.P.P. with Fluid Electricities (RE positive arterial stimulant, YE mild stimulant/antispasmodic, BE negative vascular sedative, GE tissue healing/ulcer soothing, WE neutral nerve calming) applied locally over spinal nerve exits, temples, or affected organ regions.',
  },
];

const V2026_SPEC_GOVERNANCE_CHUNKS: StructuredClinicalChunkSpec[] = [
  {
    category: 'V2026DualTableGovernance',
    code: 'EP-DUAL-IDENTITY-01',
    citation: 'Class II-A: v2026 Dual-Table Identity Rules [EP-DUAL-IDENTITY-01]',
    content: 'Dual-Table Remedy Identity & Crosswalk Rules (from v2026 specification): Table A (Core Remedy-State Table, 38 entries) supports state-based matching; Table B (Supplementary Organ-Action Table, 60 entries across 12 groups: Scrofoloso 12, S.Lass 1, Synthesis 1, Canceroso 17, Febrifugo 2, Angiotico 3, Pettorale 9, Vermifugo 2, Linfatico 2, Venerio 5, Electricity 5 [Green/White/Red/Blue/Yellow], A.P.P. 1) supports organ/tissue-affinity matching. Remedies common to both tables include S1, S2, S3, S5, S6, S10, S11, and S.Lass (35 normalized code matches, 25 unmatched). Distinct compound medicines in the same group — specifically S4, S7, S8, S9, and Synthesis in the Scrofoloso group — MUST retain separate remedy identities and MUST NEVER be merged solely because they share a group.',
  },
  {
    category: 'V2026DualTableGovernance',
    code: 'EP-APP-RECON-01',
    citation: 'Class II-A: A.P.P. Master Reconciliation [EP-APP-RECON-01]',
    content: 'A.P.P. (Aqua Perla Pelle) Reconciliation Rule: A.P.P. is an Auxiliary / Neutral Remedy (38th entry in Master Table 1 and entry #60 in the 60-entry Organ-Action PDF). It was mistakenly omitted from Table 2 (37 rows) and explicitly restored in the reconciled master table. Never drop A.P.P. or any source entry without documented clinical review and approval.',
  },
  {
    category: 'V2026DualTableGovernance',
    code: 'EP-ORGAN-RULE-01',
    citation: 'Class II-A: Organ-Action Matching Guardrail [EP-ORGAN-RULE-01]',
    content: 'No-Keyword Organ Matching & Missing-Data Rule: Never select a remedy solely because its description contains an organ keyword such as "skin", "bladder", or "liver" without full clinical assessment, Disease-State Vector, and approved mapping. Missing entry in one table is NOT negative evidence against a remedy. When Table A and Table B disagree or contain conflicting actions, log the conflict for practitioner review instead of silently resolving or overwriting.',
  },
  {
    category: 'V2026ClinicalReasoning',
    code: 'EP-TRI-TIER-01',
    language: 'mr',
    citation: 'Class I/II-A: Tri-Tier Disease Identification [EP-TRI-TIER-01]',
    content: 'Tri-Tier Disease Identification & Fact Separation: Always distinguish (A) Patient-reported condition (e.g., पोटात जळजळ / stomach burning, जेवल्यानंतर पोट फुगते / post-meal bloating, बद्धकोष्ठता / constipation, पोटदुखी / abdominal pain, थकवा / fatigue), (B) Confirmed medical diagnosis (doctor-confirmed or test-backed, e.g., endoscopy for गॅस्ट्रायटिस / gastritis), and (C) Engine-generated hypothesis. Never declare Gastritis definitively from stomach burning alone. Fact provenance tags: Patient-Reported, Clinically Confirmed, Report-Derived, Historical Source, Engine-Generated Hypothesis, Practitioner-Approved Mapping.',
  },
  {
    category: 'V2026ClinicalReasoning',
    code: 'EP-DSV-16-01',
    language: 'mr',
    citation: 'Class II-A: 16-Field Disease-State Vector [EP-DSV-16-01]',
    content: 'v2026 Disease-State Vector (16 fields): Primary Disease/Complaint, Associated Conditions, Symptom Cluster, Functional State, Structural State, Inflammatory State, Circulatory State, Lymphatic State, Neural State, Metabolic State, Degenerative State, Severity, Duration, Confidence, Missing Data, and Safety Flags. Mark unassessed dimensions as Unknown, Suspected, or Not Assessed. Canonical multi-state example: Diabetes (मधुमेह) with burning and tingling in feet (पायात जळजळ व मुंग्या येणे) must be decomposed into glycemic control, suspected/confirmed neuropathy (न्यूरोपॅथी), circulatory status (रक्ताभिसरण), sensory/functional impact, and complications — never mapped as a single disease state. Electropathy Lymphatic/Blood models must NOT be presented as proven modern physiological mechanisms.',
  },
  {
    category: 'V2026DualTableGovernance',
    code: 'EP-CONV-01',
    citation: 'Class II-A: Dual-Table Convergence Categories [EP-CONV-01]',
    content: 'Candidate Convergence Categories: Category A = Strong State Match (Table A) + Strong Organ Match (Table B) -> primary review if both approved. Category B = Strong State Match + Limited/Missing Organ Match -> state-based candidate. Category C = Limited/Missing State Match + Strong Organ Match -> organ-based candidate. Category D = Conflict or Insufficient Basis -> manual practitioner review only, never auto-selected.',
  },
  {
    category: 'V2026DualTableGovernance',
    code: 'EP-4BOT-NOFORCE-01',
    citation: 'Class II-A: Global 4-Bottle No-Force-Fill Rule [EP-4BOT-NOFORCE-01]',
    content: 'Global 4-Bottle Optimizer & EEAR Constraints: Default 4 bottles, typically 2 remedies/bottle when both are supported, up to ~8 unique remedies total, zero duplicate remedies, max 1 electricity/bottle, zero duplicate electricities across bottles, optimized globally rather than independently per bottle. Do NOT force-fill 8 remedies if only 6 have verified mapping support. Present Option A / Option B only when two defensible options exist. Keep EEAR (External Application Resolver) independent; never invent nerve points or application sites without a Mattei/approved source.',
  },
  {
    category: 'V2026DualTableGovernance',
    code: 'EP-GOV-LIFE-01',
    citation: 'Class II-A: Mapping Lifecycle & Evidence Governance [EP-GOV-LIFE-01]',
    content: 'Mapping Registry Governance Lifecycle: DRAFT -> UNDER_REVIEW -> APPROVED -> PUBLISHED -> RETIRED (only APPROVED or PUBLISHED mappings may be used in production protocols). Separate evidence_class (Source-stated, Expert-reviewed, Research-supported, Unresolved) from confidence_status (High, Moderate, Low, Unrated). Preserve original source_action_text / source_organ_action_text verbatim separately from normalized_action / normalized_organ_terms / normalized_tissue_terms / normalized_function_terms. Safety overrides protocol logic; never advise stopping conventional medications; never claim a guaranteed cure.',
  },
];

export const ELECTROPATHY_LITERATURE_CORPUS_CHUNKS: StructuredClinicalChunkSpec[] = [
  ...CORE_REMEDY_FULL_CHUNKS,
  ...CURATED_PROTOCOL_CHUNKS,
  ...DISEASE_STATE_CHUNKS,
  ...PHYSIOLOGICAL_REQ_CHUNKS,
  ...GOVERNANCE_FOUNDATION_CHUNKS,
  ...V2026_SPEC_GOVERNANCE_CHUNKS,
];
