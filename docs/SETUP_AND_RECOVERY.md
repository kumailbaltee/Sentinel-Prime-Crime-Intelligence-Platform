# Sentinel Prime - Setup, Backup and Recovery Guide

This guide explains how to configure Sentinel Prime on a brand-new laptop and
how to back up and restore everything that is not stored in the public GitHub
repository. It is written so the project can be recovered if the original
laptop is lost, damaged or formatted.

> **Repository:** <https://github.com/kumailbaltee/Sentinel-Prime-Crime-Intelligence-Platform>
> **Visibility:** Public | **Default branch:** `main`

---

## 1. What Is in GitHub and What Must Be Backed Up Separately

| Item | In GitHub? | Where / how to keep a backup |
|------|-----------|-------------------------------|
| Application source code (frontend, backend, ML service) | Yes | Public repository |
| Database schema (`database/schema.sql`) | Yes | Public repository |
| Reference seed (`database/seed.sql`: roles + permissions) | Yes | Public repository |
| Incremental migrations (`database/migrations/002`-`008`) | Yes | Public repository |
| Synthetic ML training datasets (`*.csv`) and training scripts | Yes | Public repository |
| Documentation and e2e tests | Yes | Public repository |
| **Real `.env` files** (`apps/server/.env`, `apps/client/.env`, optional `apps/ml-service/.env`, root `.env` for Docker) | **No - intentionally ignored** | Password manager or encrypted USB, never in Git/chat/screenshots |
| **PostgreSQL data** (your users, cases, intelligence, audit records, etc.) | **No** | Periodic `pg_dump` stored outside the repository |
| **Evidence vault and communication attachments** (`apps/server/storage/`) | **No** | Private copy outside the repository |
| **Trained model artefacts** (`apps/ml-service/models/**/*.pkl`, `saved_model/`) | **No - regenerate or copy separately** | Retrain with scripts (requires internet for DistilBERT base) or copy ignored artefacts privately |
| Redis `dump.rdb`, logs, `node_modules`, build output | **No - ignored/generated** | No backup needed |

The public repository contains **no real users, passwords, tokens, private keys,
database dumps, evidence files or confidential records**.

---

## 2. Required Software on a New Laptop

Install these before restoring:

1. **Git** - <https://git-scm.com/downloads>
2. **Node.js 18+ and npm** (tested on Node.js v22.12) - <https://nodejs.org/>
3. **Python 3.10+** (tested on 3.13) with pip - <https://www.python.org/downloads/>
   - On Windows tick **"Add Python to PATH"** during installation.
4. **PostgreSQL 14+** (tested on 18, Docker uses 16) - <https://www.postgresql.org/download/>
   - Keep the default port `5432` (or remember the port you choose).
   - Remember the password you set for the `postgres` user; it goes only in
     your local `apps/server/.env`.
5. **Redis 6+**
   - Windows: Docker Desktop with Redis, a native Redis service, or the bundled
     `tools/redis/redis-server.exe` helper.
   - Linux/macOS: install `redis-server` through your package manager.
6. **Docker Desktop** (optional) - only if you prefer the Compose workflow.
7. **VS Code** (optional) - open the project folder or `sentinel-prime.code-workspace`.

An internet connection is required to download npm/pip packages and the
`distilbert-base-uncased` model weights on first use (unless you restore a
fine-tuned `saved_model/` copy).

---

## 3. Creating a Backup on the Current Laptop

Run these steps before formatting or moving to a new laptop. Replace paths with
your own secure locations; never copy backups into the Git working tree.

### 3.1 Back up the database

```bash
# Custom-format dump (recommended; requires pg_dump on PATH)
pg_dump -U postgres -h localhost -F c -f sentinel_prime_backup_YYYYMMDD.dump sentinel_prime
```

### 3.2 Back up the evidence vault and attachments

Copy the contents of `apps/server/storage/` (or the directory set by
`VAULT_STORAGE_PATH` in `apps/server/.env`) to an encrypted/private drive.
This folder contains uploaded evidence/attachments and is ignored by Git.

### 3.3 Back up environment files securely

Copy these files to a password manager / encrypted USB, **not** to a public
location:

- `apps/server/.env`
- `apps/client/.env` (not secret, but saves reconfiguration)
- `apps/ml-service/.env` if you created one
- root `.env` if you used Docker Compose

If you do not have the `.env` contents, you can recreate them on the new laptop
with `node scripts/init-env.js`; you will need your own DB password, email app
password, Google OAuth client credentials (if used) and other service settings.
Old exposed credentials should be rotated rather than copied blindly.

### 3.4 Optional: back up trained models

If you want to avoid retraining or downloading HuggingFace weights on the new
laptop, privately copy:

- `apps/ml-service/models/crime_forecast/model.pkl` and `encoders.pkl`
- `apps/ml-service/models/behavior_profiler/profiler_model.pkl` and `profiler_encoders.pkl`
- `apps/ml-service/models/threat_analyzer/saved_model/` if you fine-tuned one

