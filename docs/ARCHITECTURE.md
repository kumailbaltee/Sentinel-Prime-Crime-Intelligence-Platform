# Sentinel Prime — Architecture

> Integrated crime intelligence and investigation management platform.
> SZABIST University — Final Year Project, Spring 2026.

---

> Note: this document describes the core architecture laid down for Modules 1-8.
> Modules 9-12 (personnel/resources, secure communication, emergency response and
> command dashboard) build on the same architecture and are summarised in the
> project README and `docs/MODULE_STATUS.md`.

## 1. Architectural overview

Sentinel Prime is a **three-tier, modular monolith with an extracted AI tier**.
The API server is the single system of record; the React client consumes it
over REST and Socket.io; all machine-learning inference is delegated to Python
services that the API orchestrates.

```
┌──────────────────────────────────────────────────────────────────────────┐
│                          PRESENTATION TIER                               │
│  apps/client — React 19 + React Router 7 + Tailwind CSS                 │
│  ├─ Role-gated routes (ProtectedRoute → RoleRoute)                      │
│  ├─ Recharts (trends) · Leaflet (maps) · vis-network (link analysis)    │
│  └─ Socket.io-client (live operations, vault events, risk alerts)       │
└───────────────────────────────┬──────────────────────────────────────────┘
                                │  HTTPS / JSON / WebSocket
┌───────────────────────────────▼──────────────────────────────────────────┐
│                           APPLICATION TIER                               │
│  apps/server — Node.js + Express.js                                      │
│  ┌────────────┬────────────┬────────────┬────────────┬────────────┐    │
│  │ M1 Auth    │ M2 Forecast│ M3 Threat  │ M4 Profiler│ M5 Registry│    │
│  ├────────────┼────────────┼────────────┼────────────┼────────────┤    │
│  │ M6 Cases   │ M7 Vault   │ M8 Field Ops │ Audit   │ Dashboard  │    │
│  └────────────┴────────────┴────────────┴────────────┴────────────┘    │
│  Middleware: authMiddleware (JWT) → roleMiddleware (RBAC) → CORS         │
│  Cross-cutting: auditLogger · socketManager · encryption · otpService    │
└──────┬────────────────────┬────────────────────────┬───────────────────┘
       │                    │                        │
┌──────▼─────────┐  ┌───────▼─────────┐  ┌───────────▼──────────────┐
│  DATA TIER     │  │   AI TIER       │  │      CACHE TIER          │
│  PostgreSQL 16 │  │  Python/Flask   │  │        Redis 6           │
│  49 tables     │  │  apps/ml-service│  │  session + hot-cache +   │
│  M1-M12        │  │  + microservices│  │  pub/sub fan-out         │
│  migrations/   │  │  Scikit-learn   │  │                          │
│                │  │  NLTK / HF      │  │                          │
└────────────────┘  └─────────────────┘  └──────────────────────────┘
```

---

## 2. Repository structure and why it is shaped this way

The project previously carried **three parallel copies** of the same idea
(`sentinel-prime/`, `sentinel-prime-crime-intelligence-platform/`, and a
`backend/` + `frontend/` pair alongside a `server/` + `client/` pair). The
current tree resolves that:

| Decision | Rationale |
|----------|-----------|
| `apps/{server,client,ml-service}` | The three runnable tiers live together; the `apps/` prefix makes it obvious what is deployed. |
| `microservices/` kept separate from `apps/ml-service` | The proposal mandates per-module Flask microservices. `apps/ml-service` is the **consolidated runtime** the API actually calls on `ML_SERVICE_URL`; `microservices/` holds the **independently deployable per-module services** (module 2-6) with their own source trees, notebooks, visualisations and tests. The distinction is documented in `microservices/README.md`. |
| `legacy/` | The superseded CRA stack (`backend/` + `frontend/`) is archived, not deleted — it still holds the original `DigitalEvidenceVault.js` and the Sequelize evidence model, which were the reference for Module 7. |
| `database/` | Schema, seed, migrations and backups together — one obvious place to look for the data model. |
| `docs/` | All written documentation in one place, separated from code. |
| `scripts/`, `tools/` | Operational scripts and bundled binaries are not source; keeping them out of the top level stops them reading as application code. |

---

## 3. Module boundaries

