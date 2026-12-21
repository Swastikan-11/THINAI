# THINAI Web Application Guide

THINAI is packaged as an **installable Progressive Web Application (PWA)** with offline caching (`public/sw.js`), Web App Manifest (`public/manifest.webmanifest`), and PNG/SVG icons (`public/icons/`).

## 1. Run Locally (Production Preview)
```bash
npm ci --legacy-peer-deps
npm run build
npx vite preview --port 5173 --host 127.0.0.1
```
Open `http://127.0.0.1:5173/`.

## 2. Install as an App (PWA)
- **Android (Chrome)**: Open the HTTPS URL → menu (`⋮`) → **Add to Home screen / Install app**.
- **Desktop (Chrome / Edge)**: Click the **Install** icon in the address bar.

## 3. Deploy to a Public HTTPS URL

### Option A: GitHub Pages (Included Workflow)
1. In GitHub repo **Settings → Pages**, set **Source** to **GitHub Actions**.
2. Push to `design/redesign-v1` or run **Actions → Deploy THINAI Web App (GitHub Pages)**.
3. The app publishes to `https://swastikan-11.github.io/THINAI/`.

### Option B: Vercel (Zero-Config)
1. Import `Swastikan-11/THINAI` in Vercel (`vercel.json` is preconfigured with SPA rewrites and PWA cache headers).
2. Deploy — no paid plan required.

### Option C: Firebase Hosting (`firebase.json` Included)
1. Sign in with an account that has **Firebase Hosting Admin** permission on `thinai-app` (the current CLI login returns `HTTP 403`).
2. Run:
```bash
npm run build
npx firebase-tools deploy --only hosting
```

## Notes
- Offline disease scanning, Dexie farm records, and Agri Twin simulation run locally in the browser without requiring a backend server.
- Chemical/dose advice remains withheld while `IS_G4_FIELD_VALIDATED` is `false`.
