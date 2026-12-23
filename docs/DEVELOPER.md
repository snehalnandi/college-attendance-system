# Developer Guide

This guide explains the folder layout, backend OOP design, database schema, and QR security workflows for CampusAttend.

> **Architecture Note:** The React frontend (`frontend/src/`) intentionally uses **React function components** and hooks. The PHP backend (`backend/src/`) uses **Object-Oriented Programming (OOP)** with focused classes for models, services, security, and database access, plus thin endpoint scripts in `backend/public/api/`.

---

## 1. Repository Folder Structure

```text
College Punching system/
├── README.md                  # Short project overview and doc links
├── .gitignore                 # Excludes .env, node_modules, private PDFs, DB dumps
├── .vercelignore              # Excludes backend, docs, .env, PDFs from Vercel uploads
├── docs/                      # Public beginner, developer, deploy, and security guides
├── frontend/                  # React + TypeScript + Vite SPA
│   ├── vercel.json            # Vercel /api rewrite, SPA rewrite, and security headers
│   ├── vite.config.ts         # Local /api dev proxy to 127.0.0.1:8080
│   ├── package.json           # Scripts: dev:admin (5173), dev:student (5174), build
│   └── src/
│       ├── App.tsx            # Route definitions & role-aware guards
│       ├── layouts/           # AppShell.tsx (header, sidebar, theme toggle, Log Out)
│       ├── features/          # Feature modules (auth, students, attendance, gate, reports, dashboard)
│       ├── lib/               # apiClient.ts (fetch wrapper & CSRF header helper)
│       ├── services/          # Typed API callers
│       ├── hooks/             # Custom React hooks (useTheme.ts, etc.)
│       ├── types/             # Shared TypeScript interfaces
│       └── styles/            # tokens.css & index.css (White/Cream Day + Dark mode)
└── backend/                   # PHP OOP API & SQL migrations
    ├── .env.example           # Safe dummy environment variable template
    ├── scripts/
    │   ├── setup_local.php    # Local DB bootstrapper + .env generator (--seed-demo optional)
    │   └── migrate_local.php  # Incremental migration runner (003, 004, 005)
    ├── sql/                   # Normalized MySQL 8.0 schema and migrations (001–005)
    ├── src/                   # PHP OOP classes & bootstrap.php
    └── public/                # Web root for PHP server (`backend/public`)
        ├── .htaccess          # Apache routing & protection rules
        └── api/               # Thin JSON HTTP endpoints
```

---

## 2. Backend PHP OOP Classes (`backend/src/`)

Each class has a single responsibility:

### Core Infrastructure
- `src/bootstrap.php`: Loads `.env`, sets `display_errors` / `expose_php` safely based on `APP_ENV`, registers a global JSON exception handler (`error_log` only outside `local`), and initializes session/security headers.
- `Config\Env`: Reads `backend/.env` key-value pairs into environment lookups without exposing secrets in code.
- `Database\Connection`: Singleton PDO MySQL wrapper (`EMULATE_PREPARES = false`) that explicitly runs MySQL in India Standard Time (`+05:30`) and provides `checkHealth()`.
- `Http\Response`: Standardized `json()`, `error()`, and `readJsonBody()` helpers for API controllers.
- `Security\Session`: Configures `CAMPUSATTEND_SID` cookies (`HttpOnly`, `SameSite=Lax`, auto `Secure` for HTTPS or `X-Forwarded-Proto: https`) and manages per-session CSRF tokens.
- `Security\Totp`: RFC 6238 HMAC-SHA1 generator/verifier with 30-second slices, 6-digit codes, and configurable grace tolerance.
- `Middleware\AuthMiddleware`: Enforces `requireAuth()`, `requireRole()`, `requireCsrf()`, and the 30-minute idle timeout (`IDLE_TIMEOUT_SECONDS = 1800`).

### Domain Models (`backend/src/Models/`)
- `User` (base identity class) -> inherited by `Teacher`, `Admin`, and `Student`.
- `PunchRecord`: Value/domain model representing an attendance punch entry.

### Domain Services (`backend/src/Services/`)
- `AuthService`: Password verification (`password_verify`), login-tab validation (`admin`/`teacher` vs `student`), MySQL rate limiting via `login_attempts` (5 failures / 15-minute lockout), session activity timestamping, and password changes.
- `StudentService`: Student search, creation, updates, active/inactive toggles, and bulk CSV import.
- `SessionService`: Creates, starts, rotates QR tokens for, monitors, closes, and cancels lecture attendance sessions.
- `PunchService`: Validates class attendance QR scans, OTP challenges, server timestamps (`+05:30`), student eligibility, and duplicate-punch prevention.
- `MonitorAndCorrectionService`: Live classroom matrix views, teacher-assisted manual fallbacks, and audited manual attendance corrections.
- `GateService`: Manages admin-activated gate kiosk devices (`gate_devices`), rotates gate QRs (`APP_SECRET` domain separation), verifies daily student Entry/Exit scans (`college_gate_logs`), and produces Student Entry/Exit ID payloads and daily gate logs.
- `ReportService`: Computes daily, monthly, student-wise, and subject-wise attendance calculations and CSV exports.
- `SettingsService`: Reads and updates `system_settings`.
- `AuditLogger`: Appends tamper-evident audit records to `audit_logs`.

---

## 3. REST API Endpoints (`backend/public/api/`)

