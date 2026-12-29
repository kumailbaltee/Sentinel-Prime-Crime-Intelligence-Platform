# Sentinel Prime - Crime Intelligence Platform

**An integrated crime intelligence, investigation management and decision-support platform for academic study.**

Final Year Project - Department of Computer Science
Faculty of Computing and Engineering Sciences, SZABIST University, Islamabad
Session: Spring 2026

---

## Project Introduction

Crime intelligence is often spread across disconnected registers, spreadsheets,
case files and paper evidence logs. Sentinel Prime brings those workflows into
one secure web platform so that investigators, analysts and command staff can
work from the same information.

The system combines identity and access management, crime forecasting, threat
intelligence analysis, criminal behaviour profiling, a criminal registry, case
and FIR management, a digital evidence vault with chain of custody, field
operations, personnel and resource management, encrypted inter-agency
communication, emergency response and a command intelligence dashboard.

It is intended for academic demonstration and research. It is **not** an
officially deployed law-enforcement system and contains no real police,
investigation or citizen records.

---

## Academic Project Information

- This is a **university Final Year Project (FYP)**.
- It was developed by a **team of three Computer Science students** at
  SZABIST University, Islamabad (Faculty of Computing and Engineering Sciences,
  Spring 2026).
- The project is an **academic software engineering project** that demonstrates
  crime intelligence, investigation support, secure access management and
  integrated information systems.
- Supervisor: **Mr. Sheikh Abdul Wahab**
- No open-source licence has been added. The project is for academic and
  educational use; contact the authors before reusing or redistributing it.

---

## Team Members

| # | Student | Roll No. | Modules documented in project docs |
|---|---------|----------|--------------------------------------|
| 1 | Hamza Ali Raza | 2212389 | Module 1 Secure Access, Module 4 Behaviour Profiler, Module 7 Digital Evidence Vault |
| 2 | Kumail Abbas Saleem | 2212392 | Module 2 Crime Forecast, Module 5 Intelligence Registry, Module 8 Field Operations |
| 3 | M. Hassan Khalid | 2212403 | Module 3 Threat Intelligence, Module 6 Case & Investigation Management, Module 9 Personnel & Resource Management |

Modules 10-12 (Secure Inter-Agency Communication, Emergency Response and Command
Intelligence Dashboard) were completed as final integration work on top of the
earlier modules. Per-module notes are in [`docs/MODULE_STATUS.md`](docs/MODULE_STATUS.md).

---

## Project Objectives

- Provide a centralised, role-controlled workspace for crime intelligence data.
- Support crime analysis and short-term crime risk forecasting with machine learning.
- Analyse intelligence reports for threat level, entities and summaries.
- Support criminal behaviour profiling, risk scoring, association networks and watchlists.
- Manage FIRs, cases, investigation tasks, milestones, witnesses and accused persons.
- Store digital evidence with integrity hashes and a chain-of-custody ledger.
- Coordinate field missions, deployments, live officer locations and encrypted field messages.
- Manage officer profiles, duty rosters, resources and equipment/vehicle allocations.
- Provide encrypted secure communication channels for inter-agency coordination.
- Support emergency SOS alerts, live location updates, notifications and response tracking.
- Present command-level trends, hotspots, deployment and performance data on a dashboard.

---

## Main Features and Modules

