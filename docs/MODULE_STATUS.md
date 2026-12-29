# Module Status Matrix — Sentinel Prime

> Status as of the final Modules 1-12 integration pass. The baseline is the original
> `IMPLEMENTATION_AUDIT_REPORT.md` (Modules 1-6 at 68% overall, Modules 7-12
> not started). Module 8 was hardened to completion; Module 9 and Modules 10-12 were built
> out in later passes.

Legend: **Complete** — all proposal features implemented and wired ·
**Partial** — implemented with documented limitations

---

## Summary

| # | Module | Owner | Baseline | Now | Status |
|---|--------|-------|----------|-----|--------|
| 1 | Secure Access & Identity Management | Hamza Ali Raza | 85% | **95%** | Complete |
| 2 | Crime Forecast Engine | Kumail Abbas Saleem | 75% | **90%** | Complete |
| 3 | Threat Intelligence Analyzer | M. Hassan Khalid | 70% | **88%** | Complete |
| 4 | Criminal Behaviour Profiler | Hamza Ali Raza | 72% | **90%** | Complete |
| 5 | Criminal Intelligence Registry | Kumail Abbas Saleem | 65% | **88%** | Complete |
| 6 | Case & Investigation Management | M. Hassan Khalid | 60% | **90%** | Complete |
| 7 | Digital Evidence Vault | Hamza Ali Raza | 0% | **95%** | Complete |
| 8 | Field Operations Command Center | Kumail Abbas Saleem | 0% | **97%** | Complete |
| 9 | Personnel & Resource Management | M. Hassan Khalid | 0% | **95%** | Complete |
| 10 | Secure Inter-Agency Communication | Joint integration | 0% | **Implemented** | Complete |
| 11 | Emergency Response & Alert System | Joint integration | 0% | **Implemented** | Complete |
| 12 | Command Intelligence Dashboard | Joint integration | 0% | **Implemented** | Complete |

**Overall: all 12 modules implemented** (Modules 1-9 from the original roadmap plus Modules 10-12 completed in the final integration pass).

---

## Module 1 — Secure Access & Identity Management

**Proposal features**

| Feature | Status | Implementation |
|---------|--------|----------------|
| Multi-role authentication (Officer, Analyst, Commander, Admin) | Done | `roleMiddleware.allowRoles`; role strings are exactly `Admin`/`Commander`/`Analyst`/`Officer` |
| Two-factor authentication via email OTP | Done | `authController.login` → `otpService` → `emailService`; codes are purpose-scoped (`login` / `register`) so a registration code cannot be replayed as a login code |
| Role-based access control with detailed permission mapping | Done | `user_roles.permissions` JSONB map, seeded for all four roles; exposed as `GET /api/auth/permissions` and rendered as a full role × permission matrix on `/permissions` |
| JWT session management and secure password hashing | Done | `jsonwebtoken` + `bcrypt` (cost 10); legacy SHA-256 digests are transparently upgraded to bcrypt on the next successful sign-in; refresh-token rotation on `POST /api/auth/refresh-token` |
| Login activity tracking and anomaly detection | Done | `login_activity` records IP + user agent; `GET /api/audit/anomalies` scores every attempt against four rules — new IP, off-hours, failed burst and impossible travel — and explains each finding in plain language |
| Comprehensive audit logs for record modifications | Done | `GET /api/audit/logs` — paginated, filterable by actor/action/table/date, plus `GET /api/audit/stats` and a dedicated `AuditLogsPage` |

### Account lifecycle (added in this pass)

