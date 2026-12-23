# CampusAttend

CampusAttend is a college attendance management system with two independent attendance workflows:

1. **Class Attendance Sessions**: Teachers start live lecture sessions displaying rotating QR codes (with optional 6-digit OTP verification), and students scan to mark class attendance.
2. **Daily College Entry / Exit Gate**: An admin-activated gate monitor rotates time-based campus QR codes for fast daily student entry and exit tracking.

## Tech Stack

- **Frontend**: React, TypeScript, Vite (`frontend/`)
- **Backend**: PHP OOP REST API (`backend/`)
- **Database**: MySQL 8.0 (`backend/sql/`)

## Quick Local Start

```powershell
# 1. Install frontend packages
cd frontend
npm install
cd ..

# 2. Initialize MySQL schema, app user, backend/.env, and Admin login
php backend/scripts/setup_local.php

# 3. Apply incremental database migrations (003, 004, 005)
php backend/scripts/migrate_local.php

# 4. Start PHP API server (Terminal 1)
php -S 127.0.0.1:8080 -t backend/public

# 5. Start Teacher/Admin app (Terminal 2 -> http://127.0.0.1:5173/admin/login)
cd frontend
npm run dev:admin

# 6. Start Student portal on a separate local origin (Terminal 3 -> http://localhost:5174/student/login)
cd frontend
npm run dev:student
```

## Documentation

Read the full beginner-friendly guides inside `docs/`:

- [Documentation Overview & Glossary](docs/README.md)
- [Installation & Local Setup](docs/INSTALL.md)
- [User Guide (Student, Teacher, Admin, Gate Monitor)](docs/USER-GUIDE.md)
- [Developer Guide (Architecture, OOP Classes, Database, QR)](docs/DEVELOPER.md)
- [Deployment Guide (React on Vercel + PHP/MySQL Backend)](docs/DEPLOY.md)
- [Security Guide](docs/SECURITY.md)
- [Troubleshooting Guide](docs/TROUBLESHOOTING.md)
