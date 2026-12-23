# User Guide

CampusAttend has four roles/experiences: **Student**, **Teacher**, **Admin**, and the unattended **Gate Screen (Kiosk Monitor)**.

> **Login Rule:** Teacher and Admin users must sign in via the **Administration / Teacher** tab (`/admin/login`), while Students must sign in via the **Student** tab (`/student/login`). Using the wrong tab displays a clear reminder after password verification instead of opening the wrong dashboard.

Every logged-in screen includes:
- A **Theme Switch** (light white/cream mode or dark mode) in the top header / sidebar.
- A visible **Log Out** button in the top header bar next to your name badge.

---

## 1. Student Guide

### Signing In & First-Time Password Change
1. Open the Student portal (`http://localhost:5174/student/login` locally, or `/student/login` on your deployed college domain).
2. Enter your email and password.
3. If your account is flagged `must_change_password` (for example after bulk setup or demo seeding), update your password immediately when prompted.

### A. Class Attendance (`/student` & `/student/punch`)
Use this when sitting inside a classroom while your teacher is running a lecture session:
1. View your overall attendance status and active lecture sessions on `/student`.
2. Open **Class Attendance** (`/student/punch`).
3. Tap **Start Camera Scanner** and point your phone camera at the rotating QR code projected by your teacher.
   - If camera permissions are blocked or no camera exists on your device, CampusAttend displays a clear guidance message.
   - Depending on System Settings (`require_totp_on_punch`), you may also enter the 6-digit OTP shown alongside the QR within its time window.
4. Once verified by the server, a confirmation card displays your punch status and server timestamp. Duplicate scans for the same session are rejected cleanly.
5. View past sessions and subject summaries under **History** (`/student/history`) and your details under **Profile** (`/student/profile`).

### B. Daily College Entry / Exit (`/student/gate-punch`)
College Entry/Exit is completely separate from Class Attendance. You may record **one Entry** and **one Exit** per day:
1. Open **College Entry / Exit** (`/student/gate-punch`).
2. The page tells you your current daily step:
   - **Step 1 · Punch Entry** when arriving on campus.
   - **Step 2 · Punch Exit** after your entry has been recorded.
3. **Scan Gate QR**:
   - **Start Camera Scanner**: Point your phone camera at the college gate monitor (`/gate`). No manual code typing is required so the queue moves fast.
   - **Upload QR Image**: Choose a saved QR snapshot file if testing without a live webcam.
   - **Scan with Mobile / Open on Mobile QR**: If you logged in on a desktop computer, scan this helper QR with your phone to open `/student/gate-punch` quickly on mobile.
4. Your **Personal Student Entry/Exit ID QR** card also appears on `/student/gate-punch`, followed by your **College Entry / Exit History** table showing daily entry and exit times.

---

## 2. Teacher Guide

Sign in at `/admin/login` (`http://127.0.0.1:5173/admin/login` locally) using the **Administration / Teacher** tab.

### Starting & Managing Class Attendance (`/admin/control-centre`)
1. Open **Attendance Control Centre** (`/admin/control-centre`).
2. Choose the **Class** and **Subject**, optionally add a topic, select QR mode (`rotating` or `static`), and create a session.
3. Click **Start Session** to begin taking attendance.
4. Display the generated QR code (and the optional 6-digit TOTP code if enabled) on the classroom projector. The QR rotates automatically on the configured interval (`default_qr_rotation_seconds`).
5. Watch the live student counter and present/absent lists update as students punch in.
6. Use **Manual Fallback** if a genuine student present in class has a dead phone battery or broken camera — record them manually with a reason (saved to the audit log).
7. Click **Close Session** when roll call ends. Remaining unpunched active students are finalized according to attendance rules. (If a lecture was called off, use **Cancel Session** so it does not penalize percentages.)

### Reviewing Attendance & Exporting Reports
- **Live Matrix (`/admin`)** and **Dashboard (`/admin/dashboard`)**: View student-by-student attendance grid across dates, overall percentages, and recent activity.
- **Manual Corrections**: Edit an existing record with a documented reason (immutable audit trail records old value, new value, actor, and reason).
- **Reports (`/admin/reports`)**: Filter daily, monthly, student-wise, or subject-wise attendance and click **Export CSV** for spreadsheets.

---

## 3. Admin Guide

Admins share Teacher classroom features plus full college configuration and directory tools:

### Managing Students (`/admin/students` & `/admin/students/:id`)
- Search and filter enrolled students, inspect individual profiles (`/admin/students/:id`), add new students, edit details, or toggle `active`/`inactive` status.
- **Bulk CSV Import**: Upload a CSV roster to provision student accounts cleanly in one batch. Always assign temporary initial passwords safely and avoid keeping downloaded credential spreadsheets on shared machines.

### Managing System Settings (`/admin/settings`)
- Update college display name, attendance threshold percentage (`attendance_threshold_pct`), default QR rotation interval, grace seconds (`qr_grace_seconds`), whether late counts as present, excused policy (`exclude` / `count_present` / `count_absent`), and whether class punches require the 6-digit OTP (`require_totp_on_punch`).

### Audit Logs (`/admin/audit-logs`)
- Review an append-only log of sensitive actions (session creation/closing, manual attendance corrections, student status changes, gate activations, and settings updates). Database triggers block edits or deletions to `audit_logs`.

### Managing the College Gate (`/admin/gate`)
- View today's (and historical) student Entry and Exit timestamps, including an easy filter/highlight for students who punched **Entry** but have **not punched Exit** yet.
- Activate or deactivate authorized **Gate Monitor Devices** (explained below).

---

## 4. Gate Screen (Kiosk Monitor) Guide (`/gate`)

The Gate Screen is a full-screen QR monitor placed at the college entrance/exit for students.

### Why Students Cannot Access `/gate` Directly
`/gate` fetches rotating tokens from `/api/gate/qr.php`, which requires a valid, active **HttpOnly Gate Device Cookie** issued only after an Admin authorizes that physical browser. Students signing into `/student/*` never receive a gate device cookie and receive `403` / unauthorized errors if they visit `/gate`.

### Activating the Gate Monitor Safely
1. On the kiosk PC or tablet browser that will face students at the gate, sign in as **Admin** and open `/admin/gate`.
2. Enter a clear device name (for example `Main Gate Lobby Monitor`).
3. Click **`Activate & Lock Kiosk (Sign Out Admin)`** (recommended).
   - This registers the device in `gate_devices`, stores the HttpOnly device cookie in that browser, **signs out your Admin login session immediately**, and navigates to `/gate`.
   - From that point on, the screen displays ONLY the rotating campus QR code with no Admin navigation or controls.
4. Keep that tab open full-screen (`F11`).

### Deactivating a Gate Device
If a kiosk device is shut down, replaced, or needs to be revoked:
1. Log in as **Admin** from your own computer or phone and open `/admin/gate`.
2. Locate the active device in the list and click **Deactivate**. That device immediately stops receiving valid rotating QRs.