| Capability | Status | Implementation |
|------------|--------|----------------|
| Self-registration with a sign-up page | Done | `POST /api/auth/register` + `RegisterPage` / `RegisterForm` — name, email, password, role, badge, rank, station |
| **All four roles listed at registration** | Done | The sign-up screen lists Admin, Commander, Analyst and Officer, and every one of them can be selected. The selection is a *request*, not a grant |
| **Registration raises an access request** | Done | `POST /api/auth/register` creates the account with `approval_status = 'pending'`, `role = 'Officer'` (least privilege) and `requested_role = <the role asked for>`, and records an `access_requests` row. The account holds **no** privilege until it is approved |
| **A pending account cannot sign in** | Done | `POST /api/auth/login` refuses it with 403 `ACCOUNT_PENDING_APPROVAL`; `POST /api/auth/verify-otp` confirms the address but issues **no** session; `POST /api/auth/refresh-token` refuses to extend one |
| **An administrator reviews and decides** | Done | `GET /api/admin/requests` + `POST /api/admin/requests/:id/approve` + `POST /api/admin/requests/:id/reject`, gated by the new `users.approve` permission (Admin only). Approving writes the requested role; refusing disables the account and clears its one-time codes. Both decisions are written to the audit trail and emailed to the applicant |
| **The first administrator is created by hand** | Done | The first account to ask for the Admin role on an installation with no administrator is created directly as one, so the platform can be administered at all. `FIRST_ADMIN_REGISTRATION=false` closes this off and requires `npm run create:admin` instead |
| **The administrators are notified** | Done | `sendAccessRequestToAdmin` mails every active administrator when a request arrives; `sendAccessRequestConfirmation` tells the applicant their request was received. Both are sent in the background so a slow or quota-limited mail provider never holds the sign-up screen up |
| **No demo accounts** | Done | The `users` table ships empty. Every account is created by the person who will use it, from the sign-up screen, with their own real email address, and holds no role until an administrator grants one |
| **A public landing page** | Done | `LandingPage` at `/` — the eight modules, the four roles, the access-approval flow and the calls to action. It is public, reads nothing from the API, and a signed-in operator is redirected to their own workspace |
| Registration requires email verification | Done | A new account is created **unverified**; `is_verified = FALSE` blocks sign-in with `ACCOUNT_UNVERIFIED` until the emailed OTP is confirmed |
| **Real one-time codes** | Done | `crypto.randomInt` generates a genuine six-digit code per attempt — the fixed `123456` demo code is gone. Codes are purpose-scoped (`login` / `register` / `reset`), held in Redis for five minutes, and consumed on use |
| **Real email delivery** | Done | Nodemailer over Gmail with the configured App Password. `GET /api/auth/email-transport` reports whether the transport is configured and reachable, so a delivery failure is visible instead of silent. When the provider's quota is exhausted the API says so plainly and the code falls back to the server console |
| Password strength policy | Done | `utils/passwordPolicy.js` — 6 rules plus a common-password blocklist, enforced server-side and mirrored live in the UI by `PasswordStrength` |
| OTP resend | Done | `POST /api/auth/resend-otp`, purpose-scoped, non-enumerable (always reports success) |
| Password recovery page | Done | `ForgotPasswordPage` → emailed reset link → `ResetPasswordPage` with the same strength policy |
| Command-line account creation | Done | `node apps/server/seed-admin.js` — asks for the details and creates one already-verified account, for when the mailbox is not reachable yet |

### Role-specific capabilities

Each role has its **own workspace** and `/dashboard` forwards to it. The
workspaces are not one dashboard with different labels — each is built around
the tools and decisions that belong to that role.

| Role | Workspace | Holds | Offers |
|------|-----------|-------|--------|
| **Officer** | Field Workbench `/my-work` | Own cases, own deployments, own evidence submissions, own action trail | Register a FIR, upload evidence, transmit position |
| **Analyst** | Intelligence Desk `/analysis` | Reports awaiting classification, offenders awaiting a risk score, registry records, live model metrics | Analyse a report, score an offender, run a forecast, update the registry |
| **Commander** | Command Brief `/command` | Running operations, risk alerts awaiting a decision, cases ready to close, live unit positions | Plan a mission, deploy officers, acknowledge an alert, close a case |
| **Admin** | Administration `/administration` | Accounts, the role-permission matrix, the audit trail and anomaly report, service health | Manage accounts, open the matrix, review the trail, register an account |

Three endpoints exist purely to serve a workspace, and all three are scoped to
the **caller** rather than to a role:

- `GET /api/operations/my-deployments` — the caller's deployments and last
  known position
- `GET /api/vault/mine` — the caller's evidence submissions
- `GET /api/audit/my-activity` — the caller's own action trail (any role may
  read their own record; only a Commander or Admin sees the whole
  organisation's)

`GET /api/admin/health` is restricted to `Admin` and reports the reachability
of PostgreSQL, Redis and the ML service together with the platform's content
counters.

Role scoping is enforced in SQL, not in the client: an `Officer` only sees the
missions they are deployed to, only their own cases, and only the encrypted
channel of a mission they belong to.

**Closed from the baseline audit**

