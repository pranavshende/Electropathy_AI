import 'dotenv/config';
import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import axios from 'axios';
import authRoutes from '../../routes/authRoutes.js';
import doctorRoutes from '../../routes/doctorRoutes.js';
import adminRoutes from '../../routes/adminRoutes.js';
import { prisma, pgPool } from '../../db/prisma.js';
import { geminiService } from '../../services/geminiService.js';

const JWT_SECRET = (process.env.JWT_SECRET || '').trim() || 'electropathy_dev_jwt_secret';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round((sorted[idx] ?? 0) * 100) / 100;
}

async function runLoad100Benchmark() {
  console.log('\n======================================================');
  console.log('⚡  REAL 100-CONCURRENT-USER WORKLOAD & LIVE GEMINI BENCH');
  console.log('======================================================\n');

  const suffix = Date.now().toString().slice(-6);
  const pwHash = await bcrypt.hash('Load100#2026', 10);

  const adminUser = await prisma.user.create({
    data: {
      mobileNumber: `+919401${suffix}`,
      email: `load-admin-${suffix}@electropathy.ai`,
      fullName: 'Load Test Admin',
      passwordHash: pwHash,
      role: 'admin',
      accountStatus: 'active',
      isActive: true,
    },
  });

  const docUser = await prisma.user.create({
    data: {
      mobileNumber: `+919402${suffix}`,
      email: `load-doc-${suffix}@electropathy.ai`,
      fullName: 'Dr. Load Concurrency',
      passwordHash: pwHash,
      role: 'doctor',
      accountStatus: 'active',
      isActive: true,
      doctorProfile: { create: { verificationStatus: 'verified', verifiedAt: new Date(), canVerifyReferences: false } },
    },
    include: { doctorProfile: true },
  });

  let createdPatientId: string | null = null;
  let createdConsultId: string | null = null;

  const origText = geminiService.generateText.bind(geminiService);
  const origJson = geminiService.generateStructuredJson.bind(geminiService);

  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use('/api/auth', authRoutes);
  app.use('/api/doctor', doctorRoutes);
  app.use('/api/admin', adminRoutes);
  app.get('/readyz', async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'ready' });
  });

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api`;
  const client = axios.create({ validateStatus: () => true, timeout: 25000 });

  const adminToken = jwt.sign(
    { userId: adminUser.id, mobileNumber: adminUser.mobileNumber, role: 'admin', tokenVersion: 1 },
    JWT_SECRET,
    { expiresIn: '30m' }
  );
  const docToken = jwt.sign(
    { userId: docUser.id, mobileNumber: docUser.mobileNumber, role: 'doctor', doctorId: docUser.doctorProfile!.id, tokenVersion: 1 },
    JWT_SECRET,
    { expiresIn: '30m' }
  );

  try {
    // Seed 1 synthetic patient + consultation for realistic read/draft workload
    const pRes = await client.post(
      `${baseUrl}/doctor/patients`,
      { fullName: `Load Patient ${suffix}`, age: 42, gender: 'female', phone: `+919403${suffix}`, clinicalConsentGranted: true, aiConsentGranted: false },
      { headers: { Authorization: `Bearer ${docToken}` } }
    );
    createdPatientId = pRes.data.patient?.id;
    const cRes = await client.post(
      `${baseUrl}/doctor/patients/${createdPatientId}/consultations`,
      { chiefComplaint: 'Load test chronic dyspepsia review' },
      { headers: { Authorization: `Bearer ${docToken}` } }
    );
    createdConsultId = cRes.data.consultation?.id;

    // Stub Gemini during backend/DB 100-VU benchmark so results reflect true server + DB capacity
    geminiService.generateText = async (prompt: string) => ({
      text: `Grounded RAG reference response for load query (${prompt.length} chars).`,
      model: 'gemini-2.5-flash-stubbed',
      latencyMs: 5,
      usage: { promptTokens: 180, outputTokens: 30, totalTokens: 210, cacheHit: false },
    });
    geminiService.generateStructuredJson = async <T,>() =>
      ({
        data: { clinicalBrief: 'Load test draft summary', differentials: [], treatmentDraft: { status: 'ai_draft' }, extractedFacts: [] } as unknown as T,
        model: 'gemini-2.5-flash-stubbed',
        latencyMs: 5,
      });

    const memBefore = process.memoryUsage();
    const cpuBefore = process.cpuUsage();
    const suiteStart = Date.now();

    const latencies: number[] = [];
    const byEndpoint: Record<string, number[]> = {};
    const statusCounts: Record<number, number> = {};
    const record = (name: string, ms: number, status: number) => {
      latencies.push(ms);
      if (!byEndpoint[name]) byEndpoint[name] = [];
      byEndpoint[name].push(ms);
      statusCounts[status] = (statusCounts[status] || 0) + 1;
    };

    // 100 Concurrent Virtual Users (85 Doctors + 15 Admins) x 3 realistic actions each = 300 mixed requests
    const vuTasks = Array.from({ length: 100 }, (_, vuIdx) => async () => {
      const isAdmin = vuIdx >= 85;
      const headers = { Authorization: `Bearer ${isAdmin ? adminToken : docToken}` };

      for (let step = 0; step < 3; step++) {
        // Staggered realistic think time (0..180ms jitter across VUs)
        await new Promise((r) => setTimeout(r, (vuIdx * 7 + step * 25) % 150));

        const t0 = performance.now();
        let name = '';
        let res;
        if (isAdmin) {
          const ops = [
            () => client.get(`${baseUrl}/admin/overview`, { headers }),
            () => client.get(`${baseUrl}/admin/analytics/outcomes?range=30d`, { headers }),
            () => client.get(`${baseUrl}/admin/audit-logs?page=1&limit=20`, { headers }),
          ];
          const names = ['admin_overview', 'admin_reports_30d', 'admin_audit_logs'];
          const opIdx = step % ops.length;
          name = names[opIdx] ?? 'admin_overview';
          const fn = ops[opIdx];
          res = fn ? await fn() : { status: 500 };
        } else {
          const ops = [
            () => client.get(`${baseUrl}/doctor/dashboard`, { headers }),
            () => client.get(`${baseUrl}/doctor/patients?search=${suffix}`, { headers }),
            () => client.get(`${baseUrl}/doctor/medical-library?q=Scrofoloso`, { headers }),
          ];
          const names = ['doctor_dashboard', 'doctor_patients_search', 'doctor_medical_library'];
          const opIdx = step % ops.length;
          name = names[opIdx] ?? 'doctor_dashboard';
          const fn = ops[opIdx];
          res = fn ? await fn() : { status: 500 };
        }
        record(name, performance.now() - t0, res.status);
      }
    });

    await Promise.all(vuTasks.map((fn) => fn()));

    const totalWallMs = Date.now() - suiteStart;
    const cpuDelta = process.cpuUsage(cpuBefore);
    const memAfter = process.memoryUsage();
    const sorted = [...latencies].sort((a, b) => a - b);
    const totalReqs = latencies.length;
    const errors = Object.entries(statusCounts)
      .filter(([code]) => Number(code) >= 400)
      .reduce((acc, [, n]) => acc + n, 0);

    const endpointSummary = Object.entries(byEndpoint).map(([name, vals]) => {
      const s = [...vals].sort((a, b) => a - b);
      return {
        endpoint: name,
        requests: vals.length,
        p50Ms: percentile(s, 50),
        p95Ms: percentile(s, 95),
        maxMs: percentile(s, 100),
      };
    });

    // Separate Controlled Live External Gemini API Concurrency Check (5 parallel real calls)
    geminiService.generateText = origText;
    geminiService.generateStructuredJson = origJson;

    const liveGeminiResults: Array<{ status: string; latencyMs: number; model?: string; totalTokens?: number; error?: string }> = [];
    if (geminiService.isConfigured()) {
      console.log('  Running separate 5-concurrent live Gemini API probe...');
      const liveProbes = Array.from({ length: 5 }, (_, idx) => async () => {
        try {
          const r = await geminiService.generateText(
            `Give 2 brief evidence-aware Electropathy clinical points on benign dyspepsia (probe #${idx + 1}).`,
            'Concise verified clinician reference assistant. Do not invent citations.',
            { temperature: 0.1, maxOutputTokens: 120, doctorId: docUser.doctorProfile!.id, allowZeroPhiCache: false }
          );
          liveGeminiResults.push({
            status: 'ok',
            latencyMs: r.latencyMs,
            model: r.model,
            totalTokens: r.usage?.totalTokens,
          });
        } catch (err: any) {
          liveGeminiResults.push({ status: 'error', latencyMs: 0, error: err?.message || 'Gemini call failed' });
        }
      });
      await Promise.all(liveProbes.map((fn) => fn()));
    }

    const report = {
      timestamp: new Date().toISOString(),
      environment: 'Local compiled Node/Express + Remote Supabase PostgreSQL pool',
      concurrentVirtualUsers: 100,
      roleSplit: { doctors: 85, admins: 15 },
      totalRequests: totalReqs,
      totalWallMs,
      throughputReqPerSec: Math.round((totalReqs / (totalWallMs / 1000)) * 100) / 100,
      statusCounts,
      errorRatePercent: Math.round((errors / totalReqs) * 10000) / 100,
      latencyMs: {
        min: percentile(sorted, 0),
        p50: percentile(sorted, 50),
        p95: percentile(sorted, 95),
        p99: percentile(sorted, 99),
        max: percentile(sorted, 100),
      },
      endpointBreakdown: endpointSummary,
      resourceUsage: {
        rssMbBefore: Math.round((memBefore.rss / 1024 / 1024) * 10) / 10,
        rssMbAfter: Math.round((memAfter.rss / 1024 / 1024) * 10) / 10,
        heapUsedMbAfter: Math.round((memAfter.heapUsed / 1024 / 1024) * 10) / 10,
        cpuUserMs: Math.round(cpuDelta.user / 1000),
        cpuSystemMs: Math.round(cpuDelta.system / 1000),
      },
      liveExternalGeminiConcurrency5: {
        configured: geminiService.isConfigured(),
        results: liveGeminiResults,
      },
    };

    const outPath = path.resolve(process.cwd(), '../docs/testing/raw_load_100_benchmark.json');
    fs.writeFileSync(outPath, JSON.stringify(report, null, 2));

    console.log(`  Total Requests (100 VUs): ${totalReqs} in ${totalWallMs}ms (${report.throughputReqPerSec} req/s)`);
    console.log(`  Latency p50=${report.latencyMs.p50}ms | p95=${report.latencyMs.p95}ms | p99=${report.latencyMs.p99}ms | Errors=${report.errorRatePercent}%`);
    console.log(`  Memory RSS=${report.resourceUsage.rssMbAfter}MB | Heap=${report.resourceUsage.heapUsedMbAfter}MB`);
    console.log(`  Live Gemini 5-concurrent probe: ${liveGeminiResults.filter((r) => r.status === 'ok').length}/${liveGeminiResults.length} OK`);
    console.log(`  Saved -> ${outPath}\n`);

    if (errors > 0) process.exitCode = 1;
  } finally {
    geminiService.generateText = origText;
    geminiService.generateStructuredJson = origJson;
    server.close();
    if (createdConsultId) await prisma.consultation.delete({ where: { id: createdConsultId } }).catch(() => {});
    if (createdPatientId) await prisma.patient.delete({ where: { id: createdPatientId } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: { in: [adminUser.id, docUser.id] } } }).catch(() => {});
    await prisma.$disconnect();
    await pgPool.end();
  }
}

runLoad100Benchmark().catch((err) => {
  console.error('Load 100 benchmark failed:', err);
  process.exit(1);
});
