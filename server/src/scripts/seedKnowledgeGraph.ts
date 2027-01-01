import { prisma, pgPool } from '../db/prisma.js';
import { CORE_ELECTROPATHY_REMEDIES } from '../data/electropathy/coreRemediesData.js';
import { SPG_BOTANICAL_FORMULATIONS } from '../data/electropathy/spgFormulationsData.js';
import { DISEASE_STATE_TAXONOMY, PHYSIOLOGICAL_REQUIREMENTS } from '../data/taxonomies/diseaseStateTaxonomy.js';
import { ORGAN_TAXONOMY } from '../data/taxonomies/organTaxonomy.js';
import { SYMPTOM_TAXONOMY } from '../data/taxonomies/symptomTaxonomy.js';
import { DISEASES_CORPUS_CHUNKS } from '../data/clinical/diseasesSymptomsCorpus.js';
import { DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS, INVESTIGATIONS_CORPUS_CHUNKS } from '../data/clinical/diagnosticsLabsCorpus.js';
import { CONTRAINDICATIONS_CORPUS_CHUNKS, EMERGENCY_RED_FLAGS_CORPUS_CHUNKS } from '../data/clinical/guidelinesSafetyCorpus.js';

function inferRemedyGroup(code: string, name: string): string {
  const c = code.toUpperCase();
  if (c === 'A.P.P.' || c === 'APP') return 'Aqua Perla Pelle';
  if (c.includes('E.') || ['RE', 'BE', 'GE', 'YE', 'WE'].includes(c.replace(/\./g, ''))) return 'Electricity';
  if (c.startsWith('S.L') || c === 'SL') return 'S.Lass';
  if (c.startsWith('S')) return 'Scrofoloso';
  if (c.startsWith('C')) return 'Canceroso';
  if (c.startsWith('A')) return 'Angiotico';
  if (c.startsWith('P')) return 'Pettorale';
  if (c.startsWith('F')) return 'Febrifugo';
  if (c.startsWith('L')) return 'Linfatico';
  if (c.startsWith('VEN')) return 'Venerio';
  if (c.startsWith('VER')) return 'Vermifugo';
  if (name.toLowerCase().includes('synth')) return 'Synthesis';
  return 'Other';
}

function inferCompoundType(code: string, group: string): string {
  if (group === 'Electricity') return 'electricity';
  if (code.toUpperCase() === 'A.P.P.' || code.toUpperCase() === 'APP') return 'auxiliary';
  if (['S4', 'S7', 'S8', 'S9', 'SYNTHESIS'].includes(code.toUpperCase())) return 'compound';
  return 'original';
}

function inferStateDimension(stateName: string, stage: string): string {
  const s = `${stateName} ${stage}`.toLowerCase();
  if (s.includes('lymph')) return 'lymphatic';
  if (s.includes('circulat') || s.includes('arterial') || s.includes('venous') || s.includes('blood')) return 'circulatory';
  if (s.includes('neuro') || s.includes('nerv') || s.includes('spasm') || s.includes('neural')) return 'neural';
  if (s.includes('inflam') || s.includes('catarrh') || s.includes('febr')) return 'inflammatory';
  if (s.includes('metabol') || s.includes('digest') || s.includes('glyc') || s.includes('hep')) return 'metabolic';
  if (s.includes('degener')) return 'degenerative';
  if (s.includes('structur')) return 'structural';
  return 'functional';
}

function extractTermsFromText(text: string, dictionary: string[]): string[] {
  const lower = text.toLowerCase();
  return Array.from(new Set(dictionary.filter((term) => lower.includes(term.toLowerCase()))));
}

