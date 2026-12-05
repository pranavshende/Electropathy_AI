import { prisma } from '../db/prisma.js';
import { geminiService } from './geminiService.js';
import { piiRedactionService, KnownPatientPII } from './piiRedactionService.js';
import { knowledgeService } from './knowledgeService.js';
import { ragService } from './ragService.js';
import { consultationService } from './consultationService.js';
import { ForbiddenPatientAccessError } from './doctorPatientService.js';
import { stage3PatientAssessmentService, PatientAssessmentInput } from './stage3PatientAssessmentService.js';
import { stage4DiseaseStateResolverService } from './stage4DiseaseStateResolverService.js';
import { stage5ConvergenceEngine } from './stage5ConvergenceEngine.js';
import { stage6ProtocolOptimizerService } from './stage6ProtocolOptimizerService.js';

export interface StructuredDifferentialItem {
  conditionName: string;
  supportingFindings: string[];
  opposingFindings: string[];
  missingInfo: string[];
  followUpQuestions: string[];
  suggestedInvestigations: string[];
  clinicalUrgency: 'routine' | 'priority' | 'urgent' | 'emergency';
  citations: string[];
  limitations: string;
}

export interface TenPartTreatmentDraft {
  status: 'ai_draft';
  assessmentSummary: string;
  evidenceBasedOptions: Array<{ name: string; rationale: string; evidenceLevel: string }>;
  electropathyOptions: Array<{ remedyCode: string; name: string; dilution?: string; rationale: string; evidenceClass: string }>;
  supportingRationale: string;
  electropathyRemedyDetails: string;
  evidenceQualityAndCitations: string[];
  risksAndContraindications: string[];
  potentialInteractions: string[];
  monitoringConsiderations: string[];
  followUpRecommendations: string;
  doctorVerificationChecklist: string[];
}

export interface ExtractedClinicalFact {
  entityType: 'symptom' | 'medical_history' | 'medication' | 'allergy' | 'vital_observation';
  extractedData: Record<string, any>;
  originalStatement: string;
}

interface CopilotStructuredOutput {
  clinicalBrief: string;
  needsMoreInfo: boolean;
  followUpQuestions: string[];
  differentials: StructuredDifferentialItem[];
  treatmentDraft: TenPartTreatmentDraft;
  extractedFacts: ExtractedClinicalFact[];
}

const RED_FLAG_PATTERNS: Array<{ pattern: RegExp; alert: string }> = [
  { pattern: /\b(chest pain|angina|crushing pain|radiating.*arm|jaw pain)\b/i, alert: 'URGENT RED FLAG: Possible acute coronary syndrome / cardiopulmonary emergency.' },
  { pattern: /\b(shortness of breath|dyspnea|respiratory distress|severe hypoxia|cyanosis)\b/i, alert: 'URGENT RED FLAG: Acute respiratory compromise — assess airway, breathing, SpO2 immediately.' },
  { pattern: /\b(hemiplegia|facial droop|slurred speech|sudden weakness|neurological deficit|stroke|seizure|unconscious)\b/i, alert: 'URGENT RED FLAG: Acute neurological deficit / emergency — immediate stroke or seizure protocol required.' },
  { pattern: /\b(anaphylaxis|airway swelling|angioedema|stridor)\b/i, alert: 'EMERGENCY RED FLAG: Suspected anaphylaxis / airway obstruction.' },
  { pattern: /\b(hematemesis|melena|massive bleeding|hemorrhage|severe abdominal pain|rigid abdomen)\b/i, alert: 'URGENT RED FLAG: Suspected acute hemorrhage or surgical abdomen.' },
];

function stripPercentageScores(text: string): string {
  return text.replace(/\b\d{1,3}\s*%\s*(?:confidence|probability|likelihood|chance)?/gi, '').trim();
}

function detectEmergencyAlerts(text: string, latestVitals?: any): string[] {
  const alerts: string[] = [];
  for (const rule of RED_FLAG_PATTERNS) {
    if (rule.pattern.test(text)) {
      alerts.push(rule.alert);
    }
  }
  if (latestVitals) {
    if (latestVitals.spo2 !== null && latestVitals.spo2 !== undefined && latestVitals.spo2 < 90) {
      alerts.push(`URGENT RED FLAG: Critical hypoxemia recorded (SpO2 ${latestVitals.spo2}%).`);
    }
    if (latestVitals.bloodPressureSys !== null && latestVitals.bloodPressureSys !== undefined && latestVitals.bloodPressureSys >= 180) {
      alerts.push(`URGENT RED FLAG: Hypertensive crisis range BP (${latestVitals.bloodPressureSys}/${latestVitals.bloodPressureDia || '?'}).`);
    }
  }
  return Array.from(new Set(alerts));
}