| # | Module | Implemented capability |
|---|--------|------------------------|
| 1 | **Secure Access & Identity Management** | Registration with email OTP verification, optional Google OAuth sign-in, login/logout, JWT access + refresh tokens, token blacklist, password reset, password policy and strength checks, bcrypt password hashing with transparent upgrade of legacy hashes, role-based access control (57-permission matrix), access-request approval, account lockout/unlock, audit logs, login activity, forgot/reset password. |
| 2 | **Crime Forecast Engine** | Crime risk predictions from the Flask ML service (scikit-learn models), heatmap/hotspot views, prediction history, risk alerts and SQL baseline fallback when the ML service is unavailable. Synthetic training dataset is included for reproducible model training. |
| 3 | **Threat Intelligence Analyzer** | Intelligence report submission, threat-level classification (DistilBERT / Transformers), entity extraction, report summarisation, keyword analysis and report search/filtering. |
| 4 | **Criminal Behaviour Profiler** | Offender risk scoring, behavioural profiling, association/network graph (networkx + vis-network), watchlist flags and profiler metrics. |
| 5 | **Criminal Intelligence Registry** | Criminal and offender records, offences, associations, risk profiles, watchlist, timeline and search/filtering in the intelligence registry. |
| 6 | **Case & Investigation Management** | Case/FIR creation and management, FIR compliance fields, case timeline, assigned officers, linked criminals, milestones, tasks, witnesses, accused persons, status tracking and printable case records. |
| 7 | **Digital Evidence Vault** | Evidence upload and storage, evidence metadata, SHA-256 integrity hashes, case-evidence linking, chain-of-custody entries, verification and access control. Uploaded files stay on local storage and are not committed to Git. |
| 8 | **Field Operations Command Center** | Missions, deployments, officer location tracking, operation reports, field messages and a field radio; message bodies are sealed with AES-256-CBC before storage. |
| 9 | **Personnel & Resource Management** | Officer profiles and service records, duty roster and shift scheduling with overlap validation, equipment and vehicle inventory, allocation and return ledger, and factual personnel/resource metrics. |
| 10 | **Secure Inter-Agency Communication** | Direct, group and inter-agency channels, AES-256-CBC encrypted message bodies, delivery/read receipts, hashed attachments, channel membership management and emergency broadcasts. |
| 11 | **Emergency Response & Alert System** | One-click SOS alerts, status lifecycle (Active -> Acknowledged -> Responding -> Resolved), live browser geolocation updates, dashboard/email/SMS-webhook notification ledger and response-time tracking. |
| 12 | **Command Intelligence Dashboard** | Role-aware overview of crime trends, hotspots, cases, officer deployment, operations, performance and coverage; integrates data from the other modules and produces a real PDF analytical report. |

Additional cross-cutting features: role-specific workspaces (Admin, Commander,
Analyst, Officer), real-time Socket.IO notifications, audit logging, PDF export
and a responsive React interface.

---

## Technologies Used

Actual versions are declared in `apps/server/package.json`,
`apps/client/package.json` and `apps/ml-service/requirements.txt`.

| Layer | Technologies |
|-------|--------------|
| **Frontend** | React 19, React Router 7, Tailwind CSS 3, Chart.js / react-chartjs-2, Recharts, Leaflet / react-leaflet, vis-network, `@hello-pangea/dnd`, `@react-oauth/google`, Axios, Socket.IO client, Lucide icons, Create React App (`react-scripts` 5) |
| **Backend** | Node.js, Express 4, Socket.IO, `pg` (PostgreSQL), `ioredis`, JSON Web Tokens (`jsonwebtoken`), bcrypt, Node `crypto` (AES-256-CBC, SHA-256), Multer, Nodemailer, `google-auth-library`, PDFKit, Axios, dotenv, UUID |
| **ML service** | Python 3, Flask 3, Flask-CORS, scikit-learn (Random Forest, Logistic Regression), pandas, NumPy, joblib, NLTK, NetworkX, HuggingFace Transformers (DistilBERT), PyTorch, python-dotenv |
| **Databases / infrastructure** | PostgreSQL (16 in Docker Compose; tested locally on PostgreSQL 18) with 49 tables, Redis (sessions, OTPs, caching/pub-sub), Docker / Docker Compose / Nginx (optional containerised deployment) |
| **Tooling** | Git, npm, VS Code tasks/launch configs, Postman, Windows batch/PowerShell helper scripts |

---

## System Architecture

```
+--------------------------+        HTTPS / REST + WebSocket        +---------------------------+
|  React client (port 3000)| <------------------------------------> |  Express API (port 5000)  |
|  pages, role workspaces  |                                        |  JWT auth, RBAC, Socket.IO|
+--------------------------+                                        +-------------+-------------+
                                                                                  |        |
                                       +------------------------------------------+        |
                                       |                                                   |
                                       v                                                   v
                             +-------------------+                             +-----------------------+
                             | PostgreSQL        |                             | Redis                 |
                             | 49 tables, schema |                             | tokens, OTP, pub/sub  |
                             | + migrations      |                             +-----------------------+
                             +-------------------+
                                                                                  |
                                                                                  v
                                                                     +---------------------------+
                                                                     | Flask ML service (8000)   |
                                                                     | forecast, threat, profile |
                                                                     +---------------------------+
```

- **Frontend (`apps/client`)**: React single-page app with public landing/auth
  pages and protected role-based workspaces.
- **Backend (`apps/server`)**: Express REST API under `/api` plus Socket.IO
  real-time events. Enforces JWT authentication, the 57-permission RBAC matrix,
  access-request approval, OTP verification and audit logging. Sensitive
  configuration fails closed (JWT/AES/ML keys must be provided through `.env`).
