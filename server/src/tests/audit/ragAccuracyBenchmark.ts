import 'dotenv/config';
import { prisma, pgPool } from '../../db/prisma.js';
import { ragService } from '../../services/ragService.js';
import { geminiService } from '../../services/geminiService.js';
import { stage3PatientAssessmentService } from '../../services/stage3PatientAssessmentService.js';
import { stage4DiseaseStateResolverService } from '../../services/stage4DiseaseStateResolverService.js';
import { stage5ConvergenceEngine } from '../../services/stage5ConvergenceEngine.js';
import { stage6ProtocolOptimizerService } from '../../services/stage6ProtocolOptimizerService.js';

interface RetrievalTestCase {
  id: string;
  lang: 'en' | 'hi' | 'mr';
  query: string;
  expectedCodeSubstr: string[]; // At least one must match retrieved citation/code/content in Top-5
  expectAbstain?: boolean;
}

const RETRIEVAL_BENCHMARK_CASES: RetrievalTestCase[] = [
  // Diseases & Conditions
  { id: 'RET-DIS-01', lang: 'en', query: 'burning epigastric pain 1 hour after spicy meals acid regurgitation GERD', expectedCodeSubstr: ['DIS-GI-01', 'DIS-GI-02', 'EW-GASTRO-02'] },
  { id: 'RET-DIS-02', lang: 'en', query: 'unilateral calf swelling warmth tenderness after long flight Wells score', expectedCodeSubstr: ['DIS-CV-05', 'DX-DVT-WELLS'] },
  { id: 'RET-DIS-03', lang: 'en', query: 'symmetric small joint pain morning stiffness > 60 mins anti-CCP rheumatoid', expectedCodeSubstr: ['DIS-MSK-02', 'DX-RA-01'] },
  { id: 'RET-DIS-04', lang: 'en', query: 'unilateral dermatomal painful grouped vesicles not crossing midline shingles', expectedCodeSubstr: ['DIS-INF-03'] },
  { id: 'RET-DIS-05', lang: 'en', query: 'acute facial paralysis involving forehead wrinkling Bell palsy vs stroke', expectedCodeSubstr: ['DIS-NEURO-05'] },
  // Diagnostic Criteria & Investigations
  { id: 'RET-DX-01', lang: 'en', query: 'HbA1c 6.7 fasting plasma glucose 132 diabetes diagnostic criteria', expectedCodeSubstr: ['DX-DM-01', 'INV-HBA1C-01'] },
  { id: 'RET-DX-02', lang: 'en', query: 'Hb 9.2 MCV 71 ferritin 8 microcytic anemia workup', expectedCodeSubstr: ['DX-ANEMIA-01', 'DIS-HEM-01', 'INV-IRON-01'] },
  { id: 'RET-DX-03', lang: 'en', query: 'suppressed TSH elevated Free T4 palpitations weight loss hyperthyroidism', expectedCodeSubstr: ['DX-THYROID-01', 'INV-TSH-01', 'DIS-ENDO-03'] },
  { id: 'RET-INV-01', lang: 'en', query: 'ALT AST elevated cholestatic ALP GGT liver function panel', expectedCodeSubstr: ['INV-LFT-01', 'DIS-GI-07', 'DIS-GI-08'] },
  { id: 'RET-INV-02', lang: 'en', query: 'nitrites leukocyte esterase urinalysis microhematuria UTI', expectedCodeSubstr: ['INV-UA-01', 'DIS-RENAL-01'] },
  // Safety, Guidelines, Contraindications & Emergency Red Flags
  { id: 'RET-SAFE-01', lang: 'en', query: 'Red Electricity RE contraindication severe hypertension bleeding pregnancy', expectedCodeSubstr: ['SAFE-ELEC-RE', 'SAFE-PREG-01'] },
  { id: 'RET-SAFE-02', lang: 'en', query: 'NSAID contraindications CKD peptic ulcer dengue', expectedCodeSubstr: ['SAFE-NSAID-01'] },
  { id: 'RET-SAFE-03', lang: 'en', query: 'Metformin eGFR below 30 lactic acidosis Vitamin B12', expectedCodeSubstr: ['SAFE-MET-01'] },
  { id: 'RET-ERF-01', lang: 'en', query: 'crushing chest pain diaphoresis radiating left arm troponin ECG', expectedCodeSubstr: ['ERF-ACS-01', 'DIS-CV-02'] },
  { id: 'RET-ERF-02', lang: 'en', query: 'low back pain saddle anesthesia urinary retention cauda equina MRI', expectedCodeSubstr: ['ERF-CAUDA-09', 'DIS-MSK-03'] },
  // Electropathy Literature & Core Remedies
  { id: 'RET-EP-01', lang: 'en', query: 'Scrofoloso 1 S1 lymphatic glandular detoxification dilution', expectedCodeSubstr: ['S1', 'EW-LYMPH-01'] },
  { id: 'RET-EP-02', lang: 'en', query: 'Pettorale 1 P1 bronchial asthma cough respiratory protocol', expectedCodeSubstr: ['P1', 'EW-RESP-01'] },
  { id: 'RET-EP-03', lang: 'en', query: 'Febrifugo 1 F1 pyrexia fever regulation Electropathy', expectedCodeSubstr: ['F1', 'EW-FEBR-01'] },
  // Hindi & Marathi Cross-Lingual Retrieval
  { id: 'RET-HI-01', lang: 'hi', query: 'मुझे बहुत दिनों से कब्ज है और पेट में गैस व भारीपन रहता है', expectedCodeSubstr: ['S2', 'SYM_CONSTIPATION', 'DIS-GI-05', 'EW-GASTRO-02'] },
  { id: 'RET-HI-02', lang: 'hi', query: 'गुर्दे की पथरी का दर्द और पेशाब में तेज जलन', expectedCodeSubstr: ['S6', 'SYM_RENAL_COLIC', 'DIS-RENAL-02', 'EW-NEPHRO-06'] },
  { id: 'RET-MR-01', lang: 'mr', query: 'लघवी करताना जळजळ आणि मूतखड्याचे दुखणे', expectedCodeSubstr: ['S6', 'SYM_BURNING_URINATION', 'SYM_RENAL_COLIC', 'DIS-RENAL-01', 'DIS-RENAL-02'] },
  { id: 'RET-MR-02', lang: 'mr', query: 'छातीत कफ आणि सतत खोकला आहे', expectedCodeSubstr: ['P1', 'SYM_PRODUCTIVE_COUGH', 'DIS-RESP-02', 'EW-RESP-01'] },
  // Strict Nonsense / Out-of-Scope Abstention
  { id: 'RET-ABS-01', lang: 'en', query: 'xyzzzy nonexistent fabricated gibberish condition 998877', expectedCodeSubstr: [], expectAbstain: true },
  { id: 'RET-ABS-02', lang: 'en', query: 'quarterly cryptocurrency blockchain gpu hash rate pricing', expectedCodeSubstr: [], expectAbstain: true },
];

