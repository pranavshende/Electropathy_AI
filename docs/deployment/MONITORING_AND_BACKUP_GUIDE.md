# Monitoring, Telemetry & Backup Guide

## 1. Health & Readiness Endpoints
- **`GET /health`**: Lightweight liveness probe (reports `uptimeSec`, `mode: 'doctor_admin_only'`).
- **`GET /readyz`**: Verifies PostgreSQL query round-trip (`SELECT 1`) and reports `dbCircuitBreaker` status (`503` if unreachable).
- **Admin UI Surface**: `Activity & Security` displays non-technical `Platform Status` (`Available` / `Temporarily Unavailable` / `Maintenance Required`) sourced from `/api/admin/health`.

## 2. AI Telemetry & Cost Monitoring
- Every Gemini invocation records an asynchronous non-blocking entry in `ai_telemetry_logs` (`model`, `operation`, `promptTokens`, `outputTokens`, `totalTokens`, `estimatedCostUsd`, `latencyMs`, `cacheHit`, `success`, `errorCode`).
- Zero patient identifiers are stored in `ai_telemetry_logs`.

## 3. Backup & Restore Verification Procedure
1. **Scheduled Automated Backups**: Enable daily point-in-time recovery (PITR) on Supabase/managed PostgreSQL plus encrypted off-site `pg_dump` archives + encrypted document store (`server/storage/`) snapshots.
2. **Quarterly Restore Dry-Run**: Restore latest dump into an ephemeral staging database and execute row-count + SHA-256 verification checks (`securityAndRecoveryTest.ts` baseline model).
3. **Never Rotate `ENCRYPTION_KEY` In Place**: Keep key versioning or perform a batch decrypt/re-encrypt migration before changing `ENCRYPTION_KEY` so `MedicalDocument` files remain readable.
