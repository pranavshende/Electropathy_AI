# Security & Failure-Recovery Verification Report

> Suite: `server/src/tests/audit/securityAndRecoveryTest.ts` -> **`8 / 8 PASSED (0 FAILED)`**

1. **Readiness & Health Probe**: `/readyz` verifies live PostgreSQL pool connectivity (`200 OK`) alongside process circuit breaker telemetry.
2. **CORS & Security Headers**: Allowed origin preflight succeeds cleanly and exposes `Content-Disposition` + `X-Request-Id`; `helmet` enforces `X-Content-Type-Options: nosniff`.
3. **SQL Injection Neutralization**: SQLi payloads (`' OR 1=1 --`, `DROP TABLE`, `UNION SELECT`) safely parameterized across Patient search, Medical Library, and Audit Logs (`200 OK`, zero errors).
4. **Scripted File Upload Rejection**: Both PE executable (`.exe` bytes masked as `.pdf`) and PDF with `/OpenAction << /S /JavaScript ... >>` blocked with HTTP `400`.
5. **AI Provider Outage & Prompt Injection Resilience**: Forced `429 RESOURCE_EXHAUSTED` & `ETIMEDOUT` exceptions on Gemini caused both General AI and Consultation AI to serve grounded deterministic fallback (`200 OK`) without leaking internal instructions.
6. **Single-Use Recovery Replay & Revocation**: Admin issuing 24h recovery link immediately revokes active sessions (`401 SESSION_REVOKED`); token succeeds once (`200`), and replay is blocked (`400`).
7. **Database Plan & Snapshot Check**: `EXPLAIN (ANALYZE, FORMAT JSON)` query completed in `198 ms`; SHA-256 snapshot integrity check (`9db80a4721a2...`) verified across live table row counts.
