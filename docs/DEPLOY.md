# Deployment Guide (React on Vercel + PHP & MySQL Backend)

CampusAttend separates cleanly into two parts:
1. **Frontend (`frontend/`)**: Static React + TypeScript bundle hosted on **Vercel**.
2. **Backend (`backend/`) + MySQL 8.0**: PHP API hosted on a PHP + MySQL server, connected seamlessly through `/api` via `frontend/vercel.json`.

---

## 1. Recommended Host for PHP & MySQL

Choose a host that supports **PHP 8.4+ (`8.4.27` or `8.5.x`)**, **MySQL 8.0**, **HTTPS**, and **direct server-to-server requests** without browser JavaScript anti-bot pages:

1. **Option A — Railway (Easiest Managed Setup)**:
   - Deploy `backend/` using a minimal PHP 8.4 + Apache (or PHP-FPM + Nginx) container alongside Railway's managed MySQL 8 service.
   - Automatic HTTPS domain, simple dashboard environment variables, and no VPS OS maintenance.
2. **Option B — Ubuntu Cloud VPS (DigitalOcean, Hetzner, AWS Lightsail)**:
   - Install **Nginx + PHP 8.4-FPM + MySQL 8.0 + Certbot (Let's Encrypt HTTPS)**.
   - Lowest monthly cost and full control over PHP config (`expose_php = Off`, timeouts, logs) for a 50-student college.

> **Why avoid free shared PHP hosts that use anti-bot JS challenges:** When Vercel forwards `/api/...` server-to-server from the edge to your PHP backend, hosts that inject JavaScript cookie challenges block API requests and break login.

---

## 2. Prepare Environment Variables & Secrets Before Pushing

- Never commit `backend/.env`, database dumps (`*.sql.gz`, `*.bak`), student credential CSVs, or private PDFs.
- Use `backend/.env.example` as your reference template:
  - `APP_ENV=production`
  - `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS` (use a dedicated least-privilege MySQL app user, never `root`)
  - `APP_SECRET` (generate a unique 64-character random hex string — never reuse a sample value)

### Verify Git History Cleanliness First
Before connecting GitHub to Vercel:

```powershell
git status
```

Confirm `.env`, `backend/.env`, `study-guides/`, and `*.pdf` files do **not** appear as tracked or untracked files ready to commit (they are blocked by `.gitignore` and `.vercelignore`).

---

## 3. Deploy the PHP Backend & Run Migrations (Railway Quick Steps)

`backend/` includes a production `Dockerfile` (PHP 8.4 + Apache + `pdo_mysql`), auto-migration script (`backend/scripts/deploy_init.php`), and automatic support for Railway's `MYSQLHOST` / `MYSQL*` variables alongside standard `DB_*` variables.

1. Sign in to [Railway](https://railway.com) with GitHub -> **New Project** -> add a **MySQL** database service.
2. Click **+ New** -> **GitHub Repo** -> pick `snehalnandi/college-attendance-system`.
3. Under the backend service **Settings**:
   - Set **Root Directory** to `backend`.
   - Under **Networking**, click **Generate Domain** to get your HTTPS URL (for example `https://your-backend.up.railway.app`).
4. Under the backend service **Variables**, add:
   - Reference variables from your MySQL service (`DB_HOST=${{MySQL.MYSQLHOST}}`, `DB_PORT=${{MySQL.MYSQLPORT}}`, `DB_NAME=${{MySQL.MYSQLDATABASE}}`, `DB_USER=${{MySQL.MYSQLUSER}}`, `DB_PASS=${{MySQL.MYSQLPASSWORD}}` — or link MySQL directly so `MYSQLHOST` etc. are exposed automatically).
   - `APP_ENV=production`
   - `APP_SECRET` (a strong 64-character random hex string)
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD` (min 8 chars), `ADMIN_NAME` (used once by `deploy_init.php` on first boot to seed your initial Admin account if none exists).
5. On boot, `deploy_init.php` automatically runs `001`–`005` SQL migrations against your cloud database and creates your initial Admin login. Verify the live backend health endpoint:
   ```text
   https://YOUR-PHP-BACKEND-DOMAIN/api/health.php
   ```
   Expected result (because `APP_ENV=production` hides server version details):
   ```json
   {
     "ok": true,
     "service": "campusattend-php-api",
     "status": "healthy",
     "database": { "configured": true, "connected": true }
   }
   ```

---

## 4. Connect `/api` and Deploy React on Vercel

### A. Update `frontend/vercel.json`
Open `frontend/vercel.json` and replace `YOUR-PHP-BACKEND-DOMAIN` with your real HTTPS PHP domain:

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "rewrites": [
    {
      "source": "/api/(.*)",
      "destination": "https://YOUR-PHP-BACKEND-DOMAIN/api/$1"
    },
    {
      "source": "/((?!api/).*)",
      "destination": "/index.html"
    }
  ]
}
```

**Why this `/api` rewrite makes login work cleanly:**
Because requests go to `https://your-app.vercel.app/api/...` first and Vercel proxies them to your PHP backend, the browser treats every API call as **same-origin**. Session cookies (`CAMPUSATTEND_SID` with `SameSite=Lax`) and CSRF headers work immediately without opening wide CORS rules.

### B. Vercel Project Settings
When importing the repository into Vercel:
- **Root Directory**: set to `frontend`
- **Framework Preset**: `Vite`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`

Root `.vercelignore` also safeguards against accidentally uploading `backend/`, `docs/`, `.env*`, or PDFs if Vercel is ever pointed at the root directory.

---

## 5. Post-Deployment Verification Checklist

1. Open `https://your-app.vercel.app/api/health.php` — confirms `/api` rewrite reaches your live PHP + MySQL backend.
2. Open `/admin/login` — verify you can log in via **Administration / Teacher**, refresh the page (session persists cleanly), and click **Log Out**.
3. Open `/student/login` — verify student login works and cannot reach `/gate` or `/admin/*`.
4. Open `/admin/gate` on the lobby kiosk browser — test `Activate & Lock Kiosk (Sign Out Admin)` and confirm `/gate` rotates QRs cleanly.
5. Test mobile camera scanning over `https://your-app.vercel.app/student/punch` and `/student/gate-punch` (mobile browsers require HTTPS for webcam access).