function extractTitleFromChunk(content: string, fallback: string): string {
  const match = content.match(/^([^:(—–.]{3,90})/);
  return (match?.[1] || fallback).trim().slice(0, 120);
}

function mapChunkCollectionToEntityType(collectionType: string, category: string | null): string {
  if (collectionType === 'diseases_conditions') return 'condition';
  if (collectionType === 'symptoms_findings') return 'symptom';
  if (collectionType === 'diagnostic_criteria' || collectionType === 'medical_investigations') return 'investigation';
  if (collectionType === 'emergency_red_flags' || collectionType === 'contraindications_interactions') return 'safety_rule';
  if (collectionType === 'electropathy_literature') {
    if (category === 'DiseaseStateTaxonomy') return 'state';
    if (category === 'PhysiologicalRequirement') return 'requirement';
    return 'remedy';
  }
  return 'guideline';
}

async function seedKnowledgeGraph() {
  console.log('\n==============================================================');
  console.log('🧠 SEEDING UNIFIED KNOWLEDGE GRAPH & v2026 DUAL-TABLE ENGINE');
  console.log('==============================================================\n');

  // 1. Source Registries
  const sourceSpecs = [
    {
      sourceCode: 'SRC-MATTEI-CORE-2026',
      title: 'Dr. Ashish Wandhare & Mattei Master Remedy Table (Reconciled with A.P.P.)',
      sourceType: 'master_table_excel',
      version: '2026.1',
      originalCitation: 'v2026_Master_Remedy_Table_Reconciled_with_APP.xlsx (38 Core Remedies)',
      extractionMethod: 'author_curated',
      reviewStatus: 'approved',
      reviewedBy: 'Dr. Ashish Wandhare',
      reviewedAt: new Date(),
    },
    {
      sourceCode: 'SRC-AJIT-SPG-PDF-2026',
      title: 'Ajit Master Remedy Organ-Action PDF (60 Entries, Unvalidated)',
      sourceType: 'scanned_pdf',
      version: '2026.1',
      originalCitation: 'Ajit Master remedy 27-Oct-2026 14-24-11.pdf (60 Organ-Action Entries)',
      extractionMethod: 'ocr_transcribed',
      reviewStatus: 'transcribed_unvalidated',
    },
    {
      sourceCode: 'SRC-PRIMARY-CARE-V2',
      title: 'Primary Care Outpatient Clinical Reference v2',
      sourceType: 'clinical_protocol',
      version: '2.0',
      originalCitation: 'Primary Care Clinical Reference v2 (Class I)',
      extractionMethod: 'author_curated',
      reviewStatus: 'approved',
    },
    {
      sourceCode: 'SRC-CLINICAL-SAFETY-V2',
      title: 'CDSS Clinical Safety, Red Flags & Contraindications Matrix v2',
      sourceType: 'clinical_protocol',
      version: '2.0',
      originalCitation: 'CDSS Clinical Safety Governance v2',
      extractionMethod: 'author_curated',
      reviewStatus: 'approved',
    },
    {
      sourceCode: 'SRC-V2026-SPEC-CHAT',
      title: 'v2026 Electropathy Engine Architecture & Governance Specification',
      sourceType: 'clinical_protocol',
      version: '1.0',
      originalCitation: 'chatgpt_chat.pdf (55-page v2026 Specification)',
      extractionMethod: 'author_curated',
      reviewStatus: 'approved',
    },
  ];

  const sourceMap = new Map<string, string>();
  for (const s of sourceSpecs) {
    const row = await prisma.sourceRegistry.upsert({
      where: { sourceCode: s.sourceCode },
      update: {
        title: s.title,
        version: s.version,
        originalCitation: s.originalCitation,
        reviewStatus: s.reviewStatus,
      },
      create: s,
    });
    sourceMap.set(s.sourceCode, row.id);
  }
  const coreSrcId = sourceMap.get('SRC-MATTEI-CORE-2026')!;
  const spgSrcId = sourceMap.get('SRC-AJIT-SPG-PDF-2026')!;
  const pcSrcId = sourceMap.get('SRC-PRIMARY-CARE-V2')!;
  const safetySrcId = sourceMap.get('SRC-CLINICAL-SAFETY-V2')!;

  // Link existing knowledge_documents to source_registries
  const docSourceRules: Array<{ fileName: string; sourceId: string }> = [
    { fileName: 'seed-electropathy-core-and-protocols.json', sourceId: coreSrcId },
    { fileName: 'seed-electropathy-spg-unvalidated.json', sourceId: spgSrcId },
    { fileName: 'seed-diseases-conditions.json', sourceId: pcSrcId },
    { fileName: 'seed-symptoms-findings.json', sourceId: pcSrcId },
    { fileName: 'seed-diagnostic-criteria.json', sourceId: pcSrcId },
    { fileName: 'seed-medical-investigations.json', sourceId: pcSrcId },
    { fileName: 'seed-clinical-guidelines.json', sourceId: safetySrcId },
    { fileName: 'seed-contraindications-interactions.json', sourceId: safetySrcId },
    { fileName: 'seed-emergency-red-flags.json', sourceId: safetySrcId },
  ];
  for (const r of docSourceRules) {
    await prisma.knowledgeDocument.updateMany({
      where: { fileName: r.fileName },
      data: { sourceRegistryId: r.sourceId },
    });
  }

  // 2. Remedy Identities + Core Remedy States (Table A — 38 entries, A.P.P. preserved)
  const remedyIdByCode = new Map<string, string>();
  for (const r of CORE_ELECTROPATHY_REMEDIES) {
    const group = inferRemedyGroup(r.code, r.name);
    const compoundType = inferCompoundType(r.code, group);
    const identity = await prisma.remedyIdentity.upsert({
      where: { canonicalCode: r.code },
      update: {
        canonicalName: r.name,
        remedyGroup: group,
        compoundType,
        identityStatus: 'verified_core',
      },
      create: {
        canonicalCode: r.code,
        canonicalName: r.name,
        remedyGroup: group,
        compoundType,
        identityStatus: 'verified_core',
        identityEvidence: 'Reconciled Table A (38 Core Remedies, A.P.P. preserved)',
      },
    });
    remedyIdByCode.set(r.code, identity.id);

    await prisma.coreRemedyState.upsert({
      where: { remedyId: identity.id },
      update: {
        officialCode: r.code,
        officialName: r.name,
        remedyGroup: group,
        polarity: r.polarity,
        organAxis: r.organAxis,
        tissueAffinity: r.tissueAffinity,
        primarySphere: r.primarySphere,
        secondarySphere: r.secondarySphere,
        dominantState: r.dominantState,
        secondaryStates: r.secondaryStates,
        corePhysiologicalRole: r.corePhysiologicalRole,
        sourceActionText: r.coreAction,
        normalizedAction: r.coreAction.toLowerCase().replace(/[^a-z0-9\s,;()-]/g, ' ').replace(/\s+/g, ' ').trim(),
        functionalKeywords: r.functionalKeywords,
        pathophysiologicalTarget: r.pathophysiologicalTarget,
        physiologicalEffectSummary: r.physiologicalEffectSummary,
        suggestedProtocolRole: r.suggestedProtocolRole,
        preferredStage: r.preferredStage,
        protocolPosition: r.protocolPosition,
        externalLocalUse: r.externalLocalUse || null,
        organPolarityLink: r.organPolarityLink || null,
        electroPhysiologicalEffect: r.electroPhysiologicalEffect || null,
        colorSymbolism: r.colorSymbolism || null,
        remarks: r.remarks || null,
        validationStatus: r.verificationStatus || 'Verified',
        mappingStatus: 'approved',
        version: '2026.1',
        sourceId: coreSrcId,
      },
      create: {
        remedyId: identity.id,
        officialCode: r.code,
        officialName: r.name,
        remedyGroup: group,
        polarity: r.polarity,
        organAxis: r.organAxis,
        tissueAffinity: r.tissueAffinity,
        primarySphere: r.primarySphere,
        secondarySphere: r.secondarySphere,
        dominantState: r.dominantState,
        secondaryStates: r.secondaryStates,
        corePhysiologicalRole: r.corePhysiologicalRole,
        sourceActionText: r.coreAction,
        normalizedAction: r.coreAction.toLowerCase().replace(/[^a-z0-9\s,;()-]/g, ' ').replace(/\s+/g, ' ').trim(),
        functionalKeywords: r.functionalKeywords,
        pathophysiologicalTarget: r.pathophysiologicalTarget,
        physiologicalEffectSummary: r.physiologicalEffectSummary,
        suggestedProtocolRole: r.suggestedProtocolRole,
        preferredStage: r.preferredStage,
        protocolPosition: r.protocolPosition,
        externalLocalUse: r.externalLocalUse || null,
        organPolarityLink: r.organPolarityLink || null,
        electroPhysiologicalEffect: r.electroPhysiologicalEffect || null,
        colorSymbolism: r.colorSymbolism || null,
        remarks: r.remarks || null,
        validationStatus: r.verificationStatus || 'Verified',
        mappingStatus: 'approved',
        version: '2026.1',
        sourceId: coreSrcId,
      },
    });
  }

  // 3. Organ-Action Records (Table B — 60 entries, distinct compounds S4/S7/S8/S9/Synthesis preserved!)
  const ORGAN_DICT = ['stomach', 'intestine', 'liver', 'gall bladder', 'kidney', 'bladder', 'skin', 'lung', 'bronchi', 'heart', 'blood', 'lymph', 'nerve', 'uterus', 'prostate', 'throat', 'eye', 'ear', 'joint', 'muscle', 'spleen', 'pancreas', 'rectum', 'brain'];
  const TISSUE_DICT = ['mucosa', 'mucous membrane', 'gland', 'cellular', 'dermatoid', 'hypodermic', 'epithel', 'vascular', 'arterial', 'venous', 'lymphatic', 'serous', 'fibrous', 'osseous'];
  const FUNC_DICT = ['metabolism', 'appetite', 'constipation', 'secretion', 'catarrh', 'eruption', 'inflammation', 'fever', 'pain', 'spasm', 'hemorrhage', 'suppuration', 'ulcer', 'circulation', 'tonic', 'sedative', 'drainage', 'worm', 'laxative'];

  for (const s of SPG_BOTANICAL_FORMULATIONS) {
    const matchedCode = s.matchedCoreCode && remedyIdByCode.has(s.matchedCoreCode) ? s.matchedCoreCode : null;
    let remedyId = matchedCode ? remedyIdByCode.get(matchedCode)! : null;
    const identityStatus = matchedCode ? 'matched_core' : 'supplementary_unmatched';

    if (!remedyId) {
      // Keep distinct compound medicines (e.g., S4, S7, S8, S9, Synthesis) separate!
      const uniqueCode = s.sourceCode && s.sourceCode.trim() ? s.sourceCode.trim() : `SPG-${s.srNo}`;
      const existingByCode = await prisma.remedyIdentity.findUnique({ where: { canonicalCode: uniqueCode } });
      if (existingByCode) {
        remedyId = existingByCode.id;
      } else {
        const createdSup = await prisma.remedyIdentity.create({
          data: {
            canonicalCode: uniqueCode,
            canonicalName: s.medicineName,
            remedyGroup: s.group,
            compoundType: inferCompoundType(uniqueCode, s.group),
            identityStatus: 'supplementary_unmatched',
            identityEvidence: `Ajit Master Remedy PDF p.${s.pdfPage} entry #${s.srNo} — requires independent verification`,
          },
        });
        remedyId = createdSup.id;
        remedyIdByCode.set(uniqueCode, remedyId);
      }
    }

    const normOrgans = extractTermsFromText(s.organPhysiologicalAction, ORGAN_DICT);
    const normTissues = extractTermsFromText(s.organPhysiologicalAction, TISSUE_DICT);
    const normFuncs = extractTermsFromText(s.organPhysiologicalAction, FUNC_DICT);

    const existingOrg = await prisma.organActionRecord.findFirst({
      where: { sourceId: spgSrcId, sourceEntryNo: s.srNo },
    });
    const orgData = {
      remedyId,
      sourceEntryNo: s.srNo,
      sourceRemedyCode: s.sourceCode,
      sourceRemedyName: s.medicineName,
      sourceGroup: s.group,
      sourceOrganActionText: s.organPhysiologicalAction,
      normalizedOrganTerms: normOrgans,
      normalizedTissueTerms: normTissues,
      normalizedFunctionTerms: normFuncs,
      pdfPage: s.pdfPage,
      identityStatus,
      mappingStatus: 'under_review', // Kept unapproved until clinician review
      reviewNotes: s.crosswalkStatus,
      version: '2026.1',
      sourceId: spgSrcId,
    };
    if (existingOrg) {
      await prisma.organActionRecord.update({ where: { id: existingOrg.id }, data: orgData });
    } else {
      await prisma.organActionRecord.create({ data: orgData });
    }
  }

  // 4. Disease-State Registry, Organ Concepts & Physiological Requirements
  for (const ds of DISEASE_STATE_TAXONOMY) {
    await prisma.diseaseStateRegistry.upsert({
      where: { stateId: ds.stateId },
      update: {
        stateName: ds.stateName,
        stage: ds.stage,
        dimension: inferStateDimension(ds.stateName, ds.stage),
        associatedOrganAxis: ds.associatedOrganAxis,
        mechanism: ds.pathophysiologicalMechanism,
        representativeSyms: ds.representativeSymptoms,
        requiredActionIds: ds.physiologicalRequirements,
        sourceId: coreSrcId,
      },
      create: {
        stateId: ds.stateId,
        stateName: ds.stateName,
        stage: ds.stage,
        dimension: inferStateDimension(ds.stateName, ds.stage),
        associatedOrganAxis: ds.associatedOrganAxis,
        mechanism: ds.pathophysiologicalMechanism,
        representativeSyms: ds.representativeSymptoms,
        requiredActionIds: ds.physiologicalRequirements,
        evidenceClass: 'Class_II_A_Doctor_Curated',
        reviewStatus: 'verified',
        sourceId: coreSrcId,
      },
    });
  }

  for (const sys of ORGAN_TAXONOMY) {
    for (const org of sys.organs) {
      await prisma.organConceptRegistry.upsert({
        where: { organCode: org.organId },
        update: {
          organName: org.organName,
          systemName: sys.systemName,
          relatedAxes: org.synonyms || [],
        },
        create: {
          organCode: org.organId,
          organName: org.organName,
          systemName: sys.systemName,
          relatedAxes: org.synonyms || [],
        },
      });
    }
  }

  for (const req of PHYSIOLOGICAL_REQUIREMENTS) {
    await prisma.physiologicalRequirement.upsert({
      where: { requirementId: req.requirementId },
      update: {
        requirementName: req.requirementName,
        category: req.category,
        targetBiologicalProcess: req.targetBiologicalProcess,
        recommendedDilutionRange: req.recommendedDilutionRange,
        sourceId: coreSrcId,
      },
      create: {
        requirementId: req.requirementId,
        requirementName: req.requirementName,
        category: req.category,
        targetBiologicalProcess: req.targetBiologicalProcess,
        recommendedDilutionRange: req.recommendedDilutionRange,
        evidenceClass: 'Class_II_A_Doctor_Curated',
        sourceId: coreSrcId,
      },
    });
  }

  // 5. Remedy Mappings (Core State/Organ approved + SPG under_review)
  const upsertMapping = async (data: {
    remedyId: string;
    mappingType: string;
    targetConceptId: string;
    targetConceptName: string;
    evidenceClass: string;
    confidenceScore: number;
    confidenceStatus: string;
    approvalStatus: string;
    mappingRationale: string;
    sourceLocation: string;
    sourceId: string;
  }) => {
    const existing = await prisma.remedyMapping.findFirst({
      where: {
        remedyId: data.remedyId,
        mappingType: data.mappingType,
        targetConceptId: data.targetConceptId,
        sourceId: data.sourceId,
      },
    });
    if (existing) {
      await prisma.remedyMapping.update({ where: { id: existing.id }, data });
    } else {
      await prisma.remedyMapping.create({ data });
    }
  };

  for (const r of CORE_ELECTROPATHY_REMEDIES) {
    const remedyId = remedyIdByCode.get(r.code);
    if (!remedyId) continue;
    await upsertMapping({
      remedyId,
      mappingType: 'remedy_to_state',
      targetConceptId: `STATE_CORE_${r.code.replace(/[^A-Za-z0-9]/g, '_').toUpperCase()}`,
      targetConceptName: r.dominantState,
      evidenceClass: 'expert_reviewed',
      confidenceScore: 0.95,
      confidenceStatus: 'high',
      approvalStatus: 'approved',
      mappingRationale: `${r.corePhysiologicalRole} (${r.coreAction})`,
      sourceLocation: `Table A [${r.code}]`,
      sourceId: coreSrcId,
    });
    await upsertMapping({
      remedyId,
      mappingType: 'remedy_to_organ',
      targetConceptId: `AXIS_${r.organAxis.replace(/[^A-Za-z0-9]/g, '_').toUpperCase().slice(0, 48)}`,
      targetConceptName: r.organAxis,
      evidenceClass: 'expert_reviewed',
      confidenceScore: 0.9,
      confidenceStatus: 'high',
      approvalStatus: 'approved',
      mappingRationale: `Primary sphere: ${r.primarySphere}; tissue affinity: ${r.tissueAffinity}`,
      sourceLocation: `Table A [${r.code}]`,
      sourceId: coreSrcId,
    });
  }

  for (const s of SPG_BOTANICAL_FORMULATIONS) {
    const lookupCode = s.matchedCoreCode && remedyIdByCode.has(s.matchedCoreCode)
      ? s.matchedCoreCode
      : s.sourceCode?.trim() || `SPG-${s.srNo}`;
    const remedyId = remedyIdByCode.get(lookupCode);
    if (!remedyId) continue;
    const normOrgans = extractTermsFromText(s.organPhysiologicalAction, ORGAN_DICT);
    for (const org of normOrgans.slice(0, 3)) {
      await upsertMapping({
        remedyId,
        mappingType: 'remedy_to_organ',
        targetConceptId: `ORG_${org.replace(/[^A-Za-z0-9]/g, '_').toUpperCase()}`,
        targetConceptName: org,
        evidenceClass: 'source_stated',
        confidenceScore: 0.6,
        confidenceStatus: 'moderate',
        approvalStatus: 'under_review',
        mappingRationale: s.organPhysiologicalAction.slice(0, 280),
        sourceLocation: `PDF p.${s.pdfPage} #${s.srNo}`,
        sourceId: spgSrcId,
      });
    }
  }

  // 6. Clinical Conditions (124 from DISEASES_CORPUS_CHUNKS)
  const conditionIdByCode = new Map<string, string>();
  for (const c of DISEASES_CORPUS_CHUNKS) {
    const code = c.code || c.citation;
    const sysMatch = code.match(/^DIS-([A-Z]+)-/);
    const system = sysMatch?.[1] || c.category || 'GENERAL';
    const title = extractTitleFromChunk(c.content, code);
    const row = await prisma.clinicalCondition.upsert({
      where: { code },
      update: {
        nameEn: title,
        system,
        typicalPresentation: c.content,
        sourceCitation: c.citation,
        sourceId: pcSrcId,
      },
      create: {
        code,
        nameEn: title,
        system,
        typicalPresentation: c.content,
        evidenceClass: 'Class_I_Clinical_Reference',
        reviewStatus: 'verified',
        sourceCitation: c.citation,
        sourceId: pcSrcId,
      },
    });
    conditionIdByCode.set(code, row.id);
  }

  // 7. Clinical Symptoms + Multilingual Term Synonyms (batched createMany for fast remote DB seeding)
  const symptomIdByCode = new Map<string, string>();
  const synonymRows: Array<{ canonicalType: string; canonicalCode: string; term: string; language: string; isExact: boolean }> = [];
  const queueSynonym = (canonicalType: string, canonicalCode: string, term: string, language: string) => {
    const clean = term.trim().toLowerCase();
    if (clean.length < 2) return;
    synonymRows.push({ canonicalType, canonicalCode, term: clean, language, isExact: true });
  };

  for (const sym of SYMPTOM_TAXONOMY) {
    const row = await prisma.clinicalSymptom.upsert({
      where: { code: sym.symptomId },
      update: {
        nameEn: sym.canonicalName,
        nameHi: sym.hindiDevanagari[0] || null,
        nameMr: sym.marathiDevanagari[0] || null,
        organSystem: sym.bodySystemId,
        suggestedRemedyCodes: sym.suggestedRemedyCodes || [],
      },
      create: {
        code: sym.symptomId,
        nameEn: sym.canonicalName,
        nameHi: sym.hindiDevanagari[0] || null,
        nameMr: sym.marathiDevanagari[0] || null,
        organSystem: sym.bodySystemId,
        suggestedRemedyCodes: sym.suggestedRemedyCodes || [],
        reviewStatus: 'verified',
      },
    });
    symptomIdByCode.set(sym.symptomId, row.id);

    for (const t of [...sym.medicalSynonyms, ...sym.colloquialEnglish]) {
      queueSynonym('symptom', sym.symptomId, t, 'en');
    }
    for (const t of sym.hindiDevanagari) queueSynonym('symptom', sym.symptomId, t, 'hi');
    for (const t of sym.hindiRomanized) queueSynonym('symptom', sym.symptomId, t, 'hinglish');
    for (const t of sym.marathiDevanagari) queueSynonym('symptom', sym.symptomId, t, 'mr');
    for (const t of sym.marathiRomanized) queueSynonym('symptom', sym.symptomId, t, 'mr_rom');
  }

  // Organ synonyms too
  for (const sys of ORGAN_TAXONOMY) {
    for (const org of sys.organs) {
      queueSynonym('organ', org.organId, org.organName, 'en');
      for (const s of org.synonyms || []) {
        queueSynonym('organ', org.organId, s, 'en');
      }
    }
  }

  // Remedy synonyms
  for (const r of CORE_ELECTROPATHY_REMEDIES) {
    queueSynonym('remedy', r.code, r.code, 'en');
    queueSynonym('remedy', r.code, r.name, 'en');
  }

  if (synonymRows.length > 0) {
    await prisma.medicalTermSynonym.createMany({ data: synonymRows, skipDuplicates: true });
  }

  // 8. Condition <-> Symptom Links (batched createMany)
  const edgeRows: Array<{ conditionId: string; symptomId: string; relationType: string; weight: number }> = [];
  for (const c of DISEASES_CORPUS_CHUNKS) {
    const condId = conditionIdByCode.get(c.code || c.citation);
    if (!condId) continue;
    const lowerContent = c.content.toLowerCase();
    for (const sym of SYMPTOM_TAXONOMY) {
      const symId = symptomIdByCode.get(sym.symptomId);
      if (!symId) continue;
      const hitTerms = [...sym.medicalSynonyms, ...sym.colloquialEnglish].filter((t) =>
        t.length >= 4 && lowerContent.includes(t.toLowerCase())
      );
      if (hitTerms.length >= 1) {
        edgeRows.push({
          conditionId: condId,
          symptomId: symId,
          relationType: hitTerms.length >= 2 ? 'hallmark' : 'common',
          weight: Math.min(1.0, 0.5 + hitTerms.length * 0.15),
        });
      }
    }
  }
  if (edgeRows.length > 0) {
    await prisma.conditionSymptomLink.createMany({ data: edgeRows, skipDuplicates: true });
  }
  const edgeCount = await prisma.conditionSymptomLink.count();

  // 9. Condition Investigations & Diagnostic Criteria
  for (const d of [...DIAGNOSTIC_CRITERIA_CORPUS_CHUNKS, ...INVESTIGATIONS_CORPUS_CHUNKS]) {
    const code = d.code || d.citation;
    const criteriaType = code.startsWith('DX-') ? 'diagnostic' : 'lab_panel';
    await prisma.conditionInvestigation.upsert({
      where: { code },
      update: {
        testName: extractTitleFromChunk(d.content, code),
        criteriaType,
        interpretation: d.content,
        sourceCitation: d.citation,
        sourceId: pcSrcId,
      },
      create: {
        code,
        testName: extractTitleFromChunk(d.content, code),
        criteriaType,
        interpretation: d.content,
        evidenceClass: 'Class_I_Clinical_Reference',
        reviewStatus: 'verified',
        sourceCitation: d.citation,
        sourceId: pcSrcId,
      },
    });
  }

  // 10. Safety Rules (Emergency Red Flags + Contraindications)
  for (const e of EMERGENCY_RED_FLAGS_CORPUS_CHUNKS) {
    const code = e.code || e.citation;
    await prisma.safetyRule.upsert({
      where: { code },
      update: {
        ruleType: 'emergency_red_flag',
        severity: 'critical',
        triggerSummary: extractTitleFromChunk(e.content, code),
        actionRequired: 'Immediate emergency escalation / halt oral protocol',
        messageEn: e.content,
        sourceCitation: e.citation,
        sourceId: safetySrcId,
      },
      create: {
        code,
        ruleType: 'emergency_red_flag',
        severity: 'critical',
        triggerSummary: extractTitleFromChunk(e.content, code),
        actionRequired: 'Immediate emergency escalation / halt oral protocol',
        messageEn: e.content,
        evidenceClass: 'Class_I_Mandatory_Safety',
        reviewStatus: 'verified',
        sourceCitation: e.citation,
        sourceId: safetySrcId,
      },
    });
  }

  for (const ct of CONTRAINDICATIONS_CORPUS_CHUNKS) {
    const code = ct.code || ct.citation;
    const appliesToRemedyId = code.includes('ELEC-RE')
      ? remedyIdByCode.get('R.E.') || null
      : code.includes('SLASS')
        ? remedyIdByCode.get('S.Lass') || null
        : null;
    await prisma.safetyRule.upsert({
      where: { code },
      update: {
        ruleType: appliesToRemedyId ? 'remedy_contraindication' : 'drug_interaction',
        severity: 'high',
        appliesToRemedyId,
        triggerSummary: extractTitleFromChunk(ct.content, code),
        actionRequired: 'Screen before prescribing; substitute safer alternative if triggered',
        safeAlternative: code.includes('ELEC-RE') ? 'W.E. or B.E.' : null,
        messageEn: ct.content,
        sourceCitation: ct.citation,
        sourceId: safetySrcId,
      },
      create: {
        code,
        ruleType: appliesToRemedyId ? 'remedy_contraindication' : 'drug_interaction',
        severity: 'high',
        appliesToRemedyId,
        triggerSummary: extractTitleFromChunk(ct.content, code),
        actionRequired: 'Screen before prescribing; substitute safer alternative if triggered',
        safeAlternative: code.includes('ELEC-RE') ? 'W.E. or B.E.' : null,
        messageEn: ct.content,
        evidenceClass: 'Class_II_A_Doctor_Curated',
        reviewStatus: 'verified',
        sourceCitation: ct.citation,
        sourceId: safetySrcId,
      },
    });
  }

  // 11. Link existing pgvector knowledge_chunks -> canonical graph entities (batched createMany)
  const chunks = await prisma.knowledgeChunk.findMany({
    select: { id: true, collectionType: true, category: true, metadata: true },
  });
  const linkRows: Array<{ chunkId: string; entityType: string; entityCode: string; relationRole: string }> = [];
  for (const ch of chunks) {
    const code = (ch.metadata as any)?.code;
    if (!code || typeof code !== 'string') continue;
    const entityType = mapChunkCollectionToEntityType(ch.collectionType, ch.category);
    linkRows.push({
      chunkId: ch.id,
      entityType,
      entityCode: code,
      relationRole: 'primary',
    });
  }
  if (linkRows.length > 0) {
    await prisma.knowledgeChunkLink.createMany({ data: linkRows, skipDuplicates: true });
  }
  const linkCount = await prisma.knowledgeChunkLink.count();

  // Summary counts
  const counts = {
    source_registries: await prisma.sourceRegistry.count(),
    remedy_identities: await prisma.remedyIdentity.count(),
    core_remedy_states: await prisma.coreRemedyState.count(),
    organ_action_records: await prisma.organActionRecord.count(),
    remedy_mappings: await prisma.remedyMapping.count(),
    disease_state_registries: await prisma.diseaseStateRegistry.count(),
    organ_concept_registries: await prisma.organConceptRegistry.count(),
    physiological_requirements: await prisma.physiologicalRequirement.count(),
    clinical_conditions: await prisma.clinicalCondition.count(),
    clinical_symptoms: await prisma.clinicalSymptom.count(),
    condition_symptom_links: edgeCount,
    condition_investigations: await prisma.conditionInvestigation.count(),
    safety_rules: await prisma.safetyRule.count(),
    medical_term_synonyms: await prisma.medicalTermSynonym.count(),
    knowledge_chunk_links: linkCount,
  };

  console.log('✅ Knowledge Graph Seeded Successfully:');
  console.log(JSON.stringify(counts, null, 2));

  await prisma.$disconnect();
  await pgPool.end();
}

seedKnowledgeGraph().catch((err) => {
  console.error('❌ Knowledge Graph seeding failed:', err);
  process.exit(1);
});
