import crypto from 'crypto';
import { prisma } from '../../db/prisma.js';
import { dbCircuitBreaker } from '../../db/circuitBreaker.js';
import {
  ORGAN_TAXONOMY,
  DISEASE_STATE_TAXONOMY,
  PHYSIOLOGICAL_REQUIREMENTS,
  SYMPTOM_TAXONOMY,
} from '../../data/taxonomies/index.js';
import { CORE_ELECTROPATHY_REMEDIES, SPG_BOTANICAL_FORMULATIONS } from '../../data/electropathy/index.js';
import { DOCTOR_APPROVED_DATASET } from '../knowledgeData.js';
import { stage2MappingMatrixService } from '../stage2MappingMatrixService.js';
import { ragService } from '../ragService.js';
import {
  CLINICAL_GUIDELINES_CORPUS_CHUNKS,
  CONTRAINDICATIONS_CORPUS_CHUNKS,
  EMERGENCY_RED_FLAGS_CORPUS_CHUNKS,
} from '../../data/clinical/guidelinesSafetyCorpus.js';
import {
  DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS,
  INVESTIGATIONS_CORPUS_CHUNKS,
} from '../../data/clinical/diagnosticsLabsCorpus.js';
import {
  CoreGraphSeedSummary,
  GraphEdgeDTO,
  GraphEntityType,
  GraphNodeDTO,
  GraphRelationType,
  GraphReviewStatus,
} from './types.js';

export const GRAPH_SCHEMA_VERSION = 'v1';

/**
 * Deterministic ID generator so in-memory and PostgreSQL upserts share stable IDs.
 */