These artefacts are ignored by Git and are not required if you retrain.

---

## 4. Restoring on a New Laptop (Fresh Clone)

### Step 1 - Clone the public repository

```bash
git clone https://github.com/kumailbaltee/Sentinel-Prime-Crime-Intelligence-Platform.git
cd Sentinel-Prime-Crime-Intelligence-Platform
```

Verify the remote is your repository and not any other account:

```bash
git remote -v
# origin  https://github.com/kumailbaltee/Sentinel-Prime-Crime-Intelligence-Platform.git
```

### Step 2 - Install dependencies

```bash
npm --prefix apps/server install
npm --prefix apps/client install

python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux/macOS:
source .venv/bin/activate

python -m pip install --upgrade pip
python -m pip install -r apps/ml-service/requirements.txt
```

### Step 3 - Restore or create environment files

**Option A - restore your private `.env` backup:** place the files in
`apps/server/.env`, `apps/client/.env` (and root `.env` for Docker). Update
paths or ports if they differ on the new laptop.

**Option B - create fresh local files (recommended on a new machine):**

```bash
node scripts/init-env.js
```

This generates new random `JWT_SECRET`, `JWT_REFRESH_SECRET`,
`AES_SECRET_KEY` (exactly 32 chars) and `ML_API_KEY`, copies the client
template, and asks for your PostgreSQL password. Edit `apps/server/.env` if you
want real email OTP delivery (`EMAIL_USER`, `EMAIL_PASS`) or Google sign-in
(`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and
`REACT_APP_GOOGLE_CLIENT_ID` in `apps/client/.env`). For a no-email demo set
`OTP_CONSOLE_ONLY=true`.

> Never commit `.env` files. They are listed in `.gitignore`.

### Step 4 - Set up PostgreSQL

**Option A - restore your own data dump (if you backed one up):**

```bash
createdb -U postgres -h localhost sentinel_prime
pg_restore -U postgres -h localhost -d sentinel_prime sentinel_prime_backup_YYYYMMDD.dump
```

Check for errors; then verify the schema version:

```bash
psql -U postgres -h localhost -d sentinel_prime -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';"
# expected: 49
npm run db:migrate   # safe/idempotent; applies migrations 002-008 if missing
```

**Option B - clean reproducible install with no personal data:**

```bash
createdb -U postgres -h localhost sentinel_prime
psql -U postgres -h localhost -d sentinel_prime -f database/schema.sql
psql -U postgres -h localhost -d sentinel_prime -f database/seed.sql
```

This creates all 49 tables and loads only the four roles and permission matrix.
No users or operational records are inserted.

Verify the schema:

```bash
psql -U postgres -h localhost -d sentinel_prime -c "SELECT role_name FROM user_roles ORDER BY role_name;"
# expected: Admin, Analyst, Commander, Officer
```

### Step 5 - Restore evidence files (if you had uploaded evidence)

Copy your private backup of `apps/server/storage/` back to the same relative
location (or the path set in `VAULT_STORAGE_PATH`). Make sure `apps/server/.env`
uses the same `VAULT_STORAGE_PATH` if you customised it.

### Step 6 - Prepare ML model artefacts

Either restore your private model copies into the ignored paths listed in
Section 3.4, or retrain:

```bash
python apps/ml-service/models/crime_forecast/generate_data.py
python apps/ml-service/models/crime_forecast/train.py

python apps/ml-service/models/behavior_profiler/generate_data.py
python apps/ml-service/models/behavior_profiler/train.py
```

The threat analyzer uses `distilbert-base-uncased`, downloaded automatically on
first use (internet needed). Optional fine-tuning (slow on CPU):

```bash
python apps/ml-service/models/threat_analyzer/generate_data.py
python apps/ml-service/models/threat_analyzer/train.py
```

### Step 7 - Start all services

```bash
# Terminal 1 - Redis
# Windows bundled helper:
tools\redis\redis-server.exe --port 6379
# Linux/macOS:
redis-server

# Terminal 2 - ML service (reads ML_API_KEY from apps/server/.env)
python apps/ml-service/app.py

# Terminal 3 - API server
npm --prefix apps/server start

# Terminal 4 - React client
npm --prefix apps/client start
```

Alternatively, on Windows:

- `scripts\setup.bat` - first-time dependency/schema/model setup helper
- `scripts\run.bat` or `scripts\START.bat` - start the stack
- `scripts\DEMO.bat` - console-OTP demo mode
- `scripts\stop.bat` - stop helper processes

Or run `npm run dev:all` to start Redis (if bundled binary present), ML, API
and client in one terminal.

### Step 8 - Verify the recovery

1. Open <http://localhost:3000>.
2. `curl http://localhost:5000/health` - API should return healthy/200.
3. ML health (use the key from your local `apps/server/.env`):
   ```bash
   curl -H "x-api-key: <your ML_API_KEY>" http://localhost:8000/health
   ```
4. Register or sign in. On a clean database, the first registered account can
   bootstrap the administrator role; otherwise create one with:
   ```bash
   node apps/server/create-admin.js --email you@example.com --name "Your Name" --password "YourStrongPassword1!"
   ```
5. Check the modules you need (forecast, cases, evidence vault, field
   operations, personnel/resources, communications, emergency, command
   dashboard).
6. Optionally run `npm test` (with all services running) to verify the
   automated end-to-end suites.

---

## 5. Verification Checklist for a Fresh Clone

Use this checklist to confirm the repository is self-contained:

- [ ] Clone succeeds from the public URL and `git remote -v` points to
      `kumailbaltee/Sentinel-Prime-Crime-Intelligence-Platform`.
- [ ] `database/schema.sql` creates 49 tables on an empty database.
- [ ] `database/seed.sql` loads four roles and the permission matrix only; no
      default users with known passwords exist.
- [ ] `scripts/init-env.js` generates fresh secrets locally; `.env` files stay
      untracked (`git status` clean).
- [ ] `apps/ml-service` training scripts run with the included synthetic CSVs
      and the service starts with `ML_API_KEY` from `apps/server/.env`.
- [ ] API `/health` and ML `/health` respond.
- [ ] Client loads at `http://localhost:3000` and can register/sign in.
- [ ] No `.env`, `*.rdb`, `*.pkl`, `database/backup/`, evidence uploads or
      database dumps appear in `git ls-files`.

---

## 6. Troubleshooting

| Symptom | Likely cause / fix |
|---------|--------------------|
| Server exits with missing `JWT_SECRET` / `AES_SECRET_KEY` / `ML_API_KEY` | `.env` missing or still has empty placeholders. Run `node scripts/init-env.js` or fill `apps/server/.env`. `AES_SECRET_KEY` must be **exactly 32 characters**. |
| API cannot connect to PostgreSQL | Check `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` and that the PostgreSQL service is running. |
| Redis connection errors on Windows/Node | Use `redis://127.0.0.1:6379` rather than relying on IPv6 `localhost`; ensure the Redis server/process is running on port 6379. |
| ML requests return 401 | `ML_API_KEY` in `apps/server/.env` must match the key loaded by the ML service. Restart both after changing it. |
| Forecast/profiler routes return errors after fresh clone | Train the sklearn models first (Section 4, Step 6) and confirm `*.pkl` files exist in the ignored model folders. |
| Threat analysis is slow on first call | It downloads `distilbert-base-uncased`; keep internet on for first use or restore a private fine-tuned `saved_model/`. |
| Google button missing or Google sign-in fails | Set `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `apps/server/.env` and `REACT_APP_GOOGLE_CLIENT_ID` in `apps/client/.env`; add `http://localhost:3000` as an authorised JavaScript origin in Google Cloud Console. |
| OTP email not delivered | Configure `EMAIL_USER` + Google App Password, or set `OTP_CONSOLE_ONLY=true` for local demos. Check `GET /api/auth/email-transport` after signing in as admin. |
| `psql` / `pg_dump` not found on Windows | Use the full path, e.g. `"C:\Program Files\PostgreSQL\18\bin\psql.exe"`. |
| Ports already in use | Stop conflicting services or change `PORT`/client proxy settings consistently. |
| Evidence files missing after migration | Evidence/attachments live in `apps/server/storage/` outside Git; restore that folder from your private backup. |
| Docker Compose complains about required variables | Copy root `.env.example` to `.env` and set `JWT_SECRET`, `JWT_REFRESH_SECRET`, a 32-character `AES_SECRET_KEY` and `ML_API_KEY`. |

---

## 7. Security Checklist Before Using a Restored Copy

1. Generate fresh local secrets with `node scripts/init-env.js` rather than
   reusing values that may have appeared in old archives, screenshots or chat.
2. Rotate any credential that was ever stored in an old repository, shared
   folder or legacy `.env` file (PostgreSQL password, JWT/AES keys, ML key,
   Gmail app password, Google OAuth client secret).
3. Keep `.env` files, database dumps, evidence uploads and trained models out
   of Git (`git status` should show no secrets before committing).
4. Do not invite collaborators or change repository permissions without the
   owner's approval; team members should contribute through branches and pull
   requests.
5. Never commit real case, evidence, personal or confidential data to the
   public repository.

---

## 8. Working With Git Safely

- The public repository belongs to `kumailbaltee`; the configured remote must
  always be:
  `https://github.com/kumailbaltee/Sentinel-Prime-Crime-Intelligence-Platform.git`
- Do not push to another person's repository.
- For team contributions:
  ```bash
  git checkout -b feature/your-change
  git add .
  git commit -m "Describe your change"
  git push -u origin feature/your-change
  ```
  then open a pull request. The repository owner reviews and merges; do not
  commit `.env`, backups, uploads or model binaries.
- Before every push, run:
  ```bash
  git status
  git diff --cached --name-only
  ```
  and confirm no sensitive files are staged.