- **Health**: `health.php`
- **Auth**: `auth/login.php`, `auth/logout.php`, `auth/me.php`, `auth/change-password.php`
- **Admin Dashboard**: `admin/dashboard.php`, `admin/ping.php`
- **Student Portal**: `student/overview.php`, `student/active-sessions.php`, `student/ping.php`
- **Class Sessions**: `sessions/index.php`, `sessions/create.php`, `sessions/start.php`, `sessions/rotate-qr.php`, `sessions/live-status.php`, `sessions/close.php`, `sessions/cancel.php`
- **Class Attendance**: `attendance/matrix.php`, `attendance/punch.php`, `attendance/verify-otp.php`, `attendance/manual-fallback.php`, `attendance/correct.php`
- **Daily College Gate**: `gate/activate.php`, `gate/deactivate.php`, `gate/status.php`, `gate/qr.php`, `gate/punch.php`, `gate/daily-logs.php`
- **Students**: `students/index.php`, `students/show.php`, `students/create.php`, `students/update.php`, `students/toggle-status.php`, `students/import-csv.php`
- **Reports, Settings & Audit**: `reports/index.php`, `reports/export-csv.php`, `settings/index.php`, `settings/update.php`, `audit-logs/index.php`

---

## 4. Database Design (`backend/sql/`)

Run migrations in order (`001` -> `005`):

1. **`001_schema.sql` (Core 3NF Schema)**:
   - `users`: `id`, `full_name`, `email` (`UNIQUE`), `password_hash`, `role` (`admin` / `student`), `must_change_password`, `is_active`, timestamps.
   - `classes`: `id`, `name`, `department`, `semester` (`1..10`), `academic_year`, `is_active`, `UNIQUE (name, academic_year)`.
   - `students`: `id`, `user_id` (`UNIQUE FK -> users`), `class_id` (`FK -> classes`), `roll_number`, `registration_number` (`UNIQUE`), `phone`, `status` (`active` / `inactive`), `enrolled_on`, `UNIQUE (class_id, roll_number)`.
   - `subjects`: `id`, `class_id`, `subject_name`, `subject_code`, `is_active`, `UNIQUE (class_id, subject_code)`.
   - `attendance_sessions`: `id`, `class_id`, `subject_id`, `teacher_id`, `session_date`, `topic`, `start_time`, `end_time`, `status` (`draft`/`active`/`closed`/`cancelled`), `qr_mode` (`rotating`/`static`), `qr_ttl_seconds` (`10..3600`), virtual `active_guard` + `UNIQUE (class_id, subject_id, active_guard)` enforcing at most one active session per class+subject.
   - `session_qr_tokens`: `session_id` (`PK/FK`), SHA-256 hashes for `current_token_hash`, `current_manual_code_hash`, `previous_token_hash`, `previous_manual_code_hash`, expiry datetimes, and `rotation_count`.
   - `attendance_records`: `id`, `session_id`, `student_id`, `attendance_status` (`present`/`absent`/`late`/`excused`), `punch_time`, `punch_method` (`qr_scan`/`manual_code`/`manual_teacher`/`auto_close`), `marked_by`, `remarks`, `UNIQUE (session_id, student_id)`.
   - `audit_logs`: `id`, `actor_id`, `actor_role`, `action`, `entity_type`, `target_id`, `old_value` (`JSON`), `new_value` (`JSON`), `reason`, `created_at` — protected by MySQL `BEFORE UPDATE` and `BEFORE DELETE` triggers (`trg_audit_logs_no_update`, `trg_audit_logs_no_delete`).
   - `system_settings`: Single-row (`id = 1`) config for college name, `attendance_threshold_pct`, `default_qr_rotation_seconds`, `qr_grace_seconds`, `count_late_as_present`, and `excused_policy`.
2. **`002_seed_curriculum.sql`**: Initial classes and subjects seed data.
3. **`003_totp_challenges.sql`**: Adds `totp_secret_hex` on `session_qr_tokens`, `require_totp_on_punch` on `system_settings`, and creates `attendance_otp_challenges`.
4. **`004_college_entry_exit.sql`**:
   - `gate_devices`: `id`, `device_name`, `device_token_hash` (`UNIQUE`), `totp_secret_hex`, `is_active`, `activated_by`, `activated_at`, `deactivated_by`, `deactivated_at`.
   - `college_gate_logs`: `id`, `student_id`, `gate_date`, `entry_time`, `exit_time`, `entry_device_id`, `exit_device_id`, `UNIQUE (student_id, gate_date)` ensuring max one entry and one exit per student per date.
5. **`005_login_rate_limits.sql`**: Creates `login_attempts` for failed login lockout tracking.

---

## 5. How the QR Systems Work

- **Classroom QR & OTP**:
  - `session_qr_tokens` stores only **SHA-256 hashes** of generated QR tokens (the raw rotating token is displayed transiently on the teacher screen and never stored in plaintext).
  - Both current and brief grace (`previous_token_hash`) windows are validated server-side against India Standard Time (`+05:30`).
  - Duplicate punches are prevented both in application logic and at the database level via `uq_session_student`.
- **Daily College Entry / Exit Gate QR**:
  - `GateService` generates rotating QRs tied strictly to an activated row in `gate_devices` (authenticated by an `HttpOnly` device cookie, inaccessible to students) using server-side `Totp` secrets — **secret keys never appear inside any QR payload**.
  - Signing keys and tokens use dedicated `APP_SECRET` domain separation so a Gate QR cannot mark a Class Session, and a Class QR cannot mark Campus Entry/Exit.
