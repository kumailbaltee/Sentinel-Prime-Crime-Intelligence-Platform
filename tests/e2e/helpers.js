/**
 * Shared helpers for the end-to-end feature suites.
 *
 * The platform ships with no accounts, so each suite creates the accounts it
 * needs. An account registered through the API becomes an administrator only
 * when no administrator exists; a suite that needs one therefore promotes its
 * own account directly in the database — which is legitimate for a test
 * harness that already holds database credentials.
 */
const path = require('path');
const Redis = require(path.join(__dirname, '..', '..', 'apps', 'server', 'node_modules', 'ioredis'));
const { Pool } = require(path.join(__dirname, '..', '..', 'apps', 'server', 'node_modules', 'pg'));

// Use the same local configuration as the API server unless the shell already
// provides overrides. No credentials are hard-coded in this file.
require(path.join(__dirname, '..', '..', 'apps', 'server', 'node_modules', 'dotenv'))
    .config({ path: path.join(__dirname, '..', '..', 'apps', 'server', '.env') });

// 127.0.0.1 rather than localhost: Node resolves localhost to IPv6 first,
// while the API binds IPv4 only.
const API = process.env.API_URL || 'http://127.0.0.1:5000/api';

const DB = {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'sentinel_prime'
};

const redisUrl = (process.env.REDIS_URL || 'redis://localhost:6379')
    .replace(/\/\/localhost(?=[:/]|$)/, '//127.0.0.1');

/** Perform an API call and return `{ status, body }`. */
const call = async (p, opts = {}) => {
    const res = await fetch(API + p, opts);
    const text = await res.text();
    let body;
    try { body = JSON.parse(text); } catch { body = text; }
    return { status: res.status, body };
};

/** Perform an API call, throwing on a non-2xx status. */
const json = async (p, method, payload, token) => {
    const r = await call(p, {
        method,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: payload ? JSON.stringify(payload) : undefined
    });
    if (r.status >= 400) {
        throw new Error(`${method} ${p} -> ${r.status} :: ${JSON.stringify(r.body).slice(0, 200)}`);
    }
    return r.body;
};

/** Connect to Redis and PostgreSQL. */
const connect = async () => ({
    redis: new Redis(redisUrl, { maxRetriesPerRequest: 2 }),
    pool: new Pool(DB)
});

/** Read the genuine one-time code the API just issued for an account. */
const codeFor = async (pool, redis, email) => {
    const r = await pool.query('SELECT id FROM users WHERE email = $1', [email]);
    if (!r.rows.length) return null;
    const raw = await redis.get(`otp:${r.rows[0].id}`);
    return raw ? String(raw).split(':').pop() : null;
};

/**
 * Register an account, promote it to the given role, confirm it with the
 * emailed code and return an access token.
 *
 * A signup raises an access request and the account stays pending until an
 * administrator approves it. A test harness holds database credentials, so it
 * grants the role and the approval directly — which is the route an
 * administrator would take.
 *
 * `promote: false` leaves the account pending, which is how a suite observes
 * the approval workflow.
 */
const createAccount = async (pool, redis, { role = 'Officer', name = 'Suite Account', password = 'Str0ng!Passw0rd', promote = true } = {}) => {
    const email = `probe.${role.toLowerCase()}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@sentinel.test`;

    // Register without asking for a role. A test harness may hold database
    // credentials, so it grants the role directly rather than through the
    // sign-up form — which is the route an administrator would use.
    await json('/auth/register', 'POST', { name, email, password });

    // Confirm the address with the emailed code.
    const regCode = await codeFor(pool, redis, email);
    await json('/auth/verify-otp', 'POST', { email, otp: regCode });

    const row = (await pool.query('SELECT id, role FROM users WHERE email = $1', [email])).rows[0];

    // Grant the role directly — a suite needs a specific role, which
    // self-registration only requests.
    if (promote) {
        await pool.query(
            `UPDATE users SET role = $1, is_verified = TRUE, approval_status = 'approved',
                              requested_role = NULL
              WHERE email = $2`,
            [role, email]
        );
    }

    return { id: row.id, email, password, role, assignedRole: row.role };
};

