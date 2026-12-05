# Phase 9: 100-Concurrent-User Capacity & Readiness Analysis

> **Evidence Base:** Measured 100-VU wave in [raw_load_benchmark.json](file:///Volumes/Projects/Electropathy_AI/docs/testing/raw_load_benchmark.json), DB scale telemetry in [raw_db_scale_benchmark.json](file:///Volumes/Projects/Electropathy_AI/docs/testing/raw_db_scale_benchmark.json), and code inspection of [prisma.ts](file:///Volumes/Projects/Electropathy_AI/server/src/db/prisma.ts), [authMiddleware.ts](file:///Volumes/Projects/Electropathy_AI/server/src/middlewares/authMiddleware.ts), and [geminiService.ts](file:///Volumes/Projects/Electropathy_AI/server/src/services/geminiService.ts).

---

## 1. Direct Verdict: Can the System Handle 100 Concurrent Doctor Users Right Now?

**Short Answer:** **PARTIALLY / CONDITIONAL.**
- **Reliability & Memory Stability:** **YES (Passed)** — Under 100 concurrent active virtual users (`200` burst clinical/RAG requests, plus a sudden `10 -> 100` VU spike and even `200` VUs), the backend returned **0% errors (`200/200` HTTP 200)**, **68.4 MB Node heap** (210.6 MB RSS), and **20.56 ms mean event-loop delay**.
- **Interactive Latency SLA & Live Gemini Quota:** **NO on current un-colocated dev/nano deployment** —
  1. In our cross-region benchmark (local client -> remote Supabase Tokyo `ap-northeast-1`), `100` concurrent burst VUs saturated throughput at **11.1 RPS**, pushing **P50 to 7,011 ms** and **P95 to 15,939 ms** (exceeding an interactive `<2,000 ms` CRUD SLA).
  2. Live Gemini 5-VU cold burst took **P95 = 4,625 ms**. If all 100 concurrent VUs simultaneously clicked "Send to AI Copilot" within the same 15 seconds (~400 RPM equivalent if sustained), standard Tier-1 Gemini RPM/TPM limits or synchronous 12s HTTP timeouts could trigger HTTP `429` throttling and fall back to the deterministic CDSS engine unless queued or backed by Paid Tier-2 quotas + response streaming / job queuing.

---

## 2. Exact Per-Layer Capacity at 100 Concurrent Doctors

| System Layer | Measured Behavior at 100 Concurrent VUs | Failure / Saturation Threshold | Verdict for 100 Doctors |
| :--- | :--- | :--- | :--- |
| **Node.js / Express Process** | Heap `68.4 MB`, RSS `210.6 MB`, Event-loop P99 lag `21.84 ms` | CPU/event-loop virtually idle up to 200 VUs | **Ready (Single 1–2 vCPU instance suffices for non-AI traffic)** |
| **PostgreSQL Pool (`pgPool max=25`)** | `total=25, idle=25, waiting=0` post-wave; throughput plateaued at `11.1 RPS` across ~250ms remote RTT | Concurrency saturates around **~12–25 concurrent DB-bound VUs** over cross-region 250ms RTT | **Bottlenecked by cross-region RTT & per-request serial queries** |
| **Supabase Database Engine** | `EXPLAIN ANALYZE` in-DB query execution `0.07–1.41 ms` even at 5,000 patients | Free/Nano tier `60` direct / `200` pooler client limit | **Needs Supabase Pro + Co-located Region (`ap-south-1` or `ap-northeast-1`)** |
| **RAG Hybrid Vector + FTS (`pgvector HNSW + GIN`)** | DB vector (`0.621 ms`) + FTS (`0.972 ms`) fast; end-to-end RAG P50 `690 ms` due to external `gemini-embedding-001` API call (`~200–350 ms`) | Repeating common queries hits `queryEmbeddingCache` (`0 ms`); novel bursts depend on Gemini Embeddings RPM | **Ready with Query Embedding Cache + Tier-1/Pro Gemini Quota** |
| **External Gemini LLM API** | 5 concurrent cold calls P95 `4,625 ms` (0% err); Warm Zero-PHI cache P95 `1,086 ms` | Synchronous 100-simultaneous AI turns (~3.5–5s each) exceed Web request comfort zone and Free Tier RPM (`15–30 RPM`) | **Requires Paid Gemini Tier (`>= 1,000 RPM`) + Async Queue / SSE Streaming for burst >15 simultaneous AI clicks** |
| **Static Frontend (Vite React Bundle)** | `507.94 kB` gzip `146.73 kB` main bundle + lazy chunks (`AdminPortal` `6.78 kB` gzip) | CDN-cacheable immutable static assets | **Ready (easily serves 1,000+ concurrent users via Render/Cloudflare CDN)** |

---

## 3. Why Realistic "100 Concurrent Logged-In Doctors" ≠ "100 Simultaneous DB Requests/Sec"
In clinical OPD practice:
- Each doctor spends ~3–10 minutes reviewing patient charts, recording vitals, and typing clinical notes between API requests (`~1 request every 10–30 seconds`, i.e., **3–10 RPS aggregate load** across 100 active doctors!).
- Look at measured `VU-10`: when ~10 concurrent requests are in flight continuously (which corresponds to **~80–150 human doctors clicking realistically in real clinics**), measured latency was **P50 = 736 ms**, **P95 = 2,253 ms**, **0% errors**, **8.2 RPS**.
- Even over cross-region Tokyo RTT, **real-world human concurrency of 100 active OPD doctors (~5–10 RPS)** runs smoothly today, **whereas a synchronized 100-VU thundering herd (100 simultaneous in-flight HTTP calls)** pushes P95 to **15.9 s** until co-located in the same cloud region.

---

## 4. Exact Engineering Changes to Achieve `<500 ms P95` at Full 100 Simultaneous In-Flight Requests
1. **Same-Region Compute + DB Co-location (Expected -95% DB RTT):** Deploy Render Web Service and Supabase PostgreSQL in the **same AWS region** (`ap-south-1` Mumbai). Dropping DB RTT from ~250 ms to ~2 ms raises single-instance capacity from ~11 RPS to **~150–300+ RPS (estimated from Little's Law; verify after deployment)**.
2. **Short-TTL User Status Cache in `authMiddleware.ts`:** Cache `{ role, accountStatus, isActive, doctorProfile }` for 15–30 seconds per user ID (invalidated on `POST /auth/logout` or admin suspend), removing 1 serial DB query from every request.
3. **2 Horizontal Web Replicas (`PG_POOL_MAX=20` each = 40 pooled connections) + PgBouncer Transaction Mode (`6543`):** Eliminates single-instance SPOF during zero-downtime deploys and absorbs burst traffic cleanly.
4. **LLM Request Queue / SSE Streaming + Paid Gemini API Tier:** Ensure `GEMINI_API_KEY` runs on a Pay-as-you-go billing tier (`>= 1,000 RPM` on `gemini-2.5-flash`) with per-doctor daily budgets already enforced (`MAX_DOCTOR_DAILY_TOKENS=250,000`).