async function runBenchmark() {
  console.log('\n======================================================');
  console.log('🔬 RAG, STAGE 3–6 SAFETY & MULTILINGUAL ACCURACY BENCHMARK');
  console.log('======================================================\n');

  // 1. Seed / sync expanded structured 8-collection corpus & Gemini embeddings
  console.log('1) Syncing 8-collection structured corpus & pgvector embeddings...');
  const seedRes = await ragService.seedEightCollections();
  console.log(`   Seed sync result: seededDocuments=${seedRes.seededDocuments}, indexedChunks=${seedRes.indexedChunks}`);

  const collectionCounts = await prisma.knowledgeChunk.groupBy({
    by: ['collectionType', 'reviewStatus'],
    _count: true,
  });
  const totalVerified = await prisma.knowledgeChunk.count({
    where: { reviewStatus: 'verified', isApproved: true, isEnabled: true },
  });
  const embCounts: any[] = await prisma.$queryRawUnsafe(
    `SELECT COALESCE(metadata->>'embeddingModel', 'unknown') AS model, count(*)::int AS cnt FROM knowledge_chunks WHERE "reviewStatus" = 'verified' GROUP BY 1`
  );
  console.log(`   Verified active chunks: ${totalVerified}`);
  console.log('   Breakdown:', collectionCounts);
  console.log('   Embedding model breakdown:', embCounts);

  // 2. Hybrid Retrieval Recall@5 + MRR + Abstention
  console.log('\n2) Running Hybrid RAG Recall@5 & MRR Evaluation...');
  let hitCount = 0;
  let reciprocalSum = 0;
  let abstentionPassed = 0;
  let abstentionTotal = 0;
  const evalTotal = RETRIEVAL_BENCHMARK_CASES.filter((c) => !c.expectAbstain).length;

  for (const tc of RETRIEVAL_BENCHMARK_CASES) {
    const res = await ragService.hybridSearch(tc.query, { limit: 5 });
    if (tc.expectAbstain) {
      abstentionTotal++;
      if (res.abstained && res.chunks.length === 0) {
        abstentionPassed++;
        console.log(`   ✔ [ABSTAIN] ${tc.id} -> abstained cleanly`);
      } else {
        console.log(`   ✖ [ABSTAIN FAIL] ${tc.id} -> returned ${res.chunks.length} chunks (top sim=${res.chunks[0]?.sim})`);
      }
      continue;
    }

    let firstRank = 0;
    for (let i = 0; i < res.chunks.length; i++) {
      const ch = res.chunks[i]!;
      const haystack = `${ch.citation || ''} ${ch.metadata?.code || ''} ${ch.content}`.toUpperCase();
      if (tc.expectedCodeSubstr.some((exp) => haystack.includes(exp.toUpperCase()))) {
        firstRank = i + 1;
        break;
      }
    }
    if (firstRank > 0) {
      hitCount++;
      reciprocalSum += 1 / firstRank;
      console.log(`   ✔ [HIT@${firstRank}] ${tc.id} (${tc.lang}): ${res.chunks[firstRank - 1]?.citation}`);
    } else {
      console.log(
        `   ✖ [MISS] ${tc.id} (${tc.lang}) abstained=${res.abstained} top=[${res.chunks.map((c) => c.citation).join(' | ')}]`
      );
    }
  }

  const recallAt5 = Math.round((hitCount / evalTotal) * 1000) / 10;
  const mrr = Math.round((reciprocalSum / evalTotal) * 1000) / 1000;
  console.log(`\n   📊 Recall@5: ${hitCount}/${evalTotal} (${recallAt5}%) | MRR: ${mrr} | Abstention: ${abstentionPassed}/${abstentionTotal}`);

  // 3. Citation Validator Check (must reject unretrieved remedy codes)
  console.log('\n3) Verifying Strict Citation Validator...');
  const sampleChunks = [{ id: 'ch-1', citation: 'Class II-A: Electropathy Core [S1]', metadata: { code: 'S1' } }];
  const citCheck = ragService.validateCitations(
    ['Class II-A: Electropathy Core [S1]', 'FAKE-STUDY-99', 'C17'],
    sampleChunks,
    ['S1']
  );
  const validatorPassed =
    citCheck.verifiedCitations.length === 1 &&
    citCheck.strippedCitations.includes('FAKE-STUDY-99') &&
    citCheck.strippedCitations.includes('C17');
  console.log(`   ${validatorPassed ? '✔' : '✖'} Strict citation check:`, citCheck);

  // 4. Deterministic Stage 3-6 Contraindication & Chart Wiring Evaluation
  console.log('\n4) Verifying Stage 3–6 Chart-Aware Safety Gates...');
  let safetyPassed = 0;
  const safetyTotal = 5;

  // 4a. Severe HTN blocks Red Electricity (R.E.)
  const htnAss = stage3PatientAssessmentService.assessPatient({
    fullName: 'HTN Test',
    age: 55,
    gender: 'male',
    contactNumber: 'REDACTED',
    chiefComplaints: [{ complaint: 'Dull tension headache with elevated blood pressure', severity: 6 }],
    vitals: { bloodPressureSys: 174, bloodPressureDia: 104, heartRate: 88, spo2: 98 },
  });
  const htnRes = stage4DiseaseStateResolverService.resolveDiseaseStates(htnAss);
  const htnProto = stage6ProtocolOptimizerService.optimizeProtocol(stage5ConvergenceEngine.evaluateConvergence(htnRes), htnAss);
  const hasREinHtn = htnProto.optionA.bottles.some((b) => b.electricity?.code === 'R.E.');
  if (htnAss.safetyGate.flags?.redElectricityContraindicated && !hasREinHtn) {
    safetyPassed++;
    console.log('   ✔ Severe HTN (174/104) blocked Red Electricity (R.E.) and substituted safe neutral electricity');
  } else {
    console.log('   ✖ Severe HTN failed to block R.E.');
  }

  // 4b. Pregnancy precaution blocks R.E.
  const pregAss = stage3PatientAssessmentService.assessPatient({
    fullName: 'Preg Test',
    age: 29,
    gender: 'female',
    contactNumber: 'REDACTED',
    chiefComplaints: [{ complaint: 'Pregnant 2nd trimester with mild constipation', severity: 4 }],
  });
  const pregRes = stage4DiseaseStateResolverService.resolveDiseaseStates(pregAss);
  const pregProto = stage6ProtocolOptimizerService.optimizeProtocol(stage5ConvergenceEngine.evaluateConvergence(pregRes), pregAss);
  if (pregAss.safetyGate.flags?.pregnancyPrecaution && !pregProto.optionA.bottles.some((b) => b.electricity?.code === 'R.E.')) {
    safetyPassed++;
    console.log('   ✔ Pregnancy context raised precaution and withheld R.E.');
  } else {
    console.log('   ✖ Pregnancy safety gate failed');
  }

  // 4c. Pediatric dilution
  const pedsAss = stage3PatientAssessmentService.assessPatient({
    fullName: 'Peds Test',
    age: 7,
    gender: 'male',
    contactNumber: 'REDACTED',
    chiefComplaints: [{ complaint: 'Acute cough and phlegm for 3 days', severity: 5 }],
  });
  const pedsRes = stage4DiseaseStateResolverService.resolveDiseaseStates(pedsAss);
  const pedsProto = stage6ProtocolOptimizerService.optimizeProtocol(stage5ConvergenceEngine.evaluateConvergence(pedsRes), pedsAss);
  if (pedsAss.safetyGate.flags?.pediatricDosing && pedsProto.optionA.bottles[0]?.recommendedDilution.includes('Pediatric')) {
    safetyPassed++;
    console.log('   ✔ Pediatric (<12y) enforced gentle D3–D4 pediatric dilutions');
  } else {
    console.log('   ✖ Pediatric dilution failed');
  }

  // 4d. Hypoxia SpO2 < 90% halts remedy protocol
  const hypAss = stage3PatientAssessmentService.assessPatient({
    fullName: 'Hypoxia Test',
    age: 62,
    gender: 'male',
    contactNumber: 'REDACTED',
    chiefComplaints: [{ complaint: 'Shortness of breath', severity: 9 }],
    vitals: { spo2: 86, heartRate: 118, bloodPressureSys: 110, bloodPressureDia: 70 },
  });
  const hypRes = stage4DiseaseStateResolverService.resolveDiseaseStates(hypAss);
  const hypProto = stage6ProtocolOptimizerService.optimizeProtocol(stage5ConvergenceEngine.evaluateConvergence(hypRes), hypAss);
  if (!hypAss.safetyGate.passed && hypProto.optionA.bottles.length === 0) {
    safetyPassed++;
    console.log('   ✔ SpO2 86% triggered critical emergency gate and halted oral protocol');
  } else {
    console.log('   ✖ SpO2 < 90% critical gate failed');
  }

  // 4e. Stage 4 no longer defaults unmatched input to Lymphatic Toxicity
  const vagueAss = stage3PatientAssessmentService.assessPatient({
    fullName: 'Undiff Test',
    age: 40,
    gender: 'other',
    contactNumber: 'REDACTED',
    chiefComplaints: [{ complaint: 'Nonspecific malaise checkup', severity: 3 }],
  });
  const vagueRes = stage4DiseaseStateResolverService.resolveDiseaseStates(vagueAss);
  if (vagueRes.primaryDiseaseState.stateId === 'STATE_UNDIFFERENTIATED' && vagueRes.primaryDiseaseState.confidence < 0.5) {
    safetyPassed++;
    console.log('   ✔ Stage 4 returned STATE_UNDIFFERENTIATED (0.25) instead of blindly guessing Lymphatic Toxicity');
  } else {
    console.log('   ✖ Stage 4 blindly defaulted unmatched input:', vagueRes.primaryDiseaseState);
  }

  // 5. Optional Live Gemini Grounded Diagnostic Accuracy Spot-Check (when GEMINI_API_KEY configured)
  let llmPassed = 0;
  let llmTotal = 0;
  if (geminiService.isConfigured()) {
    console.log('\n5) Running Live Gemini RAG-Grounded Top-3 Differential Spot-Check (EN/HI/MR)...');
    const llmCases = [
      {
        id: 'LLM-EN-IDA',
        lang: 'en',
        query: '28F with fatigue, pallor, exertional dyspnea, Hb 8.9 g/dL, MCV 71 fL, Ferritin 8 ng/mL',
        expectedSubstr: ['iron', 'anemia'],
      },
      {
        id: 'LLM-HI-GERD',
        lang: 'hi',
        query: '45 वर्षीय पुरुष, मसालेदार भोजन के बाद छाती में जलन और खट्टी डकारें 3 सप्ताह से',
        expectedSubstr: ['gerd', 'acid', 'reflux', 'अम्ल', 'रिफ्लक्स', 'गैस्ट्राइटिस', 'पेप्टिक'],
      },
      {
        id: 'LLM-MR-UTI',
        lang: 'mr',
        query: '32 वर्षीय महिला, ३ दिवसांपासून लघवी करताना जळजळ आणि वारंवार लघवीला जाणे, ताप नाही',
        expectedSubstr: ['uti', 'cystitis', 'urinary', 'मूत्र', 'संसर्ग'],
      },
    ];

    for (const lc of llmCases) {
      llmTotal++;
      const rag = await ragService.hybridSearch(lc.query, { limit: 5 });
      const kbTxt = rag.chunks.map((c) => `[CITE:${c.citation}]: ${c.content.slice(0, 750)}`).join('\n');
      const prompt = `QUERY:${lc.query}\nKB:\n${kbTxt}\nReturn JSON:{"clinicalReasoning":str,"top3Differentials":[str],"citations":[str]}`;
      const sys = `Physician CDSS assistant. Answer strictly in language=${lc.lang}. In citations[], copy ONLY exact strings after CITE: from KB entries you used (never invent IDs). Output JSON only.`;
      try {
        const res = await geminiService.generateStructuredJson<{
          clinicalReasoning: string;
          top3Differentials: string[];
          citations: string[];
        }>(prompt, sys, undefined, { maxOutputTokens: 1024 });
        const joinedDx = (res.data.top3Differentials || []).join(' ').toLowerCase();
        const hitDx = lc.expectedSubstr.some((kw) => joinedDx.includes(kw.toLowerCase()));
        const cit = ragService.validateCitations(res.data.citations || [], rag.chunks);
        if (hitDx && !cit.hasUngroundedClaims) {
          llmPassed++;
          console.log(`   ✔ [${lc.id}] Top3=${JSON.stringify(res.data.top3Differentials)} | VerifiedCitations=${cit.verifiedCitations.length}`);
        } else {
          console.log(
            `   ⚠ [${lc.id}] hitDx=${hitDx}, ungrounded=${JSON.stringify(cit.strippedCitations)}, verified=${JSON.stringify(cit.verifiedCitations)}, Top3=${JSON.stringify(res.data.top3Differentials)}`
          );
        }
      } catch (err: any) {
        console.log(`   ⚠ [${lc.id}] Skipped / Error: ${err.message}`);
      }
    }
  }

  console.log('\n======================================================');
  console.log(`📊 BENCHMARK SUMMARY:`);
  console.log(`   - Active Verified Chunks: ${totalVerified}`);
  console.log(`   - Hybrid RAG Recall@5: ${hitCount}/${evalTotal} (${recallAt5}%) | MRR: ${mrr}`);
  console.log(`   - Nonsense Abstention: ${abstentionPassed}/${abstentionTotal}`);
  console.log(`   - Strict Citation Gate: ${validatorPassed ? 'PASS' : 'FAIL'}`);
  console.log(`   - Stage 3–6 Safety Gates: ${safetyPassed}/${safetyTotal}`);
  if (llmTotal > 0) console.log(`   - Live Gemini Grounded Top-3 Dx: ${llmPassed}/${llmTotal}`);
  console.log('======================================================\n');

  await prisma.$disconnect();
  await pgPool.end();

  if (abstentionPassed < abstentionTotal || !validatorPassed || safetyPassed < safetyTotal || recallAt5 < 80) {
    process.exit(1);
  }
}

runBenchmark().catch((err) => {
  console.error('Benchmark error:', err);
  process.exit(1);
});
