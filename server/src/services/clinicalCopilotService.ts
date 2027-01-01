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
import { documentAnalysisService } from './documentAnalysisService.js';
import { knowledgeGraphService } from './knowledgeGraphService.js';
import { hasNonNegatedMatch } from '../utils/clinicalNegation.js';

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
  entityType:
    | 'symptom'
    | 'medical_history'
    | 'medication'
    | 'allergy'
    | 'vital_observation'
    | 'demographics'
    | 'chief_complaint'
    | 'lifestyle';
  extractedData: Record<string, any>;
  originalStatement: string;
}

export interface IntakeSlotStatus {
  key: 'demographics' | 'chiefComplaint' | 'symptoms' | 'vitals' | 'allergies' | 'medicalHistory' | 'medications' | 'lifestyle';
  label: string;
  status: 'confirmed' | 'pending_autofill' | 'missing';
  critical: boolean;
  summary: string | null;
}

interface CopilotStructuredOutput {
  clinicalReasoning?: string;
  clinicalBrief: string;
  needsMoreInfo: boolean;
  followUpQuestions: string[];
  differentials: StructuredDifferentialItem[];
  treatmentDraft: TenPartTreatmentDraft;
  extractedFacts: ExtractedClinicalFact[];
}

const RED_FLAG_PATTERNS: Array<{
  pattern: RegExp;
  alert: Record<'en' | 'hi' | 'mr', string>;
}> = [
  {
    pattern: /\b(chest pain|chest pressure|pressure in (?:the )?(?:center of )?chest|chest discomfort|angina|crushing pain|(?:radiating|spreading).*?(?:left arm|arm|jaw|back)|jaw pain|diaphoresis|cold sweat(?:s|ing)?)\b|छाती\s*में\s*दर्द|सीने\s*में\s*दर्द|छातीत\s*दुखणे|छातीत\s*वेदना/i,
    alert: {
      en: 'URGENT RED FLAG: Possible acute coronary syndrome / cardiopulmonary emergency.',
      hi: 'तत्काल आपातकालीन चेतावनी: संभावित तीव्र कोरोनरी सिंड्रोम / हृदय-फुफ्फुसीय आपातकाल।',
      mr: 'तातडीची धोक्याची सूचना: संभाव्य तीव्र कोरोनरी सिंड्रोम / हृदय-फुफ्फुस आणीबाणी.',
    },
  },
  {
    pattern: /\b(shortness of breath|dyspnea|respiratory distress|severe hypoxia|cyanosis)\b|सांस\s*लेने\s*में\s*तकलीफ|सांस\s*फूलना|श्वास\s*घेण्यास\s*त्रास|दम\s*लागणे/i,
    alert: {
      en: 'URGENT RED FLAG: Acute respiratory compromise — assess airway, breathing, SpO2 immediately.',
      hi: 'तत्काल आपातकालीन चेतावनी: तीव्र श्वसन संकट — वायुमार्ग, श्वसन और SpO2 की तुरंत जांच करें।',
      mr: 'तातडीची धोक्याची सूचना: तीव्र श्वसन त्रास — श्वसनमार्ग आणि SpO2 त्वरित तपासा.',
    },
  },
  {
    pattern: /\b(hemiplegia|facial droop|slurred speech|sudden weakness|neurological deficit|stroke|seizure|unconscious)\b|दौरा|बेहोश|पक्षाघात|चक्कर\s*आकर\s*गिरना|बेशुद्ध|झटका|लकवा/i,
    alert: {
      en: 'URGENT RED FLAG: Acute neurological deficit / emergency — immediate stroke or seizure protocol required.',
      hi: 'तत्काल आपातकालीन चेतावनी: तीव्र न्यूरोलॉजिकल आपातकाल — तुरंत स्ट्रोक या दौरे का प्रोटोकॉल अपनाएं।',
      mr: 'तातडीची धोक्याची सूचना: तीव्र न्यूरोलॉजिकल आणीबाणी — ताबडतोब स्ट्रोक किंवा झटक्याचे प्रोटोकॉल लागू करा.',
    },
  },
  {
    pattern: /\b(anaphylaxis|airway swelling|angioedema|stridor)\b/i,
    alert: {
      en: 'EMERGENCY RED FLAG: Suspected anaphylaxis / airway obstruction.',
      hi: 'आपातकालीन चेतावनी: संभावित एनाफिलेक्सिस / श्वसन नली में अवरोध।',
      mr: 'आणीबाणीची सूचना: संभाव्य अ‍ॅनाफिलॅक्सिस / श्वसनमार्ग अडथळा.',
    },
  },
  {
    pattern: /\b(hematemesis|melena|massive bleeding|hemorrhage|severe abdominal pain|rigid abdomen)\b|खून\s*की\s*उल्टी|अत्यधिक\s*रक्तस्राव|रक्ताची\s*उलटी|तीव्र\s*रक्तस्राव/i,
    alert: {
      en: 'URGENT RED FLAG: Suspected acute hemorrhage or surgical abdomen.',
      hi: 'तत्काल आपातकालीन चेतावनी: संभावित तीव्र रक्तस्राव या आपातकालीन उदर रोग।',
      mr: 'तातडीची धोक्याची सूचना: संभाव्य तीव्र रक्तस्राव किंवा तातडीची उदर आणीबाणी.',
    },
  },
];

type CopilotLang = 'en' | 'hi' | 'mr';

function normalizeLang(lang?: string): CopilotLang {
  return lang === 'hi' || lang === 'mr' ? lang : 'en';
}

function getLangInstruction(lang: CopilotLang): string {
  if (lang === 'hi') {
    return 'Hindi (use strictly pure Hindi Devanagari script — हिंदी — and standard medical English terms/codes like S1/D3 where needed; NEVER output Gujarati, Bengali, Chinese/CJK, or unrelated script characters)';
  }
  if (lang === 'mr') {
    return 'Marathi (use strictly pure Marathi Devanagari script — मराठी — and standard medical English terms/codes like S1/D3 where needed; NEVER output Gujarati, Chinese/CJK, or unrelated script characters)';
  }
  return 'English';
}

function stripPercentageScores(text: string): string {
  return text.replace(/\b\d{1,3}\s*%\s*(?:confidence|probability|likelihood|chance)?/gi, '').trim();
}

function detectEmergencyAlerts(text: string, latestVitals?: any, lang: CopilotLang = 'en'): string[] {
  const alerts: string[] = [];
  for (const rule of RED_FLAG_PATTERNS) {
    if (hasNonNegatedMatch(text, rule.pattern)) {
      alerts.push(rule.alert[lang] || rule.alert.en);
    }
  }
  if (latestVitals) {
    if (latestVitals.spo2 !== null && latestVitals.spo2 !== undefined && latestVitals.spo2 < 90) {
      if (lang === 'hi') {
        alerts.push(`तत्काल आपातकालीन चेतावनी: गंभीर हाइपोक्सिमिया दर्ज (SpO2 ${latestVitals.spo2}%)।`);
      } else if (lang === 'mr') {
        alerts.push(`तातडीची धोक्याची सूचना: गंभीर हायपॉक्सिमिया नोंदवला गेला (SpO2 ${latestVitals.spo2}%).`);
      } else {
        alerts.push(`URGENT RED FLAG: Critical hypoxemia recorded (SpO2 ${latestVitals.spo2}%).`);
      }
    }
    if (latestVitals.bloodPressureSys !== null && latestVitals.bloodPressureSys !== undefined && latestVitals.bloodPressureSys >= 180) {
      if (lang === 'hi') {
        alerts.push(`तत्काल आपातकालीन चेतावनी: उच्च रक्तचाप संकट स्तर (${latestVitals.bloodPressureSys}/${latestVitals.bloodPressureDia || '?'})।`);
      } else if (lang === 'mr') {
        alerts.push(`तातडीची धोक्याची सूचना: अतिउच्च रक्तदाब पातळी (${latestVitals.bloodPressureSys}/${latestVitals.bloodPressureDia || '?'}).`);
      } else {
        alerts.push(`URGENT RED FLAG: Hypertensive crisis range BP (${latestVitals.bloodPressureSys}/${latestVitals.bloodPressureDia || '?'}).`);
      }
    }
  }
  return Array.from(new Set(alerts));
}