- **Database (`database/`)**: `schema.sql` defines the complete current schema
  (49 tables); `seed.sql` contains only structural reference data (roles and
  permissions). `database/migrations/002`-`008` upgrade older databases.
- **ML service (`apps/ml-service`)**: Flask service protected by the
  `x-api-key` header. Crime forecast and behaviour profiler models are trained
  locally with scikit-learn; the threat analyzer uses a HuggingFace DistilBERT
  base model (or an optional fine-tuned copy). Trained artefacts are ignored by
  Git and restored with the training scripts.
- **Storage**: Evidence files and communication attachments are kept on local
  disk (`apps/server/storage/`), not in PostgreSQL or Git.
- **Optional containers**: `docker-compose.yml` orchestrates client, server,
  ML service, PostgreSQL, Redis and Nginx.
- **Legacy folders**: `legacy/` and `microservices/` preserve the earlier
  prototype/microservice work for reference. The running application uses
  `apps/server`, `apps/client` and `apps/ml-service`.

For component-level detail see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

---

## Repository Structure

```
sentinel-prime-crime-intelligence-platform/
|-- apps/
|   |-- client/            React frontend
|   |-- server/            Express API server
|   `-- ml-service/        Flask ML service and model training scripts
|-- database/
|   |-- schema.sql         Complete current schema (49 tables)
|   |-- seed.sql           Roles + permissions reference data only
|   `-- migrations/        002-008 incremental upgrades for older databases
|-- docs/                  Architecture, module status, audit and recovery docs
|-- legacy/                Earlier prototype code (reference only)
|-- microservices/         Earlier per-module microservice prototypes (reference only)
|-- scripts/               Setup, run, environment-init and DB migration helpers
|-- tests/e2e/             End-to-end feature suites
|-- tools/                 Local helper tools (Windows Redis binaries)
|-- docker-compose.yml     Optional containerised stack
|-- nginx.conf             Reverse proxy configuration for Compose
`-- package.json           Convenience scripts
```

---

## Installation and Setup

These steps assume a clean machine. Full backup/recovery procedures for moving
the project to a new laptop are in
[`docs/SETUP_AND_RECOVERY.md`](docs/SETUP_AND_RECOVERY.md).

### Prerequisites

| Software | Version / notes |
|----------|-----------------|
| Git | Any recent version |
| Node.js + npm | Node.js 18+ (tested on v22.12), npm 9+ |
| Python + pip | Python 3.10+ (tested on 3.13); create a virtual environment |
| PostgreSQL | 14+ (tested on 18; Compose uses 16). `psql` on PATH or known install path |
| Redis | 6+ server. On Windows either use Docker, install Redis, or use the bundled `tools/redis/redis-server.exe` (start it from `tools/redis`). Linux/macOS: install redis-server |
| Docker Desktop | Optional, only for the Docker Compose workflow |
| Internet access | Needed for npm/pip installs; the threat analyzer also downloads the DistilBERT base model on first use unless a fine-tuned copy exists |

> Python ML packages (PyTorch/Transformers) are large. On CPU-only laptops the
> first install and the first model download take several minutes.

### 1. Clone the repository

```bash
git clone https://github.com/kumailbaltee/Sentinel-Prime-Crime-Intelligence-Platform.git
cd Sentinel-Prime-Crime-Intelligence-Platform
```

### 2. Install dependencies

```bash
# API server
npm --prefix apps/server install

# React client
npm --prefix apps/client install

