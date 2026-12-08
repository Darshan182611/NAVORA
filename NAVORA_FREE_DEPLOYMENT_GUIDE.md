# NAVORA — Strictly ₹0 Free Deployment Guide

This guide deploys NAVORA publicly using **100% free-tier services** with **₹0 spend** and **no custom domain**:
- **Source Code:** GitHub Free
- **Database:** MongoDB Atlas **M0 Free Forever** (512 MB)
- **Backend API:** Render **Free** Web Service (`render.yaml`, `plan: free`)
- **Frontend SPA:** Vercel **Hobby** (free, `client/vercel.json`)
- **AI Mode:** `AI_PROVIDER=mock` (deterministic demo/fallback mode; `GET /api/v1/health` reports `aiMode: "demo_fallback"`) unless you configure `AI_PROVIDER=gemini` with a free-tier `GEMINI_API_KEY` (`GEMINI_MODEL=gemini-2.5-flash`).

---

## Step 1 — Push Repository to GitHub (Free)
1. Create a free repository on GitHub (public or private).
2. Confirm `.env`, `server/.env`, and `client/.env` are ignored (`.gitignore` already excludes them).
3. Push your code:
   ```bash
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git add -A
   git commit -m "Prepare NAVORA for free-tier deployment"
   git push -u origin main
   ```

---

## Step 2 — Create MongoDB Atlas M0 Free Cluster (₹0)
1. Sign in to MongoDB Atlas → **Create** → select **M0 Free** (`$0 / forever`).
2. Create a database user (save username + password securely; never commit them).
3. Under **Network Access**, add `0.0.0.0/0` (required for Render Free dynamic outbound IPs) or Render's outbound IPs if available.
4. Copy the connection string and specify the database name `navora`:
   ```text
   mongodb+srv://<username>:<password>@<cluster>.mongodb.net/navora?retryWrites=true&w=majority
   ```
5. Seed the Atlas M0 database once from your local `server/` folder (using your Atlas URI in a one-off shell env var):
   ```bash
   cd server
   MONGODB_URI="mongodb+srv://<username>:<password>@<cluster>.mongodb.net/navora?retryWrites=true&w=majority" npm run seed
   ```

---

## Step 3 — Deploy Backend on Render Free Web Service (₹0)
1. Sign in to Render → **New +** → **Web Service** (or **Blueprint** using `render.yaml` at the repo root).
2. Confirm the instance type is **Free** (`$0/month`; sleeps after 15 minutes of inactivity, ~50–60s cold start).
3. Verify build & start settings (already defined in `render.yaml`):
   - **Root Directory:** `server`
   - **Build Command:** `npm ci && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/v1/health`
4. Set Environment Variables in Render:
   - `NODE_ENV=production`
   - `AI_PROVIDER=mock` *(set `AI_PROVIDER=gemini`, `GEMINI_MODEL=gemini-2.5-flash`, and `GEMINI_API_KEY=<your-free-tier-key>` to enable live Gemini)*
   - `COOKIE_SAME_SITE=none` *(required for cross-origin `*.vercel.app` → `*.onrender.com` `HttpOnly` cookies over HTTPS)*
   - `MONGODB_URI=<your-atlas-m0-uri>`
   - `JWT_SECRET=<at-least-32-random-characters>`
   - `CORS_ORIGIN=https://<your-vercel-app>.vercel.app` *(set after Step 4)*
   - `DEFAULT_CURRENCY=INR`
   - `DEFAULT_TIMEZONE=Asia/Kolkata`
5. Note your Render public URL, e.g. `https://navora-api.onrender.com`.

---

## Step 4 — Deploy Frontend on Vercel Hobby (₹0)
1. Sign in to Vercel (Hobby plan, `$0`) → **Add New Project** → import your GitHub repository.
2. Configure Project Settings:
   - **Root Directory:** `client`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
   - (`client/vercel.json` is already configured for SPA route fallback to `/index.html`.)
3. Set Environment Variable in Vercel:
   - `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api/v1` *(use your exact `.onrender.com` URL)*
4. Deploy and copy your Vercel URL (`https://<your-vercel-app>.vercel.app`).
5. Return to Render → update `CORS_ORIGIN` to `https://<your-vercel-app>.vercel.app` (no trailing slash) and redeploy/restart Render.

---

## Strict ₹0 Cost Controls
- Do **not** add a credit card for paid upgrades or automatic AI API billing.
- Keep Render on **Free** and Atlas on **M0 Free**.
- Keep `AI_PROVIDER=mock` if you do not have a free-tier `GEMINI_API_KEY` or hit free-tier quota limits.