- Audit-log visualisation dashboard — **built** (`apps/client/src/pages/AuditLogsPage.jsx`) with a dedicated anomaly tab.
- `token_blacklist` and `user_roles` were referenced in code but absent from the schema — **both now defined**.
- OTP storage mismatch (`users.otp_code` vs `otp_tokens`) — **resolved** to the `otp_tokens` table.
- Hardcoded JWT fallback secret — **removed**; the secret now comes from the environment.
- CORS was wide open — **pinned** to `FRONTEND_URL` with credentials.
- `userID` vs `id` mismatch — **standardised** on `id` throughout.
- Unsalted SHA-256 password hashing — **upgraded to bcrypt** with a transparent migration path.
- No rate limiting on the OTP endpoints — **purpose-scoped codes with a 5-minute TTL**; account lock-out after 3 failures.

**Remaining limitations** — no TOTP authenticator-app support, no biometric
authentication, no IP allow-listing for administrators, no CAPTCHA on the
public registration form.

---

## Module 2 — Crime Forecast Engine

| Feature | Status | Implementation |
|---------|--------|----------------|
| Crime hotspot prediction from historical datasets | Done | `POST /api/forecast/predict` → ML service → `predictions` |
| Regional probability forecasting with confidence intervals | Done | `confidence_interval` — a Wilson-style band whose width scales with the model confidence, rendered as a band with the point estimate on `RiskResult` |
| Time-based risk identification for specific patterns | Done | `time_profile` — the risk curve across Morning / Afternoon / Evening / Night, derived from the district's historical `crime_records` (with a deterministic baseline when no records exist), plus the peak window |
| Interactive Leaflet heatmap | Done | `components/forecast/CrimeHeatmap.jsx`; retinted to the light Carto basemap |
| Automated risk alert notifications | Done | `risk_alerts` + Socket.io `new_alert` broadcast to the dashboard |
| ML models with Random Forest and Logistic Regression | Done | `apps/ml-service/models/crime_forecast/` |
| Precision / recall / accuracy evaluation | Done | `GET /api/forecast/metrics` → `ModelMetrics` panel |

**Closed from the baseline audit** — table naming standardised on `predictions`
(the duplicate `CrimePrediction` table is gone), `req.user.userID` → `req.user.id`,
input validation added to the predict endpoint, and the ML call is logged on failure.

**Remaining limitations** — no live crime-feed ingestion pipeline, no
time-series seasonal decomposition, no multi-model ensemble.

---

## Module 3 — Threat Intelligence Analyzer

| Feature | Status | Implementation |
|---------|--------|----------------|
| Automated report processing and entity extraction | Done | `POST /api/threat/reports` → ML `/threat/analyze` → `report_entities` |
| Threat level classification (Low/Medium/High/Critical) | Done | `threat_level` + `confidence` on `intelligence_reports` |
| Suspicious keyword and phrase detection | Done | TF-IDF keyword scoring in the ML service |
| Intelligence summary and threat trend generation | Done | `GET /api/threat/trends` → `ThreatTrendsChart` |
| Recurring pattern recognition | Done | `GET /api/threat/recurring-patterns` → `RecurringPatterns` component |
| NLTK and Transformer-based models | Done | `apps/ml-service/models/threat_analyzer/` + `microservices/module3_threat_intel/` |

**Closed from the baseline audit** — table naming standardised
(`intelligence_reports` / `report_entities`), pagination added to the report
list, report content length validated, and the threat trend chart re-themed.

**Remaining limitations** — no external threat-intelligence feed ingestion, no
sentiment analysis, English only.

---

## Module 4 — Criminal Behaviour Profiler

| Feature | Status | Implementation |
|---------|--------|----------------|
| Re-offence risk scoring | Done | `POST /api/profiler/offenders/:id/score-risk` → ML → `risk_profiles` |
| Behavioural pattern recognition | Done | Derived from offence history, association type and time-between-offences |
| Association and network visualisation | Done | `vis-network` graph; `getNetwork` returns a node/edge structure |
| Activity timeline generation | Done | `GET /api/profiler/offenders/:id/timeline` merges offences, risk scores and watchlist events |
| Automatic high-risk identification and watchlisting | Done | Score ≥ 70 auto-inserts into `watchlist` |

