# CampusAttend Documentation

Welcome to the CampusAttend documentation. Every guide here is written for beginners and non-technical staff, while accurately documenting how the code behaves.

## Which Guide Should You Read?

| Guide | Read this if you want to... | Link |
| :--- | :--- | :--- |
| **Installation Guide** | Install Node.js, PHP, MySQL, run database setup, and start CampusAttend on your own PC | [INSTALL.md](INSTALL.md) |
| **User Guide** | Learn how Students punch attendance, Teachers run sessions, Admins manage students, and Gate Kiosks operate | [USER-GUIDE.md](USER-GUIDE.md) |
| **Developer Guide** | Understand project folders, PHP OOP classes, database tables, and how class/gate QR codes work | [DEVELOPER.md](DEVELOPER.md) |
| **Deployment Guide** | Host the React frontend on Vercel and connect `/api` to a live PHP + MySQL backend | [DEPLOY.md](DEPLOY.md) |
| **Security Guide** | Review login rate limits, CSRF protection, cookies, role checks, and QR safeguards | [SECURITY.md](SECURITY.md) |
| **Troubleshooting** | Fix common database, login, camera, session timeout, or deployment errors | [TROUBLESHOOTING.md](TROUBLESHOOTING.md) |

---

## Plain-English Technical Glossary

- **`localhost` / `127.0.0.1`**: Your own computer talking to itself. Software running at `127.0.0.1:8080` is only reachable on that machine unless shared over a network.
- **Frontend (`frontend/`)**: The visual web app running in the browser (buttons, forms, QR scanner, tables) built with React and TypeScript.
- **Backend (`backend/`)**: The server code written in PHP that checks rules, talks to the database, and never lets a browser bypass permissions.
- **API (`/api/...`)**: Web addresses that the React frontend calls to send or receive data (for example `/api/auth/login.php` or `/api/gate/punch.php`) using JSON messages.
- **Database (MySQL)**: The structured storage engine where users, students, subjects, class attendance records, gate entry/exit logs, and audit trails are permanently saved.
- **Migration (`backend/sql/*.sql`)**: Numbered SQL scripts (`001` through `005`) that safely add new tables or columns to an existing database without deleting prior data.
- **Environment Variable (`backend/.env`)**: A private configuration file holding database credentials and signing secrets (`APP_SECRET`) so sensitive values never live inside source code or GitHub.
- **Cookie & Session (`CAMPUSATTEND_SID`)**: A secure ticket stored in your browser after signing in so the server remembers who you are across page loads without storing your password in JavaScript.
- **CSRF Token (`X-CSRF-Token`)**: An anti-forgery verification code sent with state-changing requests (`POST`) to ensure the request came from CampusAttend itself rather than a malicious external site.
- **TOTP (Time-based One-Time Password)**: A short numeric code generated from a server secret and the current 30-second time slice in India Standard Time (`+05:30`), used for both rotating Gate QRs and optional punch OTP verification.
- **Reverse Proxy (`vite.config.ts` / `vercel.json`)**: A rule that forwards `/api/...` requests from the frontend web address directly to the backend server, keeping login cookies same-origin.
- **Kiosk Mode (`/gate`)**: A dedicated full-screen display mode locked to only showing the rotating campus gate QR code with zero admin menus or buttons.
