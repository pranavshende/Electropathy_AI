# Phase 12B: Disaster Recovery & Business Continuity Plan

> **Scope:** Electropathy AI Doctor-Exclusive Clinical Decision Support System (CDSS)  
> **Critical State Assets:** Supabase PostgreSQL (patient demographics, consultations, diagnoses, audit logs, 2FA OTPs, `knowledge_chunks` + HNSW vectors), uploaded clinical documents, and encrypted environment secrets.

---

## 1. Recovery Objectives (RTO & RPO)

| Environment Tier | Recovery Point Objective (RPO) | Recovery Time Objective (RTO) | Backup Mechanism Required |
| :--- | :--- | :--- | :--- |
| **Current Dev / Supabase Free Tier** | **Up to 24 hours** (no PITR) | **30–60 minutes** (manual re-provision) | Manual `pg_dump` before schema releases + Prisma schema migrations |
| **Production Target (Supabase Pro + PITR + Multi-Instance Compute)** | **< 5 minutes** | **< 15 minutes** | Continuous PostgreSQL WAL archiving (PITR), encrypted object storage replication, automated CI/CD container redeploy |

---

## 2. Failure Playbooks

### Scenario A: Database Corruption or Accidental Data Loss
1. **Detect:** `/readyz` fails (`503`) or `AuditLog` / admin alert flags corrupted mutation.
2. **Isolate:** Enable maintenance mode / pause write endpoints (`503` via load balancer or stop write workers) so no further divergence occurs.
3. **Recover:** Restore Supabase Pro PITR snapshot to a new timestamp immediately prior to the incident (`t - 1m`) using the direct session connection (`DIRECT_URL`).
4. **Verify:** Run checksum/row-count sanity checks (`users`, `patients`, `consultations`, `knowledge_chunks` HNSW index validity via `ANALYZE`), verify `GET /readyz` -> `200`, and resume traffic.

### Scenario B: Backend Node Process / Cloud Region Outage
1. **Detect:** Render / load-balancer `/readyz` fails cleanly across `3` consecutive probes.
2. **Mitigate:** Automatic container replacement on healthy host (2+ replicas avoid single-host downtime). For full provider AZ outage, deploy Docker image from Git `main` to backup region pointing to promoted DB replica and update DNS TTL (`60s`).
3. **Session Continuity:** Because Refresh Tokens (`refresh_tokens`), Doctor profiles, Clinical histories, and **2FA OTP challenges (`otp_verifications` fixed in `BUG-03`)** reside in PostgreSQL, container restarts preserve active authentication and 2FA workflows!

### Scenario C: External Gemini API or BlackSMS Outage
1. **Gemini Outage / Quota Exhaustion:**
   - **Automatic Behavior:** `geminiService` tries candidate models (`gemini-2.5-flash` -> `gemini-2.0-flash` -> `gemini-robotics-er-2-preview`), then `clinicalCopilotService.buildDeterministicFallback()` returns grounded Hybrid RAG chunks + Stages 3–6 Electropathy Convergence recommendations (`0%` endpoint crash).
   - **Action:** Alert SRE team if fallback rate >5% over 5 minutes; rotate or raise API quota key cleanly without downtime.
2. **BlackSMS Gateway Outage:**
   - **Action:** Monitor `smsService.sendOtp` failure rate; configure secondary Indian DLT-registered SMS provider fallback (`SMS_PROVIDER`) so Doctor 2FA login never single-points on one gateway.

---

## 3. Automated Verification Cadence (Pre-Production Requirement)
- **Weekly Automated Backup Restore Drill:** Restore latest encrypted snapshot into an isolated staging DB, verify `npx prisma migrate status`, verify `knowledge_chunks` HNSW search (`0.3–1.0 ms`), and run smoke authentication + patient read checks. **Do not claim backup integrity in production without documented restore-drill logs.**
