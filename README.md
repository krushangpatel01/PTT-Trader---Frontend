# PTT Trader — Frontend (`frontend/`)

Standalone React + TypeScript + Tailwind CSS frontend application ready for independent deployment (Vercel, Netlify, Cloudflare Pages, etc.).

## Deploy Standalone (Vercel / Netlify / Cloudflare Pages)

- **Root Directory**: `frontend`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variables**:
  - `VITE_API_URL` (optional) — URL of your deployed `backend/` REST API (e.g. `https://api.example.com`).
  - `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` (optional) — Direct Supabase connection if not routing through `backend/server.mjs`.
  - Leave all empty to run in persistent Local IndexedDB Mode.

## Local Commands

```bash
npm install
npm run dev
npm run build
npm test
```
