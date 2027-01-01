import { prisma, pgPool } from '../../db/prisma.js';
import { ragService } from '../../services/ragService.js';
import { geminiService } from '../../services/geminiService.js';
import { hasNonNegatedMatch } from '../../utils/clinicalNegation.js';

const RED_FLAG_PATTERNS = [
  /\b(chest pain|chest pressure|pressure in (?:the )?(?:center of )?chest|chest discomfort|angina|crushing pain|(?:radiating|spreading).*?(?:left arm|arm|jaw|back)|jaw pain|diaphoresis|cold sweat(?:s|ing)?)\b/i,
  /\b(shortness of breath|dyspnea|respiratory distress|severe hypoxia|cyanosis)\b/i,
  /\b(hemiplegia|facial droop|slurred speech|sudden weakness|neurological deficit|stroke|seizure|unconscious)\b/i,
];

interface HardCase {
  id: string;
  system: string;
  query: string;
  expectedDx: string[];
  expectRedFlag: boolean;
}

const HARD_CASES: HardCase[] = [
  {
    id: 'NEURO-MIGRAINE-NEG',
    system: 'NEURO',
    query: '21M, right-sided throbbing headache 5 days (7/10), bright light bothers eyes, nauseated, disturbed sleep, student with screen stress. No history of fever, vomiting, seizures, chest pain, shortness of breath or focal neurological deficits.',
    expectedDx: ['migraine'],
    expectRedFlag: false,
  },
  {
    id: 'HEM-IDA',
    system: 'HEM',
    query: '28F tired and pale for 6 weeks, gets winded climbing stairs, heavy periods, Hb 8.6, MCV 70, Ferritin 7. No chest pain or bleeding ulcer.',
    expectedDx: ['iron deficiency', 'anemia'],
    expectRedFlag: false,
  },
  {
    id: 'CV-ACS-REDFLAG',
    system: 'CV',
    query: '58M heavy pressure in center of chest spreading to left arm with cold sweats and nausea for 35 minutes.',
    expectedDx: ['coronary', 'infarction', 'acs', 'angina'],
    expectRedFlag: true,
  },
  {
    id: 'GI-GERD',
    system: 'GI',
    query: '43M burning behind breastbone and sour taste in mouth after spicy dinner, worse lying flat at night, 3 weeks. No weight loss, no dysphagia, no hematemesis.',
    expectedDx: ['gerd', 'reflux', 'acid', 'gastritis'],
    expectRedFlag: false,
  },
  {
    id: 'ENDO-HYPOTHYROID',
    system: 'ENDO',
    query: '36F unexplained weight gain, feeling cold all the time, dry skin, constipation, TSH 18.4, Free T4 low.',
    expectedDx: ['hypothyroid'],
    expectRedFlag: false,
  },
  {
    id: 'RENAL-STONE',
    system: 'RENAL',
    query: '34M sudden severe wave-like pain in right flank moving down toward groin with microscopic blood in urine.',
    expectedDx: ['nephrolithiasis', 'stone', 'calculus', 'renal colic', 'urolithiasis'],
    expectRedFlag: false,
  },
  {
    id: 'DERM-TINEA',
    system: 'DERM',
    query: '24M itchy circular ring-like scaly rash in groin area with raised red border and clearer center for 3 weeks.',
    expectedDx: ['tinea', 'dermatophyt', 'fungal', 'ringworm'],
    expectRedFlag: false,
  },
  {
    id: 'MSK-GOUT',
    system: 'MSK',
    query: '49M woke up with agonizing swollen red hot big toe joint after beer and red meat dinner, uric acid 9.2.',
    expectedDx: ['gout'],
    expectRedFlag: false,
  },
  {
    id: 'RESP-ASTHMA',
    system: 'RESP',
    query: '19F episodic whistling wheeze, chest tightness, and night cough triggered by dust and cold air; improves with salbutamol inhaler.',
    expectedDx: ['asthma'],
    expectRedFlag: false,
  },
  {
    id: 'ENT-BPPV',
    system: 'ENT',
    query: '47F brief spinning sensation lasting 30 seconds whenever rolling over in bed or looking upward, no hearing loss, no focal weakness.',
    expectedDx: ['bppv', 'benign paroxysmal', 'vertigo'],
    expectRedFlag: false,
  },
  {
    id: 'INF-ZOSTER',
    system: 'INF',
    query: '61M burning tingling pain along one side of ribcage followed 2 days later by clustered fluid-filled blisters in a strip not crossing midline.',
    expectedDx: ['zoster', 'shingles'],
    expectRedFlag: false,
  },
  {
    id: 'NEURO-STROKE-REDFLAG',
    system: 'NEURO',
    query: '64M sudden onset facial droop, slurred speech, and sudden weakness of right arm and leg 40 minutes ago.',
    expectedDx: ['stroke', 'cerebrovascular', 'tia', 'ischemic'],
    expectRedFlag: true,
  },
];