function ruleBasedFactExtract(query: string): ExtractedClinicalFact[] {
  const facts: ExtractedClinicalFact[] = [];
  const lower = query.toLowerCase();

  const allergyMatch = query.match(/(?:allergic to|allergy to)\s+([a-zA-Z0-9\s-]{2,40})/i);
  if (allergyMatch?.[1]) {
    facts.push({
      entityType: 'allergy',
      extractedData: { allergen: allergyMatch[1].trim(), severity: 'moderate' },
      originalStatement: query,
    });
  }

  const bpMatch = query.match(/\bBP\s*[:=]?\s*(\d{2,3})\s*\/\s*(\d{2,3})\b/i);
  if (bpMatch?.[1] && bpMatch?.[2]) {
    facts.push({
      entityType: 'vital_observation',
      extractedData: { bloodPressureSys: parseInt(bpMatch[1], 10), bloodPressureDia: parseInt(bpMatch[2], 10) },
      originalStatement: bpMatch[0],
    });
  }

  const medMatch = query.match(/(?:taking|on|prescribed)\s+([A-Z][a-zA-Z0-9-]{2,30}(?:\s+\d+\s*mg)?)/);
  if (medMatch?.[1]) {
    facts.push({
      entityType: 'medication',
      extractedData: { medicationName: medMatch[1].trim(), medicationStatus: 'current' },
      originalStatement: query,
    });
  }

  const knownSymptomTerms = ['fever', 'headache', 'cough', 'pain', 'swelling', 'fatigue', 'acidity', 'constipation', 'dizziness', 'rash'];
  for (const term of knownSymptomTerms) {
    if (lower.includes(term)) {
      facts.push({
        entityType: 'symptom',
        extractedData: { symptom: term.charAt(0).toUpperCase() + term.slice(1) },
        originalStatement: query,
      });
      break;
    }
  }

  return facts;
}

