# Production Deployment Runbook

> **Note**: Do NOT apply database schema changes or deploy to live Render/Vercel production without explicit owner sign-off.

## 1. Pre-Deployment Environment Variables
### Backend (`server/.env`)
- `DATABASE_URL` (PostgreSQL w/ `pgvector` extension enabled)
- `JWT_SECRET` (strong high-entropy secret >= 32 chars)
- `ENCRYPTION_KEY` (AES-256 document encryption key — never rotate without re-encrypting stored documents)
- `CORS_ORIGIN` (`https://electropathyai.pranavshende.online,http://localhost:5173`)
- `CLIENT_URL` (`https://electropathyai.pranavshende.online`)
- `GEMINI_API_KEY`, `BLACKSMS_AUTH_KEY`, `BLACKSMS_SENDER_ID`, `BLACKSMS_ROUTE`, `NODE_ENV=production`

### Frontend (`client/.env`)
- `VITE_API_BASE_URL=https://electropathy-ai.onrender.com`

## 2. Deployment Order
1. **Database Backup Snapshot**: Run logical `pg_dump --format=custom --no-owner` against target PostgreSQL prior to schema migration.
2. **Additive Schema Sync**:
   ```bash
   cd server
   npx prisma generate
   npx prisma db push
   ```
3. **Backend Deploy (Render)**:
   - Build command: `npm install && npm run build`
   - Start command: `npm start`
   - Health check path: `/readyz`
4. **Frontend Deploy (Vercel / Static CDN)**:
   - Build command: `npm install && npm run build`
   - Publish directory: `client/dist`
5. **Post-Deploy Smoke Verification**:
   - Check `GET https://electropathy-ai.onrender.com/health` (`200`) and `/readyz` (`db: connected`, `circuitBreaker: closed`).
   - Verify OPTIONS preflight returns `Access-Control-Expose-Headers: Content-Disposition, X-Request-Id`.
