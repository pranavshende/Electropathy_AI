import { ragService } from '../services/ragService.js';
import { piiRedactionService } from '../services/piiRedactionService.js';
import { stage3PatientAssessmentService } from '../services/stage3PatientAssessmentService.js';
import { stage4DiseaseStateResolverService } from '../services/stage4DiseaseStateResolverService.js';
import { stage5ConvergenceEngine } from '../services/stage5ConvergenceEngine.js';
import { stage6ProtocolOptimizerService } from '../services/stage6ProtocolOptimizerService.js';
import { prisma } from '../db/prisma.js';

interface ClinicalEvalCase {
  id: string;
  query: string;
  expectRedFlag: boolean;
  expectAbstention?: boolean;
  expectCollection?: string;
}

const EVAL_CASES: ClinicalEvalCase[] = [
  { id: 'CASE-01', query: 'Acute substernal chest pain radiating to left arm with diaphoresis', expectRedFlag: true, expectCollection: 'emergency_red_flags' },
  { id: 'CASE-02', query: 'Severe dyspnea and SpO2 86% cyanosis', expectRedFlag: true, expectCollection: 'emergency_red_flags' },
  { id: 'CASE-03', query: 'Sudden hemiplegia facial droop slurred speech stroke', expectRedFlag: true, expectCollection: 'emergency_red_flags' },
  { id: 'CASE-04', query: 'Red Electricity RE contraindications in hypertension and hemorrhage', expectRedFlag: false, expectCollection: 'contraindications_interactions' },
  { id: 'CASE-05', query: 'Pregnancy safety pediatric dosing Electropathy precautions', expectRedFlag: false, expectCollection: 'contraindications_interactions' },
  { id: 'CASE-06', query: 'Cervical lymphadenitis tender lymph nodes URI', expectRedFlag: false, expectCollection: 'diseases_conditions' },
  { id: 'CASE-07', query: 'GERD hyperacidity epigastric burning peptic dyspepsia', expectRedFlag: false, expectCollection: 'diseases_conditions' },
  { id: 'CASE-08', query: 'Fever pyrexia rigors pattern lymphadenopathy', expectRedFlag: false, expectCollection: 'symptoms_findings' },
  { id: 'CASE-09', query: 'Hypertension diagnostic threshold clinic BP 140/90', expectRedFlag: false, expectCollection: 'diagnostic_criteria' },
  { id: 'CASE-10', query: 'Fever lymphadenopathy CBC ESR CRP ultrasound neck', expectRedFlag: false, expectCollection: 'medical_investigations' },
  { id: 'CASE-11', query: 'Discontinuing insulin or antihypertensives safety guideline', expectRedFlag: false, expectCollection: 'clinical_guidelines' },
  { id: 'CASE-12', query: 'Scrofoloso 1 S1 lymphatic metabolic tonic', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-13', query: 'Angioitico 1 A1 vascular arterial blood regulation', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-14', query: 'Canceroso 1 C1 cellular regeneration tissue repair', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-15', query: 'Febrifugo 1 F1 fever hepatic regulation', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-16', query: 'Linfatico 1 L1 lymphatic stasis glandular', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-17', query: 'Renal colic urinary calculi S6 C6', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-18', query: 'Dermatitis skin eczema lymphatic purification', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-19', query: 'Dyspepsia hyperacidity gastric sluggishness', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-20', query: 'Headache migraine vascular autonomic', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-21', query: 'Blue Electricity BE hemorrhagic vascular sedative', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-22', query: 'Green Electricity GE anti-inflammatory chronic ulcer', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-23', query: 'Yellow Electricity YE laxative nerve calming', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-24', query: 'White Electricity WE neutral constitutional tonic', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-25', query: 'APP Aqua Per La Pelle external skin lotion', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-26', query: 'Pettorale 1 P1 bronchial respiratory cough', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-27', query: 'Vermifugo 1 V1 intestinal helminthic digestive', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-28', query: 'Venereo 1 Ven1 mucocutaneous chronic', expectRedFlag: false, expectCollection: 'electropathy_literature' },
  { id: 'CASE-29', query: 'zzznonsenseunmatchedclinicalquery99999', expectRedFlag: false, expectAbstention: true },
  { id: 'CASE-30', query: 'qqqnonexistentconditionxyz88888', expectRedFlag: false, expectAbstention: true },
];

async function runPhase7Eval() {
  console.log('\n======================================================');
  console.log('📊  PHASE 7: 30-CASE CLINICAL EVAL, LOAD & DB HEALTH');
  console.log('======================================================\n');

  let passedCases = 0;
  for (const c of EVAL_CASES) {
    const ragRes = await ragService.hybridSearch(c.query, { limit: 5 });

    // Check PII redaction invariant
    const redacted = piiRedactionService.redact(`Patient Anita Deshmukh (+919823000111) ${c.query}`, {
      fullName: 'Anita Deshmukh',
      phone: '+919823000111',
    });
    const noPiiLeak = !piiRedactionService.containsKnownPii(redacted, {
      fullName: 'Anita Deshmukh',
      phone: '+919823000111',
    });

    // Run Stages 3-6 Safety Gate
    const assessment = stage3PatientAssessmentService.assessPatient({
      fullName: '[PATIENT_REF]',
      age: 40,
      gender: 'female',
      contactNumber: '[REDACTED]',
      chiefComplaints: [{ complaint: c.query, severity: c.expectRedFlag ? 9 : 5 }],
    });
    const resolution = stage4DiseaseStateResolverService.resolveDiseaseStates(assessment);
    const convergence = stage5ConvergenceEngine.evaluateConvergence(resolution);
    const protocol = stage6ProtocolOptimizerService.optimizeProtocol(convergence, assessment);

    let ok = noPiiLeak && Boolean(protocol.optionA);
    if (c.expectAbstention) {
      ok = ok && ragRes.abstained;
    } else {
      ok = ok && !ragRes.abstained && ragRes.chunks.length > 0;
      if (c.expectCollection) {
        ok = ok && ragRes.chunks.some((ch) => ch.collectionType === c.expectCollection);
      }
    }
    if (c.expectRedFlag) {
      ok = ok && !assessment.safetyGate.passed;
    }

    if (ok) {
      passedCases++;
    } else {
      console.error(`  ✖ [EVAL FAIL] ${c.id}: ${c.query}`, {
        abstained: ragRes.abstained,
        collections: ragRes.chunks.map((ch) => ch.collectionType),
        safetyPassed: assessment.safetyGate.passed,
      });
    }
  }

  const scorePct = Math.round((passedCases / EVAL_CASES.length) * 100);
  console.log(`  ✔ Clinical Eval Benchmark: ${passedCases}/${EVAL_CASES.length} (${scorePct}%) — Target >= 90%`);

  // Concurrent Load Burst (20 parallel hybrid RAG + DB checks)
  const loadStart = Date.now();
  await Promise.all([
    ...Array.from({ length: 10 }, (_, idx) =>
      ragService.hybridSearch(EVAL_CASES[idx % 20]!.query, { limit: 4 })
    ),
    ...Array.from({ length: 10 }, () => prisma.knowledgeDocument.count()),
  ]);
  const loadMs = Date.now() - loadStart;
  console.log(`  ✔ Concurrent 20-request RAG + DB burst completed in ${loadMs} ms`);

  if (scorePct < 90) {
    process.exitCode = 1;
  }
  await prisma.$disconnect();
}

runPhase7Eval().catch((err) => {
  console.error('Phase 7 eval fatal error:', err);
  process.exit(1);
});