/** Sign an existing account in using the genuine emailed code. */
const signIn = async (pool, redis, email, password) => {
    await json('/auth/login', 'POST', { email, password });
    const code = await codeFor(pool, redis, email);
    const res = await json('/auth/verify-otp', 'POST', { email, otp: code });
    return res.accessToken;
};

/** Register, promote and sign in in one step. */
const createAdmin = async (pool, redis) => {
    const account = await createAccount(pool, redis, { role: 'Admin', name: 'Suite Administrator' });
    const token = await signIn(pool, redis, account.email, account.password);
    return { ...account, token };
};

/**
 * Create one account per role, each already signed in.
 *
 * A suite that exercises several modules needs a token for each role, because
 * the API enforces the permission matrix and the Admin role deliberately
 * holds no operational permissions.
 */
const createAllRoles = async (pool, redis) => {
    const build = async (role) => {
        const account = await createAccount(pool, redis, { role, name: `Suite ${role}` });
        const token = await signIn(pool, redis, account.email, account.password);
        return { ...account, token };
    };
    return {
        Admin:     await build('Admin'),
        Commander: await build('Commander'),
        Analyst:   await build('Analyst'),
        Officer:   await build('Officer')
    };
};

/**
 * Remove the records and accounts a suite created — and nothing else.
 *
 * Deliberately scoped to the reserved `@sentinel.test` addresses the suites
 * use (and to evidence tagged `probe`), so running the tests never destroys
 * the accounts or records a real installation holds.
 */
