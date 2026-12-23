# Troubleshooting Guide

Find common issues below with exact commands to diagnose and fix them.

---

## 1. Setup & Database Errors

### `SQLSTATE[42S02]: Base table or view not found` (`gate_devices`, `college_gate_logs`, or `login_attempts`)
- **Cause**: Initial setup (`001`–`002`) ran earlier, but incremental migrations (`003`–`005`) have not been applied yet.
- **Fix**: Run the migration helper from the project root and enter your MySQL root password:
  ```powershell
  php backend/scripts/migrate_local.php
  ```
- **Expected result**: Prints `Applying 003_totp_challenges.sql...`, `Applying 004_college_entry_exit.sql...`, `Applying 005_login_rate_limits.sql...`, and finishes with `Migrations complete.`.

### `backend/.env` missing or database connection failed on `/api/health.php`
- **Cause**: `setup_local.php` has not created `backend/.env`, MySQL server is stopped, or `DB_PASS` inside `backend/.env` does not match MySQL.
- **Fix**: Verify MySQL service is running on port `3306`, then re-run `php backend/scripts/setup_local.php` (never commit `backend/.env`). Check health again:
  ```powershell
  Invoke-RestMethod http://127.0.0.1:8080/api/health.php
  ```

### `setup_local.php` refuses to run ("Refusing to run interactive setup when APP_ENV=production")
- **Cause**: `backend/.env` is configured as `APP_ENV=production`, which intentionally blocks destructive local setup scripts.
- **Fix**: For a real server, apply SQL files in `backend/sql/` directly with your database admin tool instead of running local setup.

---

## 2. Login, Tab & Session Errors

### "Please switch to the Student tab" / "Administration / Teacher tab" error
- **Cause**: Your password was right, but your account role belongs on the opposite login screen/tab.
- **Fix**: Teachers and Admins use `/admin/login` (`127.0.0.1:5173` locally). Students use `/student/login` (`localhost:5174` locally).

### "Too many failed login attempts" lockout
- **Cause**: After 5 failed login attempts, `AuthService` pauses login for that account/IP for 15 minutes.
- **Fix**: Wait 15 minutes and verify your password/Caps Lock carefully. For local development only, you can clear local attempts via MySQL `DELETE FROM login_attempts;`.

### `CSRF_INVALID` or session immediately rejected on login
- **Cause**: Stale cookies or an expired PHP session without a matching `X-CSRF-Token`.
- **Fix**: Hard-refresh the page (`Ctrl + F5`) so `AuthContext` fetches a fresh token from `GET /api/auth/me.php`, or clear cookies for `127.0.0.1` / `localhost`.

### Logged out automatically while idle
- **Cause**: CampusAttend enforces a **30-minute idle session timeout**.
- **Fix**: Simply sign back in on your login screen.

---

## 3. QR Scanner, OTP & Gate Kiosk Issues

### Phone or laptop camera stays black / permission blocked
- **Cause**: Browser blocked camera access, another app is using the webcam, or a deployed site is using `http://` instead of `https://` (browsers block camera APIs on non-HTTPS non-localhost origins).
- **Fix**:
  1. Allow camera permission in browser site settings and close Zoom/Teams/OBS if testing on laptop.
  2. On deployed sites, confirm the URL starts with `https://`.
  3. On `/student/gate-punch`, use **Upload QR Image** to test without a camera, or scan **Scan with Mobile** to switch to your phone.
  4. For class attendance when a student's phone fails, the teacher can mark attendance via **Manual Fallback** in `/admin/control-centre`.

### "QR expired" on scan
- **Cause**: Rotating QR codes expire quickly (default 20s + grace window). Scanning an older photo or pausing too long causes rejection.
- **Fix**: Scan the fresh code currently displayed on the projector or gate screen (`server` uses India Standard Time `+05:30`).

### Gate Screen (`/gate`) shows "Gate device is not activated"
- **Cause**: Students cannot activate `/gate`, or the browser does not hold an active HttpOnly gate device cookie (or the device was deactivated by an Admin).
- **Fix**: Sign in as **Admin** on the gate kiosk computer, go to `/admin/gate`, enter a device name, and click **`Activate & Lock Kiosk (Sign Out Admin)`**.

---

## 4. Vercel Deployment & `/api` Proxy Issues

### Refreshing `/admin/students` on Vercel shows `404 NOT_FOUND`
- **Cause**: Vercel Root Directory is not set to `frontend`, or `frontend/vercel.json` is missing the `/((?!api/).*) -> /index.html` rewrite.
- **Fix**: Set **Root Directory = `frontend`** in Vercel Project Settings and confirm `frontend/vercel.json` is present.

### `/api/...` works locally but returns `502` or login fails on Vercel
- **Cause**: `YOUR-PHP-BACKEND-DOMAIN` placeholder inside `frontend/vercel.json` was not replaced, your PHP host lacks HTTPS, or the PHP host serves a bot/JS challenge page instead of raw JSON.
- **Fix**: Replace `YOUR-PHP-BACKEND-DOMAIN` with your real HTTPS API domain in `frontend/vercel.json`, verify `https://YOUR-PHP-BACKEND-DOMAIN/api/health.php` directly returns JSON, and ensure `X-Forwarded-Proto: https` reaches PHP.
