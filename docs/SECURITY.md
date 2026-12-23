# Security Guide

CampusAttend enforces security checks inside the PHP backend and MySQL database rather than relying on hidden frontend buttons.

---

## 1. Authentication & Role Separation

- **Password Storage**: Passwords are hashed using PHP `password_hash(..., PASSWORD_BCRYPT)` and verified via `password_verify()`. Plaintext passwords are never stored in the database.
- **Account Status & First-Login Rotation**: Inactive accounts (`is_active = 0`) are denied login. Accounts flagged `must_change_password = 1` are required to update their password via `/api/auth/change-password.php`.
- **Login Tab Verification**: After verifying credentials, `AuthService` rejects login if a Student attempts to sign in on the `Administration / Teacher` tab or a Teacher/Admin uses the `Student` tab.
- **Backend RBAC**: Every protected PHP endpoint calls `AuthMiddleware::requireAuth()` and `AuthMiddleware::requireRole(...)` before running business logic.

---

## 2. Brute-Force Protection, Sessions & CSRF

- **Login Attempt Lockout**: `AuthService` records failed logins in `login_attempts` and temporarily locks login for **15 minutes after 5 failed attempts**.
- **Session Cookie (`CAMPUSATTEND_SID`)**:
  - `HttpOnly = true` (unreadable by browser JavaScript, reducing impact of XSS)
  - `SameSite = Lax`
  - `Secure = true` automatically over HTTPS or reverse proxies forwarding `X-Forwarded-Proto: https`
  - `session_regenerate_id(true)` on successful authentication
- **Idle Timeout**: `AuthMiddleware` enforces a **30-minute idle timeout (`IDLE_TIMEOUT_SECONDS = 1800`)** via `$_SESSION['last_activity']`, clearing expired sessions automatically.
- **CSRF Defense**: `AuthMiddleware::requireCsrf()` validates the `X-CSRF-Token` header (using constant-time `hash_equals`) on `/api/auth/login.php` and mutating routes. When unauthenticated, the frontend fetches `/api/auth/me.php` to obtain a valid session CSRF token before submitting login credentials.

---

## 3. Database & Input Protection

- **Prepared Statements**: `Connection.php` initializes PDO with `ATTR_EMULATE_PREPARES => false` and `ERRMODE_EXCEPTION`, preventing SQL injection across parameterized queries.
- **Least-Privilege Runtime User**: Local setup and deployment docs use a scoped DB user (`campus_app`) rather than `root`.
- **Append-Only Audit Trail**: `audit_logs` has MySQL triggers (`trg_audit_logs_no_update`, `trg_audit_logs_no_delete`) preventing silent alteration or deletion of audit history.

---

## 4. QR Code, TOTP & Gate Kiosk Protections

- **No Secrets Inside QR Codes**:
  - Classroom QR tokens are stored only as SHA-256 hashes (`session_qr_tokens`).
  - Gate monitor QR verification uses server-side `Totp` secrets (`gate_devices.totp_secret_hex`) and `APP_SECRET` HMAC domain separation; secret keys never leave the server.
- **Domain Isolation**: A College Gate QR payload will never succeed against `/api/attendance/punch.php`, and a Classroom QR payload will never succeed against `/api/gate/punch.php`.
- **Server Time Enforcement**: Token validity, expiry windows, and daily gate logs always run against MySQL/PHP India Standard Time (`+05:30`), never trusting a phone's clock.
- **Duplicate Prevention**: Unique constraints (`uq_session_student` on `attendance_records` and `uq_gate_student_date` on `college_gate_logs`) enforce uniqueness in the database even during rapid double scans.
- **Gate Kiosk Lockdown**: `AdminGatePage` highlights **`Activate & Lock Kiosk (Sign Out Admin)`** so activating `/gate` issues the isolated `HttpOnly` gate cookie and immediately signs out the Admin user on that lobby monitor.
- **Practical Classroom Anti-Proxy Guidance**: While rotating short-lived QR codes + optional 6-digit TOTP limit remote code sharing, no QR system alone physically locks a camera inside a room; classroom projection and teacher supervision remain essential to prevent same-room photo forwarding.

---

## 5. Production Checklist

1. Run **PHP `8.4.27+` or `8.5.x`** on your live backend server with `APP_ENV=production` (`display_errors` off, minimal `/api/health.php` response).
2. Always serve both Vercel and your PHP API over **HTTPS** (`X-Forwarded-Proto: https`).
3. Keep `.env`, SQL backups, credential exports, and private documents out of Git (`git status` check before pushing).
4. Rotate `APP_SECRET` and database credentials if they are ever exposed, and never use `--seed-demo` in production.