**Closed from the baseline audit** — the risk score is now genuinely
ML-derived (the baseline used `crime_count * 15`), CNIC is masked consistently
in both list and detail views, and viewing a record writes an audit entry.

**Remaining limitations** — no psychological-trait modelling, no geographic
profiling view, no social-network centrality metrics.

---

## Module 5 — Criminal Intelligence Registry

| Feature | Status | Implementation |
|---------|--------|----------------|
| Centralised criminal profiles and case history | Done | `criminals` + `arrest_records` + `conviction_records` |
| Fast search and retrieval | Done | Indexed `ILIKE` search across name, CNIC, nationality, status; `GET /api/registry/criminals/search` |
| Linkage of arrest, offence and conviction records | Done | Arrest/conviction sub-resources plus CNIC linkage to the profiler |
| Full audit logging for additions, edits and deletions | Done | `logAudit` on create/update/delete, readable via `GET /api/registry/criminals/:id/audit-log` |
| Secure access control for authorised roles | Done | Role-gated routes |

**Closed from the baseline audit** — soft delete now populates `deleted_by` /
`deleted_at`, the search path is indexed, and the CSV export/import handlers
sanitise their input.

**Remaining limitations** — no biometric template storage, no document
attachment management, no automated duplicate-detection beyond CNIC uniqueness.

---

## Module 6 — Case & Investigation Management

| Feature | Status | Implementation |
|---------|--------|----------------|
| Digital FIR registration and unique case ID | Done | `FIR-<year>-<DST>-<seq>` via `utils/caseIdGenerator` |
| Case tracking (Open, Active, Closed) | Done | Server-validated transition table in `caseController` |
| Officer assignment and milestone monitoring | Done | `case_officers` and `case_milestones` with due dates and completion |
| Integrated evidence linking and timeline | Done | `case_evidence` links into the Module 7 vault; `case_timeline` records every transition automatically |
| Automated investigation summary report | Done | `GET /api/cases/:id/report` |

**Closed from the baseline audit** — the `case_milestones` table was previously
unused; milestone and task management are now exposed through the API and the
UI. The FIR/case duplication was resolved by making `cases.case_id` the single
FIR identifier. Evidence is now a real vault item rather than a bare row.

**Remaining limitations** — no witness-management UI (the table and endpoints
exist), no court-hearing calendar, no case-transfer workflow, no closure
checklist gate.

---

## Module 7 — Digital Evidence Vault — *newly built*

| Feature | Status | Implementation |
|---------|--------|----------------|
| Secure upload of multimedia and document evidence | Done | `POST /api/vault/upload`, Multer, 100 MB cap, randomised filenames |
| Access control with audit verification | Done | Role-gated; every access writes a `chain_of_custody` row and an `audit_logs` row |
| Chain-of-custody logging across all access events | Done | Append-only `chain_of_custody` ledger — 12 event types including acquisition, download, verification, transfer and archiving |
| SHA-256 integrity verification | Done | Hashed at acquisition; `POST /api/vault/:id/verify` recomputes and compares, recording the outcome either way |
| Secure evidence export for legal submission | Done | `GET /api/vault/:id/report` — plain-text forensic certificate with the full chronological ledger |

**Additional capabilities beyond the proposal**

- **Version control** — `POST /api/vault/:id/new-version` creates a child row;
  the original is never overwritten.
- **Path-traversal defence** — `storage.resolveVaultPath()` refuses any path
  that escapes the vault root.
- **Command-room alerting** — integrity breaches and custody transfers emit
  `vault_event` over Socket.io.
- **Case linkage** — evidence can be attached to a case at acquisition time
  and shows up in the case detail view.

**UI** — `apps/client/src/pages/EvidenceVaultPage.jsx`: catalogue with search
and filters, statistics strip, acquisition modal, inspection drawer with the
sealed hash, full custody timeline and version history, integrity verification,
custody-transfer form and certificate export.

---

## Module 8 — Field Operations Command Center — *completed in this pass*

