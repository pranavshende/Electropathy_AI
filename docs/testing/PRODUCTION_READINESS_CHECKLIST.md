# Production Readiness Checklist

| Category | Verification Item | Status | Evidence |
| :--- | :--- | :---: | :--- |
| **Build Integrity** | Frontend `tsc -b && vite build` clean (`321.26 kB` main chunk, 0 warnings) | **PASS** | Command exit `0` |
| **Build Integrity** | Frontend lint (`oxlint`) zero errors (`36` warnings) | **PASS** | Command exit `0` |
| **Build Integrity** | Backend `prisma generate && tsc` clean | **PASS** | Command exit `0` |
| **Schema & Data** | Non-destructive Prisma schema pushed (`tokenVersion`, `canVerifyReferences`, `Patient.isArchived`, amendments, drafts, settings, telemetry) | **PASS** | `prisma db push` exit `0` |
| **Functional E2E** | Backend redesign workflows (`35/35`) & Phases 1–7 (`87/87`) | **PASS** | Total `122/122` passed |
| **Browser UI E2E** | Headless Chrome 158 (`1440x900` & `390x844`, 4 roles, 0 console/page errors) | **PASS** | `16/16` passed |
| **AI Safety & RAG** | 100-case eval + Hybrid RAG abstention + Live Gemini telemetry | **PASS** | `100/100` + `3/3` live |
| **Security & Recovery** | SQLi, scripted PDF blocks, AI outage fallback, token revocation, `EXPLAIN ANALYZE` | **PASS** | `8/8` passed |
| **Concurrency** | 100 concurrent VUs (`300` mixed requests, `0%` errors) + `5/5` live Gemini burst | **PASS** | `raw_load_100_benchmark.json` |
| **Operational Action Needed Before Prod Cutover** | Co-locate Render API & Supabase DB region if targeting `<500 ms` `doctor_dashboard` p95 at 100+ VUs; complete formal legal/DPDP/HIPAA review & BAA execution | **ADVISORY** | Documented in Scaling & Privacy docs |
