# End-to-end feature tests

Executable checks that drive the running platform over its real HTTP API.
They are not unit tests - they exercise the full stack (Express -> PostgreSQL ->
Redis -> ML service) the way an examiner or reviewer would.

## Prerequisites

The API, ML service, PostgreSQL and Redis must be running, and the local
environment must be configured (see `docs/SETUP_AND_RECOVERY.md`):

```bash
# API server (http://localhost:5000)
npm --prefix apps/server start

# ML service (http://localhost:8000) - separate terminal
python apps/ml-service/app.py

# Client build/contract checks also expect the client source tree
```

PostgreSQL and Redis must be reachable on their configured local ports. The
test helpers load `apps/server/.env` automatically; shell environment variables
override those values.

## Running

```bash
npm test
```

or individually:

```bash
node tests/e2e/client-contract.feature.test.js
node tests/e2e/modules-1-8.feature.test.js
node tests/e2e/module8-enhancements.feature.test.js
node tests/e2e/module9-personnel-resources.feature.test.js
node tests/e2e/fir-validation.feature.test.js
node tests/e2e/auth-otp.feature.test.js
node tests/e2e/evidence-vault.feature.test.js
node tests/e2e/role-workspaces.feature.test.js
node tests/e2e/rbac.feature.test.js
node tests/e2e/session.feature.test.js
node tests/e2e/access-requests.feature.test.js
```

Each script prints a `PASS` / `FAIL` line per assertion and exits non-zero if
any assertion fails, so they can be wired into CI. A full passing run reports
472 assertions across the 11 suites.

## Suites and coverage

| Suite | Covers |
|-------|--------|
| `client-contract.feature.test.js` | Static client contract checks (routes/pages, API service wiring, role UI guards and configuration guards). |
| `modules-1-8.feature.test.js` | Password policy, permission matrix, login anomaly detection, forecast confidence interval and time profile, encrypted field radio (including ciphertext/plaintext separation), investigation report, and record creation across Modules 3-8. |
| `module8-enhancements.feature.test.js` | Field operations lifecycle guards, double-booking conflicts, GPS provenance flags, report review/immutability, role scoping and socket admission. |
| `module9-personnel-resources.feature.test.js` | Module 9 profile CRUD, service records, roster overlap/overnight conflicts, inventory double-booking, condition-aware returns, factual metrics and role denials. |
| `fir-validation.feature.test.js` | FIR compliance fields and validation rules. |
| `auth-otp.feature.test.js` | Real one-time-code flow (random six-digit code read from Redis, wrong code rejected, right code accepted), registration role handling and password-recovery email flow. |
| `evidence-vault.feature.test.js` | Module 7 acquisition, SHA-256 sealing, integrity verification, tamper detection, chain of custody, forensic certificate and path-traversal refusal. |
| `role-workspaces.feature.test.js` | No-demo-data guarantee, role workspace endpoints, health checks, RBAC and map tile configuration. |
| `rbac.feature.test.js` | Role separation: registration cannot escalate privileges, each role reaches its own features and is refused others, Admin manages accounts, Officer is scoped to own cases, role assignment is Admin-only. |
| `session.feature.test.js` | Access-token expiry/refresh rotation and refusal of blacklisted refresh tokens. |
| `access-requests.feature.test.js` | Registration access-request workflow and administrator approval/rejection rules. |

Modules 10-12 (Secure Inter-Agency Communication, Emergency Response and Command
Intelligence Dashboard) were verified during the final integration pass; their
dedicated probe script is not part of the default `npm test` chain.

## Order-independent and non-destructive

The platform ships with **no accounts and no records**, so every suite creates
the fixtures it needs and removes them again. Cleanup is scoped to the reserved
`@sentinel.test` addresses and evidence tagged `probe`, so running the tests
does not destroy the accounts or records of a real installation.

## Configuration

| Variable | Default | Purpose |
|----------|---------|---------|
| `API_URL` | `http://127.0.0.1:5000/api` | Base URL of the API |
| `DB_HOST` / `DB_PORT` | `localhost` / `5432` | PostgreSQL connection |
| `DB_USER` / `DB_PASSWORD` / `DB_NAME` | from `apps/server/.env` (user default `postgres`, database `sentinel_prime`) | PostgreSQL credentials |
| `REDIS_URL` | `redis://localhost:6379` (normalised to `127.0.0.1`) | Redis connection |

No real database password is stored in the test files. Configure your own in
`apps/server/.env` using `apps/server/.env.example` as the template.

## Notes

- The suites create throw-away accounts on the reserved `@sentinel.test`
  domain and remove them again, so they never collide with real accounts.
- The OTP suite reads the genuine code from the same Redis key the API writes
  (`otp:<userId>`) - this lets it assert on a real random code without
  receiving email.
- The vault suite deliberately tampers with a stored artefact to prove the
  integrity check catches it; the artefact is removed at the end of the run.