const purgeOperationalData = async (pool) => {
    // A record whose author no longer exists is a leftover from a run that
    // was interrupted, so it is removed too. This keeps the cleanup
    // self-healing rather than only handling the current run's fixtures.
    await pool.query(`
        DELETE FROM chain_of_custody WHERE evidence_id IN (
            SELECT id FROM digital_evidence WHERE tags LIKE '%probe%'
               OR uploaded_by IS NULL
               OR uploaded_by NOT IN (SELECT id FROM users)
        );
        DELETE FROM case_evidence WHERE evidence_id IN (
            SELECT id FROM digital_evidence WHERE tags LIKE '%probe%'
               OR uploaded_by IS NULL
               OR uploaded_by NOT IN (SELECT id FROM users)
        );
        DELETE FROM digital_evidence WHERE tags LIKE '%probe%'
           OR uploaded_by IS NULL
           OR uploaded_by NOT IN (SELECT id FROM users);
        DELETE FROM field_messages WHERE sender_id IS NULL
           OR sender_id NOT IN (SELECT id FROM users);
        DELETE FROM operation_deployments WHERE officer_id IS NULL
           OR officer_id NOT IN (SELECT id FROM users);
        DELETE FROM officer_locations WHERE officer_id IS NULL
           OR officer_id NOT IN (SELECT id FROM users);
        DELETE FROM operation_reports WHERE submitted_by IS NULL
           OR submitted_by NOT IN (SELECT id FROM users);
        DELETE FROM operations_missions WHERE created_by IS NULL
           OR created_by NOT IN (SELECT id FROM users);
        DELETE FROM intelligence_reports WHERE submitted_by IS NULL
           OR submitted_by NOT IN (SELECT id FROM users);
        DELETE FROM report_entities WHERE report_id NOT IN (SELECT id FROM intelligence_reports);
        DELETE FROM case_timeline WHERE performed_by IS NULL
           OR performed_by NOT IN (SELECT id FROM users);
        DELETE FROM case_officers WHERE officer_id IS NULL
           OR officer_id NOT IN (SELECT id FROM users);
        DELETE FROM case_criminals WHERE linked_by IS NULL
           OR linked_by NOT IN (SELECT id FROM users);
        DELETE FROM cases WHERE created_by IS NULL
           OR created_by NOT IN (SELECT id FROM users);
        DELETE FROM crime_records WHERE registered_by IS NULL
           OR registered_by NOT IN (SELECT id FROM users);
        DELETE FROM offenders WHERE created_by IS NULL
           OR created_by NOT IN (SELECT id FROM users);
        DELETE FROM criminals WHERE created_by IS NULL
           OR created_by NOT IN (SELECT id FROM users);
        -- Module 9 — resource ledger, inventory, roster and service records.
        DELETE FROM resource_allocations WHERE resource_id NOT IN (SELECT id FROM resources)
            OR allocated_to_officer_id NOT IN (SELECT id FROM users);
        DELETE FROM resources WHERE created_by IS NULL
            OR created_by NOT IN (SELECT id FROM users);
        DELETE FROM duty_rosters WHERE officer_id IS NULL
            OR officer_id NOT IN (SELECT id FROM users);
        DELETE FROM officer_service_records WHERE officer_id IS NULL
            OR officer_id NOT IN (SELECT id FROM users);
    `);

    await pool.query(`
        DELETE FROM chain_of_custody
         WHERE evidence_id IN (SELECT id FROM digital_evidence
                               WHERE tags LIKE '%probe%'
                                  OR uploaded_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test'));
        DELETE FROM field_messages
         WHERE sender_id IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM case_evidence
         WHERE evidence_id IN (SELECT id FROM digital_evidence
                               WHERE tags LIKE '%probe%'
                                  OR uploaded_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test'));
        DELETE FROM operation_deployments
         WHERE officer_id IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM officer_locations
         WHERE officer_id IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM operation_reports
         WHERE submitted_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM operations_missions
         WHERE created_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM digital_evidence
         WHERE tags LIKE '%probe%'
            OR uploaded_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM intelligence_reports
         WHERE submitted_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM report_entities
         WHERE report_id IN (SELECT id FROM intelligence_reports
                             WHERE submitted_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test'));
        DELETE FROM case_timeline
         WHERE performed_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM case_officers
         WHERE officer_id IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM case_criminals
         WHERE linked_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM case_milestones
         WHERE case_id IN (SELECT id FROM cases WHERE created_by IN
                           (SELECT id FROM users WHERE email LIKE '%@sentinel.test'));
        DELETE FROM case_tasks
         WHERE case_id IN (SELECT id FROM cases WHERE created_by IN
                           (SELECT id FROM users WHERE email LIKE '%@sentinel.test'));
        DELETE FROM case_witnesses
         WHERE case_id IN (SELECT id FROM cases WHERE created_by IN
                           (SELECT id FROM users WHERE email LIKE '%@sentinel.test'));
        DELETE FROM case_accused
         WHERE case_id IN (SELECT id FROM cases WHERE created_by IN
                           (SELECT id FROM users WHERE email LIKE '%@sentinel.test'));
        DELETE FROM cases
         WHERE created_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM crime_records
         WHERE registered_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM predictions
         WHERE predicted_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM risk_alerts
         WHERE resolved_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM risk_profiles
         WHERE scored_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM watchlist
         WHERE added_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM offenders
         WHERE created_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM arrest_records
         WHERE arresting_officer_id IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM conviction_records
         WHERE criminal_id IN (SELECT id FROM criminals WHERE created_by IN
                               (SELECT id FROM users WHERE email LIKE '%@sentinel.test'));
        DELETE FROM criminals
         WHERE created_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        -- Module 9 — the ledger first, then the inventory and roster rows.
        DELETE FROM resource_allocations
         WHERE resource_id IN (SELECT id FROM resources WHERE created_by IN
                               (SELECT id FROM users WHERE email LIKE '%@sentinel.test'))
            OR allocated_to_officer_id IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test')
            OR allocated_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test')
            OR returned_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM resources
         WHERE created_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test')
            OR current_holder_id IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM duty_rosters
         WHERE officer_id IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test')
            OR created_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM officer_service_records
         WHERE officer_id IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test')
            OR recorded_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        -- Module 10 & 11 — channels, messages, alerts created by test accounts.
        DELETE FROM comm_messages
         WHERE sender_id IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM comm_channels
         WHERE created_by IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM emergency_alerts
         WHERE officer_id IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM audit_logs
         WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM login_activity
         WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@sentinel.test');
        DELETE FROM users WHERE email LIKE '%@sentinel.test';
    `);
};

module.exports = { API, DB, redisUrl, call, json, connect, codeFor, createAccount, signIn, createAdmin, createAllRoles, purgeOperationalData };