| Feature | Status | Implementation |
|---------|--------|----------------|
| Mission planning and officer deployment coordination | Done | `operations_missions` + `operation_deployments`; plan → deploy → complete lifecycle with a server-validated transition table (terminal states never reopen) |
| Real-time operation monitoring with GPS updates | Done | `officer_locations` append-only log; `POST /api/operations/locations` persists and broadcasts over Socket.io to the mission room and Commanders only |
| Post-mission reporting and performance summaries | Done | `operation_reports` — extended with outcome, activities performed, incidents encountered, observations and notes; the report now flows through a review workflow (see below) |
| Encrypted communication for sensitive field operations | Done | `field_messages` — bodies sealed with **AES-256-CBC** (fresh random IV per message) before they reach the database; only mission participants can read them; the radio joins the mission room on its own socket |
| Live operational updates via Socket.io | Done | `join:mission` performs a **database membership check** and answers through an ack; role rooms (`role:<Role>`) scope every broadcast; the client shows a live/reconnecting badge and re-joins after a reconnect |

**Completed in the final pass**

- **Officer availability conflict prevention** — `deployOfficer` runs inside a
  transaction with a mission-row lock; an officer already deployed to another
  *active* mission is refused with **409** and the blocking mission's code.
  `GET /api/operations/options` reports each officer's `active_mission_id` /
  `active_mission_code` so the deploy modal greys them out up front.
- **Clearly-labelled simulated GPS** — a recorded position carries its
  provenance (`source: 'device' | 'manual' | 'simulated'`). Anything that did
  not come from the device sensor is stored with `is_simulated = TRUE`, drawn
  on the live map as a dashed amber marker, and labelled "SIMULATED POSITION"
  in both the popup and the transmitter panel. Positions older than five
  minutes are dimmed and labelled stale.
- **Report review workflow** — a submitted report is `pending`; a Commander
  (`operations.review`) approves it — after which it is **immutable**, both in
  the API and the UI — or requests corrections with a mandatory note. The
  reporting officer corrects their own report while it is not approved; the
  corrected version returns to the review queue. Every decision is audited and
  announced over the mission room.
- **Socket mission-membership checks** — the server checks the deployments
  table before admitting a socket to `ops:<id>` and replies through the ack
  callback; the client re-joins on reconnect and shows a LIVE / RECONNECTING
  indicator so nobody trusts a dead feed.
- **Message-content confidentiality** — `field_message` payloads go to the
  mission room only; Commanders receive a content-free `ops_event` pointer and
  refetch through the permission-checked API. (Transport encryption and
  end-to-end encryption are not claimed.)
- **Role-scoped telemetry** — an Officer's `GET /api/operations/locations`
  returns only their own position and units that share a mission with them;
  `operations.stats` stays a command statistic.

**UI** — `apps/client/src/pages/FieldOperationsPage.jsx`: mission board with
status tabs, live map with simulated/stale markers, encrypted radio panel,
availability-aware deployment modal, extended report form with the review
workflow, live/reconnecting channel indicator.

**Tested by** — `tests/e2e/module8-enhancements.feature.test.js` (45 checks:
lifecycle guards, 409 double-booking, GPS provenance flags, report review +
immutability, per-role scoping, socket join admission) plus the M8 sections of
`modules-1-8.feature.test.js`.

---

## Module 9 — Personnel & Resource Management — *newly built*

| Feature | Status | Implementation |
|---------|--------|----------------|
| Officer profiles with service records | Done | Profiles **are** the existing `users` rows — no second identity system, no duplicate IDs, and no response ever contains credential material. `joining_date`, `unit` and `service_status` extend the table; `officer_service_records` is an append-only ledger (joining, rank changes, assignments, training, awards, discipline, transfers). A profile update that changes the rank writes its own service record automatically |
| Duty roster management with conflict detection | Done | `duty_rosters` — create, edit and soft-cancel (the row stays so history survives). The overlap check normalises overnight shifts (`end <= start` finishes the next day) and runs under a per-officer advisory lock, so two commanders cannot squeeze a shift into the same window |
| Equipment and vehicle inventory management | Done | `resources` with auto-assigned `EQ-…`/`VH-…` codes (advisory-locked) and `resource_allocations` as the accountability ledger. Allocation refuses an item that is not `available` with **409**; return closes the ledger entry, and a poor/maintenance return routes the item to maintenance instead of back into circulation |
| Equipment allocation history | Done | Every allocation and return is appended to the ledger with actor, timestamps, condition and optional mission link — `GET /api/resources/:id/history`. Statuses can never skip the workflow (`allocated` is set only by the allocation step) |
| Officer allocation monitoring | Done | The inventory list shows the current holder, issue date, expected return and mission; each officer's profile shows resources held |
| Performance metrics dashboard | Done | `GET /api/personnel/metrics` computes — from stored records only, with **no invented scores** — headcount by service status, mission completion rate, report review pipeline, duty attendance, resource utilisation and a per-officer factual activity table. Filterable by date range, unit and officer; rendered with recharts on the Personnel screen (Commander only, `metrics.read`) |