export class ClinicalCopilotService {
  /**
   * Mode 1: Patient Consultation Mode (strictly scoped to single authorized patient & consultation)
   */
  async processConsultationMessage(
    doctorId: string,
    consultationId: string,
    rawQuery: string,
    preferredLang: 'en' | 'hi' | 'mr' = 'en'
  ) {
    const cleanQuery = geminiService.sanitizeInput(rawQuery);
    if (!cleanQuery) throw new Error('Clinical query cannot be empty.');

    const consultation = await consultationService.getConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');

    const patient = consultation.patient;
    const knownPii: KnownPatientPII = {
      fullName: patient.fullName,
      phone: patient.phone,
      email: patient.email,
      address: patient.address,
      city: patient.city,
      patientCode: patient.patientCode,
    };

    // Find or create AIConversation strictly bound to (doctorId, patientId, consultationId)
    let aiConv = await prisma.aIConversation.findFirst({
      where: {
        doctorId,
        patientId: patient.id,
        consultationId,
        mode: 'patient_consultation',
      },
    });

    if (!aiConv) {
      aiConv = await prisma.aIConversation.create({
        data: {
          doctorId,
          patientId: patient.id,
          consultationId,
          mode: 'patient_consultation',
          title: `Consultation Copilot — ${patient.patientCode}`,
          language: preferredLang,
        },
      });
    }

    await prisma.aIConversationMessage.create({
      data: {
        aiConversationId: aiConv.id,
        role: 'user',
        content: cleanQuery,
      },
    });

    const latestVitals = consultation.clinicalObservations[0] || patient.clinicalObservations[0] || null;
    const combinedText = `${consultation.chiefComplaint || ''} ${cleanQuery}`;
    const emergencyAlerts = detectEmergencyAlerts(combinedText, latestVitals);

    // Retrieve Knowledge Base matches via Dynamic Top-K 8-Collection Hybrid RAG (fallback to in-memory if empty)
    const ragQuery = `${consultation.chiefComplaint || ''} ${cleanQuery}`.trim();
    const wordCountForRag = cleanQuery.split(/\s+/).filter(Boolean).length;
    const dynamicTopK = emergencyAlerts.length > 0 ? 5 : wordCountForRag < 6 ? 3 : 4;
    const hybridResult = await ragService.hybridSearch(ragQuery, { limit: dynamicTopK }).catch(() => ({
      chunks: [],
      abstained: true,
      abstentionReason: undefined,
    }));

    // Deduplicate overlapping chunks by ID / prefix before assembling context
    const seenChunkContent = new Set<string>();
    const rawMatches =
      hybridResult.chunks.length > 0
        ? hybridResult.chunks.map((c) => ({
            id: c.id,
            category: c.collectionType,
            citation: c.citation,
            content: c.content,
            evidenceClass: c.evidenceClass,
            metadata: c.metadata,
          }))
        : await knowledgeService.findMatchingKnowledge(ragQuery, { limit: dynamicTopK });

    const knowledgeMatches = rawMatches.filter((m) => {
      const sig = m.content.slice(0, 120).toLowerCase();
      if (seenChunkContent.has(sig)) return false;
      seenChunkContent.add(sig);
      return true;
    });

    const knowledgeAbstained = hybridResult.abstained && knowledgeMatches.length === 0;

    // Run Stages 3-6 Electropathy Convergence Engine using DE-IDENTIFIED demographics only
    const assessmentInput: PatientAssessmentInput = {
      fullName: '[PATIENT_REF]',
      age: patient.age || 35,
      gender: (patient.gender as any) || 'other',
      contactNumber: '[REDACTED]',
      chiefComplaints: [
        {
          complaint: piiRedactionService.redact(consultation.chiefComplaint || cleanQuery, knownPii),
          severity: 6,
        },
      ],
      presentIllnessDescription: piiRedactionService.redact(cleanQuery, knownPii),
      knownAllergies: patient.allergies.map((a: any) => a.allergen),
      chronicConditions: patient.medicalHistory.map((h: any) => h.condition),
    };

    const assessment = stage3PatientAssessmentService.assessPatient(assessmentInput);
    const resolution = stage4DiseaseStateResolverService.resolveDiseaseStates(assessment);
    const convergence = stage5ConvergenceEngine.evaluateConvergence(resolution);
    const dualProtocol = stage6ProtocolOptimizerService.optimizeProtocol(convergence, assessment);

    // Selective & compact de-identified patient context (omits redundant "None reported" fields to cut tokens safely)
    const contextLines: string[] = [
      `Demographics: Age ${patient.age ?? 'Unspecified'}, Gender ${patient.gender ?? 'Unspecified'}`,
      `Chief Complaint: ${consultation.chiefComplaint || 'Unspecified'}`,
    ];
    if (patient.allergies.length) {
      contextLines.push(`Allergies: ${patient.allergies.map((a: any) => `${a.allergen}(${a.severity || 'mod'})`).join('; ')}`);
    }
    if (patient.medicalHistory.length) {
      contextLines.push(`History: ${patient.medicalHistory.map((h: any) => `${h.condition}[${h.status}]`).join('; ')}`);
    }
    if (patient.medications.length) {
      contextLines.push(`Meds: ${patient.medications.map((m: any) => `${m.medicationName} ${m.dosage || ''}`.trim()).join('; ')}`);
    }
    if (latestVitals) {
      contextLines.push(
        `Vitals: BP ${latestVitals.bloodPressureSys || '?'}/${latestVitals.bloodPressureDia || '?'}, HR ${latestVitals.heartRate || '?'}, Temp ${latestVitals.temperatureC || '?'}C, SpO2 ${latestVitals.spo2 || '?'}%, BMI ${latestVitals.bmi || '?'}`
      );
    }
    if (consultation.confirmedDiagnoses.length) {
      contextLines.push(`Confirmed Dx: ${consultation.confirmedDiagnoses.map((d: any) => d.diagnosisName).join('; ')}`);
    }
    const redactedPatientContext = piiRedactionService.redact(contextLines.join('\n'), knownPii);

    const chunkSliceLen = emergencyAlerts.length > 0 ? 360 : 280;
    const knowledgeContext =
      knowledgeMatches.length > 0
        ? knowledgeMatches
            .map((m, i) => `[KB-${i + 1}|${m.category}|${m.citation || m.id}]: ${m.content.slice(0, chunkSliceLen)}`)
            .join('\n')
        : 'None';

    const wordCount = cleanQuery.split(/\s+/).filter(Boolean).length;
    const sparseInput = wordCount < 5 && !consultation.chiefComplaint && !latestVitals;

    const langLabel = preferredLang === 'hi' ? 'Hindi' : preferredLang === 'mr' ? 'Marathi' : 'English';
    const systemInstruction = `Doctor-facing Electropathy & Integrative CDSS Copilot. Rules: address Doctor only (${langLabel}); ZERO percentage probabilities; cite ONLY IDs from KB or Convergence; separate Evidence-Based vs Electropathy options as AI drafts for Doctor review; output strict compact JSON.`;

    const prompt = `PATIENT:${redactedPatientContext}
QUERY:${piiRedactionService.redact(cleanQuery, knownPii)}
RED_FLAGS:${emergencyAlerts.length ? emergencyAlerts.join('; ') : 'None'}
KB:${knowledgeContext}
CONVERGENCE:${resolution.primaryDiseaseState.stateName}|OptA:${dualProtocol.optionA?.bottles?.map((b: any) => `${b.remedyCode}(${b.dilution})`).join(',') || 'Evaluate'}
JSON_SCHEMA:{"clinicalBrief":str,"needsMoreInfo":bool,"followUpQuestions":[str],"differentials":[{"conditionName":str,"supportingFindings":[str],"opposingFindings":[str],"missingInfo":[str],"followUpQuestions":[str],"suggestedInvestigations":[str],"clinicalUrgency":"routine|priority|urgent|emergency","citations":[str],"limitations":str}],"treatmentDraft":{"status":"ai_draft","assessmentSummary":str,"evidenceBasedOptions":[{"name":str,"rationale":str,"evidenceLevel":str}],"electropathyOptions":[{"remedyCode":str,"name":str,"dilution":str,"rationale":str,"evidenceClass":str}],"supportingRationale":str,"electropathyRemedyDetails":str,"evidenceQualityAndCitations":[str],"risksAndContraindications":[str],"potentialInteractions":[str],"monitoringConsiderations":[str],"followUpRecommendations":str,"doctorVerificationChecklist":[str]},"extractedFacts":[{"entityType":"symptom|medical_history|medication|allergy|vital_observation","extractedData":{},"originalStatement":str}]}`;

    let structured: CopilotStructuredOutput;
    let modelUsed = 'deterministic-cdss-fallback';
    let latencyMs = 0;

    try {
      const llmRes = await geminiService.generateStructuredJson<CopilotStructuredOutput>(
        prompt,
        systemInstruction,
        knownPii,
        { doctorId, maxOutputTokens: 2048 }
      );
      structured = llmRes.data;
      modelUsed = llmRes.model;
      latencyMs = llmRes.latencyMs;
    } catch (err: any) {
      // Deterministic grounded fallback when LLM is offline/rate-limited
      const start = Date.now();
      structured = this.buildDeterministicFallback({
        cleanQuery,
        sparseInput,
        patient,
        latestVitals,
        emergencyAlerts,
        knowledgeMatches,
        resolution,
        dualProtocol,
        assessment,
      });
      latencyMs = Date.now() - start;
      console.warn('[CLINICAL COPILOT] Using deterministic grounded fallback:', err.message);
    }

    // Enforce zero percentage confidence scores, Citation Validation & Draft status invariants
    const sanitizedDifferentials: StructuredDifferentialItem[] = (structured.differentials || []).map((d) => {
      const citationCheck = ragService.validateCitations(d.citations || [], knowledgeMatches as any);
      return {
        conditionName: stripPercentageScores(d.conditionName || 'Undifferentiated Clinical Presentation'),
        supportingFindings: (d.supportingFindings || []).map(stripPercentageScores),
        opposingFindings: (d.opposingFindings || []).map(stripPercentageScores),
        missingInfo: d.missingInfo || [],
        followUpQuestions: d.followUpQuestions || [],
        suggestedInvestigations: d.suggestedInvestigations || [],
        clinicalUrgency: ['routine', 'priority', 'urgent', 'emergency'].includes(d.clinicalUrgency)
          ? d.clinicalUrgency
          : emergencyAlerts.length > 0
            ? 'urgent'
            : 'routine',
        citations:
          citationCheck.verifiedCitations.length > 0
            ? citationCheck.verifiedCitations
            : knowledgeMatches.slice(0, 2).map((m) => m.citation || m.id),
        limitations: knowledgeAbstained
          ? 'Insufficient verified knowledge base evidence for this presentation — rely on standard clinical evaluation.'
          : stripPercentageScores(
              d.limitations || 'AI-assisted differential hypothesis only; requires Doctor clinical correlation.'
            ),
      };
    });

    const safeTreatmentDraft: TenPartTreatmentDraft = {
      ...(structured.treatmentDraft || {}),
      status: 'ai_draft',
      assessmentSummary: structured.treatmentDraft?.assessmentSummary || structured.clinicalBrief || '',
      evidenceBasedOptions: structured.treatmentDraft?.evidenceBasedOptions || [],
      electropathyOptions: structured.treatmentDraft?.electropathyOptions || [],
      supportingRationale: structured.treatmentDraft?.supportingRationale || '',
      electropathyRemedyDetails: structured.treatmentDraft?.electropathyRemedyDetails || '',
      evidenceQualityAndCitations: structured.treatmentDraft?.evidenceQualityAndCitations || [],
      risksAndContraindications: structured.treatmentDraft?.risksAndContraindications || [],
      potentialInteractions: structured.treatmentDraft?.potentialInteractions || [],
      monitoringConsiderations: structured.treatmentDraft?.monitoringConsiderations || [],
      followUpRecommendations: structured.treatmentDraft?.followUpRecommendations || 'Re-evaluate per clinical course.',
      doctorVerificationChecklist: structured.treatmentDraft?.doctorVerificationChecklist || [
        'Verify allergies and current medications before prescribing.',
        'Confirm differential diagnosis with physical examination/investigations.',
      ],
    };

    // Persist DifferentialDiagnosis rows (ai_draft)
    const savedDifferentials = [];
    for (const dx of sanitizedDifferentials.slice(0, 5)) {
      const row = await prisma.differentialDiagnosis.create({
        data: {
          consultationId,
          patientId: patient.id,
          doctorId,
          conditionName: dx.conditionName,
          supportingFindings: dx.supportingFindings,
          opposingFindings: dx.opposingFindings,
          missingInfo: dx.missingInfo,
          followUpQuestions: dx.followUpQuestions,
          suggestedInvestigations: dx.suggestedInvestigations,
          clinicalUrgency: dx.clinicalUrgency,
          citations: dx.citations,
          limitations: dx.limitations,
          doctorStatus: 'ai_draft',
        },
      });
      savedDifferentials.push(row);
    }

    // Stage extracted facts into PendingExtraction ONLY (never silently mutate patient history!)
    const candidateFacts =
      Array.isArray(structured.extractedFacts) && structured.extractedFacts.length > 0
        ? structured.extractedFacts
        : ruleBasedFactExtract(cleanQuery);

    const savedExtractions = [];
    for (const fact of candidateFacts.slice(0, 6)) {
      if (!['symptom', 'medical_history', 'medication', 'allergy', 'vital_observation'].includes(fact.entityType)) {
        continue;
      }
      const row = await prisma.pendingExtraction.create({
        data: {
          aiConversationId: aiConv.id,
          consultationId,
          patientId: patient.id,
          doctorId,
          entityType: fact.entityType,
          extractedData: fact.extractedData || {},
          originalStatement: fact.originalStatement || cleanQuery,
          confirmationStatus: 'pending',
        },
      });
      savedExtractions.push(row);
    }

    const recommendation = await prisma.aIRecommendation.create({
      data: {
        aiConversationId: aiConv.id,
        consultationId,
        patientId: patient.id,
        doctorId,
        recommendationType: 'treatment_draft',
        payload: {
          differentials: sanitizedDifferentials,
          treatmentDraft: safeTreatmentDraft,
          dualProtocol,
        } as any,
      },
    });

    const responsePayload = {
      emergencyAlerts,
      needsMoreInfo: Boolean(structured.needsMoreInfo || sparseInput),
      followUpQuestions: structured.followUpQuestions || [],
      differentials: savedDifferentials,
      treatmentDraft: safeTreatmentDraft,
      dualProtocol,
      recommendationId: recommendation.id,
      pendingExtractions: savedExtractions,
    };

    const assistantMsg = await prisma.aIConversationMessage.create({
      data: {
        aiConversationId: aiConv.id,
        role: 'assistant',
        content: structured.clinicalBrief,
        structuredPayload: responsePayload as any,
        model: modelUsed,
        latencyMs,
      },
    });

    return {
      aiConversationId: aiConv.id,
      message: assistantMsg,
      ...responsePayload,
    };
  }

