# Sentinel Prime Migration Guide

This guide explains how to upgrade an **existing older database** to the
current Sentinel Prime schema, and points to the full setup/recovery guide for
new laptops.

- For a **clean install on a new laptop**, follow
  [`SETUP_AND_RECOVERY.md`](SETUP_AND_RECOVERY.md) instead. `database/schema.sql`
  already contains all 49 tables and `database/seed.sql` loads the role and
  permission reference data.
- This guide is for a database created from an earlier revision that needs the
  incremental changes in `database/migrations/002`-`008`.

## 1. Prerequisites

- PostgreSQL 14+ (tested on 18) with `psql` available.
- A configured `apps/server/.env` with your own local database settings and
  secrets (copy `apps/server/.env.example` and fill in placeholders, or run
  `node scripts/init-env.js`). Never commit real `.env` files.
- The repository cloned from
  <https://github.com/kumailbaltee/Sentinel-Prime-Crime-Intelligence-Platform>.

## 2. Take a backup first

Always back up the existing database before applying migrations, and store the
dump outside the repository:

```bash
pg_dump -U postgres -h localhost -F c -f sentinel_prime_before_migration.dump sentinel_prime
```

Do not commit database dumps or backups - they can contain confidential data
and are excluded by `.gitignore`.

## 3. Apply migrations 002-008

The migration files are idempotent and are applied in filename order:

| File | Purpose |
|------|---------|
| `002_module7_module8.sql` | Digital Evidence Vault and Field Operations tables |
| `003_access_requests.sql` | Registration access-request approval |
| `004_fir_compliance.sql` | FIR compliance fields |
| `005_module8_operations_completion.sql` | Field operations completion columns |
| `006_module9_personnel_resources.sql` | Personnel profiles, duty rosters, resources and allocations |
| `007_module10_communication.sql` | Secure communication channels, messages, receipts and attachments |
| `008_module11_emergency.sql` | Emergency alerts, locations and notifications |

With the API server dependencies installed and `apps/server/.env` configured:

```bash
npm run db:migrate
```

The script (`scripts/migrate-db.js`) connects using the `DB_*` values from
`apps/server/.env` and applies every SQL file in `database/migrations/`. You can
also apply individual files manually with `psql`:

```bash
psql -U postgres -h localhost -d sentinel_prime -v ON_ERROR_STOP=1 -f database/migrations/002_module7_module8.sql
# ... repeat in order through 008_module11_emergency.sql
```

If you prefer a clean database instead of migrating old data, create a new
empty database and apply `database/schema.sql` followed by `database/seed.sql`
(see `SETUP_AND_RECOVERY.md`).

## 4. Verify

```bash
psql -U postgres -h localhost -d sentinel_prime -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';"
# expected: 49

psql -U postgres -h localhost -d sentinel_prime -c "SELECT role_name FROM user_roles ORDER BY role_name;"
# expected: Admin, Analyst, Commander, Officer
```

Existing real accounts and records are preserved by migrations. Do not load
sample/demo accounts into a live installation. If any old archive or earlier
repository history contained real credentials, rotate those credentials before
using this installation.