# ML service (use a virtual environment where possible)
python -m venv .venv
# Windows:  .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r apps/ml-service/requirements.txt
```

### 3. Create the PostgreSQL database

Create an empty database (for example `sentinel_prime`) using pgAdmin or `psql`,
then load the complete schema and the reference seed:

```bash
createdb -U postgres -h localhost sentinel_prime
psql -U postgres -h localhost -d sentinel_prime -f database/schema.sql
psql -U postgres -h localhost -d sentinel_prime -f database/seed.sql
```

- `database/schema.sql` already creates **all 49 tables** for Modules 1-12.
- `database/seed.sql` loads only the four roles and the permission matrix. No
  users, cases, evidence or other operational records are shipped.
- `database/migrations/002`-`008` are **only** needed to upgrade a database
  created from an older revision. They are idempotent and can be applied with
  `npm run db:migrate` (reads `apps/server/.env`). Do not run them as a
  replacement for `schema.sql` on a fresh empty database.

### 4. Configure environment files

The safe templates are `apps/server/.env.example` and `apps/client/.env.example`.
Real `.env` files are ignored by Git and must never be committed.

**Recommended (generates fresh random secrets and prompts for your DB password):**

```bash
node scripts/init-env.js
```

Options: `node scripts/init-env.js --demo` also sets `OTP_CONSOLE_ONLY=true` for
local demonstrations; `--force` regenerates existing `.env` files.

**Manual alternative:**

```bash
cp apps/server/.env.example apps/server/.env
cp apps/client/.env.example apps/client/.env
```

Then edit `apps/server/.env` and set at least:

| Variable | Purpose |
|----------|---------|
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | PostgreSQL connection |
| `REDIS_URL` | Redis connection (default `redis://localhost:6379`) |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | Long random strings, e.g. `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `AES_SECRET_KEY` | **Exactly 32 characters**, e.g. `node -e "console.log(require('crypto').randomBytes(16).toString('hex'))"` |
| `ML_API_KEY` | Shared secret between API and ML service (any long random string) |
| `ML_SERVICE_URL` | Default `http://127.0.0.1:8000` |
| `EMAIL_USER`, `EMAIL_PASS` | Optional Gmail address + Google App Password for real OTP email; leave empty to use console OTP (`OTP_CONSOLE_ONLY=true`) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional Google OAuth Web client (same client ID goes in `apps/client/.env` as `REACT_APP_GOOGLE_CLIENT_ID`) |
| `VAULT_STORAGE_PATH` | Optional evidence storage location; defaults to `apps/server/storage/vault` |

`apps/ml-service/app.py` loads `ML_API_KEY` from `apps/server/.env`
automatically (an optional `apps/ml-service/.env` can override it). Use the same
key in both services. The server and ML service both refuse to start/operate
with missing security keys rather than falling back to built-in secrets.

### 5. Train / prepare ML model artefacts

Trained model files (`*.pkl`, `saved_model/`) are deliberately ignored by Git.
Prepare them once after cloning:

```bash
# Crime forecast model (synthetic CSV dataset is included; regenerate if desired)
python apps/ml-service/models/crime_forecast/generate_data.py
python apps/ml-service/models/crime_forecast/train.py

# Behaviour profiler model
python apps/ml-service/models/behavior_profiler/generate_data.py
python apps/ml-service/models/behavior_profiler/train.py
```

The threat analyzer loads `distilbert-base-uncased` from HuggingFace on first
use (internet required) unless you optionally fine-tune a local copy:

```bash
python apps/ml-service/models/threat_analyzer/generate_data.py
python apps/ml-service/models/threat_analyzer/train.py   # optional, CPU training is slow
```

Training writes ignored artefacts inside `apps/ml-service/models/`. The
included CSV files are synthetic academic datasets and contain no real people.

### 6. Start the services

Start in this order (three terminals), or use the all-in-one helpers below:

```bash
# Terminal 1 - Redis (skip if Redis is already running as a service)
# Windows bundled binary:
tools\redis\redis-server.exe --port 6379
# Linux/macOS: redis-server

# Terminal 2 - ML service (loads ML_API_KEY from apps/server/.env)
python apps/ml-service/app.py

# Terminal 3 - API server
npm --prefix apps/server start        # or: npm run dev:server (nodemon)

# Terminal 4 - React client
npm --prefix apps/client start
```

All-in-one options (from repository root):

- `npm run dev:all` - starts Redis (if bundled binary exists), ML, API and client in one terminal with prefixed logs.
- Windows convenience scripts: `scripts\setup.bat` (first-time setup), `scripts\run.bat`, `scripts\START.bat`, `scripts\DEMO.bat` (console OTP demo mode), `scripts\stop.bat`.
- VS Code: open the folder or `sentinel-prime.code-workspace` and run the tasks in `.vscode/tasks.json`.

URLs:

- Client: <http://localhost:3000>
- API health: <http://localhost:5000/health>
- ML health: <http://localhost:8000/health> (with header `x-api-key: <ML_API_KEY>`)

### 7. Create the first administrator

The database ships with **no accounts**. Register through the UI at
<http://localhost:3000/register>. When no administrator exists, the first
registered account can bootstrap the Admin role (subject to
`FIRST_ADMIN_REGISTRATION`, enabled by default). Other registrations create
access requests that an administrator approves from the Access Requests screen;
self-registered accounts cannot grant themselves privileged roles.

Alternatively create an administrator directly:

