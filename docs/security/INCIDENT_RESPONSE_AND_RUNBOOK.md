# Incident Response & Security Runbook

1. **Compromised Doctor or Admin Credentials**:
   - Suspend account in Admin Portal -> `Doctors` -> `Suspend` (`PATCH /api/admin/doctors/:id/verify`), which immediately increments `User.tokenVersion` and revokes all refresh tokens (`401 SESSION_REVOKED` / `403 ACCOUNT_SUSPENDED`).
   - Issue a single-use 24h recovery link (`POST /api/admin/doctors/:id/reset-password`) only after out-of-band identity verification.
2. **Database Connectivity / Circuit Breaker Alert (`/readyz` returns `503`)**:
   - Inspect Supabase pooler status and `DATABASE_URL`; `/health` remains `200` for process liveness while `/readyz` signals readiness gate to load balancers.
3. **External LLM (`Gemini`) Outage or Quota Exhaustion**:
   - Both General Knowledge (`streamGeneralKnowledgeQuery`) and Patient Consultation (`processConsultationMessage`) automatically fall back to local Hybrid RAG citations + Stage 3–6 deterministic clinical fallback (`HTTP 200`, verified in `securityAndRecoveryTest.ts`).
4. **Inaccurate or Problematic Reference Published**:
   - Admin locates document in `Medical Knowledge` -> clicks `Archive` (`PATCH /api/admin/datasets/:docId/archive`) or `History -> Restore Version` (`POST /api/admin/datasets/:docId/rollback`), immediately removing offending chunks from live RAG retrieval.