Each module owns a coherent slice of the domain. Cross-module references are
made through **foreign keys**, never through direct table aliasing across
concerns.

| Module | Owns | Reads |
|--------|------|-------|
| 1 — Secure Access | `users`, `user_roles`, `otp_tokens`, `token_blacklist`, `audit_logs`, `login_activity` | — |
| 2 — Crime Forecast | `crime_records`, `predictions`, `risk_alerts` | `users` (FK) |
| 3 — Threat Intel | `intelligence_reports`, `report_entities` | `users`, `cases` (FK) |
| 4 — Behaviour Profiler | `offenders`, `offender_offenses`, `offender_associations`, `risk_profiles`, `watchlist`, `offender_timeline` | `users` (FK) |
| 5 — Registry | `criminals`, `arrest_records`, `conviction_records` | `users`, links to `offenders` by CNIC |
| 6 — Case Management | `cases`, `case_timeline`, `case_officers`, `case_criminals`, `case_milestones`, `case_tasks`, `case_witnesses`, `case_evidence` | `users`, `criminals`, `digital_evidence` |
| 7 — Evidence Vault | `digital_evidence`, `chain_of_custody` | `cases`, `users` |
| 8 — Field Operations | `operations_missions`, `operation_deployments`, `officer_locations`, `operation_reports`, `field_messages` | `users` |

**Module 5 ⇄ Module 4 coupling.** The registry and the profiler both describe
a person, but they hold *different* things: the registry holds the legal record
(arrests, convictions, demographics), the profiler holds the *behavioural*
record (offences, associations, risk scores). They are joined on CNIC by
design rather than merged, so that the two curricula can evolve independently
and so that a risk score is never mistaken for a conviction.

---

## 4. Request lifecycle

```
Browser
  │  Authorization: Bearer <jwt>
  ▼
CORS (origin pinned to FRONTEND_URL, credentials: true)
  ▼
express.json (5 MB body cap; evidence uploads use multipart)
  ▼
authMiddleware   → verifies JWT, sets req.user = { id, email, role, ... }
  ▼
roleMiddleware   → allowRoles('Admin','Commander', …) — exact string match
  ▼
controller       → parameterised SQL only; no string interpolation of values
  ▼
PostgreSQL (pg Pool)  |  Redis  |  ML service (axios)
  ▼
logAudit()       → every mutation writes an audit_logs row
  ▼
JSON response    → { data, total, page, totalPages } for list endpoints
```

**Authorisation model.** Access is expressed as a **permission**, not as a role
name scattered through the route files. `apps/server/config/permissions.js` is
the single source of truth: it maps each role to the permissions it holds, and
every protected route is gated with `requirePermission('...')`, which resolves
the caller's role through that matrix.

| Role | Responsibility | Permissions |
|------|----------------|-------------|
| **Admin** | User account management and the records of registered users | 10 — `users.*`, `audit.*`, `permissions.read`, `system.health` |
| **Commander** | Operational oversight, team coordination, resource monitoring | 20 — `cases.*`, `forecast.read/resolve`, `operations.*`, `vault.transfer`, … |
| **Analyst** | Crime data analysis, forecasting, threat intelligence, analytical reports | 16 — `forecast.*`, `threat.*`, `profiler.*`, `registry.write`, … |
| **Officer** | Assigned cases, field operations, operational updates | 10 — `cases.read/create/update`, `vault.upload`, `operations.report/locate`, … |

No role holds another role's permissions. In particular:

- the **Admin** holds no `cases.*`, `forecast.*`, `threat.*`, `profiler.*`,
  `registry.*`, `vault.*` or `operations.*` permission, so it cannot reach a
  single operational feature;
- the **Commander** holds no `users.*`, `audit.*` or `permissions.*`
  permission, so it does not inherit administration;
- the **Analyst** holds no `operations.*` permission, so it cannot touch field
  operations;
- the **Officer** holds no analytical or administrative permission at all.

A route that names a permission the caller's role does not hold returns
**403** with the required permission named, so the refusal is legible.

The `user_roles.permissions` column in PostgreSQL mirrors the same matrix for
display in the access-control screen. `scripts/sync-permissions.js` regenerates
the mirror and `scripts/check-permissions.js` asserts the two have not drifted;
`tests/e2e/rbac.feature.test.js` repeats the check.