function deterministicUuid(seed: string): string {
  const hex = crypto.createHash('sha1').update(seed).digest('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export function normalizeGraphKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\./g, '')
    .replace(/[^a-z0-9\u0900-\u097f]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

interface CoreSafetyLinkSpec {
  sourceKey: string;
  sourceType: GraphEntityType;
  relationType: GraphRelationType;
  targetKey: string;
  targetName: string;
  targetType: GraphEntityType;
  targetDesc: string;
  aliases: string[];
  evidenceClass: string;
  citationCode: string;
}

const CORE_SAFETY_LINKS: CoreSafetyLinkSpec[] = [
  {
    sourceKey: 're',
    sourceType: 'ELECTRICITY',
    relationType: 'CONTRAINDICATED_IN',
    targetKey: 'contra_severe_hypertension',
    targetName: 'Severe Hypertension (BP >= 160/100 mmHg)',
    targetType: 'CONTRAINDICATION',
    targetDesc: 'Red Electricity (RE) positive arterial stimulation is contraindicated in severe hypertension or hypertensive crisis.',
    aliases: ['hypertension', 'high bp', 'bp >= 160/100', 'uncontrolled hypertension', 'उच्च रक्तचाप', 'उच्च रक्तदाब'],
    evidenceClass: 'Class_II_A_Doctor_Curated',
    citationCode: 'SAFE-ELEC-RE',
  },
  {
    sourceKey: 're',
    sourceType: 'ELECTRICITY',
    relationType: 'CONTRAINDICATED_IN',
    targetKey: 'contra_active_hemorrhage',
    targetName: 'Active Hemorrhage & Bleeding',
    targetType: 'CONTRAINDICATION',
    targetDesc: 'Avoid arterial-stimulating Red Electricity (RE) during active hemorrhage, hematemesis, melena, or acute bleeding.',
    aliases: ['bleeding', 'hemorrhage', 'active bleeding', 'hematemesis', 'melena', 'रक्तस्राव'],
    evidenceClass: 'Class_II_A_Doctor_Curated',
    citationCode: 'SAFE-ELEC-RE',
  },
  {
    sourceKey: 're',
    sourceType: 'ELECTRICITY',
    relationType: 'CONTRAINDICATED_IN',
    targetKey: 'contra_pregnancy',
    targetName: 'Pregnancy (Uterotonic / Stimulating Risk)',
    targetType: 'CONTRAINDICATION',
    targetDesc: 'Withhold RE and high-potency D1 C-series/S.Lass emmenagogue or uterotonic dilutions during confirmed or suspected pregnancy.',
    aliases: ['pregnancy', 'pregnant', 'lactation', 'गर्भावस्था', 'गर्भधारणा'],
    evidenceClass: 'Class_I_Mandatory_Safety',
    citationCode: 'SAFE-PREG-01',
  },
  {
    sourceKey: 'slass',
    sourceType: 'REMEDY',
    relationType: 'CONTRAINDICATED_IN',
    targetKey: 'contra_bowel_obstruction_appendicitis',
    targetName: 'Acute Appendicitis / Bowel Obstruction',
    targetType: 'CONTRAINDICATION',
    targetDesc: 'Never administer bowel-stimulating S.Lass in suspected acute appendicitis, intestinal obstruction, or peritoneal guarding.',
    aliases: ['appendicitis', 'intestinal obstruction', 'bowel obstruction', 'rigid abdomen'],
    evidenceClass: 'Class_II_A_Doctor_Curated',
    citationCode: 'SAFE-SL-01',
  },
  {
    sourceKey: 'sym_renal_colic',
    sourceType: 'SYMPTOM',
    relationType: 'ESCALATE_ON',
    targetKey: 'erf_obstructed_infected_stone',
    targetName: 'Infected Obstructing Renal Stone / Urosepsis',
    targetType: 'RED_FLAG',
    targetDesc: 'Flank renal colic with fever, rigors, hypotension, or anuria in a solitary kidney requires urgent hospital urological decompression.',
    aliases: ['urosepsis', 'anuria', 'infected stone', 'obstructing stone', 'renal colic fever'],
    evidenceClass: 'Class_I_Mandatory_Safety',
    citationCode: 'ERF-OBSTRUCTED-STONE',
  },
];

export class CoreGraphSeeder {
  private cachedSnapshot: { nodes: GraphNodeDTO[]; edges: GraphEdgeDTO[]; graphVersion: number } | null = null;

  /**
   * Builds the deterministic, zero-LLM core property graph from verified ElectropathyAI taxonomies,
   * Stage 1-2 matrices, Doctor-approved protocols, safety rules, and pending-review SPG items.
   */
  buildCoreGraphSnapshot(graphVersion = 1): { nodes: GraphNodeDTO[]; edges: GraphEdgeDTO[]; graphVersion: number } {
    const nodeMap = new Map<string, GraphNodeDTO>();
    const edgeMap = new Map<string, GraphEdgeDTO>();

    const upsertNode = (input: {
      normalizedKey: string;
      canonicalName: string;
      entityType: GraphEntityType;
      description: string;
      aliases?: string[];
      evidenceClass?: string;
      reviewStatus?: GraphReviewStatus;
      isHubSuppressed?: boolean;
      metadata?: Record<string, any>;
    }): GraphNodeDTO => {
      const composite = `${input.entityType}::${input.normalizedKey}`;
      const existing = nodeMap.get(composite);
      if (existing) {
        const mergedAliases = Array.from(new Set([...existing.aliases, ...(input.aliases || [])]));
        existing.aliases = mergedAliases;
        if (input.description.length > existing.description.length) {
          existing.description = input.description;
        }
        existing.metadata = { ...(existing.metadata || {}), ...(input.metadata || {}) };
        return existing;
      }

      const node: GraphNodeDTO = {
        id: deterministicUuid(`node:${composite}`),
        canonicalName: input.canonicalName,
        normalizedKey: input.normalizedKey,
        entityType: input.entityType,
        description: input.description,
        aliases: Array.from(new Set((input.aliases || []).map((a) => a.trim()).filter(Boolean))),
        evidenceClass: input.evidenceClass || 'Class_II_A_Doctor_Curated',
        reviewStatus: input.reviewStatus || 'verified',
        degree: 0,
        isHubSuppressed: Boolean(input.isHubSuppressed),
        metadata: input.metadata || {},
        graphVersion,
      };
      nodeMap.set(composite, node);
      return node;
    };

    const upsertEdge = (input: {
      source: GraphNodeDTO;
      target: GraphNodeDTO;
      relationType: GraphRelationType;
      description: string;
      weight?: number;
      confidence?: number;
      evidenceClass?: string;
      reviewStatus?: GraphReviewStatus;
      sourceChunkIds?: string[];
      metadata?: Record<string, any>;
    }): void => {
      if (input.source.id === input.target.id) return;
      const composite = `${input.source.id}::${input.target.id}::${input.relationType}`;
      const existing = edgeMap.get(composite);
      if (existing) {
        existing.weight = Math.round((existing.weight + (input.weight ?? 1.0)) * 100) / 100;
        existing.sourceChunkIds = Array.from(new Set([...existing.sourceChunkIds, ...(input.sourceChunkIds || [])]));
        return;
      }

      edgeMap.set(composite, {
        id: deterministicUuid(`edge:${composite}`),
        sourceEntityId: input.source.id,
        targetEntityId: input.target.id,
        relationType: input.relationType,
        description: input.description,
        weight: input.weight ?? 1.0,
        confidence: input.confidence ?? 1.0,
        evidenceClass: input.evidenceClass || 'Class_II_A_Doctor_Curated',
        reviewStatus: input.reviewStatus || 'verified',
        sourceChunkIds: input.sourceChunkIds || [],
        sourceDocIds: [],
        metadata: input.metadata || {},
        graphVersion,
      });
    };

    const organNodeById = new Map<string, GraphNodeDTO>();
    const stateNodeById = new Map<string, GraphNodeDTO>();
    const reqNodeById = new Map<string, GraphNodeDTO>();
    const remedyNodeByCode = new Map<string, GraphNodeDTO>();

    // 1. Organ & Body System Hierarchy
    for (const sys of ORGAN_TAXONOMY) {
      const sysNode = upsertNode({
        normalizedKey: normalizeGraphKey(sys.systemId),
        canonicalName: sys.systemName,
        entityType: 'ORGAN_SYSTEM',
        description: `Body System: ${sys.systemName}`,
        aliases: [sys.systemId, sys.systemName],
        evidenceClass: 'Class_I_Clinical_Reference',
        metadata: { systemId: sys.systemId, level: 'system' },
      });

      for (const org of sys.organs) {
        const tissueNames = org.tissues.map((t) => t.tissueName).join(', ');
        const orgNode = upsertNode({
          normalizedKey: normalizeGraphKey(org.organId),
          canonicalName: org.organName,
          entityType: 'ORGAN_SYSTEM',
          description: `${org.organName} (${sys.systemName}). Tissues: ${tissueNames}.`,
          aliases: [org.organId, org.organName, ...org.synonyms],
          evidenceClass: 'Class_I_Clinical_Reference',
          metadata: { organId: org.organId, systemId: sys.systemId, level: 'organ' },
        });
        organNodeById.set(org.organId, orgNode);
        upsertEdge({
          source: orgNode,
          target: sysNode,
          relationType: 'PART_OF',
          description: `${org.organName} belongs to ${sys.systemName}`,
          weight: 1.0,
          evidenceClass: 'Class_I_Clinical_Reference',
        });
      }
    }

    // 2. Physiological Requirements
    for (const req of PHYSIOLOGICAL_REQUIREMENTS) {
      const reqNode = upsertNode({
        normalizedKey: normalizeGraphKey(req.requirementId),
        canonicalName: req.requirementName,
        entityType: 'PHYSIOLOGICAL_REQ',
        description: `${req.requirementName} (${req.category}): ${req.targetBiologicalProcess}. Dilution range: ${req.recommendedDilutionRange}.`,
        aliases: [req.requirementId, req.requirementName, req.category],
        evidenceClass: 'Class_II_A_Doctor_Curated',
        metadata: { requirementId: req.requirementId, dilutionRange: req.recommendedDilutionRange },
      });
      reqNodeById.set(req.requirementId, reqNode);
    }

    // 3. Disease States + Links to Requirements & Organs
    for (const st of DISEASE_STATE_TAXONOMY) {
      const stNode = upsertNode({
        normalizedKey: normalizeGraphKey(st.stateId),
        canonicalName: st.stateName,
        entityType: 'PHYSIOLOGICAL_STATE',
        description: `${st.stateName} [${st.stage}] (${st.associatedOrganAxis}): ${st.pathophysiologicalMechanism}`,
        aliases: [st.stateId, st.stateName, st.associatedOrganAxis, ...st.representativeSymptoms],
        evidenceClass: 'Class_II_A_Doctor_Curated',
        metadata: { stateId: st.stateId, stage: st.stage, organAxis: st.associatedOrganAxis },
      });
      stateNodeById.set(st.stateId, stNode);

      for (const reqId of st.physiologicalRequirements) {
        const reqNode = reqNodeById.get(reqId);
        if (reqNode) {
          upsertEdge({
            source: stNode,
            target: reqNode,
            relationType: 'REQUIRES_ACTION',
            description: `${st.stateName} requires ${reqNode.canonicalName}`,
            weight: 1.6,
          });
        }
      }

      const axisLower = st.associatedOrganAxis.toLowerCase();
      for (const orgNode of organNodeById.values()) {
        const orgKeywords = [orgNode.canonicalName.toLowerCase(), ...orgNode.aliases.map((a) => a.toLowerCase())];
        if (orgKeywords.some((kw) => kw.length >= 4 && axisLower.includes(kw))) {
          upsertEdge({
            source: stNode,
            target: orgNode,
            relationType: 'AFFECTS_ORGAN',
            description: `${st.stateName} centers on ${orgNode.canonicalName}`,
            weight: 1.4,
          });
        }
      }
    }

    // 4. Core Electropathy Remedies & Electricities (Table A + Stage 2 Matrix)
    for (const rem of CORE_ELECTROPATHY_REMEDIES) {
      const isElectricity = rem.type.toLowerCase().includes('electric');
      const entityType: GraphEntityType = isElectricity ? 'ELECTRICITY' : 'REMEDY';
      const codeNorm = normalizeGraphKey(rem.code);
      const remNode = upsertNode({
        normalizedKey: codeNorm,
        canonicalName: `${rem.name} (${rem.code})`,
        entityType,
        description: `${rem.name} (${rem.code}) [${rem.type}, Polarity: ${rem.polarity}]. Axis: ${rem.organAxis}. Dominant State: ${rem.dominantState}. Role: ${rem.corePhysiologicalRole}.`,
        aliases: [rem.code, rem.code.replace(/\./g, ''), rem.name, `${rem.name} ${rem.code}`],
        evidenceClass: 'Class_II_A_Doctor_Curated',
        reviewStatus: 'verified',
        metadata: {
          code: rem.code,
          name: rem.name,
          polarity: rem.polarity,
          organAxis: rem.organAxis,
          preferredStage: rem.preferredStage,
          protocolPosition: rem.protocolPosition,
          citation: `Class II-A: Electropathy Core [${rem.code}]`,
        },
      });
      remedyNodeByCode.set(rem.code.toUpperCase(), remNode);
      remedyNodeByCode.set(rem.code.replace(/\./g, '').toUpperCase(), remNode);

      // Link Remedy -> Organ
      const sphereText = `${rem.organAxis} ${rem.primarySphere} ${rem.secondarySphere}`.toLowerCase();
      for (const orgNode of organNodeById.values()) {
        const orgTerms = [orgNode.canonicalName.toLowerCase(), ...orgNode.aliases.map((a) => a.toLowerCase())];
        if (orgTerms.some((t) => t.length >= 4 && sphereText.includes(t))) {
          upsertEdge({
            source: remNode,
            target: orgNode,
            relationType: 'AFFECTS_ORGAN',
            description: `${rem.code} acts on ${orgNode.canonicalName} (${rem.organAxis})`,
            weight: 1.5,
          });
        }
      }

      // Link State -> Remedy via dominant/secondary states + Stage 2 matrix
      const stateText = `${rem.dominantState} ${rem.secondaryStates}`.toLowerCase();
      for (const stNode of stateNodeById.values()) {
        const stTokens = stNode.canonicalName
          .toLowerCase()
          .split(/[^a-z0-9]+/)
          .filter((t) => t.length >= 5);
        const matchesDominant = stTokens.filter((t) => stateText.includes(t)).length >= 2;
        if (matchesDominant) {
          upsertEdge({
            source: stNode,
            target: remNode,
            relationType: 'TREATED_BY',
            description: `${stNode.canonicalName} is addressed by ${rem.name} (${rem.code})`,
            weight: 1.8,
          });
        }
      }

      const matrixEntry = stage2MappingMatrixService.getMatrixEntry(rem.code);
      if (matrixEntry) {
        for (const reqId of matrixEntry.physiologicalRequirements) {
          const reqNode = reqNodeById.get(reqId);
          if (reqNode) {
            upsertEdge({
              source: remNode,
              target: reqNode,
              relationType: 'REQUIRES_ACTION',
              description: `${rem.code} fulfills physiological requirement ${reqNode.canonicalName}`,
              weight: 1.2,
            });
          }
        }
      }
    }

    // 5. Multilingual Symptoms -> Organs, Disease States & Remedies
    for (const sym of SYMPTOM_TAXONOMY) {
      const symNode = upsertNode({
        normalizedKey: normalizeGraphKey(sym.symptomId),
        canonicalName: sym.canonicalName,
        entityType: 'SYMPTOM',
        description: `Symptom: ${sym.canonicalName} (${sym.typicalStage}). Synonyms: ${sym.medicalSynonyms.join(', ')}.`,
        aliases: [
          sym.symptomId,
          sym.canonicalName,
          ...sym.medicalSynonyms,
          ...sym.colloquialEnglish,
          ...sym.hindiDevanagari,
          ...sym.hindiRomanized,
          ...sym.marathiDevanagari,
          ...sym.marathiRomanized,
        ],
        evidenceClass: 'Class_I_Clinical_Reference',
        metadata: { symptomId: sym.symptomId, typicalStage: sym.typicalStage },
      });

      const orgNode = organNodeById.get(sym.primaryOrganId);
      if (orgNode) {
        upsertEdge({
          source: symNode,
          target: orgNode,
          relationType: 'AFFECTS_ORGAN',
          description: `${sym.canonicalName} localizes to ${orgNode.canonicalName}`,
          weight: 1.5,
          evidenceClass: 'Class_I_Clinical_Reference',
        });
      }

      for (const stId of sym.associatedStateIds || []) {
        const stNode = stateNodeById.get(stId);
        if (stNode) {
          upsertEdge({
            source: symNode,
            target: stNode,
            relationType: 'INVOLVES_STATE',
            description: `${sym.canonicalName} corresponds to ${stNode.canonicalName}`,
            weight: 1.9,
          });
        }
      }

      for (const rCode of sym.suggestedRemedyCodes || []) {
        const remNode = remedyNodeByCode.get(rCode.toUpperCase()) || remedyNodeByCode.get(rCode.replace(/\./g, '').toUpperCase());
        if (remNode) {
          upsertEdge({
            source: symNode,
            target: remNode,
            relationType: 'TREATED_BY',
            description: `${sym.canonicalName} has primary Electropathy affinity for ${remNode.canonicalName}`,
            weight: 1.7,
          });
        }
      }
    }

    // 6. Doctor-Approved Protocols -> Disease/Condition & Remedy Edges
    for (const proto of DOCTOR_APPROVED_DATASET) {
      const condNode = upsertNode({
        normalizedKey: normalizeGraphKey(proto.conditionOrTitle),
        canonicalName: proto.conditionOrTitle,
        entityType: 'DISEASE',
        description: `Doctor-Approved Protocol: ${proto.conditionOrTitle}. Symptoms: ${proto.symptoms.join(', ')}. Dilution: ${proto.recommendedDilution}.`,
        aliases: [proto.conditionOrTitle, ...proto.symptoms],
        evidenceClass: 'Class_II_A_Doctor_Curated',
        metadata: { citation: proto.citation, category: proto.category },
      });

      for (const remRef of proto.remedies) {
        const remNode =
          remedyNodeByCode.get(remRef.code.toUpperCase()) ||
          remedyNodeByCode.get(remRef.code.replace(/\./g, '').toUpperCase());
        if (remNode) {
          upsertEdge({
            source: condNode,
            target: remNode,
            relationType: 'TREATED_BY',
            description: `${proto.conditionOrTitle} protocol includes ${remRef.name} (${remRef.code}): ${remRef.role}`,
            weight: 2.0,
          });
        }
      }
    }

    // 7. Verified Clinical Safety, Contraindications, Emergency Red Flags, Diagnostics, Investigations & Guidelines
    const extractBracketCode = (citation: string): string | undefined => {
      const m = citation.match(/\[([A-Z0-9-]+)\]\s*$/i);
      return m?.[1];
    };

    for (const c of CONTRAINDICATIONS_CORPUS_CHUNKS) {
      const citCode = extractBracketCode(c.citation);
      const titlePart = c.content.split(':')[0] || c.citation;
      upsertNode({
        normalizedKey: normalizeGraphKey(c.code || c.citation),
        canonicalName: c.code ? `${c.code}: ${titlePart}` : c.citation,
        entityType: 'CONTRAINDICATION',
        description: c.content,
        aliases: [c.code || '', citCode || '', titlePart, c.citation].filter(Boolean),
        evidenceClass: 'Class_I_Mandatory_Safety',
        reviewStatus: 'verified',
        metadata: { code: citCode || c.code, rawCode: c.code, citation: c.citation },
      });
    }

    for (const erf of EMERGENCY_RED_FLAGS_CORPUS_CHUNKS) {
      const citCode = extractBracketCode(erf.citation);
      const titlePart = erf.content.split(':')[0] || erf.citation;
      upsertNode({
        normalizedKey: normalizeGraphKey(erf.code || erf.citation),
        canonicalName: erf.code ? `${erf.code}: ${titlePart}` : erf.citation,
        entityType: 'RED_FLAG',
        description: erf.content,
        aliases: [erf.code || '', citCode || '', titlePart, erf.citation].filter(Boolean),
        evidenceClass: 'Class_I_Mandatory_Safety',
        reviewStatus: 'verified',
        metadata: { code: citCode || erf.code, rawCode: erf.code, citation: erf.citation },
      });
    }

    for (const dx of DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS) {
      const citCode = extractBracketCode(dx.citation);
      const titlePart = dx.content.split(':')[0] || dx.citation;
      upsertNode({
        normalizedKey: normalizeGraphKey(dx.code || dx.citation),
        canonicalName: dx.code ? `${dx.code}: ${titlePart}` : dx.citation,
        entityType: 'INVESTIGATION',
        description: dx.content,
        aliases: [dx.code || '', citCode || '', titlePart, dx.citation].filter(Boolean),
        evidenceClass: 'Class_I_Clinical_Reference',
        reviewStatus: 'verified',
        metadata: { code: dx.code || citCode, citation: dx.citation },
      });
    }

    for (const inv of INVESTIGATIONS_CORPUS_CHUNKS) {
      const citCode = extractBracketCode(inv.citation);
      const titlePart = inv.content.split(':')[0] || inv.citation;
      upsertNode({
        normalizedKey: normalizeGraphKey(inv.code || inv.citation),
        canonicalName: inv.code ? `${inv.code}: ${titlePart}` : inv.citation,
        entityType: 'INVESTIGATION',
        description: inv.content,
        aliases: [inv.code || '', citCode || '', titlePart, inv.citation].filter(Boolean),
        evidenceClass: 'Class_I_Clinical_Reference',
        reviewStatus: 'verified',
        metadata: { code: inv.code || citCode, citation: inv.citation },
      });
    }

    for (const gl of CLINICAL_GUIDELINES_CORPUS_CHUNKS) {
      const citCode = extractBracketCode(gl.citation);
      const titlePart = gl.content.split(':')[0] || gl.citation;
      upsertNode({
        normalizedKey: normalizeGraphKey(gl.code || gl.citation),
        canonicalName: gl.code ? `${gl.code}: ${titlePart}` : gl.citation,
        entityType: 'GUIDELINE',
        description: gl.content,
        aliases: [gl.code || '', citCode || '', titlePart, gl.citation].filter(Boolean),
        evidenceClass: 'Class_I_Evidence_Based',
        reviewStatus: 'verified',
        metadata: { code: gl.code || citCode, citation: gl.citation },
      });
    }

    for (const link of CORE_SAFETY_LINKS) {
      const srcComposite = `${link.sourceType}::${link.sourceKey}`;
      const srcNode = nodeMap.get(srcComposite);
      if (!srcNode) continue;
      const targetNode = upsertNode({
        normalizedKey: link.targetKey,
        canonicalName: link.targetName,
        entityType: link.targetType,
        description: link.targetDesc,
        aliases: link.aliases,
        evidenceClass: link.evidenceClass,
        reviewStatus: 'verified',
        metadata: { code: link.citationCode },
      });
      upsertEdge({
        source: srcNode,
        target: targetNode,
        relationType: link.relationType,
        description: link.targetDesc,
        weight: 2.2,
        evidenceClass: link.evidenceClass,
      });
    }

    // 8. Historical SPG Botanicals (strictly pending_review / Class II-B governance)
    for (const spg of SPG_BOTANICAL_FORMULATIONS) {
      const spgNode = upsertNode({
        normalizedKey: normalizeGraphKey(`spg_${spg.srNo}_${spg.sourceCode}`),
        canonicalName: `${spg.medicineName} (${spg.sourceCode})`,
        entityType: 'BOTANICAL_SPG',
        description: `Unvalidated Historical SPG #${spg.srNo}: ${spg.organPhysiologicalAction} (PDF p.${spg.pdfPage})`,
        aliases: [spg.sourceCode, spg.medicineName],
        evidenceClass: 'Class_II_B_Traditional_Unvalidated',
        reviewStatus: 'pending_review',
        metadata: { srNo: spg.srNo, pdfPage: spg.pdfPage, citation: `Class II-B Unvalidated SPG [PDF p.${spg.pdfPage}]` },
      });

      if (spg.matchedCoreCode) {
        const coreNode = remedyNodeByCode.get(spg.matchedCoreCode.toUpperCase());
        if (coreNode) {
          upsertEdge({
            source: coreNode,
            target: spgNode,
            relationType: 'CONTAINS_SPG',
            description: `${coreNode.canonicalName} has historical SPG entry ${spg.medicineName} (pending validation)`,
            weight: 0.8,
            evidenceClass: 'Class_II_B_Traditional_Unvalidated',
            reviewStatus: 'pending_review',
          });
        }
      }
    }

    // Compute verified node degrees for hub-damping in traversal
    const degreeCount = new Map<string, number>();
    for (const edge of edgeMap.values()) {
      if (edge.reviewStatus !== 'verified') continue;
      degreeCount.set(edge.sourceEntityId, (degreeCount.get(edge.sourceEntityId) || 0) + 1);
      degreeCount.set(edge.targetEntityId, (degreeCount.get(edge.targetEntityId) || 0) + 1);
    }
    for (const node of nodeMap.values()) {
      node.degree = degreeCount.get(node.id) || 0;
    }

    const snapshot = {
      nodes: Array.from(nodeMap.values()),
      edges: Array.from(edgeMap.values()),
      graphVersion,
    };
    this.cachedSnapshot = snapshot;
    return snapshot;
  }

  getCachedSnapshot(graphVersion = 1): { nodes: GraphNodeDTO[]; edges: GraphEdgeDTO[]; graphVersion: number } {
    if (!this.cachedSnapshot) {
      return this.buildCoreGraphSnapshot(graphVersion);
    }
    return this.cachedSnapshot;
  }

  /**
   * Idempotently persists the deterministic core graph into PostgreSQL (GraphEntity, GraphRelation,
   * GraphChunkMention, GraphIndexRun) + generates 768-d embeddings. Falls back gracefully if DB is offline.
   */
  async seedCoreGraphToDatabase(options?: {
    skipEmbeddings?: boolean;
    graphVersion?: number;
  }): Promise<CoreGraphSeedSummary> {
    const graphVersion = options?.graphVersion ?? 1;
    const snapshot = this.buildCoreGraphSnapshot(graphVersion);
    const verifiedNodes = snapshot.nodes.filter((n) => n.reviewStatus === 'verified').length;
    const pendingReviewNodes = snapshot.nodes.filter((n) => n.reviewStatus === 'pending_review').length;

    if (!dbCircuitBreaker.isDbAvailable()) {
      return {
        graphVersion,
        nodesCreatedOrUpdated: snapshot.nodes.length,
        edgesCreatedOrUpdated: snapshot.edges.length,
        verifiedNodes,
        pendingReviewNodes,
        chunkMentionsLinked: 0,
        embeddedNodes: 0,
        persistedToDb: false,
      };
    }

    let indexRunId: string | null = null;
    try {
      const run = await prisma.graphIndexRun.create({
        data: {
          graphVersion,
          triggerType: 'seed',
          status: 'running',
          schemaVersion: GRAPH_SCHEMA_VERSION,
          promptVersion: 'deterministic-core-v1',
          embeddingModel: 'gemini-embedding-001',
        },
      });
      indexRunId = run.id;

      // 1. Upsert all entities and record DB ID mapping (in case pre-existing rows used UUIDs)
      const dbNodeIdBySnapId = new Map<string, string>();
      for (const n of snapshot.nodes) {
        const upserted = await prisma.graphEntity.upsert({
          where: {
            normalizedKey_entityType: {
              normalizedKey: n.normalizedKey,
              entityType: n.entityType,
            },
          },
          update: {
            canonicalName: n.canonicalName,
            description: n.description,
            aliases: n.aliases,
            evidenceClass: n.evidenceClass,
            reviewStatus: n.reviewStatus,
            degree: n.degree,
            isHubSuppressed: n.isHubSuppressed,
            metadata: n.metadata || {},
            graphVersion,
          },
          create: {
            id: n.id,
            canonicalName: n.canonicalName,
            normalizedKey: n.normalizedKey,
            entityType: n.entityType,
            description: n.description,
            aliases: n.aliases,
            evidenceClass: n.evidenceClass,
            reviewStatus: n.reviewStatus,
            degree: n.degree,
            isHubSuppressed: n.isHubSuppressed,
            metadata: n.metadata || {},
            graphVersion,
          },
          select: { id: true },
        });
        dbNodeIdBySnapId.set(n.id, upserted.id);
      }

      // 2. Upsert all edges
      for (const e of snapshot.edges) {
        const srcId = dbNodeIdBySnapId.get(e.sourceEntityId);
        const tgtId = dbNodeIdBySnapId.get(e.targetEntityId);
        if (!srcId || !tgtId || srcId === tgtId) continue;
        await prisma.graphRelation.upsert({
          where: {
            sourceEntityId_targetEntityId_relationType: {
              sourceEntityId: srcId,
              targetEntityId: tgtId,
              relationType: e.relationType,
            },
          },
          update: {
            description: e.description,
            weight: e.weight,
            confidence: e.confidence,
            evidenceClass: e.evidenceClass,
            reviewStatus: e.reviewStatus,
            sourceChunkIds: e.sourceChunkIds,
            sourceDocIds: e.sourceDocIds,
            metadata: e.metadata || {},
            graphVersion,
          },
          create: {
            id: e.id,
            sourceEntityId: srcId,
            targetEntityId: tgtId,
            relationType: e.relationType,
            description: e.description,
            weight: e.weight,
            confidence: e.confidence,
            evidenceClass: e.evidenceClass,
            reviewStatus: e.reviewStatus,
            sourceChunkIds: e.sourceChunkIds,
            sourceDocIds: e.sourceDocIds,
            metadata: e.metadata || {},
            graphVersion,
          },
        });
      }

      // 3. Link KnowledgeChunks to GraphEntities via metadata code / canonical match
      let chunkMentionsLinked = 0;
      const verifiedChunks = await prisma.knowledgeChunk.findMany({
        where: { isEnabled: true, isApproved: true, reviewStatus: 'verified' },
        select: { id: true, content: true, metadata: true },
      });

      const codeLookup = new Map<string, string>();
      for (const n of snapshot.nodes) {
        if (n.reviewStatus !== 'verified') continue;
        const dbId = dbNodeIdBySnapId.get(n.id);
        if (!dbId) continue;
        const code = String(n.metadata?.code || n.metadata?.symptomId || n.metadata?.stateId || '').toUpperCase();
        if (code) codeLookup.set(code, dbId);
      }

      for (const chunk of verifiedChunks) {
        const chunkCode = String((chunk.metadata as any)?.code || '').toUpperCase();
        const matchedEntityId = chunkCode ? codeLookup.get(chunkCode) : undefined;
        if (matchedEntityId) {
          await prisma.graphChunkMention.upsert({
            where: { chunkId_entityId: { chunkId: chunk.id, entityId: matchedEntityId } },
            update: { mentionCount: 1, confidence: 1.0 },
            create: { chunkId: chunk.id, entityId: matchedEntityId, mentionCount: 1, confidence: 1.0 },
          });
          chunkMentionsLinked++;
        }
      }

      // 4. Generate 768-d embeddings for verified entities missing embeddings
      let embeddedNodes = 0;
      if (!options?.skipEmbeddings) {
        const unembedded: Array<{ id: string; canonicalName: string; entityType: string; description: string }> =
          await prisma.$queryRawUnsafe(
            `SELECT id, "canonicalName", "entityType", description FROM graph_entities WHERE "reviewStatus" = 'verified' AND embedding IS NULL`
          );

        if (unembedded.length > 0) {
          const texts = unembedded.map((r) => `${r.canonicalName} [${r.entityType}]: ${r.description}`);
          const vectors = await ragService.generateEmbeddingsBatch(texts);
          for (let i = 0; i < unembedded.length; i++) {
            const row = unembedded[i]!;
            const vec = vectors[i]!;
            const vecLiteral = `[${vec.vector.join(',')}]`;
            await prisma.$executeRawUnsafe(
              `UPDATE graph_entities SET embedding = $1::vector, "embeddingModel" = $3 WHERE id = $2`,
              vecLiteral,
              row.id,
              vec.embeddingModel
            );
            embeddedNodes++;
          }
        }
      }

      const summary: CoreGraphSeedSummary = {
        graphVersion,
        nodesCreatedOrUpdated: snapshot.nodes.length,
        edgesCreatedOrUpdated: snapshot.edges.length,
        verifiedNodes,
        pendingReviewNodes,
        chunkMentionsLinked,
        embeddedNodes,
        persistedToDb: true,
      };

      await prisma.graphIndexRun.update({
        where: { id: run.id },
        data: { status: 'completed', stats: summary as any, completedAt: new Date() },
      });

      dbCircuitBreaker.recordSuccess();
      return summary;
    } catch (err: any) {
      dbCircuitBreaker.recordError(err);
      if (indexRunId) {
        await prisma.graphIndexRun
          .update({
            where: { id: indexRunId },
            data: { status: 'failed', errorMessage: String(err?.message || err), completedAt: new Date() },
          })
          .catch(() => {});
      }
      return {
        graphVersion,
        nodesCreatedOrUpdated: snapshot.nodes.length,
        edgesCreatedOrUpdated: snapshot.edges.length,
        verifiedNodes,
        pendingReviewNodes,
        chunkMentionsLinked: 0,
        embeddedNodes: 0,
        persistedToDb: false,
      };
    }
  }
}

export const coreGraphSeeder = new CoreGraphSeeder();
