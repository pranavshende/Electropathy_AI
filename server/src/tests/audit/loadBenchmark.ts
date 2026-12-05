import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import { monitorEventLoopDelay } from 'perf_hooks';
import cors from 'cors';
import helmet from 'helmet';
import authRoutes from '../../routes/authRoutes.js';
import doctorRoutes from '../../routes/doctorRoutes.js';
import adminRoutes from '../../routes/adminRoutes.js';
import { pgPool, prisma } from '../../db/prisma.js';
import { geminiService } from '../../services/geminiService.js';

const JWT_SECRET = (process.env.JWT_SECRET || '').trim() || 'electropathy_dev_jwt_secret';

interface LoadTierResult {
  tierName: string;
  concurrency: number;
  totalRequests: number;
  durationMs: number;
  rps: number;
  successCount: number;
  errorCount: number;
  errorRatePct: number;
  statusCodes: Record<string, number>;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  eventLoopDelayMeanMs: number;
  eventLoopDelayP99Ms: number;
  memoryRssMb: number;
  memoryHeapUsedMb: number;
  pgPoolTotal: number;
  pgPoolIdle: number;
  pgPoolWaiting: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p));
  return Math.round((sorted[idx] || 0) * 10) / 10;
}

async function runConcurrencyWave(
  name: string,
  concurrency: number,
  requestsPerVu: number,
  requestFn: (vuId: number, iter: number) => Promise<{ status: number; durationMs: number }>
): Promise<LoadTierResult> {
  const h = monitorEventLoopDelay({ resolution: 20 });
  h.enable();

  const latencies: number[] = [];
  const statusCodes: Record<string, number> = {};
  let errorCount = 0;
  let successCount = 0;

  const tStart = Date.now();
  const workers = Array.from({ length: concurrency }, async (_, vuIdx) => {
    for (let iter = 0; iter < requestsPerVu; iter++) {
      try {
        const res = await requestFn(vuIdx, iter);
        latencies.push(res.durationMs);
        const key = String(res.status);
        statusCodes[key] = (statusCodes[key] || 0) + 1;
        if (res.status >= 200 && res.status < 400) successCount++;
        else errorCount++;
      } catch {
        errorCount++;
        statusCodes['NET_ERR'] = (statusCodes['NET_ERR'] || 0) + 1;
      }
    }
  });

  await Promise.all(workers);
  const durationMs = Math.max(1, Date.now() - tStart);
  h.disable();

  latencies.sort((a, b) => a - b);
  const mem = process.memoryUsage();
  const totalRequests = successCount + errorCount;

  return {
    tierName: name,
    concurrency,
    totalRequests,
    durationMs,
    rps: Math.round((totalRequests / (durationMs / 1000)) * 10) / 10,
    successCount,
    errorCount,
    errorRatePct: totalRequests ? Math.round((errorCount / totalRequests) * 1000) / 10 : 0,
    statusCodes,
    p50Ms: percentile(latencies, 0.5),
    p95Ms: percentile(latencies, 0.95),
    p99Ms: percentile(latencies, 0.99),
    maxMs: latencies[latencies.length - 1] || 0,
    eventLoopDelayMeanMs: Math.round((h.mean / 1e6) * 100) / 100,
    eventLoopDelayP99Ms: Math.round((h.percentile(99) / 1e6) * 100) / 100,
    memoryRssMb: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
    memoryHeapUsedMb: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
    pgPoolTotal: pgPool.totalCount,
    pgPoolIdle: pgPool.idleCount,
    pgPoolWaiting: pgPool.waitingCount,
  };
}

