# NAVORA — Gemini Environment Setup (₹0 Free Tier)

## 1. Backend Environment Variables (`server/.env` & Render)
```env
AI_PROVIDER=gemini
GEMINI_MODEL=gemini-2.5-flash
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_TIMEOUT_MS=10000
```
- **Fallback Demo Mode (No API Key Needed):**
  ```env
  AI_PROVIDER=mock
  ```

## 2. Security Rules for `GEMINI_API_KEY`
- Configure `GEMINI_API_KEY` **only** in `server/.env` (local) or Render backend Environment Variables (production).
- **Never** add `GEMINI_API_KEY` to:
  - Vercel frontend environment variables (`VITE_*`)
  - React source code or `client/dist/`
  - `.env.example` or GitHub commits
  - Browser `localStorage` / `sessionStorage`

## 3. Manual Steps to Enable Live Gemini
1. Sign in to [Google AI Studio](https://aistudio.google.com/) and create a free-tier API key (do **not** enable paid billing).
2. Add `GEMINI_API_KEY` and `AI_PROVIDER=gemini` to `server/.env` (locally) or Render's Environment Variables (for deployment).
3. If free-tier quota is exhausted, switch `AI_PROVIDER=mock` to use NAVORA's deterministic fallback mode.
