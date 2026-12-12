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

export const ELECTROPATHY_LITERATURE_CORPUS_CHUNKS: StructuredClinicalChunkSpec[] = [
  ...CORE_REMEDY_FULL_CHUNKS,
  ...CURATED_PROTOCOL_CHUNKS,
  ...DISEASE_STATE_CHUNKS,
  ...PHYSIOLOGICAL_REQ_CHUNKS,
  ...GOVERNANCE_FOUNDATION_CHUNKS,
];