async function runLoadBenchmark() {
  console.log('\n======================================================');
  console.log('⚡  PHASE 8 CONCURRENT LOAD & 100-USER CAPACITY BENCHMARK');
  console.log('======================================================\n');

  const suffix = Date.now().toString().slice(-6);
  const docUser = await prisma.user.create({
    data: {
      mobileNumber: `+919610${suffix}`,
      email: `load-doc-${suffix}@electropathy.ai`,
      fullName: 'Dr. Load Benchmark',
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: {
        create: { verificationStatus: 'verified', verifiedAt: new Date(), registrationNo: `LOAD-${suffix}` },
      },
    },
    include: { doctorProfile: true },
  });

  const doctorId = docUser.doctorProfile!.id;
  const patient = await prisma.patient.create({
    data: {
      patientCode: `LOAD-PAT-${suffix}`,
      fullName: 'Load Benchmark Patient',
      age: 40,
      gender: 'male',
      registeredByDoctorId: doctorId,
      consentStatus: 'consented',
      doctorAccess: { create: { doctorId, accessLevel: 'owner' } },
    },
  });

  const consultation = await prisma.consultation.create({
    data: { patientId: patient.id, doctorId, chiefComplaint: 'Fever and headache', status: 'active' },
  });

  const token = jwt.sign({ userId: docUser.id, role: 'doctor', doctorId }, JWT_SECRET, { expiresIn: '30m' });

  // Save real Gemini impl before mocking infra-isolation workload
  const realGenerateJson = geminiService.generateStructuredJson.bind(geminiService);
  const realGenerateText = geminiService.generateText.bind(geminiService);

  const app = express();
  app.use(helmet());
  app.use(cors());
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/doctor', doctorRoutes);
  app.use('/api/admin', adminRoutes);
  app.get('/readyz', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: 'ready' });
  });

  const server = http.createServer(app);
  server.keepAliveTimeout = 65000;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const tierResults: LoadTierResult[] = [];
  let liveAiBurst: any = null;

  try {
    // Mock Gemini LLM for isolated backend + PostgreSQL Pool + RAG concurrency load tests
    geminiService.generateStructuredJson = async <T,>() =>
      ({
        data: {
          clinicalBrief: 'Load benchmark draft assessment.',
          needsMoreInfo: false,
          followUpQuestions: ['Duration?'],
          differentials: [
            {
              conditionName: 'Acute Febrile Illness',
              supportingFindings: ['Fever', 'Headache'],
              opposingFindings: [],
              missingInfo: [],
              followUpQuestions: [],
              suggestedInvestigations: ['CBC'],
              clinicalUrgency: 'routine',
              citations: ['F1'],
              limitations: 'Requires Doctor review.',
            },
          ],
          treatmentDraft: {
            status: 'ai_draft',
            assessmentSummary: 'Febrile syndrome.',
            evidenceBasedOptions: [],
            electropathyOptions: [],
            supportingRationale: 'Ref.',
            electropathyRemedyDetails: 'F1 D3',
            evidenceQualityAndCitations: ['F1'],
            risksAndContraindications: [],
            potentialInteractions: [],
            monitoringConsiderations: [],
            followUpRecommendations: '48h review',
            doctorVerificationChecklist: ['Check temperature'],
          },
          extractedFacts: [],
        } as unknown as T,
        model: 'load-test-mock',
        latencyMs: 5,
      });

    const hitEndpoint = async (vuId: number, iter: number) => {
      const selector = (vuId + iter) % 4;
      let pathUrl = '/api/doctor/patients?limit=15';
      let method = 'GET';
      let body: string | undefined;

      if (selector === 1) pathUrl = '/api/doctor/dashboard';
      else if (selector === 2) pathUrl = `/api/doctor/patients/${patient.id}`;
      else if (selector === 3) {
        pathUrl = `/api/doctor/consultations/${consultation.id}/ai/message`;
        method = 'POST';
        body = JSON.stringify({ message: 'Fever and headache since 2 days', language: 'en' });
      }

      const t0 = Date.now();
      const res = await fetch(`${baseUrl}${pathUrl}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body,
      });
      await res.arrayBuffer();
      return { status: res.status, durationMs: Date.now() - t0 };
    };

    // Warm up connection pool cleanly
    await runConcurrencyWave('Warmup-5-VUs', 5, 2, hitEndpoint);

    const vuTiers: Array<[number, number, string]> = [
      [5, 4, 'VU-5 (Baseline Low)'],
      [10, 4, 'VU-10 (Small Clinic)'],
      [25, 3, 'VU-25 (Medium Clinic)'],
      [50, 3, 'VU-50 (Peak Clinic)'],
      [100, 2, 'VU-100 (100 Concurrent Target)'],
      [150, 2, 'VU-150 (Stress)'],
      [200, 2, 'VU-200 (Peak Saturation)'],
    ];

    for (const [vus, iters, label] of vuTiers) {
      const r = await runConcurrencyWave(label, vus, iters, hitEndpoint);
      tierResults.push(r);
      console.log(
        `  ✔ ${r.tierName}: RPS=${r.rps} | Err=${r.errorRatePct}% | P50=${r.p50Ms}ms P95=${r.p95Ms}ms P99=${r.p99Ms}ms | Pool(total=${r.pgPoolTotal},idle=${r.pgPoolIdle},wait=${r.pgPoolWaiting})`
      );
    }

    // Spike Test: sudden jump 10 -> 100
    const spikeRes = await runConcurrencyWave('Spike-10-to-100-VUs', 100, 2, async (vu, it) => {
      const t0 = Date.now();
      const res = await fetch(`${baseUrl}/api/doctor/patients/${patient.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      await res.arrayBuffer();
      return { status: res.status, durationMs: Date.now() - t0 };
    });
    tierResults.push(spikeRes);
    console.log(
      `  ✔ ${spikeRes.tierName}: RPS=${spikeRes.rps} | Err=${spikeRes.errorRatePct}% | P50=${spikeRes.p50Ms}ms P95=${spikeRes.p95Ms}ms`
    );

    // Controlled Live Gemini Concurrent Burst (5 parallel live General Knowledge requests + 5 duplicate cache hits!)
    geminiService.generateStructuredJson = realGenerateJson;
    geminiService.generateText = realGenerateText;
    const liveCold = await runConcurrencyWave('Live-Gemini-Cold-5-VUs', 5, 1, async (vu) => {
      const t0 = Date.now();
      const res = await fetch(`${baseUrl}/api/doctor/ai/general-knowledge`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: `Electropathy remedy clinical note ${vu}: S1 lymphatic`, language: 'en' }),
      });
      await res.arrayBuffer();
      return { status: res.status, durationMs: Date.now() - t0 };
    });
    const liveWarmCache = await runConcurrencyWave('Live-Gemini-WarmCache-5-VUs', 5, 1, async (vu) => {
      const t0 = Date.now();
      const res = await fetch(`${baseUrl}/api/doctor/ai/general-knowledge`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: `Electropathy remedy clinical note ${vu}: S1 lymphatic`, language: 'en' }),
      });
      await res.arrayBuffer();
      return { status: res.status, durationMs: Date.now() - t0 };
    });
    liveAiBurst = { liveCold, liveWarmCache };
    console.log(
      `  ✔ Live Gemini 5-VU Cold P95=${liveCold.p95Ms}ms (${liveCold.errorRatePct}% err) -> Warm Zero-PHI Cache P95=${liveWarmCache.p95Ms}ms (${liveWarmCache.errorRatePct}% err)`
    );

    const outPath = path.resolve(process.cwd(), '../docs/testing/raw_load_benchmark.json');
    fs.writeFileSync(
      outPath,
      JSON.stringify(
        {
          timestamp: new Date().toISOString(),
          pgPoolMax: Number(process.env.PG_POOL_MAX || 25),
          tierResults,
          liveAiBurst,
        },
        null,
        2
      ),
      'utf8'
    );
    console.log(`\n📄 Saved load benchmark to ${outPath}`);
  } finally {
    await prisma.aIConversationMessage.deleteMany({ where: { aiConversation: { doctorId } } });
    await prisma.aIConversation.deleteMany({ where: { doctorId } });
    await prisma.differentialDiagnosis.deleteMany({ where: { doctorId } });
    await prisma.treatmentPlan.deleteMany({ where: { doctorId } });
    await prisma.consultation.deleteMany({ where: { doctorId } });
    await prisma.doctorPatientAccess.deleteMany({ where: { doctorId } });
    await prisma.patient.deleteMany({ where: { id: patient.id } });
    await prisma.doctor.deleteMany({ where: { id: doctorId } });
    await prisma.user.deleteMany({ where: { id: docUser.id } });
    server.close();
    await prisma.$disconnect();
    await pgPool.end();
  }
}

runLoadBenchmark().catch((err) => {
  console.error('Load Benchmark Fatal Error:', err);
  process.exit(1);
});