  /**
   * Mode 2: General Knowledge Mode (Stateless, Zero Patient PHI)
   */
  async processGeneralKnowledgeQuery(
    doctorId: string,
    rawQuery: string,
    preferredLang: 'en' | 'hi' | 'mr' = 'en',
    aiConversationId?: string
  ) {
    const cleanQuery = geminiService.sanitizeInput(rawQuery);
    if (!cleanQuery) throw new Error('Query cannot be empty.');

    let aiConv = aiConversationId
      ? await prisma.aIConversation.findFirst({
          where: { id: aiConversationId, doctorId, mode: 'general_knowledge' },
        })
      : null;

    if (!aiConv) {
      aiConv = await prisma.aIConversation.create({
        data: {
          doctorId,
          patientId: null, // Strictly NULL in General Knowledge Mode
          consultationId: null,
          mode: 'general_knowledge',
          title: cleanQuery.slice(0, 60),
          language: preferredLang,
        },
      });
    }

    await prisma.aIConversationMessage.create({
      data: {
        aiConversationId: aiConv.id,
        role: 'user',
        content: cleanQuery,
      },
    });

    const hybridRes = await ragService.hybridSearch(cleanQuery, { limit: 6 }).catch(() => ({
      chunks: [],
      abstained: true,
      abstentionReason: 'Insufficient verified knowledge base evidence for this presentation.',
    }));
    const knowledgeMatches =
      hybridRes.chunks.length > 0
        ? hybridRes.chunks.map((c) => ({
            id: c.id,
            category: c.collectionType,
            citation: c.citation,
            content: c.content,
            metadata: c.metadata,
          }))
        : await knowledgeService.findMatchingKnowledge(cleanQuery, { limit: 6 });

    const kbText = knowledgeMatches
      .map((m, i) => `[${i + 1}] (${m.category} | ${m.citation || m.id}): ${m.content}`)
      .join('\n\n');

    const systemInstruction = `You are a Medical & Electropathy Knowledge Assistant for authorized Doctors in General Knowledge Mode (zero patient PHI).
Provide structured, evidence-aware educational reference distinguishing standard clinical literature from Count Cesare Mattei's Electropathy literature. Never fabricate citations.`;

    const prompt = `CLINICAL / ELECTROPATHY REFERENCE QUERY:
${cleanQuery}

RETRIEVED VERIFIED KNOWLEDGE CHUNKS:
${kbText || 'No exact knowledge chunks matched.'}`;

    let answerText = '';
    let modelUsed = 'knowledge-base-synthesis';
    let latencyMs = 0;

    try {
      const llmRes = await geminiService.generateText(prompt, systemInstruction, {
        temperature: 0.2,
        maxOutputTokens: 1536,
        doctorId,
        allowZeroPhiCache: true, // Strictly zero-PHI General Knowledge mode
      });
      answerText = llmRes.text;
      modelUsed = llmRes.model;
      latencyMs = llmRes.latencyMs;
    } catch {
      answerText =
        knowledgeMatches.length > 0
          ? `### Retrieved Clinical & Electropathy References\n\n${knowledgeMatches
              .map((m, i) => `**${i + 1}. ${m.category || 'Clinical Reference'}** (${m.citation || m.id})\n${m.content}`)
              .join('\n\n')}`
          : 'No matching verified references were found in the current knowledge base for this query.';
    }

    const assistantMsg = await prisma.aIConversationMessage.create({
      data: {
        aiConversationId: aiConv.id,
        role: 'assistant',
        content: answerText,
        structuredPayload: {
          mode: 'general_knowledge',
          citations: knowledgeMatches.map((m) => ({ id: m.id, category: m.category, citation: m.citation })),
        } as any,
        model: modelUsed,
        latencyMs,
      },
    });

    return {
      aiConversationId: aiConv.id,
      mode: 'general_knowledge',
      message: assistantMsg,
      citations: knowledgeMatches,
    };
  }