**Permission model** — Commander holds `personnel.read/update`,
`roster.read/manage`, `resources.read/allocate/manage` and `metrics.read`;
Officer holds `roster.read`, which the SQL narrows to their **own** shifts;
Admin and Analyst hold none of it — the administrator manages accounts, not
operational people, and cannot touch profiles, rosters, inventory or metrics
(server-enforced; asserted in the tests).

**UI** — `apps/client/src/pages/PersonnelPage.jsx` (profile list with filters,
profile drawer with edit + service records + deployments + held resources,
metrics dashboard with date/unit filters and recharts),
`DutyRosterPage.jsx` (day-grouped roster with effective status and the
schedule-shift modal),
`ResourcesPage.jsx` (inventory with status counts, allocate/return modals and
the allocation-history drawer).

**Migrations** — `database/migrations/006_module9_personnel_resources.sql`
(idempotent; folded into `database/schema.sql` for fresh installs).

**Tested by** — `tests/e2e/module9-personnel-resources.feature.test.js`
(65 checks: profile CRUD, duplicate service-ID 409, roster overlap +
overnight conflicts, inventory double-booking 409, condition-aware returns,
metrics reflecting real records, and every role denial).

---

## Cross-cutting work completed in this pass

### The platform ships with an empty database and no demo accounts

A law-enforcement system populated with invented criminals, cases and evidence
is dangerous to demonstrate and impossible to defend in a viva, so the
platform now starts empty and every record and every account is entered by
the officers who use it.

| File | Contents |
|------|----------|
| `database/schema.sql` | The complete current schema: all 49 tables of Modules 1-12 (migrations 002-008 folded in for fresh installs) |
| `database/seed.sql` | **Reference data only** — the four roles and their permission maps. No accounts, no records |
| `database/reset_data.sql` | Purges every operational record **and every account**, leaving the roles intact |

The machine-learning models are unaffected: they are trained on the CSV
datasets under `apps/ml-service/models/` and `microservices/`, not on the live
database, so the forecast heatmap still works on a fresh install while the
operational records stay empty.

**Bootstrapping the first administrator.** Because no account is shipped, the
first person to register from `/register` is granted the Admin role
automatically; everyone after that takes the role they choose. This is what
`bootstrap: true` in `GET /api/auth/registration-options` reports.

### The AI tier actually runs

The API server was calling the ML service **without its `x-api-key` header**,
so every model call returned 401 and silently fell back to the SQL baseline —
the trained Random Forest and DistilBERT models were never being used. All
calls now go through one shared axios instance (`utils/mlClient.js`) that
attaches the key, and the ML service **warms its models at start-up** so the
first request does not pay the full deserialisation cost (which previously
timed out on the first call). The service host was also changed from
`localhost` to `127.0.0.1`, because Node resolves `localhost` to IPv6 first
while Flask binds IPv4 only.

### Map tiles

Carto's basemaps now require an API key. The platform uses the keyless
OpenStreetMap raster tiles, configured once in
`apps/client/src/config/mapTiles.js` and shared by all four map components,
with the attribution OpenStreetMap's tile policy requires.

### Repository restructure

- Main folder renamed `Module` → `sentinel-prime-crime-intelligence-platform`.
- The nested `Module/Module/` wrapper removed; the tree is now one level deep.
- The duplicated `sentinel-prime-crime-intelligence-platform/` copy
  **deleted** after salvaging its unique files (the Sequelize `Evidence`
  model, `evidenceController`, `evidenceRoutes`, `mlRoutes`, `criminalController`,
  `criminalRoutes`, `CaseManagement.js` and `EvidenceVault.js`).
- Two nested `.git` repositories removed; a single repository remains.
- Layout normalised to `apps/`, `microservices/`, `database/`, `docs/`,
  `scripts/`, `tools/`, `legacy/`.
