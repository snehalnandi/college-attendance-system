# Installation & Local Setup Guide

Follow these steps to run CampusAttend on a local Windows computer (or adapt terminal paths for macOS/Linux).

## 1. Software You Need Installed

Before starting, confirm these three tools are installed on your computer:

1. **Node.js (v18+ with `npm`)** — builds and runs the React frontend.
2. **PHP CLI (`8.2+`; PHP `8.4.27+` or `8.5.x` recommended for production)** — runs the backend API. Required extensions: `pdo`, `pdo_mysql`, `json`, `mbstring`, `openssl`, `session`.
3. **MySQL 8.0 Server** — stores all student, class, attendance, and gate records locally on port `3306`.

Verify installed versions in PowerShell:

```powershell
node -v
php -v
php -m
```

Expected result:
- `node -v` prints a version number such as `v20.x.x` or `v22.x.x`.
- `php -v` prints your installed PHP version without errors.
- `php -m` includes `pdo_mysql`, `json`, `mbstring`, `openssl`, and `session`.

---

## 2. Install Frontend Packages

Open PowerShell inside the project root folder (`College Punching system`) and run:

```powershell
cd frontend
npm install
cd ..
```

Expected result:
- `npm` downloads dependencies into `frontend/node_modules/` and finishes without `ERR!` errors.

---

## 3. Create the Database, App User, Environment File & Admin Login

Run the interactive local setup script from the project root:

```powershell
php backend/scripts/setup_local.php
```

> **Optional test student for local development:** If you are setting up a practice environment on your own PC and also want one synthetic sample student account created for testing, run:
> ```powershell
> php backend/scripts/setup_local.php --seed-demo
> ```
> When seeded with `--seed-demo`, the sample student is marked `must_change_password = 1` so the portal prompts for a new password on first login. Never use `--seed-demo` for live production data.

What `setup_local.php` asks you and does:
1. Prompts for your MySQL host (`127.0.0.1`), port (`3306`), and your MySQL `root` password (hidden while typing).
2. Connects to MySQL and executes `001_schema.sql` and `002_seed_curriculum.sql`.
3. Creates a restricted database account (`campus_app`) with a generated password that can read/write application tables without full MySQL `root` privileges.
4. Writes `backend/.env` with `APP_ENV=local`, database settings, and a fresh random `APP_SECRET`.
5. Prompts you to enter your **Teacher/Admin full name**, **email**, and **password** (minimum 8 characters, stored hashed using bcrypt).

Expected result:
- Console prints `Connected to MySQL successfully.`, executes initial SQL files, creates `backend/.env`, creates your admin account, and prints `Setup complete!`.

---

## 4. Apply Incremental Migrations (`003`, `004`, `005`)

Because new features (OTP verification challenges, College Entry/Exit Gate tables, and Login Rate Limits) were added cleanly as incremental SQL files, run the migration tool once after initial setup:

```powershell
php backend/scripts/migrate_local.php
```

Enter the same MySQL host, port, and `root` password when prompted.

Expected result:
- Console applies `003_totp_challenges.sql`, `004_college_entry_exit.sql`, and `005_login_rate_limits.sql` (or reports that columns/tables already exist) and finishes with `Migrations complete.` without fatal errors.

---

## 5. Start the Three Local Servers

CampusAttend uses separate ports during development so you can test the Teacher/Admin app and the Student portal side-by-side in one browser without sharing login cookies across origins:

1. **Terminal 1 — PHP Backend API (Port `8080`)**
   ```powershell
   php -S 127.0.0.1:8080 -t backend/public
   ```
   Expected result: `PHP ... Development Server (http://127.0.0.1:8080) started`.

2. **Terminal 2 — Teacher / Admin Frontend (Port `5173` on `127.0.0.1`)**
   ```powershell
   cd frontend
   npm run dev:admin
   ```
   Expected result: Vite prints `Local: http://127.0.0.1:5173/`.

3. **Terminal 3 — Student Portal Frontend (Port `5174` on `localhost`)**
   ```powershell
   cd frontend
   npm run dev:student
   ```
   Expected result: Vite prints `Local: http://localhost:5174/`.

Both Vite dev servers automatically proxy `/api/...` calls to `http://127.0.0.1:8080`.

---

## 6. Verify Everything Is Connected

Open this URL in your browser (or run `Invoke-RestMethod` in PowerShell):

```powershell
Invoke-RestMethod http://127.0.0.1:8080/api/health.php
```

Expected result:
- JSON response containing `"ok": true`, `"service": "campusattend-php-api"`, and `"database": { "configured": true, "connected": true }`.
- You can now open `http://127.0.0.1:5173/admin/login` (Teacher/Admin) and `http://localhost:5174/student/login` (Student).