**Enforcement on both sides.** The client gates its screens with the same
permission list, which the server sends with the session (`GET /api/auth/me`
returns the caller's `permissions`). The client-side check is a convenience —
the API refuses the request either way, and a hidden menu item is never what
keeps a feature closed.

**Role-scoped data.** Permissions alone are not enough; the data must be scoped
too. An Officer may only open, progress and link evidence on the cases
assigned to them, and the server refuses with 403 otherwise. Closing a case is
a command decision: the API refuses an Officer's attempt to close one even
though `cases.update` would let them progress it.

### 4.1 Account lifecycle

```
register ──▶ pending account ──▶ emailed OTP ──▶ verify-otp ──▶ verified, awaiting approval
    │               │                                                 │
    │               └── access request raised for an administrator    └── approval ──▶ session
    └── password must satisfy utils/passwordPolicy.js
```

| Stage | Endpoint | Notes |
|-------|----------|-------|
| Options | `GET /api/auth/registration-options` | **Public.** Publishes `all_roles` (the four roles), `self_register_roles` (the ones a visitor may request), `assigned_role` (the default when none is named), `requires_approval` and `first_admin_registration_available` |
| Register | `POST /api/auth/register` | Password policy enforced. The requested role is **validated on the server** against `self_register_roles`, and it is a *request*: the account is created pending and an access request is raised. A signup that names no role requests the least-privileged one. The role in the request body is never honoured on trust |
| Verify | `POST /api/auth/verify-otp` | A `register`-purpose code confirms the address. A pending account receives **no session** — it is told the request is with an administrator. An approved account receives a session |
| Resend | `POST /api/auth/resend-otp` | Purpose-scoped, 5-minute TTL, always reports success so it cannot enumerate accounts |
| Recover | `POST /api/auth/forgot-password` → `POST /api/auth/reset-password` | A single-use reset token is stored in `otp_tokens` with `purpose = 'reset'` and emailed as a link |
| Login | `POST /api/auth/login` | Lock-out after 3 failures; legacy SHA-256 digests are upgraded to bcrypt on success. A pending or refused account is refused with `ACCOUNT_PENDING_APPROVAL` / `ACCOUNT_REJECTED` |
| Review | `GET /api/admin/requests`, `POST /api/admin/requests/:id/approve`, `POST /api/admin/requests/:id/reject` | Gated by the `users.approve` permission, which only Admin holds. Approving writes the requested role to the account; refusing disables it and clears its one-time codes |

**No automatic accounts.** The `users` table ships empty and the seed file
inserts no account. A visitor may request any of the four roles at sign-up;
the role is validated on the server, recorded as a request, and granted only
by an administrator.

### The access-request workflow

```
                     ┌──────────────────────────────────────────┐
 register (role: X) ─▶ users.approval_status = 'pending'        │
                     │ users.role = 'Officer'  (least privilege) │
                     │ access_requests (requested_role = X)      │
                     └───────────────┬──────────────────────────┘
                                     │  notification to the administrators
                                     ▼
                     ┌──────────────────────────────────────────┐
                     │ Administration → Access Requests         │
                     │  Approve ─▶ users.role = X, approved      │
                     │  Refuse  ─▶ disabled, rejected            │
                     └──────────────────────────────────────────┘
```

The `role` column only ever holds a role that was actually granted. A
pending account therefore carries **no** privilege at all — the defence does
not depend on the login screen remembering to check something.

**The first administrator.** An installation with no administrator could
never be administered, because every request would be waiting for an
administrator that does not exist. The first account to ask for the Admin
role is therefore created directly as one. The rule is a single switch:

```ini
FIRST_ADMIN_REGISTRATION=false   # require npm run create:admin instead
```

With it turned off, the only way to create the first administrator is:

```bash
npm run create:admin
```

That script asks for the email, name and password, validates the password
against the policy, and creates a single already-verified account. It
hardcodes nothing and does nothing until the operator supplies the details.

The set of roles a visitor may request is configurable with
`ALLOWED_SELF_REGISTER_ROLES` (for example `Officer,Analyst`).

Two client-side details matter for this to work:

- The sign-up screen must not call an authenticated endpoint. It reads
  `GET /api/auth/registration-options`, which is public — the full permission
  matrix stays behind `authMiddleware`.
- The 401 interceptor must only clear the session when the failed request
  actually carried a token. A 401 from a public endpoint must not sign the
  visitor out or bounce them back to `/login`.

### 4.1b The landing page

`/` is a public page that introduces the platform: the eight modules, the
four roles and the approval flow. It reads nothing from the API and holds no
state. A signed-in operator is redirected to their own workspace instead, so
the page never competes with the application it introduces.

### 4.2 One-time codes and email delivery

Codes are **genuine, random and single-use**:

- `crypto.randomInt(100000, 1000000)` produces the value — `Math.random` is
  not used, so the code cannot be predicted from an observed sequence.
- The code is stored in Redis as `otp:<userId>` with the value
  `<purpose>:<code>` and a 300-second TTL, then deleted the moment it is
  verified.
- The purpose prefix prevents a registration code from being replayed as a
  login code (and the reverse).
- `sendOTPEmail` delivers the code over Gmail using the configured App
  Password. The code is also echoed to the server console as an operational
  fallback, and `GET /api/auth/email-transport` reports whether the transport
  is configured and reachable — a mail outage is therefore visible in the UI
  rather than silent.

`OTP_CONSOLE_ONLY=true` is the only switch that re-enables the fixed
development code, and it is off by default.

### 4.3 Login anomaly detection

`GET /api/audit/anomalies` scores each recent attempt against four rules and
explains every finding:

| Rule | Signal | Severity |
|------|--------|----------|
| `new_ip` | The address has never been used by this account before | medium |
| `off_hours` | The attempt falls outside the 06:00-22:00 duty window | low |
| `failed_burst` | Three or more failures from one address in 15 minutes | high |
| `impossible_travel` | Two sign-ins from different addresses within 15 minutes | high |

---

## 5. Module 7 — Digital Evidence Vault design

This is the most legally significant module, so its design is spelled out.

### 5.1 Acquisition

1. `POST /api/vault/upload` — multipart upload (100 MB cap, 1 file).
2. Multer writes to `apps/server/storage/vault/` with a non-guessable name.
3. The file is read once and hashed with **SHA-256**.
4. The catalogue row is inserted with the hash, size, MIME type and an
   auto-generated evidence number (`DEV-<year>-<seq>`).
5. The first `chain_of_custody` row is written (`SECURED_IN_VAULT`) with the
   hash at the point of acquisition.
6. If a case was supplied, `case_evidence` links the item to the case.

### 5.2 Integrity

`POST /api/vault/:id/verify` re-reads the file from disk, recomputes SHA-256
and compares it to the sealed hash. The result — pass **or** fail — is written
to the custody ledger. A failure also emits a `vault_event` of type
`INTEGRITY_BREACH` to the command room.

### 5.3 Chain of custody

`chain_of_custody` is **append-only**: there is no update or delete path in
the controller. It records `action_type`, the transferring officer, the
recipient, the location, the reason, the hash at the time of the event and
free-text notes. A custody status change on the catalogue row and the ledger
entry are written in the same request.

### 5.4 Versioning

`POST /api/vault/:id/new-version` creates a **child row** in
`digital_evidence` with `parent_evidence_id` set and `version` incremented.
The original is never overwritten. The catalogue list only shows rows where
`parent_evidence_id IS NULL`, so the current head of each chain is what
surfaces.

### 5.5 Path-traversal defence

`storage.resolveVaultPath()` resolves the stored relative path and refuses
anything that escapes the vault root — a tampered database row cannot be used
to read arbitrary files from disk.

### 5.6 Forensic certificate

`GET /api/vault/:id/report` renders a plain-text **chain-of-custody
certificate**: identifiers, the sealed hash, the acquisition record and the
full chronological ledger. This is the artefact intended for legal submission.

---

## 6. Module 8 — Field Operations Command Center design

### 6.1 Mission lifecycle

```
planned ──activate──▶ active ──complete──▶ completed
   │                      │
   └──────cancel─────────┴──▶ cancelled
```

Status transitions are validated server-side against the allowed set, and
`actual_start` / `actual_end` are stamped automatically on the transitions
into `active` and `completed`.

### 6.2 Live telemetry

- Positions are written to `officer_locations` (append-only, indexed on
  `recorded_at DESC`).
- `GET /api/operations/locations` returns the **most recent position per
  officer** using `DISTINCT ON (officer_id)`.
- `POST /api/operations/locations` persists a ping and broadcasts it over
  Socket.io to the mission room (`ops:<missionId>`) and the command room.
- The client subscribes with `join:mission` / `join:command` and renders
  officers as Leaflet circle markers and missions as outlined markers.

### 6.3 Officer scoping

An `Officer` only sees missions they are deployed to — the filter is applied
in SQL via an `EXISTS` sub-query on `operation_deployments`, not in the
client. An officer who reports a location is attributed from the JWT, never
from the request body.

### 6.4 Post-mission reporting

`operation_reports` captures the summary, incident/arrest/evidence counts and
a 1-5 performance rating. These feed the performance summary on the command
screen.

### 6.5 Encrypted field radio

`field_messages` is the encrypted channel for sensitive field traffic.

- **Seal** — `encryptFieldMessage()` derives a fresh random 16-byte IV per
  message and encrypts the body with AES-256-CBC under `AES_SECRET_KEY`. Only
  the ciphertext and the IV are written to the database. A database dump or a
  stolen backup therefore contains no operational content.
- **Authorise** — both sending and reading are restricted to officers
  deployed to the mission (plus `Commander`/`Admin`). The check is a SQL
  `EXISTS` over `operation_deployments`, not a client-side filter.
- **Deliver** — the sealed payload plus a short preview is broadcast to the
  mission room (`ops:<missionId>`) and the command room.
- **Open** — `GET /api/operations/messages` decrypts on the way out for
  authorised participants only.

`body_preview` stores the first 160 characters in clear so a command-centre
operator can triage traffic without decrypting every message; it is a
deliberate, bounded trade-off and is documented as such.

---

## 7. Security model

| Concern | Control |
|---------|---------|
| Authentication | JWT (7-day expiry) + refresh token, email OTP for 2FA |
| Password storage | bcrypt via `utils/encryption` |
| Authorisation | `roleMiddleware.allowRoles(...)` on every privileged route |
| Secrets | `JWT_SECRET`, `JWT_REFRESH_SECRET`, `AES_SECRET_KEY` read from the environment; `.env` is git-ignored |
| Evidence integrity | SHA-256 sealed at acquisition, re-verifiable on demand, append-only custody ledger |
| Evidence access | Files live outside the public web root and are served only through an authenticated, audit-logged controller |
| Auditability | `logAudit()` records create/update/delete/view actions with the actor IP |
| Session revocation | `token_blacklist` table checked on logout |
| Brute force | `failed_attempts` counter with a lock-out window |
| CORS | Pinned to `FRONTEND_URL`, credentials enabled — no wildcard origin |
| Data at rest | AES encryption helper for sensitive offender fields (address) |
| Transport | Nginx terminates TLS in the production topology |

---

## 8. Machine-learning tier

The API server calls a **single consolidated Flask service** at
`ML_SERVICE_URL` (default `http://127.0.0.1:8000`).

Every endpoint on that service is protected by an `x-api-key` header, so all
calls go through one shared axios instance, `utils/mlClient.js`, which attaches
the key and uses a generous timeout.

> **Why `127.0.0.1` and not `localhost`.** Node resolves `localhost` to IPv6
> first, while Flask binds `0.0.0.0` (IPv4 only), so the IPv6 attempt was
> refused with `ECONNREFUSED ::1:8000` and every model call silently fell
> back to the SQL baseline.

| Endpoint | Model | Used by |
|----------|-------|---------|
| `POST /predict` | Random Forest / Logistic Regression classifier | M2 |
| `GET /hotspots` | Aggregated district risk surface | M2 |
| `GET /metrics` | Precision / recall / F1 | M2 |
| `POST /threat/analyze` | TF-IDF + linear classifier + DistilBERT summariser + entity extractor | M3 |
| `POST /profiler/score-risk` | Risk-scoring ensemble | M4 |
| `POST /profiler/network` | Co-offender network builder | M4 |

The service **warms its models at start-up** (`warm_up_models()` in
`apps/ml-service/app.py`). Without this the first request after a restart pays
the full deserialisation cost — including a HuggingFace DistilBERT download —
and the API request times out.

The `microservices/` directory contains the **same model families packaged as
independently deployable per-module services** (ports 5001-5005), matching the
proposal's requirement that the AI models be "independently developed and
integrated with the main system through Flask-based microservices". Both
tiers read the same training data and share the same evaluation metrics.
See `microservices/README.md` for the full explanation.

**Failure behaviour.** If the ML service is unreachable the API degrades to a
deterministic fallback rather than returning a 500 — the forecast module falls
back to a district risk baseline computed in SQL. This keeps the operational
surface usable during a model outage. The Administration workspace reports the
ML service as `down` so the degradation is visible rather than silent.

---

## 9. Data flow — end to end

```
Field report
   │
   ├─▶ M3: intelligence report submitted
   │        └─▶ ML: entity extraction + threat classification
   │             └─▶ intelligence_reports.threat_level, report_entities
   │                  └─▶ trend aggregation → recurring patterns
   │
   ├─▶ M6: FIR registered → cases row (FIR-<year>-<DST>-<seq>)
   │        ├─▶ milestones, tasks, witnesses, criminal links
   │        └─▶ case_timeline (auto event on every transition)
   │
   ├─▶ M7: evidence acquired
   │        ├─▶ SHA-256 sealed
   │        ├─▶ chain_of_custody: SECURED_IN_VAULT
   │        └─▶ link into cases via case_evidence
   │
   ├─▶ M4: offender profiled
   │        └─▶ ML: risk score → risk_profiles
   │             └─▶ score ≥ 70 → automatic watchlist entry
   │
   ├─▶ M5: registry record linked by CNIC
   │        └─▶ arrests, convictions
   │
   ├─▶ M2: forecast refresh
   │        └─▶ predictions, risk_alerts → Socket.io "new_alert" → dashboard
   │
   └─▶ M8: mission planned
            ├─▶ officers deployed
            ├─▶ live GPS pings → Socket.io "officer_location" → live map
            └─▶ post-mission report → performance summary
```

---

## 10. Front-end architecture

| Concern | Implementation |
|---------|----------------|
| Routing | `react-router-dom` v7 with `BrowserRouter` |
| Route guards | `ProtectedRoute` (authenticated) → `RoleRoute` (role allow-list) |
| Data access | One service module per domain in `src/services/`, all sharing the axios instance from `authService` |
| Auth state | `AuthContext` — token in `localStorage`, user resolved via `GET /api/auth/me` on mount |
| Real-time | `useSocket(eventHandlers)` hook — a single socket per mount, handlers held in a ref to avoid stale closures |
| Maps | Leaflet directly (not react-leaflet) for the heatmap and operations map, so canvas/SVG colour values are literal hex rather than CSS variables |
| Tiles | OpenStreetMap raster tiles (`apps/client/src/config/mapTiles.js`) — Carto's basemaps now require an API key, so the platform uses the keyless OSM tiles with the attribution OSM's policy requires |
| Graphs | `vis-network` for the offender association graph; `recharts` for trends |
| Theming | A single token set in `src/index.css` (`--bg-*`, `--text-*`, `--accent`, `--danger`, `--success`, `--warning`, `--info`, `--purple`, `--teal`) plus utility classes `.sp-card`, `.sp-btn-*`, `.sp-input`, `.sp-table`, `.sp-tab`, `.sp-modal`, `.badge-*` |
| Print | A `@media print` block hides `.no-print` and removes shadows — the dashboard is legible in a viva handout |

### 10.2 Role workspaces

Each role gets its own landing screen, and `/dashboard` forwards to it. The
workspaces share one shell (`components/dashboard/WorkspaceShell.jsx`) but
present different data and different actions.

| Role | Route | Data it reads | Actions it offers |
|------|-------|----------------|-------------------|
| Officer | `/my-work` | `/operations/my-deployments`, `/vault/mine`, `/audit/my-activity`, own cases | Register a FIR, upload evidence, transmit position |
| Analyst | `/analysis` | threat reports, offenders, watchlist, registry, `/forecast/metrics` | Analyse a report, score an offender, run a forecast, update the registry |
| Commander | `/command` | missions, risk alerts, cases, `/operations/stats`, live locations | Plan a mission, deploy officers, acknowledge an alert, close a case |
| Admin | `/administration` | `/admin/health`, `/admin/users`, `/audit/stats`, `/audit/anomalies` | Manage accounts, open the permission matrix, review the audit trail, register an account |

Three endpoints exist purely to serve a workspace, and all three are scoped to
the caller rather than to a role:

- `GET /api/operations/my-deployments` — the caller's deployments and last
  known position
- `GET /api/vault/mine` — the caller's evidence submissions
- `GET /api/audit/my-activity` — the caller's own action trail (any role may
  read their own record; only a Commander or Admin sees the whole
  organisation's)

`GET /api/admin/health` is restricted to `Admin` and reports the reachability
of PostgreSQL, Redis and the ML service together with the platform's content
counters.

## 10.3 Theme

The platform uses a **light professional** palette: slate surfaces
(`#f1f5f9` canvas, `#ffffff` cards) with an indigo accent (`#4338ca`), and
semantic status colours that are dark enough to read on white. Risk semantics
are preserved — Critical is still red, High is still amber — so the colour
language keeps its meaning while the overall surface treatment is far lighter
and projector-friendly than the previous dark "tactical red" theme.

### 10.4 Session handling

`authService` holds the single axios instance. The access token lives in
`localStorage` under `token`; the interceptor attaches it to every request and
clears the session on a 401. `AuthContext` resolves the signed-in user through
`GET /api/auth/me` on mount, so a role change or a disabled account takes
effect on the next load rather than persisting in the client.

---

## 11. Deployment topology

```
                    ┌──────────────────────────────┐
   Browser ────────▶│ Nginx  :80                   │
                    │  /            → client :80   │
                    │  /api/        → server :5000  │
                    │  /socket.io/  → server :5000  │
                    │  /ml/         → ml :8000      │
                    └──────────────┬───────────────┘
                                   │
              ┌────────────────────┼────────────────────┐
              ▼                    ▼                    ▼
        client (nginx)       server (node)         ml-service (flask)
              │                    │
              └────────┬───────────┴────────┬──────────┘
                       ▼                    ▼
                  PostgreSQL              Redis
              (+ named volume)      (+ session cache)
                       │
              evidence_vault volume
              (apps/server/storage/vault)
```

The evidence vault is on a **named Docker volume** so that forensic artefacts
survive container replacement. Nginx is configured with a 120 MB body limit to
match the 100 MB vault upload cap.

---

## 12. Schema evolution

`database/schema.sql` is authoritative for a fresh install. For an existing
database, `database/migrations/002_module7_module8.sql` performs the work
idempotently:

1. Renames legacy columns to the names the controllers expect
   (`cases.case_number → case_id`, `offenders.date_of_birth → dob`, …).
2. Adds the Module 7 vault columns and the `chain_of_custody` ledger.
3. Creates the four Module 8 tables and the `field_messages` channel.
4. Adds the `users` profile columns used by the deployment board.

All statements are written to be safe to re-run.

---

## 13. Data policy — the platform ships empty

The platform deliberately contains **no operational records**. A law-enforcement
system populated with invented criminals, cases and evidence would be
dangerous to demonstrate and impossible to defend in a viva.

| File | Contents |
|------|----------|
| `database/schema.sql` | The complete 49 tables of Modules 1-12 |
| `database/seed.sql` | **Reference data only** - the four roles and their permission matrix. No accounts and no operational records |
| `database/reset_data.sql` | Purges every operational record and every account, leaving the roles permission matrix intact |

Everything else — criminal profiles, FIRs, intelligence reports, offender
profiling, evidence, missions and field radio traffic — is entered by the
officers who use the platform, through the UI or the API.

The machine-learning models are unaffected by this: they are trained on the
CSV datasets in `apps/ml-service/models/` and the `microservices/` data
folders, not on the live database. The forecast heatmap therefore still shows
hotspots on a fresh install, while the operational records stay empty.

---

## 14. Known limitations

- The `redis` dependency is wired for caching and pub/sub but the session
  store currently persists to PostgreSQL; Redis is used for the hot cache and
  the Socket.io adapter.
- The ML services fall back to deterministic SQL-derived values when the model
  service is unavailable — useful for a demo, but a production deployment
  should surface the degradation explicitly in the UI.
- The `legacy/` tree still contains the superseded Sequelize backend; it is
  reference material only and is not wired into any runtime path.