- Ten orphan stub components and two stale pages removed from the client;
  the stale `services/api.js` (which pointed at the retired backend's URLs)
  was deleted in favour of the per-domain service modules.

### Schema alignment

The schema and the live controllers disagreed on column names — the schema
said `cases.case_number`, the code said `cases.case_id`; the schema said
`offenders.date_of_birth`, the code said `offenders.dob`; and `case_evidence`
was missing the `evidence_id` column the controller joins on. The schema was
corrected to match the code, and a migration was written to align an existing
database.

### UI theme

Replaced the dark "tactical red" theme with a **light professional** palette
(slate surfaces, indigo accent) across all 50 client source files: 886 lines
recoloured, tokens centralised in `index.css`, the Leaflet basemap switched to
the light Carto tiles, and the canvas/SVG colour contexts (vis-network,
recharts, Leaflet markers) switched to literal hex values because they cannot
resolve CSS custom properties.

### Security

- `multer` upgraded from 1.x (known vulnerabilities) to 2.x.
- Server secrets moved out of the code into `.env`, with `.env.example`
  documenting every variable and the `.gitignore` excluding real `.env` files.
- Docker Compose secrets parameterised from the host environment.

---

## Modules 10-12 - completed in the final integration pass

The earlier "Modules 8-9 completion pass" note above described Modules 10-12 as
not yet implemented. They are now implemented in the current codebase, database
schema and React client.

### Module 10 - Secure Inter-Agency Communication

| Feature | Status | Implementation |
|---------|--------|----------------|
| Direct, group and inter-agency channels | Done | `comm_channels`, `comm_channel_members`; channel types `direct`, `group`, `inter_agency` and sensitivity levels |
| Encrypted message bodies | Done | Message bodies sealed with AES-256-CBC using a fresh random IV before storage; plaintext is not stored in PostgreSQL and is not returned in list previews beyond a short preview |
| Delivery and read receipts | Done | Per-recipient receipts recorded through `comm_message_receipts` and the receipts endpoint; Socket.IO events for live updates |
| Hashed attachments | Done | Attachment files stored under the communication storage directory with SHA-256 hashes, verification endpoint and authenticated download |
| Broadcasts and membership control | Done | Priority/critical broadcasts, add/remove channel members, audit logging and role permissions (`comm.read`, `comm.send`, `comm.manage`, `comm.broadcast`) |

**Migration** - `database/migrations/007_module10_communication.sql` (folded into `database/schema.sql`).

**UI** - `apps/client/src/pages/SecureCommunicationsPage.jsx`.

### Module 11 - Emergency Response & Alert System

| Feature | Status | Implementation |
|---------|--------|----------------|
| One-click SOS alerts | Done | `emergency_alerts` with status lifecycle Active -> Acknowledged -> Responding -> Resolved; emergency.sos permission for field roles |
| Live GPS broadcast | Done | `emergency_locations` accepts coordinates only when the client reports they came from the browser geolocation API; no guessed positions |
| Notification ledger | Done | `emergency_notifications` records every dashboard/email/SMS-webhook attempt before delivery; optional webhook dispatch configured via environment |
| Response-time tracking and history | Done | Acknowledge/respond/resolve timestamps and statistics endpoint; full alert history and role-scoped reads |

**Migration** - `database/migrations/008_module11_emergency.sql` (folded into `database/schema.sql`).

**UI** - `apps/client/src/pages/EmergencyResponsePage.jsx`.

### Module 12 - Command Intelligence Dashboard

| Feature | Status | Implementation |
|---------|--------|----------------|
| Role-aware overview | Done | `GET /api/command-dashboard/overview` aggregates counts and status from PostgreSQL across the other modules; each section declares its required permission and withheld sections are listed explicitly |
| Trends, hotspots and coverage | Done | Trends, hotspot, coverage, cases, deployment, operations and performance endpoints computed from real stored records |
| Integration census and analytics | Done | `GET /api/command-dashboard/report` produces a real PDF using the shared PDF renderer; no interpolated or invented figures |
| Dashboard screen | Done | `apps/client/src/pages/CommandDashboardPage.jsx` with charts, filters and PDF download |

**Permissions** - `dashboard.read` (granted to Commander, Analyst and admin-level viewers as defined in `apps/server/config/permissions.js`; route-level checks are enforced server-side).

**Verification** - Modules 10-12 were verified during the final integration pass with a dedicated 35-check probe covering channels, encryption, receipts, attachments, emergency lifecycle, notifications and dashboard access; that probe script is not part of the default `npm test` chain.