function ruleBasedFactExtract(query: string): ExtractedClinicalFact[] {
  const facts: ExtractedClinicalFact[] = [];
  const lower = query.toLowerCase();

  const allergyMatch = query.match(/(?:allergic to|allergy to)\s+([a-zA-Z0-9\s-]{2,40})/i);
  // Demographics (age / gender)
  const ageGenderMatch = query.match(/\b(\d{1,3})\s*(?:yo|y\/o|yrs?|years?\s*old|वर्षीय|वर्षांचा|वर्षांची)?\s*(male|female|man|woman|boy|girl|पुरुष|महिला|स्त्री)\b/i);
  const ageOnlyMatch = !ageGenderMatch ? query.match(/\bage\s*[:=]?\s*(\d{1,3})\b|\b(\d{1,3})\s*(?:years?\s*old|yrs?|yo)\b/i) : null;
  if (ageGenderMatch) {
    const gRaw = ageGenderMatch[2]!.toLowerCase();
    const gender = /female|woman|girl|महिला|स्त्री/.test(gRaw) ? 'female' : 'male';
    facts.push({
      entityType: 'demographics',
      extractedData: { age: parseInt(ageGenderMatch[1]!, 10), gender },
      originalStatement: ageGenderMatch[0],
    });
  } else if (ageOnlyMatch) {
    const parsedAge = parseInt(ageOnlyMatch[1] || ageOnlyMatch[2] || '0', 10);
    if (parsedAge > 0 && parsedAge <= 120) {
      facts.push({
        entityType: 'demographics',
        extractedData: { age: parsedAge },
        originalStatement: ageOnlyMatch[0],
      });
    }
  }

  // Allergies (including explicit No Known Allergies)
  const noAllergyMatch = query.match(/\b(?:no known allerg(?:y|ies)|nka|nkda|no allerg(?:y|ies))\b|एलर्जी नहीं|कोणतीही अ‍ॅलर्जी नाही/i);
  if (noAllergyMatch) {
    facts.push({
      entityType: 'allergy',
      extractedData: { allergen: 'No Known Allergies', severity: 'mild' },
      originalStatement: noAllergyMatch[0],
    });
  } else if (allergyMatch?.[1]) {
    facts.push({
      entityType: 'allergy',
      extractedData: { allergen: allergyMatch[1].trim(), severity: 'moderate' },
      originalStatement: query,
    });
  }

  // Vitals (BP, HR, Temp, SpO2, Height, Weight)
  const vitalData: Record<string, number> = {};
  const bpMatch = query.match(/\b(?:bp|बीपी)\s*[:=]?\s*(\d{2,3})\s*\/\s*(\d{2,3})\b/i);
  if (bpMatch?.[1] && bpMatch?.[2]) {
    vitalData.bloodPressureSys = parseInt(bpMatch[1], 10);
    vitalData.bloodPressureDia = parseInt(bpMatch[2], 10);
  }
  const hrMatch = query.match(/\b(?:hr|pulse|heart\s*rate|नाडी)\s*[:=]?\s*(\d{2,3})\b/i);
  if (hrMatch?.[1]) vitalData.heartRate = parseInt(hrMatch[1], 10);
  const spo2Match = query.match(/\b(?:spo2|oxygen|o2)\s*[:=]?\s*(\d{2,3})\s*%?/i);
  if (spo2Match?.[1]) vitalData.spo2 = parseInt(spo2Match[1], 10);
  const tempCMatch = query.match(/\b(?:temp|temperature|तापमान)\s*[:=]?\s*(\d{2}(?:\.\d)?)\s*(?:c|°c)?\b/i);
  if (tempCMatch?.[1]) {
    const tVal = parseFloat(tempCMatch[1]);
    vitalData.temperatureC = tVal > 45 ? Number((((tVal - 32) * 5) / 9).toFixed(1)) : tVal;
  }
  const wtMatch = query.match(/\b(?:wt|weight|वजन)\s*[:=]?\s*(\d{2,3}(?:\.\d)?)\s*(?:kg|किलो)?\b/i);
  if (wtMatch?.[1]) vitalData.weightKg = parseFloat(wtMatch[1]);
  const htMatch = query.match(/\b(?:ht|height|उंची|ऊंचाई)\s*[:=]?\s*(\d{3})\s*(?:cm|सेमी)?\b/i);
  if (htMatch?.[1]) vitalData.heightCm = parseFloat(htMatch[1]);
  if (Object.keys(vitalData).length > 0) {
    facts.push({
      entityType: 'vital_observation',
      extractedData: vitalData,
      originalStatement: query.slice(0, 180),
    });
  }

  // Medications
  const medMatch = query.match(/(?:taking|on|prescribed)\s+([A-Z][a-zA-Z0-9-]{2,30}(?:\s+\d+\s*(?:mg|mcg|g|ml))?(?:\s+(?:od|bd|tds|hs|daily))?)/);
  if (medMatch?.[1]) {
    facts.push({
      entityType: 'medication',
      extractedData: { medicationName: medMatch[1].trim(), medicationStatus: 'current' },
      originalStatement: query,
    });
  }

  // Medical History
  const histMatch = query.match(/\b(diabetes|diabetic|hypertension|thyroid|asthma|copd|ckd|gastritis|migraine|मधुमेह|शुगर|उच्च रक्तदाब)\b/i);
  if (histMatch?.[1] && /history|known|since|yrs?|years?|ago|suffering|मधुमेह|शुगर|रक्तदाब|आहे|है/i.test(query)) {
    facts.push({
      entityType: 'medical_history',
      extractedData: { condition: histMatch[1].trim(), status: 'current' },
      originalStatement: query.slice(0, 180),
    });
  }

  // Duration & Severity hints for symptoms
  const durMatch = query.match(/\b(\d+\s*(?:days?|weeks?|months?|years?|hrs?|hours?))\b|(\d+\s*(?:दिन|दिवस|हफ्ते|आठवडे|महीने|महिने))/i);
  const sevMatch = query.match(/\b(mild|moderate|severe|सौम्य|मध्यम|तीव्र|गंभीर)\b/i);

  const knownSymptomTerms = [
    'fever', 'headache', 'cough', 'pain', 'swelling', 'fatigue', 'acidity', 'constipation', 'dizziness', 'rash',
    'burning', 'bloating', 'nausea', 'vomiting', 'breathlessness', 'बुखार', 'ताप', 'सिरदर्द', 'डोकेदुखी', 'खांसी', 'खोकला', 'दर्द', 'जळजळ', 'जलन', 'कब्ज',
  ];
  for (const term of knownSymptomTerms) {
    if (lower.includes(term)) {
      facts.push({
        entityType: 'symptom',
        extractedData: {
          symptom: term.charAt(0).toUpperCase() + term.slice(1),
          ...(durMatch ? { duration: durMatch[0].trim() } : {}),
          ...(sevMatch ? { severity: /severe|तीव्र|गंभीर/i.test(sevMatch[0]) ? 'severe' : /moderate|मध्यम/i.test(sevMatch[0]) ? 'moderate' : 'mild' } : {}),
        },
        originalStatement: query.slice(0, 220),
      });
      break;
    }
  }

  // Lifestyle clues
  const lifestyleData: Record<string, string> = {};
  if (/veg|vegetarian|non-veg|spicy|oily|irregular meal/i.test(query)) lifestyleData.diet = query.slice(0, 120);
  if (/insomnia|poor sleep|\d+\s*hrs?\s*sleep|sleep/i.test(query)) lifestyleData.sleep = query.slice(0, 120);
  if (/smok|alcohol|tobacco|tea|coffee/i.test(query)) lifestyleData.substanceUse = query.slice(0, 120);
  if (/stress|anxiety|tension|workload/i.test(query)) lifestyleData.stressFactors = query.slice(0, 120);
  if (/sedentary|exercise|walk|gym|active/i.test(query)) lifestyleData.physicalActivity = query.slice(0, 120);
  if (Object.keys(lifestyleData).length > 0) {
    facts.push({
      entityType: 'lifestyle',
      extractedData: lifestyleData,
      originalStatement: query.slice(0, 180),
    });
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
    const lang = normalizeLang(preferredLang);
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
          language: lang,
        },
      });
    } else if (aiConv.language !== lang) {
      aiConv = await prisma.aIConversation.update({
        where: { id: aiConv.id },
        data: { language: lang },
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
    const emergencyAlerts = detectEmergencyAlerts(combinedText, latestVitals, lang);

    // Clinical Intake Completeness Gate: do NOT generate DDx / Treatment Plans when chart lacks symptoms & query is non-clinical or too sparse
    const queryWords = cleanQuery.split(/\s+/).filter(Boolean);
    const hasClinicalFindingKeywords =
      /\b(pain|fever|cough|headache|ache|vomit|rash|swelling|nausea|dizzy|breath|bleed|bp|spo2|temp|hb|wbc|glucose|sugar|fatigue|weak|burn|diarrhea|constipat|infection|allergy|itch|throat|chest|abdomen|urine|days?|weeks?|months?|hours?|yrs?|years?)\b|बुखार|ताप|दर्द|वेदना|खांसी|खोकला|सिरदर्द|डोकेदुखी|उल्टी|चक्कर|सांस|श्वास|रक्त|बीपी|शुगर|कमजोरी|थकान|अशक्तपणा|सूजन|सोज|जलन|दस्त|जुलाब|कब्ज|बद्धकोष्ठता|एलर्जी|खुजली|खाज|गला|पेट|पोट|दिन|दिवस|हफ्ते|आठवडे|महीने|महिने/i.test(
        cleanQuery
      );
    const isSummaryOrGreetingQuery =
      /\b(details?|summary|overview|profile|record|history|info|hello|hi|hey|help|status)\b|विवरण|सारांश|जानकारी|माहिती|नमस्ते|नमस्कार|मदद|मदत/i.test(cleanQuery) &&
      queryWords.length <= 10 &&
      !hasClinicalFindingKeywords;

    const hasRecordedClinicalContext =
      Boolean(consultation.clinicalNotes?.trim()) ||
      Boolean(latestVitals) ||
      patient.medicalHistory.length > 0 ||
      patient.medications.length > 0 ||
      (consultation.investigations?.length || 0) > 0;

    const chiefWords = (consultation.chiefComplaint || '').trim().split(/\s+/).filter(Boolean).length;
    const hasSubstantiveSymptomInput = (queryWords.length >= 5 && hasClinicalFindingKeywords) || (chiefWords >= 4 && hasClinicalFindingKeywords);

    if (emergencyAlerts.length === 0 && (isSummaryOrGreetingQuery || (!hasRecordedClinicalContext && !hasSubstantiveSymptomInput))) {
      const intakeCopy = {
        en: {
          missingChief: 'Chief Complaint',
          missingNotes: 'Presenting symptoms, onset/duration, and exam notes',
          missingVitals: 'Baseline Vitals (BP, Heart Rate, Temp, SpO2)',
          missingAllergy: 'Allergy confirmation (recorded or Confirmed None)',
          missingHistory: 'Past medical history & current medications',
          header: `**Recorded Patient Details (${patient.patientCode}):**`,
          demographics: `- **Demographics:** Age ${patient.age ?? 'Unspecified'}, Gender ${patient.gender ?? 'Unspecified'}`,
          chief: `- **Chief Complaint:** ${consultation.chiefComplaint?.trim() || 'Not recorded yet'}`,
          exam: `- **Clinical Exam Notes:** ${consultation.clinicalNotes?.trim() || 'Not recorded yet'}`,
          vitals: `- **Latest Vitals:** ${latestVitals ? `BP ${latestVitals.bloodPressureSys ?? '-'}/${latestVitals.bloodPressureDia ?? '-'}, HR ${latestVitals.heartRate ?? '-'}, Temp ${latestVitals.temperatureC ?? '-'}°C, SpO2 ${latestVitals.spo2 ?? '-'}%` : 'None recorded yet'}`,
          allergies: `- **Known Allergies:** ${patient.allergies.length ? patient.allergies.map((a: any) => a.allergen).join(', ') : 'None recorded'}`,
          history: `- **Medical History / Meds:** ${patient.medicalHistory.length} conditions, ${patient.medications.length} medications`,
          askSummary: 'Please enter the patient’s presenting symptoms, duration, and exam findings before requesting differential diagnoses or treatment options.',
          askMissing: 'Clinical details are not yet sufficient for differential diagnosis or treatment analysis. Please provide the missing details below first:',
          questions: [
            'What are the primary symptoms, exact onset/duration, and severity (e.g., mild/moderate/severe)?',
            'Are there any associated symptoms (fever, nausea, radiation, shortness of breath, photophobia)?',
            'What are the current visit vitals (BP, pulse, temperature, SpO2)?',
            'Are there any known drug/remedy allergies, chronic conditions, or current medications?',
          ],
        },
        hi: {
          missingChief: 'मुख्य शिकायत',
          missingNotes: 'वर्तमान लक्षण, शुरुआत/अवधि और परीक्षण नोट्स',
          missingVitals: 'आधारभूत वाइटल्स (BP, हृदय गति, तापमान, SpO2)',
          missingAllergy: 'एलर्जी की पुष्टि (दर्ज या कोई नहीं)',
          missingHistory: 'पिछला चिकित्सा इतिहास और वर्तमान दवाएं',
          header: `**रोगी का दर्ज विवरण (${patient.patientCode}):**`,
          demographics: `- **जनसांख्यिकी:** आयु ${patient.age ?? 'अनिर्दिष्ट'}, लिंग ${patient.gender ?? 'अनिर्दिष्ट'}`,
          chief: `- **मुख्य शिकायत:** ${consultation.chiefComplaint?.trim() || 'अभी दर्ज नहीं'}`,
          exam: `- **क्लिनिकल परीक्षण नोट्स:** ${consultation.clinicalNotes?.trim() || 'अभी दर्ज नहीं'}`,
          vitals: `- **नवीनतम वाइटल्स:** ${latestVitals ? `BP ${latestVitals.bloodPressureSys ?? '-'}/${latestVitals.bloodPressureDia ?? '-'}, HR ${latestVitals.heartRate ?? '-'}, तापमान ${latestVitals.temperatureC ?? '-'}°C, SpO2 ${latestVitals.spo2 ?? '-'}%` : 'अभी दर्ज नहीं'}`,
          allergies: `- **ज्ञात एलर्जी:** ${patient.allergies.length ? patient.allergies.map((a: any) => a.allergen).join(', ') : 'कोई दर्ज नहीं'}`,
          history: `- **चिकित्सा इतिहास / दवाएं:** ${patient.medicalHistory.length} स्थितियां, ${patient.medications.length} दवाएं`,
          askSummary: 'संभावित निदान या उपचार विकल्प प्राप्त करने से पहले कृपया रोगी के वर्तमान लक्षण, अवधि और जांच निष्कर्ष दर्ज करें।',
          askMissing: 'निदान या उपचार विश्लेषण के लिए क्लिनिकल विवरण अभी पर्याप्त नहीं हैं। कृपया पहले नीचे दिए गए विवरण प्रदान करें:',
          questions: [
            'मुख्य लक्षण, सटीक शुरुआत/अवधि और गंभीरता (हल्का/मध्यम/गंभीर) क्या है?',
            'क्या कोई संबंधित लक्षण हैं (बुखार, मतली, सांस फूलना, प्रकाश से संवेदनशीलता)?',
            'वर्तमान विजिट के वाइटल्स (BP, नाड़ी, तापमान, SpO2) क्या हैं?',
            'क्या किसी दवा/औषधि से एलर्जी, पुरानी बीमारी या वर्तमान में चल रही दवाएं हैं?',
          ],
        },
        mr: {
          missingChief: 'मुख्य तक्रार',
          missingNotes: 'सध्याची लक्षणे, सुरुवात/कालावधी आणि तपासणी नोंदी',
          missingVitals: 'प्राथमिक वाइटल्स (BP, नाडी, तापमान, SpO2)',
          missingAllergy: 'अ‍ॅलर्जीची खात्री (नोंदवलेली किंवा नाही)',
          missingHistory: 'मागील वैद्यकीय इतिहास आणि सध्याची औषधे',
          header: `**नोंदवलेला रुग्ण तपशील (${patient.patientCode}):**`,
          demographics: `- **तपशील:** वय ${patient.age ?? 'अनिर्दिष्ट'}, लिंग ${patient.gender ?? 'अनिर्दिष्ट'}`,
          chief: `- **मुख्य तक्रार:** ${consultation.chiefComplaint?.trim() || 'अद्याप नोंदवलेली नाही'}`,
          exam: `- **क्लिनिकल तपासणी नोंदी:** ${consultation.clinicalNotes?.trim() || 'अद्याप नोंदवलेली नाही'}`,
          vitals: `- **नवीनतम वाइटल्स:** ${latestVitals ? `BP ${latestVitals.bloodPressureSys ?? '-'}/${latestVitals.bloodPressureDia ?? '-'}, HR ${latestVitals.heartRate ?? '-'}, तापमान ${latestVitals.temperatureC ?? '-'}°C, SpO2 ${latestVitals.spo2 ?? '-'}%` : 'अद्याप नोंदवलेले नाहीत'}`,
          allergies: `- **माहित असलेल्या अ‍ॅलर्जी:** ${patient.allergies.length ? patient.allergies.map((a: any) => a.allergen).join(', ') : 'नोंदवलेली नाही'}`,
          history: `- **वैद्यकीय इतिहास / औषधे:** ${patient.medicalHistory.length} नोंदी, ${patient.medications.length} औषधे`,
          askSummary: 'संभाव्य निदान किंवा उपचार पर्याय पाहण्यापूर्वी कृपया रुग्णाची सध्याची लक्षणे, कालावधी आणि तपासणी निष्कर्ष नोंदवा.',
          askMissing: 'निदान किंवा उपचार विश्लेषणासाठी क्लिनिकल तपशील अद्याप अपुरे आहेत. कृपया प्रथम खालील तपशील द्या:',
          questions: [
            'मुख्य लक्षणे, नेमकी सुरुवात/कालावधी आणि तीव्रता (सौम्य/मध्यम/तीव्र) काय आहे?',
            'कोणतीही सोबतची लक्षणे आहेत का (ताप, मळमळ, दम लागणे, प्रकाश सहन न होणे)?',
            'सध्याच्या भेटीचे वाइटल्स (BP, नाडी, तापमान, SpO2) किती आहेत?',
            'कोणत्याही औषधांची अ‍ॅलर्जी, जुनाट आजार किंवा सध्या सुरू असलेली औषधे आहेत का?',
          ],
        },
      }[lang];

      const missingDetails: string[] = [];
      if (!consultation.chiefComplaint?.trim()) missingDetails.push(intakeCopy.missingChief);
      if (!consultation.clinicalNotes?.trim()) missingDetails.push(intakeCopy.missingNotes);
      if (!latestVitals) missingDetails.push(intakeCopy.missingVitals);
      if (patient.allergies.length === 0) missingDetails.push(intakeCopy.missingAllergy);
      if (patient.medicalHistory.length === 0 && patient.medications.length === 0) {
        missingDetails.push(intakeCopy.missingHistory);
      }

      const summaryBullets = [
        intakeCopy.header,
        intakeCopy.demographics,
        intakeCopy.chief,
        intakeCopy.exam,
        intakeCopy.vitals,
        intakeCopy.allergies,
        intakeCopy.history,
        '',
        isSummaryOrGreetingQuery ? intakeCopy.askSummary : intakeCopy.askMissing,
      ].join('\n');

      const intakeQuestions = intakeCopy.questions;

      const intakePayload = {
        emergencyAlerts: [],
        needsMoreInfo: true,
        intakeStage: 'collect_details',
        missingDetails,
        followUpQuestions: intakeQuestions,
        differentials: [],
        treatmentDraft: null,
        dualProtocol: null,
        recommendationId: null,
        pendingExtractions: [],
      };

      const intakeMsg = await prisma.aIConversationMessage.create({
        data: {
          aiConversationId: aiConv.id,
          role: 'assistant',
          content: summaryBullets,
          structuredPayload: intakePayload as any,
          model: 'clinical-intake-gate',
          latencyMs: 2,
        },
      });

      return {
        aiConversationId: aiConv.id,
        message: intakeMsg,
        ...intakePayload,
      };
    }

    // Retrieve Knowledge Base matches via Dynamic Top-K 8-Collection Hybrid RAG
    const qualityPrefs = await this.getStructuredAiQualityPrefs();
    const ragQuery = [consultation.chiefComplaint, consultation.provisionalDiagnosis, consultation.clinicalNotes, cleanQuery]
      .filter(Boolean)
      .join(' ')
      .trim();
    const wordCountForRag = cleanQuery.split(/\s+/).filter(Boolean).length;
    const baseTopK = emergencyAlerts.length > 0 ? 7 : wordCountForRag < 6 ? 4 : 6;
    const dynamicTopK = Math.min(10, Math.max(baseTopK, qualityPrefs.maxReferencesPerReply));

    const hybridResult = await ragService.hybridSearch(ragQuery, { limit: dynamicTopK }).catch(() => ({
      chunks: [],
      abstained: true,
      abstentionReason: undefined,
    }));

    // Deduplicate overlapping chunks by content prefix before assembling context; avoid defeating abstention on unrelated gibberish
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
        : !hybridResult.abstained || hasClinicalFindingKeywords
          ? await knowledgeService.findMatchingKnowledge(ragQuery, { limit: dynamicTopK })
          : [];

    const knowledgeMatches = rawMatches.filter((m) => {
      const sig = m.content.slice(0, 120).toLowerCase();
      if (seenChunkContent.has(sig)) return false;
      seenChunkContent.add(sig);
      return true;
    });

    const knowledgeAbstained = hybridResult.abstained && knowledgeMatches.length === 0;

    // Build real LabMarkerRecord inputs from completed investigations + extract severity cues
    const labMarkers = (consultation.investigations || [])
      .filter((inv: any) => inv.resultSummary)
      .slice(0, 8)
      .map((inv: any) => ({
        testName: inv.testName,
        observedValue: inv.resultSummary,
        unit: inv.units || '',
        referenceRange: inv.referenceRange || '',
        status: (inv.urgency === 'immediate' ? 'Critical' : 'High') as 'Critical' | 'High' | 'Normal' | 'Low',
        extractionConfidence: 1.0,
      }));

    const inferredSeverity =
      emergencyAlerts.length > 0
        ? 9
        : /\b(severe|intense|unbearable|acute|high grade)\b|तीव्र|तेज|गंभीर|असह्य/i.test(cleanQuery)
          ? 8
          : 5;

    // Run Stages 3-6 Electropathy Convergence Engine using DE-IDENTIFIED full clinical chart
    const assessmentInput: PatientAssessmentInput = {
      fullName: '[PATIENT_REF]',
      age: patient.age || 35,
      gender: (patient.gender as any) || 'other',
      contactNumber: '[REDACTED]',
      chiefComplaints: [
        {
          complaint: piiRedactionService.redact(consultation.chiefComplaint || cleanQuery, knownPii),
          severity: inferredSeverity,
        },
      ],
      presentIllnessDescription: piiRedactionService.redact(
        [consultation.clinicalNotes, consultation.provisionalDiagnosis, cleanQuery].filter(Boolean).join(' '),
        knownPii
      ),
      knownAllergies: patient.allergies.map((a: any) => a.allergen),
      chronicConditions: patient.medicalHistory.map((h: any) => h.condition),
      currentMedications: patient.medications.map((m: any) => `${m.medicationName} ${m.dosage || ''}`.trim()),
      vitals: latestVitals
        ? {
            bloodPressureSys: latestVitals.bloodPressureSys,
            bloodPressureDia: latestVitals.bloodPressureDia,
            heartRate: latestVitals.heartRate,
            temperatureC: latestVitals.temperatureC,
            spo2: latestVitals.spo2,
          }
        : undefined,
      laboratoryReports: labMarkers,
    };

    const assessment = stage3PatientAssessmentService.assessPatient(assessmentInput);
    const resolution = stage4DiseaseStateResolverService.resolveDiseaseStates(assessment);
    const convergence = stage5ConvergenceEngine.evaluateConvergence(resolution);
    const dualProtocol = stage6ProtocolOptimizerService.optimizeProtocol(convergence, assessment);

    // Rich de-identified clinical summary context (preserving clinical notes, vitals, meds, labs, and 8 prior turns)
    const contextLines: string[] = [
      `Demographics: Age ${patient.age ?? 'Unspecified'}, Gender ${patient.gender ?? 'Unspecified'}`,
      `Chief Complaint: ${consultation.chiefComplaint || 'Unspecified'}`,
    ];
    if (consultation.clinicalNotes?.trim()) {
      contextLines.push(`Clinical Exam Notes: ${consultation.clinicalNotes.trim().slice(0, 600)}`);
    }
    if (consultation.provisionalDiagnosis?.trim()) {
      contextLines.push(`Provisional Dx: ${consultation.provisionalDiagnosis.trim()}`);
    }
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
    if (consultation.investigations?.length) {
      const recentInv = consultation.investigations
        .slice(0, 6)
        .map((inv: any) => `${inv.testName}[${inv.status}${inv.resultSummary ? `:${inv.resultSummary} ${inv.units || ''}` : ''}]`);
      contextLines.push(`Investigations: ${recentInv.join('; ')}`);
    }
    const recentTurns = await prisma.aIConversationMessage.findMany({
      where: { aiConversationId: aiConv.id },
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { role: true, content: true },
    });
    if (recentTurns.length > 1) {
      contextLines.push(
        `Prior context: ${recentTurns
          .reverse()
          .slice(0, -1)
          .map((t: any) => `${t.role === 'user' ? 'Dr' : 'AI'}: ${String(t.content).slice(0, 260)}`)
          .join(' | ')}`
      );
    }
    const redactedPatientContext = piiRedactionService.redact(contextLines.join('\n'), knownPii);

    const chunkSliceLen = 750;
    const knowledgeContext =
      knowledgeMatches.length > 0
        ? knowledgeMatches
            .map((m) => `[CITE:${m.citation || m.id} | ${m.category}]: ${m.content.slice(0, chunkSliceLen)}`)
            .join('\n')
        : 'None';

    const wordCount = cleanQuery.split(/\s+/).filter(Boolean).length;
    const sparseInput = wordCount < 5 && !consultation.chiefComplaint && !latestVitals;

    const langLabel = getLangInstruction(lang);
    const candidateCodes = (dualProtocol.optionA?.bottles || []).flatMap((b: any) => [
      ...(b.remedies || []).map((r: any) => r.code),
      ...(b.electricity?.code ? [b.electricity.code] : []),
    ]);
    const dbContraindications = await knowledgeGraphService.getRelevantContraindications(candidateCodes).catch(() => []);
    const dbSafetyNotes = dbContraindications.map((r: any) => `[${r.code}] ${r.triggerSummary}`);
    const safetyBannerWarnings = Array.from(
      new Set([...emergencyAlerts, ...(assessment.safetyGate.warnings || []), ...dbSafetyNotes])
    );
    const toneInstruction =
      qualityPrefs.detailLevel === 'concise'
        ? 'Keep clinicalBrief concise (2–3 sentences).'
        : qualityPrefs.detailLevel === 'detailed'
          ? 'Provide thorough clinical reasoning and detailed diagnostic rationale.'
          : 'Provide balanced, high-signal clinical reasoning.';

    const systemInstruction = `Doctor-facing Electropathy & Integrative Clinical Assistant. Rules: address Doctor strictly in ${langLabel}; ${toneInstruction} ZERO percentage probabilities; in citations[], copy ONLY exact CITE strings inside [CITE:... ] or CONVERGENCE remedy codes; never invent external studies; distinguish standard clinical evidence (Class I) from Electropathy references (Class II-A); screen allergies, vitals, pregnancy, and meds before suggesting treatments; output strict JSON (English keys, clinical text values in ${lang === 'en' ? 'English' : lang === 'hi' ? 'Hindi (Devanagari)' : 'Marathi (Devanagari)'}).`;

    const prompt = `OUTPUT_LANGUAGE:${langLabel}
PATIENT:${redactedPatientContext}
QUERY:${piiRedactionService.redact(cleanQuery, knownPii)}
RED_FLAGS_AND_SAFETY:${safetyBannerWarnings.length ? safetyBannerWarnings.join('; ') : 'None'}
KB:${knowledgeContext}
CONVERGENCE:${resolution.primaryDiseaseState.stateName}|OptA:${dualProtocol.optionA?.bottles?.flatMap((b: any) => b.remedies.map((r: any) => `${r.code}(${b.recommendedDilution})`)).join(',') || 'Evaluate'}|RE_Blocked:${Boolean(assessment.safetyGate.flags?.redElectricityContraindicated)}
JSON_SCHEMA:{"clinicalReasoning":str,"clinicalBrief":str,"needsMoreInfo":bool,"followUpQuestions":[str],"differentials":[{"conditionName":str,"supportingFindings":[str],"opposingFindings":[str],"missingInfo":[str],"followUpQuestions":[str],"suggestedInvestigations":[str],"clinicalUrgency":"routine|priority|urgent|emergency","citations":[str],"limitations":str}],"treatmentDraft":{"status":"ai_draft","assessmentSummary":str,"evidenceBasedOptions":[{"name":str,"rationale":str,"evidenceLevel":str}],"electropathyOptions":[{"remedyCode":str,"name":str,"dilution":str,"rationale":str,"evidenceClass":str}],"supportingRationale":str,"electropathyRemedyDetails":str,"evidenceQualityAndCitations":[str],"risksAndContraindications":[str],"potentialInteractions":[str],"monitoringConsiderations":[str],"followUpRecommendations":str,"doctorVerificationChecklist":[str]},"extractedFacts":[{"entityType":"symptom|medical_history|medication|allergy|vital_observation","extractedData":{},"originalStatement":str}]}`;

    // Verify patient consent before sending clinical context externally
    const aiConsent = await prisma.consentRecord.findFirst({
      where: { patientId: patient.id, consentType: 'ai_assisted_analysis' },
      orderBy: { recordedAt: 'desc' },
    });
    const externalAiBlocked = aiConsent && aiConsent.granted === false;

    let structured: CopilotStructuredOutput;
    let modelUsed = 'deterministic-cdss-fallback';
    let latencyMs = 0;

    try {
      if (externalAiBlocked) {
        throw new Error('External AI processing permission not granted for this patient.');
      }
      const llmRes = await geminiService.generateStructuredJson<CopilotStructuredOutput>(
        prompt,
        systemInstruction,
        knownPii,
        { doctorId, maxOutputTokens: 3072 }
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
        preferredLang: lang,
      });
      latencyMs = Date.now() - start;
      console.warn('[CLINICAL COPILOT] Using deterministic grounded fallback:', err.message);
    }

    // Enforce zero percentage confidence scores, Strict Citation Validation & Draft status invariants
    const allowedConvergenceCodes = convergence.allRankedCandidates.map((c) => c.canonicalCode);
    const sanitizedDifferentials: StructuredDifferentialItem[] = (structured.differentials || []).map((d) => {
      const citationCheck = ragService.validateCitations(d.citations || [], knowledgeMatches as any, allowedConvergenceCodes);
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
        citations: citationCheck.verifiedCitations,
        limitations: knowledgeAbstained
          ? 'Insufficient verified knowledge base evidence for this presentation — rely on standard clinical evaluation.'
          : citationCheck.hasUngroundedClaims && citationCheck.verifiedCitations.length === 0
            ? 'Clinical reasoning hypothesis only — verify directly against local clinical references.'
            : stripPercentageScores(
                d.limitations || 'AI-assisted differential hypothesis only; requires Doctor clinical correlation.'
              ),
      };
    });

    const deterministicWarnings = assessment.safetyGate.warnings || [];
    const mergedRisks = Array.from(
      new Set([...(structured.treatmentDraft?.risksAndContraindications || []), ...deterministicWarnings])
    );

    const safeTreatmentDraft: TenPartTreatmentDraft = {
      ...(structured.treatmentDraft || {}),
      status: 'ai_draft',
      assessmentSummary: structured.treatmentDraft?.assessmentSummary || structured.clinicalBrief || '',
      evidenceBasedOptions: structured.treatmentDraft?.evidenceBasedOptions || [],
      electropathyOptions: structured.treatmentDraft?.electropathyOptions || [],
      supportingRationale: structured.treatmentDraft?.supportingRationale || '',
      electropathyRemedyDetails: structured.treatmentDraft?.electropathyRemedyDetails || '',
      evidenceQualityAndCitations: structured.treatmentDraft?.evidenceQualityAndCitations || [],
      risksAndContraindications: mergedRisks,
      potentialInteractions: structured.treatmentDraft?.potentialInteractions || [],
      monitoringConsiderations: structured.treatmentDraft?.monitoringConsiderations || [],
      followUpRecommendations: structured.treatmentDraft?.followUpRecommendations || 'Re-evaluate per clinical course.',
      doctorVerificationChecklist: structured.treatmentDraft?.doctorVerificationChecklist || [
        'Verify allergies and current medications before prescribing.',
        'Confirm differential diagnosis with physical examination/investigations.',
      ],
    };

    // Persist DifferentialDiagnosis rows (ai_draft), skipping duplicates on the same consultation
    const existingDdx = await prisma.differentialDiagnosis.findMany({
      where: { consultationId },
      select: { conditionName: true },
    });
    const seenConditionNames = new Set(existingDdx.map((d) => d.conditionName.trim().toLowerCase()));
    const savedDifferentials = [];
    for (const dx of sanitizedDifferentials.slice(0, 5)) {
      const normName = dx.conditionName.trim().toLowerCase();
      if (seenConditionNames.has(normName)) continue;
      seenConditionNames.add(normName);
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
    const allowedEntityTypes = new Set([
      'symptom',
      'medical_history',
      'medication',
      'allergy',
      'vital_observation',
      'demographics',
      'chief_complaint',
      'lifestyle',
    ]);
    const llmFacts = Array.isArray(structured.extractedFacts) ? structured.extractedFacts : [];
    const ruleFacts = ruleBasedFactExtract(cleanQuery);
    const seenFactKeys = new Set<string>();
    const candidateFacts: ExtractedClinicalFact[] = [];
    for (const f of [...llmFacts, ...ruleFacts]) {
      if (!f || !allowedEntityTypes.has(f.entityType)) continue;
      const dedupeKey = `${f.entityType}:${JSON.stringify(f.extractedData || {}).toLowerCase()}`;
      if (seenFactKeys.has(dedupeKey)) continue;
      seenFactKeys.add(dedupeKey);
      candidateFacts.push(f);
    }

    const savedExtractions = [];
    for (const fact of candidateFacts.slice(0, 8)) {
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
    const lang = normalizeLang(preferredLang);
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
          language: lang,
        },
      });
    } else if (aiConv.language !== lang) {
      aiConv = await prisma.aIConversation.update({
        where: { id: aiConv.id },
        data: { language: lang },
      });
    }

    await prisma.aIConversationMessage.create({
      data: {
        aiConversationId: aiConv.id,
        role: 'user',
        content: cleanQuery,
      },
    });

    const qualityPrefs = await this.getStructuredAiQualityPrefs();
    const limit = Math.min(10, Math.max(5, qualityPrefs.maxReferencesPerReply));
    const hybridRes = await ragService.hybridSearch(cleanQuery, { limit }).catch(() => ({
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
        : !hybridRes.abstained
          ? await knowledgeService.findMatchingKnowledge(cleanQuery, { limit })
          : [];

    const kbText = knowledgeMatches
      .map((m, i) => `[${i + 1}] (${m.category} | ${m.citation || m.id}): ${m.content.slice(0, 750)}`)
      .join('\n\n');

    const langLabel = getLangInstruction(lang);
    const toneNote =
      qualityPrefs.detailLevel === 'concise'
        ? 'Keep answers concise and direct.'
        : qualityPrefs.detailLevel === 'detailed'
          ? 'Provide thorough, well-structured clinical explanations.'
          : 'Provide balanced, practical clinical explanations.';
    const systemInstruction = `You are a Medical & Electropathy Knowledge Assistant for authorized Doctors in General Knowledge Mode (zero patient PHI).
Respond strictly in ${langLabel}. ${toneNote}
Provide structured, evidence-aware educational reference distinguishing standard clinical literature from Count Cesare Mattei's Electropathy literature. Never fabricate citations.`;

    const prompt = `OUTPUT_LANGUAGE: ${langLabel}
CLINICAL / ELECTROPATHY REFERENCE QUERY:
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
        allowZeroPhiCache: lang === 'en', // Prevent cross-language cache collision unless English or add lang marker
      });
      answerText = llmRes.text;
      modelUsed = llmRes.model;
      latencyMs = llmRes.latencyMs;
    } catch {
      const kbHeading =
        lang === 'hi'
          ? '### प्राप्त क्लिनिकल और इलेक्ट्रोपैथी संदर्भ'
          : lang === 'mr'
            ? '### उपलब्ध क्लिनिकल आणि इलेक्ट्रोपॅथी संदर्भ'
            : '### Retrieved Clinical & Electropathy References';
      const noRefText =
        lang === 'hi'
          ? 'इस प्रश्न के लिए वर्तमान ज्ञान आधार में कोई मेल खाने वाला सत्यापित संदर्भ नहीं मिला।'
          : lang === 'mr'
            ? 'या प्रश्नासाठी सध्याच्या ज्ञान भांडारात जुळणारे प्रमाणित संदर्भ आढळले नाहीत.'
            : 'No matching verified references were found in the current knowledge base for this query.';
      answerText =
        knowledgeMatches.length > 0
          ? `${kbHeading}\n\n${knowledgeMatches
              .map((m, i) => `**${i + 1}. ${m.category || 'Clinical Reference'}** (${m.citation || m.id})\n${m.content}`)
              .join('\n\n')}`
          : noRefText;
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
        const hCm = data.heightCm ? Number(data.heightCm) : null;
        const wKg = data.weightKg ? Number(data.weightKg) : null;
        const bmi = hCm && wKg && hCm > 0 ? Number((wKg / ((hCm / 100) * (hCm / 100))).toFixed(1)) : null;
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
            heightCm: hCm,
            weightKg: wKg,
            bmi,
            additionalFindings: extraction.originalStatement,
          },
        });
      } else if (extraction.entityType === 'demographics') {
        const demoUpdate: Record<string, any> = {};
        if (data.age) demoUpdate.age = Number(data.age);
        if (data.gender) demoUpdate.gender = String(data.gender).toLowerCase();
        if (data.city) demoUpdate.city = String(data.city).trim();
        if (data.occupation) demoUpdate.occupation = String(data.occupation).trim();
        if (Object.keys(demoUpdate).length > 0) {
          promoted = await tx.patient.update({
            where: { id: extraction.patientId },
            data: demoUpdate,
          });
        }
      } else if (extraction.entityType === 'chief_complaint') {
        const complaintText = String(data.chiefComplaint || data.complaint || extraction.originalStatement || '').trim();
        if (complaintText) {
          promoted = await tx.consultation.update({
            where: { id: consultationId },
            data: { chiefComplaint: complaintText },
          });
        }
      } else if (extraction.entityType === 'lifestyle') {
        const existingLife = await tx.patientLifestyle.findFirst({
          where: { clinicalPatientId: extraction.patientId },
        });
        const lifeData: Record<string, any> = {
          clinicalPatientId: extraction.patientId,
          ...(data.diet ? { diet: String(data.diet) } : {}),
          ...(data.sleep ? { sleep: String(data.sleep) } : {}),
          ...(data.physicalActivity ? { physicalActivity: String(data.physicalActivity) } : {}),
          ...(data.substanceUse ? { substanceUse: String(data.substanceUse) } : {}),
          ...(data.stressFactors ? { stressFactors: String(data.stressFactors) } : {}),
        };
        if (existingLife) {
          promoted = await tx.patientLifestyle.update({ where: { id: existingLife.id }, data: lifeData });
        } else {
          promoted = await tx.patientLifestyle.create({ data: lifeData });
        }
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
    }, { maxWait: 10000, timeout: 30000 });

    return result;
  }

  /**
   * Guided Conversational Intake Slot Checklist (confirmed + pending autofill + missing)
   */
  private computeIntakeState(patient: any, consultation: any, pendingExtractions: any[]) {
    const pendingByType = (t: string) => pendingExtractions.filter((e) => e.entityType === t);
    const latestVitals = consultation.clinicalObservations?.[0] || patient.clinicalObservations?.[0] || null;
    const latestLife = patient.lifestyles?.[0] || null;

    const slots: IntakeSlotStatus[] = [
      {
        key: 'demographics',
        label: 'Age & Gender',
        critical: true,
        status:
          patient.age && patient.gender
            ? 'confirmed'
            : pendingByType('demographics').length > 0
              ? 'pending_autofill'
              : 'missing',
        summary:
          patient.age || patient.gender
            ? `${patient.age ?? '—'} yrs, ${patient.gender ?? '—'}`
            : pendingByType('demographics')[0]
              ? JSON.stringify(pendingByType('demographics')[0].extractedData)
              : null,
      },
      {
        key: 'chiefComplaint',
        label: 'Chief Complaint',
        critical: true,
        status: consultation.chiefComplaint?.trim()
          ? 'confirmed'
          : pendingByType('chief_complaint').length > 0
            ? 'pending_autofill'
            : 'missing',
        summary:
          consultation.chiefComplaint?.trim() ||
          (pendingByType('chief_complaint')[0]?.extractedData?.chiefComplaint ?? null),
      },
      {
        key: 'symptoms',
        label: 'Symptoms & Duration',
        critical: true,
        status:
          (patient.symptoms?.length || 0) > 0
            ? 'confirmed'
            : pendingByType('symptom').length > 0
              ? 'pending_autofill'
              : 'missing',
        summary:
          (patient.symptoms?.length || 0) > 0
            ? patient.symptoms.slice(0, 2).map((s: any) => s.symptom).join(', ')
            : pendingByType('symptom')[0]?.extractedData?.symptom || null,
      },
      {
        key: 'vitals',
        label: 'Baseline Vitals',
        critical: false,
        status: latestVitals
          ? 'confirmed'
          : pendingByType('vital_observation').length > 0
            ? 'pending_autofill'
            : 'missing',
        summary: latestVitals
          ? `BP ${latestVitals.bloodPressureSys ?? '-'}/${latestVitals.bloodPressureDia ?? '-'}, SpO2 ${latestVitals.spo2 ?? '-'}%`
          : pendingByType('vital_observation')[0]
            ? `Pending BP/vitals`
            : null,
      },
      {
        key: 'allergies',
        label: 'Allergies',
        critical: true,
        status:
          (patient.allergies?.length || 0) > 0
            ? 'confirmed'
            : pendingByType('allergy').length > 0
              ? 'pending_autofill'
              : 'missing',
        summary:
          (patient.allergies?.length || 0) > 0
            ? patient.allergies.map((a: any) => a.allergen).join(', ')
            : pendingByType('allergy')[0]?.extractedData?.allergen || null,
      },
      {
        key: 'medicalHistory',
        label: 'Medical History',
        critical: false,
        status:
          (patient.medicalHistory?.length || 0) > 0
            ? 'confirmed'
            : pendingByType('medical_history').length > 0
              ? 'pending_autofill'
              : 'missing',
        summary:
          (patient.medicalHistory?.length || 0) > 0
            ? patient.medicalHistory.map((h: any) => h.condition).join(', ')
            : pendingByType('medical_history')[0]?.extractedData?.condition || null,
      },
      {
        key: 'medications',
        label: 'Current Medications',
        critical: false,
        status:
          (patient.medications?.length || 0) > 0
            ? 'confirmed'
            : pendingByType('medication').length > 0
              ? 'pending_autofill'
              : 'missing',
        summary:
          (patient.medications?.length || 0) > 0
            ? patient.medications.map((m: any) => m.medicationName).join(', ')
            : pendingByType('medication')[0]?.extractedData?.medicationName || null,
      },
      {
        key: 'lifestyle',
        label: 'Lifestyle & Habits',
        critical: false,
        status: latestLife
          ? 'confirmed'
          : pendingByType('lifestyle').length > 0
            ? 'pending_autofill'
            : 'missing',
        summary: latestLife?.diet || latestLife?.sleep || null,
      },
    ];

    const filledCount = slots.filter((s) => s.status !== 'missing').length;
    const missingSlots = slots.filter((s) => s.status === 'missing');
    const criticalReady = slots.filter((s) => s.critical).every((s) => s.status !== 'missing');
    return {
      slots,
      filledCount,
      totalCount: slots.length,
      completenessPercent: Math.round((filledCount / slots.length) * 100),
      missingSlots,
      readyForAnalysis: criticalReady,
      nextQuestionTopic: missingSlots[0]?.key || null,
    };
  }

  async getIntakeState(doctorId: string, consultationId: string) {
    const consultation = await consultationService.getConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');
    const pendingExtractions = await prisma.pendingExtraction.findMany({
      where: { consultationId, confirmationStatus: 'pending' },
      orderBy: { createdAt: 'desc' },
    });
    const intake = this.computeIntakeState(consultation.patient, consultation, pendingExtractions);
    return { ...intake, pendingExtractions };
  }

  async startGuidedIntakeGreeting(doctorId: string, consultationId: string, preferredLang: 'en' | 'hi' | 'mr' = 'en') {
    const lang = normalizeLang(preferredLang);
    const consultation = await consultationService.getConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');

    const patient = consultation.patient;
    let aiConv = await prisma.aIConversation.findFirst({
      where: { doctorId, patientId: patient.id, consultationId, mode: 'patient_consultation' },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });

    const pendingExtractions = await prisma.pendingExtraction.findMany({
      where: { consultationId, confirmationStatus: 'pending' },
      orderBy: { createdAt: 'desc' },
    });
    const intake = this.computeIntakeState(patient, consultation, pendingExtractions);

    if (aiConv && aiConv.messages.length > 0) {
      return { aiConversationId: aiConv.id, created: false, message: aiConv.messages[0], intake, pendingExtractions };
    }

    if (!aiConv) {
      aiConv = await prisma.aIConversation.create({
        data: {
          doctorId,
          patientId: patient.id,
          consultationId,
          mode: 'patient_consultation',
          title: `Guided Intake — ${patient.patientCode}`,
          language: lang,
        },
        include: { messages: true },
      });
    }

    const qBySlot: Record<string, Record<'en' | 'hi' | 'mr', string>> = {
      demographics: {
        en: 'What is the patient’s age and gender?',
        hi: 'रोगी की आयु और लिंग क्या है?',
        mr: 'रुग्णाचे वय आणि लिंग काय आहे?',
      },
      chiefComplaint: {
        en: 'What is the primary complaint bringing the patient in today?',
        hi: 'आज रोगी की मुख्य समस्या/शिकायत क्या है?',
        mr: 'आज रुग्णाची मुख्य तक्रार काय आहे?',
      },
      symptoms: {
        en: 'Please describe the main symptoms, duration, and severity (mild/moderate/severe).',
        hi: 'कृपया मुख्य लक्षण, अवधि और गंभीरता (हल्का/मध्यम/गंभीर) बताएं।',
        mr: 'कृपया मुख्य लक्षणे, कालावधी आणि तीव्रता (सौम्य/मध्यम/तीव्र) सांगा.',
      },
      vitals: {
        en: 'Are baseline vitals available (BP, pulse, temperature, SpO2, weight)?',
        hi: 'क्या आधारभूत वाइटल्स उपलब्ध हैं (BP, नाड़ी, तापमान, SpO2, वजन)?',
        mr: 'प्राथमिक वाइटल्स उपलब्ध आहेत का (BP, नाडी, तापमान, SpO2, वजन)?',
      },
      allergies: {
        en: 'Any known drug/food allergies (or confirm "no known allergies")?',
        hi: 'क्या कोई ज्ञात दवा/भोजन एलर्जी है (या "कोई एलर्जी नहीं" लिखें)?',
        mr: 'कोणतीही ज्ञात औषध/अन्न अ‍ॅलर्जी आहे का (किंवा "अ‍ॅलर्जी नाही" लिहा)?',
      },
      medicalHistory: {
        en: 'Any chronic conditions or past medical history (e.g., diabetes, hypertension, thyroid)?',
        hi: 'कोई पुरानी बीमारी या पिछला इतिहास (जैसे मधुमेह, रक्तचाप, थायरॉइड)?',
        mr: 'काही जुने आजार किंवा वैद्यकीय इतिहास (उदा. मधुमेह, रक्तदाब, थायरॉइड)?',
      },
      medications: {
        en: 'Is the patient currently taking any medications?',
        hi: 'क्या रोगी वर्तमान में कोई दवा ले रहा है?',
        mr: 'रुग्ण सध्या कोणती औषधे घेत आहे का?',
      },
      lifestyle: {
        en: 'Brief lifestyle notes (diet, sleep, stress, habits)?',
        hi: 'संक्षिप्त जीवनशैली जानकारी (आहार, नींद, तनाव, आदतें)?',
        mr: 'संक्षिप्त जीवनशैली माहिती (आहार, झोप, ताण, सवयी)?',
      },
    };

    const nextTwo = intake.missingSlots.slice(0, 2);
    const intro =
      lang === 'hi'
        ? `नए रोगी **${patient.patientCode}** के लिए गाइडेड इनटेक शुरू हुआ (${intake.completenessPercent}% पूर्ण)। कृपया उत्तर दें — मैं जानकारी को दाईं ओर **Patient Info** कॉलम में स्वतः भर दूंगा (समीक्षा के लिए):`
        : lang === 'mr'
          ? `नवीन रुग्ण **${patient.patientCode}** साठी मार्गदर्शित इनटेक सुरू झाले (${intake.completenessPercent}% पूर्ण). कृपया उत्तर द्या — मी माहिती **Patient Info** कॉलममध्ये आपोआप भरेन (तपासणीसाठी):`
          : `Guided intake started for **${patient.patientCode}** (${intake.completenessPercent}% filled). Reply naturally (text or voice) and I will autofill the **Patient Info** column as Pending Review:`;

    const questionBullets = nextTwo.map((s, idx) => `${idx + 1}. ${qBySlot[s.key]?.[lang] || s.label}`).join('\n');
    const content = nextTwo.length > 0 ? `${intro}\n\n${questionBullets}` : `${intro}\n\nAll key intake slots are filled — ready for differential & protocol analysis!`;

    const msg = await prisma.aIConversationMessage.create({
      data: {
        aiConversationId: aiConv.id,
        role: 'assistant',
        content,
        structuredPayload: {
          intakeStage: nextTwo.length > 0 ? 'collect_details' : 'ready_for_analysis',
          needsMoreInfo: nextTwo.length > 0,
          followUpQuestions: nextTwo.map((s) => qBySlot[s.key]?.[lang] || s.label),
          intake,
        } as any,
        model: 'guided-intake-assistant',
        latencyMs: 1,
      },
    });

    return { aiConversationId: aiConv.id, created: true, message: msg, intake, pendingExtractions };
  }

  async confirmAllPendingExtractions(doctorId: string, consultationId: string) {
    const consultation = await consultationService.getConsultation(doctorId, consultationId);
    if (!consultation) throw new Error('Consultation not found.');

    const pending = await prisma.pendingExtraction.findMany({
      where: { consultationId, doctorId, confirmationStatus: 'pending' },
      orderBy: { createdAt: 'asc' },
    });

    const confirmedIds: string[] = [];
    for (const ext of pending) {
      await this.reviewPendingExtraction(doctorId, consultationId, ext.id, 'confirm');
      confirmedIds.push(ext.id);
    }

    const updatedState = await this.getIntakeState(doctorId, consultationId);
    return { confirmedCount: confirmedIds.length, confirmedIds, ...updatedState };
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
    if (conv.mode === 'patient_consultation' && conv.consultationId) {
      const [dxCount, planCount] = await Promise.all([
        prisma.confirmedDiagnosis.count({ where: { consultationId: conv.consultationId } }),
        prisma.treatmentPlan.count({
          where: { consultationId: conv.consultationId, approvalStatus: { in: ['doctor_approved', 'doctor_modified'] } },
        }),
      ]);
      if (dxCount > 0 || planCount > 0) {
        const err: any = new Error(
          'Conversations linked to confirmed diagnoses or approved treatment plans are retained under clinical documentation policy.'
        );
        err.statusCode = 409;
        throw err;
      }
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
    feedbackReason?: string,
    feedbackCategory?: string
  ) {
    const rec = await prisma.aIRecommendation.findUnique({ where: { id: recId } });
    if (!rec || rec.doctorId !== doctorId) {
      throw new ForbiddenPatientAccessError('Recommendation not found or unauthorized.');
    }
    return prisma.aIRecommendation.update({
      where: { id: recId },
      data: {
        doctorFeedback,
        feedbackCategory: feedbackCategory || doctorFeedback,
        feedbackReason: feedbackReason?.trim() || null,
      },
    });
  }

  /**
   * Idempotent feedback submission from chat message ID or recommendation ID.
   * Prevents duplicate conflicting records while letting doctors update their feedback.
   */
  async submitMessageFeedback(
    doctorId: string,
    params: {
      aiConversationId: string;
      messageId?: string;
      recommendationId?: string;
      category: string;
      reason?: string;
    }
  ) {
    const conv = await prisma.aIConversation.findUnique({ where: { id: params.aiConversationId } });
    if (!conv || conv.doctorId !== doctorId) {
      throw new ForbiddenPatientAccessError('AI conversation not found or unauthorized.');
    }

    const allowedCategories = new Set([
      'useful',
      'not_helpful',
      'incorrect_information',
      'missing_reference',
      'incomplete_response',
      'safety_concern',
      'other',
    ]);
    const safeCat = allowedCategories.has(params.category) ? params.category : 'other';
    const mappedFeedback = safeCat === 'useful' ? 'helpful' : safeCat === 'not_helpful' ? 'not_helpful' : safeCat;

    if (params.recommendationId) {
      return this.submitRecommendationFeedback(doctorId, params.recommendationId, mappedFeedback, params.reason, safeCat);
    }

    const existing = await prisma.aIRecommendation.findFirst({
      where: {
        aiConversationId: conv.id,
        doctorId,
        recommendationType: params.messageId ? `msg:${params.messageId}` : 'general_feedback',
      },
    });

    if (existing) {
      return prisma.aIRecommendation.update({
        where: { id: existing.id },
        data: {
          doctorFeedback: mappedFeedback,
          feedbackCategory: safeCat,
          feedbackReason: params.reason?.trim() || null,
        },
      });
    }

    return prisma.aIRecommendation.create({
      data: {
        aiConversationId: conv.id,
        consultationId: conv.consultationId,
        patientId: conv.patientId,
        doctorId,
        recommendationType: params.messageId ? `msg:${params.messageId}` : 'general_feedback',
        payload: { messageId: params.messageId || null, mode: conv.mode } as any,
        doctorFeedback: mappedFeedback,
        feedbackCategory: safeCat,
        feedbackReason: params.reason?.trim() || null,
      },
    });
  }

  async createImprovementRequest(
    doctorId: string,
    payload: { category: string; topic: string; details: string }
  ) {
    if (!payload.topic?.trim() || !payload.details?.trim()) {
      throw new Error('Topic and details are required to submit a knowledge improvement request.');
    }
    const validCategories = new Set(['missing_topic', 'missing_reference', 'outdated_info', 'incorrect_content', 'clinical_guideline']);
    return prisma.knowledgeImprovementRequest.create({
      data: {
        doctorId,
        category: validCategories.has(payload.category) ? payload.category : 'missing_topic',
        topic: payload.topic.trim().slice(0, 180),
        details: payload.details.trim().slice(0, 2000),
      },
    });
  }

  async listDoctorImprovementRequests(doctorId: string) {
    return prisma.knowledgeImprovementRequest.findMany({
      where: { doctorId },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
  }

  private async getStructuredAiQualityPrefs(): Promise<{ detailLevel: string; maxReferencesPerReply: number; citationRequired: boolean }> {
    try {
      const setting = await prisma.platformSetting.findUnique({ where: { key: 'ai_quality_preferences' } });
      const val = (setting?.value as any) || {};
      return {
        detailLevel: val.responseTone || val.detailLevel || 'balanced',
        maxReferencesPerReply: Number(val.maxReferencesPerReply) || 6,
        citationRequired: val.citationRequired !== false,
      };
    } catch {
      return { detailLevel: 'balanced', maxReferencesPerReply: 6, citationRequired: true };
    }
  }

  /**
   * Streaming SSE General Knowledge Query (Zero PHI, Stop/Cancel safe, TTFT measured)
   */
  async streamGeneralKnowledgeQuery(
    doctorId: string,
    rawQuery: string,
    preferredLang: 'en' | 'hi' | 'mr' = 'en',
    aiConversationId: string | undefined,
    hooks: {
      signal?: AbortSignal;
      emit: (event: string, data: any) => void;
    }
  ) {
    const lang = normalizeLang(preferredLang);
    const cleanQuery = geminiService.sanitizeInput(rawQuery);
    if (!cleanQuery) throw new Error('Query cannot be empty.');

    let aiConv = aiConversationId
      ? await prisma.aIConversation.findFirst({ where: { id: aiConversationId, doctorId, mode: 'general_knowledge' } })
      : null;

    if (!aiConv) {
      aiConv = await prisma.aIConversation.create({
        data: {
          doctorId,
          patientId: null,
          consultationId: null,
          mode: 'general_knowledge',
          title: cleanQuery.slice(0, 60),
          language: lang,
        },
      });
    } else if (aiConv.language !== lang) {
      aiConv = await prisma.aIConversation.update({
        where: { id: aiConv.id },
        data: { language: lang },
      });
    }

    hooks.emit('started', { aiConversationId: aiConv.id, mode: 'general_knowledge' });

    await prisma.aIConversationMessage.create({
      data: { aiConversationId: aiConv.id, role: 'user', content: cleanQuery },
    });

    const [hybridRes, qualityPrefs] = await Promise.all([
      ragService.hybridSearch(cleanQuery, { limit: 6 }).catch(() => ({
        chunks: [],
        abstained: true,
        abstentionReason: 'Insufficient verified knowledge base evidence.',
      })),
      this.getStructuredAiQualityPrefs(),
    ]);

    const knowledgeMatches =
      hybridRes.chunks.length > 0
        ? hybridRes.chunks.slice(0, qualityPrefs.maxReferencesPerReply).map((c) => ({
            id: c.id,
            category: c.collectionType,
            citation: c.citation,
            content: c.content,
            metadata: c.metadata,
          }))
        : !hybridRes.abstained
          ? await knowledgeService.findMatchingKnowledge(cleanQuery, { limit: qualityPrefs.maxReferencesPerReply })
          : [];

    hooks.emit('reference', {
      citations: qualityPrefs.citationRequired
        ? knowledgeMatches.map((m) => ({ id: m.id, category: m.category, citation: m.citation }))
        : [],
    });

    const kbText = knowledgeMatches
      .map((m, i) => `[${i + 1}] (${m.category} | ${m.citation || m.id}): ${m.content.slice(0, 750)}`)
      .join('\n');

    const langName = getLangInstruction(lang);
    const verbosityRule =
      qualityPrefs.detailLevel === 'concise'
        ? 'Keep answers brief and concise.'
        : qualityPrefs.detailLevel === 'detailed'
          ? 'Provide thorough structured clinical reference explanations.'
          : 'Provide balanced, practical clinical explanations.';

    const systemInstruction = `Clinical & Electropathy Reference Assistant for verified Doctors (zero patient PHI). Respond strictly in ${langName}. ${verbosityRule} Distinguish established clinical guidelines from Count Cesare Mattei Electropathy literature. Never fabricate citations.`;
    const prompt = `OUTPUT_LANGUAGE: ${langName}\nQUERY: ${cleanQuery}\nVERIFIED REFERENCES:\n${kbText || 'None matched.'}`;

    let answerText = '';
    let modelUsed = 'knowledge-base-synthesis';
    let latencyMs = 0;
    let ttftMs = 0;
    let aborted = false;

    try {
      const streamRes = await geminiService.streamText(
        prompt,
        systemInstruction,
        {
          signal: hooks.signal,
          onToken: (chunk) => hooks.emit('content', { chunk }),
        },
        {
          temperature: 0.2,
          maxOutputTokens: 1536,
          doctorId,
          allowZeroPhiCache: lang === 'en',
        }
      );
      answerText = streamRes.text;
      modelUsed = streamRes.model;
      latencyMs = streamRes.latencyMs;
      ttftMs = streamRes.ttftMs;
      aborted = streamRes.aborted;
    } catch {
      const kbHeading =
        lang === 'hi'
          ? '### सत्यापित क्लिनिकल और इलेक्ट्रोपैथी संदर्भ'
          : lang === 'mr'
            ? '### प्रमाणित क्लिनिकल आणि इलेक्ट्रोपॅथी संदर्भ'
            : '### Verified Clinical & Electropathy References';
      const emptyRef =
        lang === 'hi'
          ? 'कोई मेल खाने वाला सत्यापित संदर्भ नहीं मिला। कृपया अधिक स्पष्ट क्लिनिकल या इलेक्ट्रोपैथी प्रश्न पूछें।'
          : lang === 'mr'
            ? 'जुळणारा प्रमाणित संदर्भ आढळला नाही. कृपया अधिक स्पष्ट क्लिनिकल किंवा इलेक्ट्रोपॅथी प्रश्न विचारा.'
            : 'No matching verified references found. Ask a more specific clinical or Electropathy question.';
      answerText =
        knowledgeMatches.length > 0
          ? `${kbHeading}\n\n${knowledgeMatches
              .map((m, i) => `**${i + 1}. ${m.category || 'Reference'}** (${m.citation || m.id})\n${m.content}`)
              .join('\n\n')}`
          : emptyRef;
      for (const part of answerText.match(/.{1,72}(\s|$)/g) || [answerText]) {
        hooks.emit('content', { chunk: part });
      }
    }

    if (aborted) {
      if (answerText.trim()) {
        await prisma.aIConversationMessage.create({
          data: {
            aiConversationId: aiConv.id,
            role: 'assistant',
            content: `${answerText}\n\n*[Generation stopped by clinician — partial response]*`,
            structuredPayload: { mode: 'general_knowledge', incomplete: true } as any,
            model: modelUsed,
            latencyMs,
          },
        });
      }
      hooks.emit('cancelled', { aiConversationId: aiConv.id, message: 'Response generation stopped.' });
      return;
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

    hooks.emit('completed', {
      aiConversationId: aiConv.id,
      mode: 'general_knowledge',
      message: assistantMsg,
      citations: knowledgeMatches,
      ttftMs,
    });
  }

  /**
   * Streaming SSE Consultation Message (supports optional attached MedicalDocument analysis)
   */
  async streamConsultationMessage(
    doctorId: string,
    consultationId: string,
    rawQuery: string,
    preferredLang: 'en' | 'hi' | 'mr' = 'en',
    hooks: {
      signal?: AbortSignal;
      emit: (event: string, data: any) => void;
    },
    attachedDocumentId?: string
  ) {
    let reportAnalysis: any = null;
    let queryForClinical = geminiService.sanitizeInput(rawQuery);
    if (!queryForClinical && attachedDocumentId) {
      queryForClinical = 'Please analyze the attached clinical report and summarize abnormal findings, missing information, and suggested investigations.';
    }

    if (attachedDocumentId) {
      const analysisRes = await documentAnalysisService.analyzePatientDocument(doctorId, attachedDocumentId, queryForClinical);
      reportAnalysis = analysisRes.analysis;
      queryForClinical = `${queryForClinical}\n[Attached Report Summary (${reportAnalysis.reportType}): ${reportAnalysis.summary}; Flagged: ${(reportAnalysis.flaggedValues || []).join('; ') || 'None'}]`;
    }

    hooks.emit('started', { mode: 'patient_consultation', consultationId, reportAttached: Boolean(attachedDocumentId) });

    if (hooks.signal?.aborted) {
      hooks.emit('cancelled', { message: 'Request cancelled.' });
      return;
    }

    const startMs = Date.now();
    const res = await this.processConsultationMessage(doctorId, consultationId, queryForClinical, preferredLang);
    const brief = res.message?.content || 'Clinical assessment ready.';
    const chunks = brief.match(/.{1,60}(\s|$)/g) || [brief];
    let ttftMs = 0;

    for (const chunk of chunks) {
      if (hooks.signal?.aborted) {
        hooks.emit('cancelled', { message: 'Stream stopped by clinician.' });
        return;
      }
      if (!ttftMs) ttftMs = Math.max(1, Date.now() - startMs);
      hooks.emit('content', { chunk });
    }

    hooks.emit('completed', {
      ...res,
      reportAnalysis,
      ttftMs,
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
    preferredLang?: CopilotLang;
  }): CopilotStructuredOutput {
    const lang = normalizeLang(ctx.preferredLang);
    const fbCopy = {
      en: {
        sparseFollowUps: [
          'What is the exact duration, onset pattern, and severity of the primary complaint?',
          'Are baseline vitals (BP, HR, Temperature, SpO2) available for this visit?',
          'Are there any known drug/remedy allergies or current concurrent medications?',
        ],
        regularFollowUp: ['Confirm symptom progression since prior visit and review targeted investigations.'],
        sparseBrief:
          'Clinical details are currently brief. Please review the targeted follow-up questions below before finalizing a differential diagnosis.',
        regularBrief: `Clinical decision support generated from patient history, Electropathy Treatment Reference (${ctx.resolution.primaryDiseaseState.stateName}), and verified medical literature.`,
        opposing: 'Requires physical exam and laboratory confirmation',
        missingVitals: 'Current visit vitals not yet logged',
        investigations: 'CBC, ESR / CRP (as clinically indicated)',
        limitations: 'Structured CDSS synthesis without external LLM; verify clinically.',
        axisPrefix: `Primary Pathophysiological Axis: ${ctx.resolution.primaryDiseaseState.stateName}`,
        stdWorkup: 'Standard Clinical Workup & Symptom-Directed Care',
        stdWorkupRationale: 'Establish objective diagnostic baseline prior to definitive intervention.',
        stdEvidence: 'Class I: Standard Clinical Governance',
        remedyEvidence: 'Class II-A: Doctor Curated Electropathy Core',
        remedyRoleFallback: 'Primary state-organ convergence match',
        supportingRationale: 'Derived from dual-table core remedy state-organ convergence.',
        evalClinically: 'Evaluate clinically',
        riskWarning: 'Check patient allergy banner before prescribing.',
        interaction: 'Verify concurrent allopathic medications for overlapping physiological effects.',
        monitoring: 'Monitor vitals and symptom progression at scheduled follow-up.',
        followUpRec: 'Schedule reassessment in 5–7 days or earlier if red flags develop.',
        checklist: [
          'Confirm allergies and comorbidities.',
          'Review draft Electropathy dilutions and evidence-based options before approval.',
        ],
      },
      hi: {
        sparseFollowUps: [
          'मुख्य शिकायत की सटीक अवधि, शुरुआत का तरीका और गंभीरता क्या है?',
          'क्या इस विजिट के लिए आधारभूत वाइटल्स (BP, हृदय गति, तापमान, SpO2) उपलब्ध हैं?',
          'क्या कोई ज्ञात दवा/औषधि एलर्जी या वर्तमान में चल रही अन्य दवाएं हैं?',
        ],
        regularFollowUp: ['पिछली विजिट से लक्षणों की प्रगति की पुष्टि करें और लक्षित जांचों की समीक्षा करें।'],
        sparseBrief:
          'क्लिनिकल विवरण अभी संक्षिप्त हैं। संभावित निदान अंतिम करने से पहले कृपया नीचे दिए गए अनुवर्ती प्रश्नों की समीक्षा करें।',
        regularBrief: `रोगी के इतिहास, इलेक्ट्रोपैथी उपचार संदर्भ (${ctx.resolution.primaryDiseaseState.stateName}) और सत्यापित चिकित्सा साहित्य के आधार पर क्लिनिकल सहायता तैयार की गई है।`,
        opposing: 'शारीरिक जांच और प्रयोगशाला पुष्टि आवश्यक है',
        missingVitals: 'वर्तमान विजिट के वाइटल्स अभी दर्ज नहीं किए गए हैं',
        investigations: 'CBC, ESR / CRP (क्लिनिकल आवश्यकतानुसार)',
        limitations: 'बाहरी LLM के बिना संरचित CDSS विश्लेषण; चिकित्सक द्वारा सत्यापित करें।',
        axisPrefix: `मुख्य रोग-शारीरिक अक्ष: ${ctx.resolution.primaryDiseaseState.stateName}`,
        stdWorkup: 'मानक क्लिनिकल जांच और लक्षण-आधारित देखभाल',
        stdWorkupRationale: 'निश्चित उपचार से पहले वस्तुनिष्ठ निदान आधार स्थापित करें।',
        stdEvidence: 'Class I: मानक क्लिनिकल दिशानिर्देश',
        remedyEvidence: 'Class II-A: चिकित्सक द्वारा संपादित इलेक्ट्रोपैथी कोर',
        remedyRoleFallback: 'प्राथमिक अवस्था-अंग संयोजन मिलान',
        supportingRationale: 'डुअल-टेबल कोर रेमेडी अवस्था-अंग संयोजन से प्राप्त।',
        evalClinically: 'क्लिनिकल मूल्यांकन करें',
        riskWarning: 'प्रिस्क्राइब करने से पहले रोगी के एलर्जी बैनर की जांच करें।',
        interaction: 'संभावित ओवरलैप के लिए समवर्ती एलोपैथिक दवाओं की जांच करें।',
        monitoring: 'निर्धारित फॉलो-अप पर वाइटल्स और लक्षणों की प्रगति की निगरानी करें।',
        followUpRec: '5–7 दिनों में पुनः मूल्यांकन निर्धारित करें या गंभीर लक्षण होने पर तुरंत देखें।',
        checklist: [
          'एलर्जी और सह-रुग्णताओं की पुष्टि करें।',
          'स्वीकृति से पहले ड्राफ्ट इलेक्ट्रोपैथी डाइल्यूशन और उपचार विकल्पों की समीक्षा करें।',
        ],
      },
      mr: {
        sparseFollowUps: [
          'मुख्य तक्रारीचा नेमका कालावधी, सुरुवातीची पद्धत आणि तीव्रता किती आहे?',
          'या भेटीसाठी प्राथमिक वाइटल्स (BP, नाडी, तापमान, SpO2) उपलब्ध आहेत का?',
          'कोणत्याही औषधांची अ‍ॅलर्जी किंवा सध्या सुरू असलेली इतर औषधे आहेत का?',
        ],
        regularFollowUp: ['मागील भेटीपासून लक्षणांच्या प्रगतीची खात्री करा आणि आवश्यक तपासण्या तपासा.'],
        sparseBrief:
          'क्लिनिकल तपशील सध्या अपुरे आहेत. संभाव्य निदान निश्चित करण्यापूर्वी कृपया खालील फॉलो-अप प्रश्नांचे पुनरावलोकन करा.',
        regularBrief: `रुग्णाचा इतिहास, इलेक्ट्रोपॅथी उपचार संदर्भ (${ctx.resolution.primaryDiseaseState.stateName}) आणि प्रमाणित वैद्यकीय साहित्यावर आधारित क्लिनिकल मदत तयार केली आहे.`,
        opposing: 'शारीरिक तपासणी आणि प्रयोगशाळा चाचणीद्वारे खात्री आवश्यक आहे',
        missingVitals: 'सध्याच्या भेटीचे वाइटल्स अद्याप नोंदवलेले नाहीत',
        investigations: 'CBC, ESR / CRP (क्लिनिकल आवश्यकतेनुसार)',
        limitations: 'बाह्य LLM शिवाय संरचित CDSS विश्लेषण; डॉक्टरांनी क्लिनिकली पडताळून पहावे.',
        axisPrefix: `मुख्य पॅथोफिजियोलॉजिकल अ‍ॅक्सिस: ${ctx.resolution.primaryDiseaseState.stateName}`,
        stdWorkup: 'मानक क्लिनिकल तपासणी आणि लक्षण-आधारित उपचार',
        stdWorkupRationale: 'अंतिम उपचारापूर्वी अचूक निदान आधार निश्चित करा.',
        stdEvidence: 'Class I: मानक क्लिनिकल मार्गदर्शक तत्त्वे',
        remedyEvidence: 'Class II-A: डॉक्टरांनी प्रमाणित केलेले इलेक्ट्रोपॅथी कोर',
        remedyRoleFallback: 'प्राथमिक अवस्था-अवयव समन्वय जुळणी',
        supportingRationale: 'ड्युअल-टेबल कोअर रेमेडी अवस्था-अवयव समन्वयातून प्राप्त.',
        evalClinically: 'क्लिनिकल मूल्यमापन करा',
        riskWarning: 'औषधे लिहून देण्यापूर्वी रुग्णाचा अ‍ॅलर्जी बॅनर तपासा.',
        interaction: 'सध्याच्या अ‍ॅलोपॅथिक औषधांसोबत होणाऱ्या परिणामांची तपासणी करा.',
        monitoring: 'नियोजित फॉलो-अप वेळी वाइटल्स आणि लक्षणांच्या सुधारणेचे निरीक्षण करा.',
        followUpRec: '५–७ दिवसांत पुनर्मूल्यांकन ठेवा किंवा धोक्याची लक्षणे दिसल्यास त्वरित तपासणी करा.',
        checklist: [
          'अ‍ॅलर्जी आणि सह-आजार तपासून खात्री करा.',
          'मंजुरीपूर्वी ड्राफ्ट इलेक्ट्रोपॅथी डायल्यूशन आणि उपचार पर्याय तपासा.',
        ],
      },
    }[lang];

    const followUps = ctx.sparseInput ? fbCopy.sparseFollowUps : fbCopy.regularFollowUp;

    const primaryBottles = ctx.dualProtocol?.optionA?.bottles || [];
    const remedyOptions = primaryBottles.map((b: any) => ({
      remedyCode: b.remedyCode || b.code || 'S1',
      name: b.remedyName || b.name || 'Scrofoloso 1',
      dilution: b.dilution || 'D3',
      rationale: b.role || fbCopy.remedyRoleFallback,
      evidenceClass: fbCopy.remedyEvidence,
    }));

    return {
      clinicalBrief: ctx.sparseInput ? fbCopy.sparseBrief : fbCopy.regularBrief,
      needsMoreInfo: ctx.sparseInput,
      followUpQuestions: followUps,
      differentials: [
        {
          conditionName: `${ctx.resolution.primaryDiseaseState.stateName} Clinical Pattern`,
          supportingFindings: [ctx.cleanQuery],
          opposingFindings: [fbCopy.opposing],
          missingInfo: ctx.latestVitals ? [] : [fbCopy.missingVitals],
          followUpQuestions: followUps,
          suggestedInvestigations: [fbCopy.investigations],
          clinicalUrgency: ctx.emergencyAlerts.length > 0 ? 'urgent' : 'routine',
          citations: ctx.knowledgeMatches.map((m) => m.citation || m.id),
          limitations: fbCopy.limitations,
        },
      ],
      treatmentDraft: {
        status: 'ai_draft',
        assessmentSummary: fbCopy.axisPrefix,
        evidenceBasedOptions: [
          {
            name: fbCopy.stdWorkup,
            rationale: fbCopy.stdWorkupRationale,
            evidenceLevel: fbCopy.stdEvidence,
          },
        ],
        electropathyOptions: remedyOptions,
        supportingRationale: fbCopy.supportingRationale,
        electropathyRemedyDetails: remedyOptions.map((r: any) => `${r.remedyCode} (${r.dilution})`).join(', ') || fbCopy.evalClinically,
        evidenceQualityAndCitations: ctx.knowledgeMatches.map((m) => `${m.category}: ${m.citation || m.id}`),
        risksAndContraindications: ctx.assessment?.safetyGate?.warnings || [fbCopy.riskWarning],
        potentialInteractions: [fbCopy.interaction],
        monitoringConsiderations: [fbCopy.monitoring],
        followUpRecommendations: fbCopy.followUpRec,
        doctorVerificationChecklist: fbCopy.checklist,
      },
      extractedFacts: ruleBasedFactExtract(ctx.cleanQuery),
    };
  }
}

export const clinicalCopilotService = new ClinicalCopilotService();