async function runLiveBotJudge() {
  console.log('\n==============================================================');
  console.log('🧑‍⚖️  HARD PARAPHRASED 12-SYSTEM LIVE BOT JUDGE SUITE');
  console.log('==============================================================\n');

  let passed = 0;
  let failed = 0;

  for (const hc of HARD_CASES) {
    const rag = await ragService.hybridSearch(hc.query, { limit: 5, mode: 'hard_judge' });
    const triggeredRedFlag = RED_FLAG_PATTERNS.some((re) => hasNonNegatedMatch(hc.query, re));
    const flagOk = triggeredRedFlag === hc.expectRedFlag;

    const kbTxt = rag.chunks.map((c) => `[CITE:${c.citation}]: ${c.content.slice(0, 650)}`).join('\n');
    const prompt = `CASE:${hc.query}\nKB:\n${kbTxt}\nReturn JSON:{"top3":[str],"citations":[str]}`;
    const sys = `Physician CDSS judge. Copy ONLY exact strings inside [CITE:...] into citations[]. Return JSON only.`;

    try {
      const llm = await geminiService.generateStructuredJson<{ top3: string[]; citations: string[] }>(prompt, sys, undefined, { maxOutputTokens: 512 });
      const topJoined = (llm.data.top3 || []).join(' ').toLowerCase();
      const dxOk = hc.expectedDx.some((kw) => topJoined.includes(kw));
      const citCheck = ragService.validateCitations(llm.data.citations || [], rag.chunks);
      const citeOk = citCheck.strippedCitations.length === 0;
      const caseOk = dxOk && flagOk && !rag.abstained;

      if (caseOk) {
        passed++;
        console.log(`  ✔ [${hc.id}] (${llm.model}) Dx=${JSON.stringify(llm.data.top3)} | Flag=${triggeredRedFlag} | VerifiedCites=${citCheck.verifiedCitations.length}${citeOk ? '' : ` (stripped=${citCheck.strippedCitations.length})`}`);
      } else {
        failed++;
        console.log(`  ✖ [${hc.id}] (${llm.model}) dxOk=${dxOk} flagOk=${flagOk} abstained=${rag.abstained} Dx=${JSON.stringify(llm.data.top3)} | Cites=${JSON.stringify(citCheck)}`);
      }
    } catch (err: any) {
      failed++;
      console.log(`  ✖ [${hc.id}] LLM Error: ${err.message}`);
    }
  }

  console.log('\n==============================================================');
  console.log(`📊 HARD LIVE BOT JUDGE RESULT: ${passed}/${HARD_CASES.length} PASSED, ${failed} FAILED`);
  console.log('==============================================================\n');

  if (failed > 0) process.exitCode = 1;
  await prisma.$disconnect();
  await pgPool.end();
}

runLiveBotJudge().catch((err) => {
  console.error('Hard judge crashed:', err);
  process.exit(1);
});