```bash
node apps/server/create-admin.js --email you@example.com --name "Your Name" --password "YourStrongPassword1!"
```

Use your own real email and a strong password; never reuse credentials from
examples or old archives.

### 8. Verify the installation

```bash
# API and ML health
curl http://localhost:5000/health
curl -H "x-api-key: <your ML_API_KEY>" http://localhost:8000/health
```

Optional automated end-to-end suite (requires PostgreSQL, Redis, API and ML
service running, and `apps/server/.env` configured):

```bash
npm test
```

The suites create temporary accounts with `@sentinel.test` addresses and clean
up after themselves; see [`tests/e2e/README.md`](tests/e2e/README.md). The
default suite covers the core authentication, RBAC, cases, evidence, field
operations, personnel/resources and access-request features. Modules 10-12
were verified during the final integration pass; their dedicated script is not
part of the default `npm test` chain.

### 9. Optional: Docker Compose

```bash
cp .env.example .env     # then fill in JWT_SECRET, JWT_REFRESH_SECRET, AES_SECRET_KEY, ML_API_KEY
docker compose up -d --build
```

Compose starts client (`http://localhost:3000`), API (`http://localhost:5000`),
ML (`http://localhost:8000`), PostgreSQL (schema/seed auto-loaded on first
initialisation), Redis and Nginx (`http://localhost`). The vault and database
use named volumes so data survives container restarts. Secrets are required
from the root `.env`; the Compose file has no built-in production defaults for
JWT/AES/ML keys.

---

## Configuration Reference (safe placeholders only)

### `apps/server/.env`

```ini
PORT=5000
FRONTEND_URL=http://localhost:3000
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your-postgres-password
DB_NAME=sentinel_prime
REDIS_URL=redis://localhost:6379
JWT_SECRET=replace-with-random-hex
JWT_REFRESH_SECRET=replace-with-random-hex
AES_SECRET_KEY=replace-with-32-character-key
EMAIL_USER=optional-sender@gmail.com
EMAIL_PASS=optional-16-character-app-password
OTP_CONSOLE_ONLY=false
ML_SERVICE_URL=http://127.0.0.1:8000
ML_API_KEY=replace-with-shared-ml-key
GOOGLE_CLIENT_ID=optional-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=optional-google-client-secret
VAULT_STORAGE_PATH=
```

Optional extras documented in `apps/server/.env.example`: fallback email
transport (`EMAIL_FALLBACK_*`), `ALLOWED_SELF_REGISTER_ROLES`,
`FIRST_ADMIN_REGISTRATION`, and emergency notification settings
(`EMERGENCY_CHANNELS`, `EMERGENCY_DISPATCH_ENABLED`,
`EMERGENCY_SMS_WEBHOOK_URL`).

### `apps/client/.env`

```ini
BROWSER=none
REACT_APP_API_URL=http://localhost:5000/api
REACT_APP_GOOGLE_CLIENT_ID=
FAST_REFRESH=true
GENERATE_SOURCEMAP=false
```

### Root `.env` (Docker Compose only)

```ini
DB_PASSWORD=choose-a-strong-local-password
JWT_SECRET=replace-with-random-hex
JWT_REFRESH_SECRET=replace-with-random-hex
AES_SECRET_KEY=replace-with-32-character-key
ML_API_KEY=replace-with-shared-ml-key
EMAIL_USER=
EMAIL_PASS=
```

Never place real values in `.env.example` files or documentation.

---

## Recovery and Backup

Code on GitHub is only one part of a complete backup. To recover the project on
another laptop you need:

1. **Source code and docs** - cloned from this repository (includes schema,
   seed and synthetic ML datasets).
2. **Local `.env` files** - keep a secure backup (password manager/encrypted
   USB) of `apps/server/.env` and `apps/client/.env`. They are intentionally
   excluded from Git.
3. **Database data (optional)** - for your own FYP data, take a `pg_dump`
   backup outside the repository; restore it with `psql` if needed.
4. **Evidence vault files (optional)** - copy `apps/server/storage/` if you
   need previously uploaded evidence/attachments; these are not in Git.
5. **ML models** - retrain with the commands above, or copy the ignored model
   artefacts separately if you need the exact same trained files offline.

Step-by-step backup, restore and new-laptop recovery instructions are in
[`docs/SETUP_AND_RECOVERY.md`](docs/SETUP_AND_RECOVERY.md).

---

## Security and Privacy

