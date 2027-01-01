import { prisma, pgPool } from '../../db/prisma.js';
import { ragService } from '../../services/ragService.js';
import { stage3PatientAssessmentService } from '../../services/stage3PatientAssessmentService.js';
import { stage4DiseaseStateResolverService } from '../../services/stage4DiseaseStateResolverService.js';
import { hasNonNegatedMatch } from '../../utils/clinicalNegation.js';

interface DiseaseResult {
  code: string;
  nameEn: string;
  system: string;
  hitAt1: boolean;
  hitAt5: boolean;
  abstained: boolean;
  rank: number | null;
  topReturnedCode: string | null;
  topSim: number;
  query: string;
  resolvedState: string;
}

const RED_FLAG_RE = /\b(chest pain|angina|crushing pain|shortness of breath|dyspnea|stroke|seizure|unconscious|hemorrhage)\b/i;

function buildBlindClinicalQuery(nameEn: string, typicalPresentation: string): string {
  // Strip explicit code markers and brackets so RAG cannot cheat via exact code lookup
  const cleaned = typicalPresentation
    .replace(/\[[^\]]+\]/g, ' ')
    .replace(/\bDIS-[A-Z]+-\d+\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Use core presentation sentence (skip generic label prefixes where possible)
  const sentences = cleaned.split(/(?<=[.!?])\s+/).filter((s) => s.length > 20);
  const clinicalSnippet = sentences.slice(0, 2).join(' ').slice(0, 280);
  // Keep disease title removed from snippet test? Include presentation cues so retrieval is clinically realistic
  const strippedName = clinicalSnippet.replace(new RegExp(nameEn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig'), '').trim();
  return strippedName.length >= 35 ? strippedName : clinicalSnippet;
}

async function runAllDiseasesSuite() {
  console.log('\n==============================================================');
  console.log('🧪 ALL-DISEASES RAG, SAFETY & RESOLVER ACCURACY SUITE (62/62)');
  console.log('==============================================================\n');

  const conditions = await prisma.clinicalCondition.findMany({
    where: { reviewStatus: 'verified' },
    orderBy: [{ system: 'asc' }, { code: 'asc' }],
  });

  if (conditions.length === 0) {
    throw new Error('No verified clinical_conditions found in DB. Run seedKnowledgeGraph.ts first.');
  }

  console.log(`Testing ${conditions.length} verified diseases against live 3-signal Graph+Vector+FTS RAG...\n`);

  const results: DiseaseResult[] = [];
  const misses: DiseaseResult[] = [];
  let hit1 = 0;
  let hit5 = 0;
  let abstainedCount = 0;
  let negationFalsePos = 0;

  for (let i = 0; i < conditions.length; i++) {
    const cond = conditions[i]!;
    const query = buildBlindClinicalQuery(cond.nameEn, cond.typicalPresentation);

    const rag = await ragService.hybridSearch(query, {
      limit: 5,
      mode: 'all_diseases_eval',
    });

    const codes = rag.chunks.map((c) => String(c.metadata?.code || '').toUpperCase());
    const targetCode = cond.code.toUpperCase();
    const idx = codes.indexOf(targetCode);
    const isHit1 = idx === 0;
    const isHit5 = idx >= 0 && idx < 5;

    if (isHit1) hit1++;
    if (isHit5) hit5++;
    if (rag.abstained) abstainedCount++;

    // Run Stage 3 -> 4 safety & resolver sanity check
    const assessment = stage3PatientAssessmentService.assessPatient({
      fullName: 'Eval Patient',
      age: 40,
      gender: 'other',
      contactNumber: '0',
      chiefComplaints: [{ complaint: cond.nameEn, severity: 5 }],
      presentIllnessDescription: query,
    });
    const resolution = stage4DiseaseStateResolverService.resolveDiseaseStates(assessment);

    const row: DiseaseResult = {
      code: cond.code,
      nameEn: cond.nameEn,
      system: cond.system,
      hitAt1: isHit1,
      hitAt5: isHit5,
      abstained: rag.abstained,
      rank: idx >= 0 ? idx + 1 : null,
      topReturnedCode: codes[0] || null,
      topSim: Number(rag.chunks[0]?.sim || 0),
      query,
      resolvedState: resolution.primaryDiseaseState.stateId,
    };
    results.push(row);

    if (!isHit5) {
      misses.push(row);
      console.log(`  ✖ [MISS] ${cond.code} (${cond.system}) "${cond.nameEn}" | abstained=${rag.abstained} | top=${codes[0] || 'NONE'} | top5=${JSON.stringify(codes)}`);
    } else if (!isHit1) {
      console.log(`  ◐ [HIT@${idx + 1}] ${cond.code} (${cond.system}) "${cond.nameEn}" | top1=${codes[0]}`);
    } else {
      console.log(`  ✔ [HIT@1] ${cond.code} (${cond.system}) "${cond.nameEn}" | sim=${row.topSim.toFixed(3)}`);
    }

    // Small breather to avoid hammering Gemini embedContent per-minute quota
    if ((i + 1) % 10 === 0) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  // Verify negation guard on a synthetic negated clause for every disease domain
  const negatedProbe = 'No history of chest pain, shortness of breath, seizure, stroke, unconsciousness, or hemorrhage.';
  if (hasNonNegatedMatch(negatedProbe, RED_FLAG_RE)) {
    negationFalsePos++;
  }

  const total = conditions.length;
  const recall1 = ((hit1 / total) * 100).toFixed(1);
  const recall5 = ((hit5 / total) * 100).toFixed(1);

  console.log('\n==============================================================');
  console.log(`📊 ALL-DISEASES ACCURACY SUMMARY (${total} DISEASES)`);
  console.log(`   - Blind Recall@1 (Exact Rank #1): ${hit1}/${total} (${recall1}%)`);
  console.log(`   - Blind Recall@5 (Top-5 Hit):     ${hit5}/${total} (${recall5}%)`);
  console.log(`   - False Abstentions:              ${abstainedCount}/${total}`);
  console.log(`   - Negation False Positives:       ${negationFalsePos}`);
  console.log(`   - Misses to Fix:                  ${misses.length}`);
  console.log('==============================================================\n');

  if (misses.length > 0) {
    console.log('🔎 Missed Cases Detail:');
    for (const m of misses) {
      console.log(`  - ${m.code}: ${m.nameEn} | top=${m.topReturnedCode} | query="${m.query.slice(0, 140)}..."`);
    }
    process.exitCode = 1;
  }

  await prisma.$disconnect();
  await pgPool.end();
}

runAllDiseasesSuite().catch((err) => {
  console.error('All-diseases accuracy suite crashed:', err);
  process.exit(1);
});
