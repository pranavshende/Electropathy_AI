# Phase 0 — Baseline Measurements

> **Evidence Rule:** Every measurement below records the **exact environment, tool, and observed result**. Metrics requiring a live controlled staging run (e.g., interactive Playwright browser navigation timings) are marked transparently as *Pending Playwright Setup* rather than invented.

---

## 1. Environment & Stack Inventory (Measured 2026-12-06)

- **Frontend Hosting (Prod):** Custom domain `https://electropathyai.pranavshende.online` (Vite 8.3 + React 19.2.8 + Tailwind CSS v4)
- **Backend Hosting (Prod):** `https://electropathy-ai.onrender.com` (Node.js + Express 5.3 + Prisma 7.10.1 + `@prisma/adapter-pg`)
- **Database:** PostgreSQL on Supabase (`pgPool` max = `25`, idle = `30000ms`, connect timeout = `10000ms`)
- **AI Provider & Model:** Google Gemini API (`gemini-2.5-flash` primary, fallbacks `gemini-2.0-flash`, `gemini-robotics-er-2-preview`; embedding model `gemini-embedding-001`, 768-dim pgvector)
- **Pricing Reference (`gemini-2.5-flash`):** Input `\$0.30 / 1M tokens`, Output `\$2.50 / 1M tokens` (recorded in `docs/testing/AI_COST_ANALYSIS.md`)
- **Local Machine:** macOS, Node `v26.14.0`, Google Chrome installed at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, `psql`/`pg_dump` installed; `playwright`, `k6`, `autocannon` not yet installed globally at baseline start.

---

## 2. Measured Baseline Table

| Metric | Measured Value | How Measured / Source |
|---|---|---|
| **Frontend Initial HTML TTFB (Prod)** | `586.6 ms` (`total: 587.0 ms`, `1,121` bytes shell) | Live `curl` to `https://electropathyai.pranavshende.online` (2026-12-06) |
| **Frontend Main Bundle (`index-*.js`)** | `517 KB` uncompressed (`43 KB` CSS; 16 lazy asset files) | `ls -lh client/dist/assets` after `vite build` (2026-12-06) |
| **Frontend Browser Render & Interactive Clicks** | *Not yet measured at baseline* (`playwright` missing) | Scheduled for Phase 14 Playwright harness |
| **Live API `/health` Latency (Prod)** | `311.3 ms` | Live `curl` to `https://electropathy-ai.onrender.com/health` (2026-12-06) |
| **Live API `/readyz` Latency (Prod + DB)** | `697.0 ms` (`200 OK`, `db: connected`) | Live `curl` to `https://electropathy-ai.onrender.com/readyz` (2026-12-06) |
| **Dashboard API Latency (WF-03)** | `1,996 ms` (incl. DB setup/check); `VU-5` mixed P50 `865 ms` / P95 `2,186 ms` | Historical `raw_post_fix_audit.json` & `raw_load_benchmark.json` |
| **Patient Directory Latency (`GET /patients`)** | Part of `VU-5` mixed (`P50 865ms`), isolated benchmark pending in Phase 12 | `raw_load_benchmark.json` |
| **Patient Registration Latency (WF-04-06)** | `4,314 ms` (multi-table Supabase write in E2E) | `raw_post_fix_audit.json` |
| **Consultation Save / Report Latency (WF-13-14)** | `6,751 ms` (multi-step sequence in E2E); standalone `PATCH` baseline pending | `raw_post_fix_audit.json` |
| **AI Response Completion Time (Live Gemini)** | `1,615 ms` (Marathi text gen `WF-15`), `3,887 ms` P50 / `4,625 ms` P95 (`5-VU` cold General Knowledge) | `raw_post_fix_audit.json` & `raw_load_benchmark.json` |
| **AI Time to First Token (TTFT)** | **Unavailable at baseline** (no SSE streaming implemented yet) | Pending Phase 5 SSE implementation |
| **Average AI Input Tokens (Consultation Copilot)** | `786` estimated tokens (`2,875` user prompt chars + `267` system chars) | `docs/testing/TOKEN_OPTIMIZATION_REPORT.md` |
| **Average AI Output Tokens** | `~130–200` (short text `518` chars) / `~550` est. structured JSON (actual live telemetry capture pending) | `docs/testing/AI_COST_ANALYSIS.md` |
| **Average AI Request Cost (`gemini-2.5-flash`)** | `~\$0.001611` / consultation turn (est. using `786` in / `550` out) | `docs/testing/AI_COST_ANALYSIS.md` |
| **Database Connection Pool Usage (`VU-100`)** | `pgPoolTotal: 25`, `idle: 25` post-wave, `waiting: 0` (against `max=25`) | `raw_load_benchmark.json` |
| **Memory Consumption (`VU-100` local Node)** | `210.6 MB` RSS / `68.4 MB` Heap Used (`18.4`–`20.9ms` mean event-loop delay) | `raw_load_benchmark.json` |
| **CPU Utilization** | *Not separately captured in baseline JSON* | To be captured via OS `pidstat`/Node `process.cpuUsage()` in Phase 13 |
| **Existing Integration Test Pass Rate** | Phase 1 (`15/15`), Phase 2 (`8/8`), Phase 3 (`10/10`), Phase 4 (`12/12`), Client Lint (`0 errors`, `43 warnings`), Build (`0 errors`) — *Phase 5 & 7 completing in active baseline run* | Executed 2026-12-06 |
| **Existing Concurrent User Capacity (Prior Run)** | `VU-100`: `200` reqs, `100%` success (`0%` error), `11.1` RPS, `p95: 15,939ms` (simulated Gemini mock + remote Supabase); Live Gemini burst tested only at `5 VUs` (`p95: 4,625ms`) | `raw_load_benchmark.json` |
