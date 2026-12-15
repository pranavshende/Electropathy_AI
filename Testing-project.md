# ElectropathyAI — Local Testing & Production Preview Guide

This guide explains how to run the **`Testing`** branch locally (both **dev mode** and **local production build**) without touching or pushing to the `main` branch.

---

## 1. Prerequisites & Branch Check

1. Confirm you are on the `Testing` branch (never `main`):
   ```powershell
   cd c:\Projects\electro
   git branch --show-current
   # Expected output: Testing
   ```
   If not on `Testing`, switch first:
   ```powershell
   git checkout Testing
   ```
2. Install dependencies (already installed if `node_modules/` exists):
   ```powershell
   cd c:\Projects\electro\server
   npm ci
   cd ..\client
   npm ci
   ```

---

## 2. Environment Files (Keep Secrets Gitignored)

> **Never commit `.env` or `*.env.local` files.** They are ignored by `.gitignore`.

### Server (`server/.env`)
Ensure `server/.env` contains your local/staging configuration:
```env
PORT=5000
NODE_ENV=development

# JWT Secrets
JWT_SECRET=<your-jwt-secret>
JWT_REFRESH_SECRET=<your-refresh-secret>

# SMS Gateway (BlackSMS)
SMS_PROVIDER=blacksms
BLACKSMS_API_URL=https://blacksms.in/sms
BLACKSMS_AUTH_KEY=<your-blacksms-key>
BLACKSMS_SENDER_ID=424
BLACKSMS_ROUTE=1

# Optional for local testing: display 2FA OTP in the login UI without waiting for SMS
ALLOW_DEV_OTP=true

# PostgreSQL / Supabase
DATABASE_URL="<transaction-pooler-url>"
DIRECT_URL="<session-pooler-url>"

# Gemini LLM + Embeddings
Gemini_API_KEY=<your-gemini-api-key>
```

### Client (`client/.env.development` vs `client/.env.production.local`)
- **Development (`npm run dev`)**: reads `client/.env.development`, which already points to `http://localhost:5000`.
- **Production build (`npm run build`)**: reads `client/.env` (`https://electropathy-ai.onrender.com`) **unless** overridden by `client/.env.production.local`.
  - To test a **production build locally against your local backend**, create a gitignored `client/.env.production.local`:
    ```env
    VITE_API_BASE_URL=http://localhost:5000
    ```

---

## 3. Option A — Run Locally in Dev Mode (Recommended for Testing Changes)

Open **two terminals**:

### Terminal 1: Start Backend (`http://localhost:5000`)
```powershell
cd c:\Projects\electro\server
npm run dev
```
- Verify backend is up: open `http://localhost:5000/health` and `http://localhost:5000/status` in a browser.

### Terminal 2: Start Frontend (`http://localhost:5173`)
```powershell
cd c:\Projects\electro\client
npm run dev
```
- Open **`http://localhost:5173`** in your browser.
- **Important:** Always use `http://localhost:5173` (not `http://127.0.0.1:5173`), because `server/src/index.ts` CORS whitelists `http://localhost:5173` and `http://localhost:4173`.

---

## 4. Option B — Run Production Build Locally for Testing

To test the exact compiled production bundle (`dist/`, service worker `sw.js`, PWA manifest) against your local backend:

### Terminal 1: Build & Start Production Server (`http://localhost:5000`)
```powershell
cd c:\Projects\electro\server
npm run build
npm run start
```

### Terminal 2: Build & Preview Production Client (`http://localhost:4173`)
*(Make sure `client/.env.production.local` has `VITE_API_BASE_URL=http://localhost:5000`, otherwise it connects to `https://electropathy-ai.onrender.com`.)*
```powershell
cd c:\Projects\electro\client
npm run build
npm run preview
```
- Open **`http://localhost:4173`** in Chrome/Edge.
- *(Note: If you set `NODE_ENV=production` on the server, `ALLOW_DEV_OTP` is disabled for security and 2FA OTPs are sent via BlackSMS only.)*

---

## 5. Demo Sign-In Credentials

From `docs/CLIENT_DEMO_WALKTHROUGH.md`:

| Portal | Identifier | Password | Notes |
| --- | --- | --- | --- |
| **Doctor Login** | `9823888801` | `Password@1234` | Verified Practitioner (`Dr. Test Practitioner`) |
| **Admin Login** | `admin@electropathy.ai` (or `9999999999`) | `Admin@Electropathy2026!` | System Administrator |

---

## 6. Automated Verification Commands

Run these before committing/pushing any changes to `Testing`:

```powershell
# Frontend lint & production build
cd c:\Projects\electro\client
npm run lint
npm run build

# Backend build & Phase 1-2 automated test suites
cd c:\Projects\electro\server
npm run build
npx tsx src/tests/phase1SecurityTest.ts
npx tsx src/tests/phase2MultilingualTest.ts
```

*(Only if initializing an empty database for the first time: `npx prisma db push`, `npm run seed:admin`, `npm run seed:materia-medica`.)*

---

## 7. Common Troubleshooting

1. **Topbar shows `Backend: Inactive`, `Database: Inactive`, `RAG Model: Inactive`**:
   - Check that `server` is running on port `5000` (`http://localhost:5000/status`).
   - Make sure the browser URL is `http://localhost:5173` (or `4173`), **not** `127.0.0.1` or a LAN IP (CORS rejects non-whitelisted origins).
   - On the very first load, initial Supabase DB connection can exceed the 4.5s status check timeout (`client/src/services/api.ts`). Click the **Refresh** button beside the status pills after 2–3 seconds.
2. **Not seeing `devOtp` in login UI**:
   - Add `ALLOW_DEV_OTP=true` to `server/.env` and ensure `NODE_ENV=development`, then restart the server.

---

## 8. Pushing Tested Changes Safely (Without Touching `main`)

```powershell
cd c:\Projects\electro
git status
git add <changed-files>
git commit -m "describe your changes"
git push origin Testing
```
`main` remains untouched until you explicitly choose to merge `Testing` into `main`.
