# Phase 12A: Production Infrastructure & Scaling Plan

> **Current Stack Inspected:** Vite + React Frontend -> Express 5 API (`Node.js`) -> Prisma `7.10` (`pg.Pool max=25`) -> Supabase PostgreSQL + PgBouncer (`6543`) + `pgvector` HNSW + Google Gemini 2.5 Flash API + BlackSMS Gateway.

---

## 1. Current Production Bottleneck Diagnosis (Measured)
1. **Region Mismatch (Critical Infrastructure Issue):** Workspace database URL points to **Supabase Tokyo (`aws-0-ap-northeast-1`)**, introducing ~200–350 ms RTT per SQL query when accessed from India. Consequently, synchronous multi-query endpoints plateaued at **11.1 RPS** (`P95 = 15.9 s` under 100 simultaneous VUs) despite in-DB query times of only `0.07–1.41 ms`.
2. **Single-Instance Compute & In-Memory Auth Rate Limit:** A single Node.js instance provides zero failover during restarts/deploys, and `express-rate-limit` / `geminiService` budgets live in process RAM until migrated to Redis.
3. **Local Document Disk Storage Risk:** Check `documentStorageService.ts` storage target — ephemeral container disks on Render lose uploaded patient PDFs/images on redeploy unless backed by a Render Persistent Disk or encrypted S3/Supabase Storage bucket!

---

## 2. Recommended Target Architecture by Clinic Growth Stage

| Stage | Target Concurrency | Backend Compute (Same Region as DB!) | Database Tier | Supporting Infra | Estimated Infra Cost* |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Stage 1: Early Pilot / Staging** | `1–15` Active Doctors (`~1–5 RPS`) | 1 × Render Standard (`1–2 GB` RAM, 1 vCPU) in `Singapore/Mumbai` | Supabase Free/Nano (`pgbouncer :6543`) in **matching region** | Render HTTPS + static CDN | ~\$7–25 / mo |
| **Stage 2: Production Launch (`100` Doctors Target)** | `50–150` Active Doctors (`~10–30 RPS` real OPD traffic) | **2 × Render Standard instances** (Load-Balanced, Auto-scale `2–4`, `/readyz` health probe, `PG_POOL_MAX=20`) | **Supabase Pro (`8 GB` SSD, Daily Backups + PITR)** co-located in **`ap-south-1` (Mumbai)** | Managed **Redis** (for shared rate limiting, token budgets, Zero-PHI cache) + Encrypted **S3 / Supabase Private Bucket** for patient files | ~\$95–150 / mo |
| **Stage 3: Regional Multi-Clinic Scale** | `500–1,000` Active Doctors | `3–6` Horizontal Replicas (`ECS Fargate / Kubernetes`) + dedicated Background Worker (`BullMQ`) for async PDF extraction & batch embedding | Dedicated RDS / Supabase Compute (`4 GB+` RAM so `HNSW` + B-tree indexes fit 100% in RAM) + Read Replica for analytics | Managed Redis Cluster + Cloudflare WAF + Sentry + OpenTelemetry | ~\$350–600 / mo |

*\*Infra pricing reflects typical cloud list estimates (Render/Supabase/Managed Redis); exact invoices vary by storage and bandwidth.*

---

## 3. Mandatory Pre-Go-Live Infrastructure Checklist
- [ ] **Co-locate Compute & Supabase DB** in **`ap-south-1` (Mumbai)** (or **`ap-northeast-1`** together — never cross-region in production).
- [ ] Configure non-dev strong secrets in production environment: `JWT_SECRET`, `JWT_REFRESH_SECRET` (64+ random chars), `DOCUMENT_ENCRYPTION_KEY` (32-byte hex), `ALLOWED_ORIGINS` (strict allowlist without `localhost`).
- [ ] Move uploaded clinical document storage (`uploads/`) off ephemeral container filesystem onto **private encrypted Object Storage (S3 / Supabase Storage)** or a mounted persistent disk.
- [ ] Set health check path in Render / load balancer to **`GET /readyz`** (verifies live DB pool connectivity).
- [ ] Upgrade Google AI API key to **Pay-As-You-Go Tier (`>= 1,000 RPM` quota)** so concurrent clinic surges do not trigger Gemini Free-Tier throttling.
- [ ] Add Prometheus/OpenTelemetry metrics + error alerting (PagerDuty/Slack/Email) via CI/CD pipeline already added in [.github/workflows/ci.yml](file:///Volumes/Projects/Electropathy_AI/.github/workflows/ci.yml).
