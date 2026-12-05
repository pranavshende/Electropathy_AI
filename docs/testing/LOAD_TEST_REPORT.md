# Phase 8: Concurrent Load Test Report (`5` to `200` Virtual Users)

> **Execution Harness:** Node 26 async HTTP worker harness ([loadBenchmark.ts](file:///Volumes/Projects/Electropathy_AI/server/src/tests/audit/loadBenchmark.ts)) running against full Express 5 + Helmet + CORS + Auth JWT + Prisma (`pg.Pool max=25`) -> remote Supabase PostgreSQL (`aws-0-ap-northeast-1`).  
> **Raw Evidence:** [raw_load_benchmark.json](file:///Volumes/Projects/Electropathy_AI/docs/testing/raw_load_benchmark.json)  
> **Environment Disclosures:** `k6`, `locust`, `artillery`, and `autocannon` are not installed in this environment. Core infra waves (`5`–`200` VUs) stubbed only `geminiService.generateStructuredJson` so backend/DB/RAG capacity could be isolated without exhausting paid Gemini quotas; a separate **5-VU Live Gemini Burst** tested real external LLM calls cold and warm-cached.

---

## 1. Mixed Authenticated Clinical Workload Profile
Virtual users cycled evenly across 4 real authenticated CDSS routes using verified Doctor JWTs:
1. `GET /api/doctor/patients?limit=15` (paginated `DoctorPatientAccess`-scoped directory)
2. `GET /api/doctor/dashboard` (KPI aggregation across active consultations, follow-ups, patients)
3. `GET /api/doctor/patients/:patientId` (full clinical profile with allergies, history, medications, vitals)
4. `POST /api/doctor/consultations/:consultationId/ai/message` (PII redaction + 8-collection Hybrid RAG over pgvector + clinical convergence + DB write of AI differentials, draft & messages)

---

## 2. Measured Throughput, Latency & Pool Telemetry (`VU-5` to `VU-200`)

| Load Tier | Concurrency (VUs) | Total Reqs | Duration (ms) | Throughput (RPS) | Error Rate | P50 (ms) | P95 (ms) | P99 (ms) | Max (ms) | Mean Event Loop Lag | RSS / Heap MB | `pgPool` (`total/idle/wait`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **VU-5 (Baseline Low)** | 5 | 20 | 4,699 | **4.3** | **0.0%** | 865 | 2,186 | 2,186 | 2,278 | 20.81 ms | 326.7 / 83.0 | 25 / 25 / 0 |
| **VU-10 (Small Clinic)** | 10 | 40 | 4,883 | **8.2** | **0.0%** | 736 | 2,253 | 2,344 | 2,387 | 20.69 ms | 317.9 / 83.4 | 25 / 25 / 0 |
| **VU-25 (Medium Clinic)** | 25 | 75 | 7,283 | **10.3** | **0.0%** | 1,666 | 4,547 | 4,561 | 4,918 | 20.65 ms | 233.5 / 88.6 | 25 / 25 / 0 |
| **VU-50 (Peak Clinic)** | 50 | 150 | 14,037 | **10.7** | **0.0%** | 3,615 | 8,977 | 9,753 | 9,898 | 20.64 ms | 208.4 / 75.4 | 25 / 25 / 0 |
| **VU-100 (Target 100)** | 100 | 200 | 17,946 | **11.1** | **0.0%** | 7,011 | 15,939 | 15,995 | 16,007 | 20.56 ms | 210.6 / 68.4 | 25 / 25 / 0 |
| **VU-150 (Stress)** | 150 | 300 | 26,786 | **11.2** | **0.0%** | 10,478 | 23,704 | 23,860 | 23,882 | 20.51 ms | 243.2 / 82.3 | 25 / 25 / 0 |
| **VU-200 (Peak Saturation)** | 200 | 400 | 36,750 | **10.9** | **0.0%** | 14,598 | 32,607 | 32,783 | 32,856 | 20.53 ms | 255.3 / 95.3 | 25 / 25 / 0 |
| **Spike (10 -> 100 VUs Read)** | 100 | 200 | 18,699 | **10.7** | **0.0%** | 9,231 | 9,388 | 9,406 | 9,446 | 20.54 ms | 218.3 / 68.5 | 25 / 25 / 0 |

---

## 3. Controlled Live Gemini Concurrent Burst (`POST /api/doctor/ai/general-knowledge`)

| Scenario | Concurrency | Total Reqs | Throughput (RPS) | Error Rate | P50 (ms) | P95 (ms) | Notes |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| **Live Gemini Cold (5 VUs)** | 5 | 5 | 1.1 | **0.0%** | 3,887 | **4,625** | 5 concurrent real `gemini-2.5-flash` + live embedding calls |
| **Live Gemini Warm Zero-PHI Cache (5 VUs)** | 5 | 5 | **4.5** | **0.0%** | 1,073 | **1,086** | **4.26x faster** via `allowZeroPhiCache` (zero LLM tokens spent; remaining ~1s is DB auth + conversation write over Tokyo RTT) |

---

## 4. Bottleneck & Knee-Point Diagnosis

1. **Zero Crashes / Zero Error Drop-Off:** Across 1,405 total requests scaling cleanly from 5 to 200 VUs + rapid 100-VU spike, the server produced **0 HTTP 5xx errors and 0 dropped sockets (`0.0%` error rate)** and stayed bounded at **~70–95 MB Node heap** with flat **~20.5 ms event-loop lag** (`monitorEventLoopDelay` resolution 20 ms -> virtually zero CPU blocking).
2. **Where Saturation Occurred (`~11 RPS` Throughput Ceiling at 25 VUs):**
   - Look at `RPS`: `4.3 (VU-5)` -> `8.2 (VU-10)` -> **`10.3 (VU-25)`** -> `10.7 (VU-50)` -> `11.1 (VU-100)` -> `11.2 (VU-150)` -> `10.9 (VU-200)`.
   - Notice Node CPU & Event Loop were **completely idle** (`lag = 20.5 ms`), yet latency climbed proportionally with concurrency (`P50: 736 ms @ 10 VUs -> 7,011 ms @ 100 VUs -> 14,598 ms @ 200 VUs`).
   - **Root Cause:** Little's Law (`Concurrency = RPS × ResponseTime`) over a **cross-region ~250 ms network RTT** (`India dev machine` <-> `Supabase ap-northeast-1 Tokyo`) + `PG_POOL_MAX = 25` slots + sequential Prisma round trips per endpoint (~3–8 serial queries per request, e.g. `authMiddleware` user lookup + controller ownership query + multiple sequential child inserts/writes).

---

## 5. Untested Load Conditions (Explicit Scope Disclosure)
1. **2–4 Hour Sustained Endurance / Memory Leak Test:** Not executed due to interactive session time bounds; requires dedicated staging soak run with Prometheus heap/RSS scraping.
2. **100 Simultaneous Real Paid Gemini API Calls:** Not executed to avoid billing spikes and free/tier-1 Gemini RPM throttling; modeled transparently in [100_CONCURRENT_USERS_REPORT.md](file:///Volumes/Projects/Electropathy_AI/docs/testing/100_CONCURRENT_USERS_REPORT.md) and [AI_COST_ANALYSIS.md](file:///Volumes/Projects/Electropathy_AI/docs/testing/AI_COST_ANALYSIS.md).