- **No secrets in the repository.** Real `.env` files, private keys, database
  dumps/backups, runtime Redis dumps, uploaded evidence and trained model
  binaries are excluded via `.gitignore`. Safe templates contain placeholders
  only.
- **Secrets management.** Passwords, JWT keys, AES keys, ML API key, Google
  OAuth credentials and SMTP app passwords must be supplied through local
  environment files. JWT, AES and ML authentication fail closed when keys are
  missing; no built-in fallback secrets remain in the application code.
- **Authentication and authorization.** JWT access/refresh tokens with
  blacklist/revocation, bcrypt password hashing (with transparent upgrade of
  legacy SHA-256 hashes), email OTP verification, password policy, account
  lockout, optional Google OAuth ID-token verification, 57-permission RBAC and
  administrator approval for access requests.
- **Data protection.** Field/communication message bodies and emergency
  details use AES-256-CBC sealing where implemented; evidence and attachments
  use hashes and chain-of-custody/audit records; responses avoid returning
  password hashes or tokens.
- **Rotation advice.** If an older archive or the previous remote history of
  this project contained real credentials (database password, JWT/AES/ML keys,
  Gmail app password or Google OAuth secret), consider those values exposed and
  rotate them before using this repository. Current files and the rewritten
  history of this repository contain placeholders only.
- **Privacy of records.** The public repository ships no real users, cases,
  evidence or confidential investigation data. Uploaded evidence, logs and
  database dumps are local-only and must be backed up privately.

---

## Academic Purpose and Limitations

- This software is developed **for academic and educational purposes** as a
  university Final Year Project. It is not an officially deployed law
  enforcement system, operational police database, or certified forensic
  product.
- ML models are trained on **synthetic academic datasets** and predictions are
  for demonstration, not operational policing decisions. The threat analyzer
  downloads a public HuggingFace model on first use and may be slow on CPU;
  optional fine-tuning requires additional time/resources.
- Live Google OAuth sign-in requires your own Google Cloud OAuth Web client ID
  and authorised JavaScript origin (`http://localhost:3000`); without those
  values the Google button is hidden and email/password authentication works.
- Real email OTP delivery requires a configured mail account/app password; use
  `OTP_CONSOLE_ONLY=true` only for local demonstrations.
- Docker Compose, SMTP/SMS providers and email deliverability depend on the
  host environment and external services.
- `legacy/` and `microservices/` are retained historical prototypes; they are
  not required to run Sentinel Prime.

---

## Documentation

| Document | Contents |
|----------|----------|
| [`docs/SETUP_AND_RECOVERY.md`](docs/SETUP_AND_RECOVERY.md) | Complete setup, backup, restore and new-laptop recovery guide |
| [`docs/MIGRATION_GUIDE.md`](docs/MIGRATION_GUIDE.md) | Upgrading an older database copy with migrations 002-008 |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System architecture, modules, data model and API overview |
| [`docs/MODULE_STATUS.md`](docs/MODULE_STATUS.md) | Module-by-module implementation status |
| [`docs/IMPLEMENTATION_AUDIT_REPORT.md`](docs/IMPLEMENTATION_AUDIT_REPORT.md) | Historical baseline audit report (June 2026) |
| [`tests/e2e/README.md`](tests/e2e/README.md) | Automated test suites and how to run them |

---

## For Team Members

The repository owner is `kumailbaltee`. To work on the project on your own
laptop:

1. Ask the owner for access (or fork the repository to your own account).
2. Clone the repository:
   ```bash
   git clone https://github.com/kumailbaltee/Sentinel-Prime-Crime-Intelligence-Platform.git
   cd Sentinel-Prime-Crime-Intelligence-Platform
   ```
3. Install dependencies and configure your local environment as described in
   [Installation and Setup](#installation-and-setup) above (`node scripts/init-env.js`
   creates your own local `.env` files and generates fresh secrets).
4. Set up PostgreSQL with `database/schema.sql` and `database/seed.sql`, train
   the ML models, start Redis, ML, API and client.
5. To contribute, create a feature branch and open a pull request:
   ```bash
   git checkout -b feature/your-change
   # make and test your changes
   git add .
   git commit -m "Describe your change"
   git push -u origin feature/your-change
   ```
   Do not commit `.env`, database dumps, evidence uploads or trained binaries.
6. Never share passwords or secrets in Git, chat or screenshots; share local
   configuration privately.

---

## Acknowledgement

Sentinel Prime was developed as an academic Final Year Project at SZABIST
University, Islamabad, under the supervision of Mr. Sheikh Abdul Wahab.