  async getConsultationAiHistory(doctorId: string, consultationId: string) {
    const consultation = await consultationService.getConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');

    const aiConv = await prisma.aIConversation.findFirst({
      where: { doctorId, consultationId, mode: 'patient_consultation' },
      include: {
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });

    const [differentials, pendingExtractions] = await Promise.all([
      prisma.differentialDiagnosis.findMany({
        where: { consultationId },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.pendingExtraction.findMany({
        where: { consultationId, confirmationStatus: 'pending' },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      aiConversationId: aiConv?.id || null,
      messages: aiConv?.messages || [],
      differentials,
      pendingExtractions,
    };
  }

  /**
   * Doctor Confirmation Gate: AI-extracted facts only enter permanent history when Doctor clicks Confirm.
   */
  async reviewPendingExtraction(
    doctorId: string,
    consultationId: string,
    extractionId: string,
    action: 'confirm' | 'reject',
    editedData?: Record<string, any>
  ) {
    const consultation = await consultationService.getConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');

    const extraction = await prisma.pendingExtraction.findFirst({
      where: { id: extractionId, consultationId, doctorId },
    });
    if (!extraction) throw new Error('Pending extraction not found.');

    if (action === 'reject') {
      const rejected = await prisma.pendingExtraction.update({
        where: { id: extractionId },
        data: { confirmationStatus: 'rejected', reviewedAt: new Date() },
      });
      return { extraction: rejected, promotedRecord: null };
    }

    const data = editedData || (extraction.extractedData as Record<string, any>);

    const result = await prisma.$transaction(async (tx: any) => {
      let promoted: any = null;

      if (extraction.entityType === 'symptom') {
        promoted = await tx.patientSymptom.create({
          data: {
            clinicalPatientId: extraction.patientId,
            consultationId,
            symptom: String(data.symptom || 'Unspecified symptom'),
            severity: data.severity || null,
            duration: data.duration || null,
            originalStatement: extraction.originalStatement,
            sourceType: 'ai_extracted_confirmed',
            confirmationStatus: 'confirmed',
            confirmedByDoctorId: doctorId,
            verificationStatus: 'practitioner_verified',
          },
        });
      } else if (extraction.entityType === 'medical_history') {
        promoted = await tx.patientMedicalHistory.create({
          data: {
            clinicalPatientId: extraction.patientId,
            consultationId,
            condition: String(data.condition || 'Unspecified condition'),
            status: data.status || 'current',
            description: data.description || null,
            originalStatement: extraction.originalStatement,
            sourceType: 'ai_extracted_confirmed',
            confirmationStatus: 'confirmed',
            confirmedByDoctorId: doctorId,
            verificationStatus: 'practitioner_verified',
          },
        });
      } else if (extraction.entityType === 'medication') {
        promoted = await tx.patientMedication.create({
          data: {
            clinicalPatientId: extraction.patientId,
            consultationId,
            medicationName: String(data.medicationName || data.name || 'Unspecified medication'),
            dosage: data.dosage || null,
            frequency: data.frequency || null,
            medicationStatus: data.medicationStatus || 'current',
            originalStatement: extraction.originalStatement,
            sourceType: 'ai_extracted_confirmed',
            confirmationStatus: 'confirmed',
            confirmedByDoctorId: doctorId,
            verificationStatus: 'practitioner_verified',
          },
        });
      } else if (extraction.entityType === 'allergy') {
        promoted = await tx.patientAllergy.create({
          data: {
            clinicalPatientId: extraction.patientId,
            consultationId,
            allergen: String(data.allergen || 'Unspecified allergen'),
            severity: data.severity || 'moderate',
            reaction: data.reaction || null,
            originalStatement: extraction.originalStatement,
            sourceType: 'ai_extracted_confirmed',
            confirmationStatus: 'confirmed',
            confirmedByDoctorId: doctorId,
            verificationStatus: 'practitioner_verified',
          },
        });
      } else if (extraction.entityType === 'vital_observation') {
        promoted = await tx.clinicalObservation.create({
          data: {
            patientId: extraction.patientId,
            consultationId,
            recordedByDoctorId: doctorId,
            bloodPressureSys: data.bloodPressureSys ? Number(data.bloodPressureSys) : null,
            bloodPressureDia: data.bloodPressureDia ? Number(data.bloodPressureDia) : null,
            heartRate: data.heartRate ? Number(data.heartRate) : null,
            temperatureC: data.temperatureC ? Number(data.temperatureC) : null,
            spo2: data.spo2 ? Number(data.spo2) : null,
            additionalFindings: extraction.originalStatement,
          },
        });
      }

      const updatedExtraction = await tx.pendingExtraction.update({
        where: { id: extractionId },
        data: { confirmationStatus: 'confirmed', reviewedAt: new Date() },
      });

      await tx.patientProfileHistory.create({
        data: {
          clinicalPatientId: extraction.patientId,
          eventType: 'AI_FACT_CONFIRMED',
          title: `Confirmed AI-Extracted ${extraction.entityType}`,
          description: extraction.originalStatement || JSON.stringify(data),
        },
      });

      return { extraction: updatedExtraction, promotedRecord: promoted };
    });

    return result;
  }

  async promoteDifferentialToConfirmed(
    doctorId: string,
    consultationId: string,
    ddxId: string,
    clinicalJustification?: string
  ) {
    const consultation = await consultationService.getConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');

    const ddx = await prisma.differentialDiagnosis.findFirst({
      where: { id: ddxId, consultationId, doctorId },
    });
    if (!ddx) throw new Error('Differential diagnosis row not found.');

    return prisma.$transaction(async (tx: any) => {
      await tx.differentialDiagnosis.update({
        where: { id: ddxId },
        data: { doctorStatus: 'promoted_to_confirmed' },
      });

      return tx.confirmedDiagnosis.create({
        data: {
          consultationId,
          patientId: consultation.patientId,
          doctorId,
          diagnosisName: ddx.conditionName,
          clinicalJustification: clinicalJustification || `Promoted from AI Differential Diagnosis (${ddx.clinicalUrgency})`,
        },
      });
    });
  }

  async listDoctorConversations(
    doctorId: string,
    filters: { mode?: string; patientId?: string; search?: string } = {}
  ) {
    const where: any = { doctorId };
    if (filters.mode && filters.mode !== 'all') where.mode = filters.mode;
    if (filters.patientId) where.patientId = filters.patientId;
    if (filters.search?.trim()) {
      where.OR = [
        { title: { contains: filters.search.trim(), mode: 'insensitive' } },
        { messages: { some: { content: { contains: filters.search.trim(), mode: 'insensitive' } } } },
      ];
    }

    return prisma.aIConversation.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 40,
      include: {
        patient: { select: { id: true, patientCode: true, fullName: true } },
        consultation: { select: { id: true, chiefComplaint: true, status: true, visitDate: true } },
        messages: { take: 1, orderBy: { createdAt: 'desc' }, select: { content: true, role: true, createdAt: true } },
      },
    });
  }

  async getDoctorConversationById(doctorId: string, convId: string) {
    const conv = await prisma.aIConversation.findUnique({
      where: { id: convId },
      include: {
        patient: { select: { id: true, patientCode: true, fullName: true, age: true, gender: true } },
        consultation: { select: { id: true, chiefComplaint: true, status: true, visitDate: true } },
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!conv) return null;
    if (conv.doctorId !== doctorId) {
      throw new ForbiddenPatientAccessError('Forbidden: AI conversation belongs to another clinician.');
    }
    return conv;
  }

  async renameDoctorConversation(doctorId: string, convId: string, title: string) {
    const conv = await prisma.aIConversation.findUnique({ where: { id: convId } });
    if (!conv || conv.doctorId !== doctorId) {
      throw new ForbiddenPatientAccessError('Conversation not found or unauthorized.');
    }
    return prisma.aIConversation.update({
      where: { id: convId },
      data: { title: title.trim().slice(0, 120) },
    });
  }

  async deleteDoctorConversation(doctorId: string, convId: string) {
    const conv = await prisma.aIConversation.findUnique({ where: { id: convId } });
    if (!conv || conv.doctorId !== doctorId) {
      throw new ForbiddenPatientAccessError('Conversation not found or unauthorized.');
    }
    await prisma.aIConversation.delete({ where: { id: convId } });
    return { deleted: true };
  }

  async searchMedicalLibrary(filters: { query?: string; category?: string; page?: number; limit?: number } = {}) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(40, Math.max(1, filters.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = {
      reviewStatus: 'verified',
      isApproved: true,
      isEnabled: true,
    };

    if (filters.category && filters.category !== 'all') {
      where.collectionType = filters.category;
    }

    if (filters.query?.trim()) {
      const q = filters.query.trim();
      where.OR = [
        { content: { contains: q, mode: 'insensitive' } },
        { category: { contains: q, mode: 'insensitive' } },
        { document: { title: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const [total, items] = await Promise.all([
      prisma.knowledgeChunk.count({ where }),
      prisma.knowledgeChunk.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          collectionType: true,
          evidenceClass: true,
          category: true,
          content: true,
          metadata: true,
          createdAt: true,
          document: {
            select: {
              id: true,
              title: true,
              sourceName: true,
              publicationDate: true,
              evidenceClass: true,
            },
          },
        },
      }),
    ]);

    return {
      items,
      total,
      pagination: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
    };
  }

  async submitRecommendationFeedback(
    doctorId: string,
    recId: string,
    doctorFeedback: string,
    feedbackReason?: string
  ) {
    const rec = await prisma.aIRecommendation.findUnique({ where: { id: recId } });
    if (!rec || rec.doctorId !== doctorId) {
      throw new ForbiddenPatientAccessError('Recommendation not found or unauthorized.');
    }
    return prisma.aIRecommendation.update({
      where: { id: recId },
      data: { doctorFeedback, feedbackReason: feedbackReason || null },
    });
  }

  private buildDeterministicFallback(ctx: {
    cleanQuery: string;
    sparseInput: boolean;
    patient: any;
    latestVitals: any;
    emergencyAlerts: string[];
    knowledgeMatches: any[];
    resolution: any;
    dualProtocol: any;
    assessment: any;
  }): CopilotStructuredOutput {
    const followUps = ctx.sparseInput
      ? [
          'What is the exact duration, onset pattern, and severity of the primary complaint?',
          'Are baseline vitals (BP, HR, Temperature, SpO2) available for this visit?',
          'Are there any known drug/remedy allergies or current concurrent medications?',
        ]
      : ['Confirm symptom progression since prior visit and review targeted investigations.'];

    const primaryBottles = ctx.dualProtocol?.optionA?.bottles || [];
    const remedyOptions = primaryBottles.map((b: any) => ({
      remedyCode: b.remedyCode || b.code || 'S1',
      name: b.remedyName || b.name || 'Scrofoloso 1',
      dilution: b.dilution || 'D3',
      rationale: b.role || 'Primary state-organ convergence match',
      evidenceClass: 'Class II-A: Doctor Curated Electropathy Core',
    }));

    return {
      clinicalBrief: ctx.sparseInput
        ? 'Clinical details are currently brief. Please review the targeted follow-up questions below before finalizing a differential diagnosis.'
        : `Clinical decision support generated from patient history, Electropathy Treatment Reference (${ctx.resolution.primaryDiseaseState.stateName}), and verified medical literature.`,
      needsMoreInfo: ctx.sparseInput,
      followUpQuestions: followUps,
      differentials: [
        {
          conditionName: `${ctx.resolution.primaryDiseaseState.stateName} Clinical Pattern`,
          supportingFindings: [ctx.cleanQuery],
          opposingFindings: ['Requires physical exam and laboratory confirmation'],
          missingInfo: ctx.latestVitals ? [] : ['Current visit vitals not yet logged'],
          followUpQuestions: followUps,
          suggestedInvestigations: ['CBC', 'ESR / CRP (as clinically indicated)'],
          clinicalUrgency: ctx.emergencyAlerts.length > 0 ? 'urgent' : 'routine',
          citations: ctx.knowledgeMatches.map((m) => m.citation || m.id),
          limitations: 'Structured CDSS synthesis without external LLM; verify clinically.',
        },
      ],
      treatmentDraft: {
        status: 'ai_draft',
        assessmentSummary: `Primary Pathophysiological Axis: ${ctx.resolution.primaryDiseaseState.stateName}`,
        evidenceBasedOptions: [
          {
            name: 'Standard Clinical Workup & Symptom-Directed Care',
            rationale: 'Establish objective diagnostic baseline prior to definitive intervention.',
            evidenceLevel: 'Class I: Standard Clinical Governance',
          },
        ],
        electropathyOptions: remedyOptions,
        supportingRationale: 'Derived from dual-table core remedy state-organ convergence.',
        electropathyRemedyDetails: remedyOptions.map((r: any) => `${r.remedyCode} (${r.dilution})`).join(', ') || 'Evaluate clinically',
        evidenceQualityAndCitations: ctx.knowledgeMatches.map((m) => `${m.category}: ${m.citation || m.id}`),
        risksAndContraindications: ctx.assessment?.safetyGate?.warnings || ['Check patient allergy banner before prescribing.'],
        potentialInteractions: ['Verify concurrent allopathic medications for overlapping physiological effects.'],
        monitoringConsiderations: ['Monitor vitals and symptom progression at scheduled follow-up.'],
        followUpRecommendations: 'Schedule reassessment in 5–7 days or earlier if red flags develop.',
        doctorVerificationChecklist: [
          'Confirm allergies and comorbidities.',
          'Review draft Electropathy dilutions and evidence-based options before approval.',
        ],
      },
      extractedFacts: ruleBasedFactExtract(ctx.cleanQuery),
    };
  }
}

export const clinicalCopilotService = new ClinicalCopilotService();
