/**
 * The authoritative role → permission matrix.
 *
 * This file is the single source of truth for what each role may do. Every
 * protected route in `apps/server/routes` is gated with
 * `requirePermission(...)`, which resolves the caller's role through this
 * matrix. The role strings themselves are never compared inline in a route
 * file, so a role can never quietly accumulate another role's features.
 *
 * The matrix is deliberately narrow. A role holds only the permissions its
 * own responsibilities need:
 *
 *   Admin      — user account management and the records of registered users
 *   Commander  — operational oversight, team coordination, resource monitoring
 *   Analyst    — crime data analysis, forecasting, threat intelligence
 *   Officer    — assigned cases, field operations, operational updates
 *
 * Modules 10–12 extend the same matrix rather than inventing new rules:
 * secure inter-agency communication (`comm.*`), the emergency response
 * channel (`emergency.*`) and the command intelligence dashboard
 * (`dashboard.read`). A Commander runs the channels and the alert desk; an
 * Officer may raise an SOS and answer one; an Analyst reads the traffic and
 * the dashboard but cannot send an emergency broadcast.
 *
 * The `user_roles.permissions` column in PostgreSQL mirrors this matrix for
 * display in the access-control screen. `tests/e2e/role-workspaces` asserts
 * that the two agree, so the copy cannot drift.
 */

const ROLES = ['Admin', 'Commander', 'Analyst', 'Officer'];

/**
 * The role a self-registered account receives when it does not ask for one.
 *
 * A signup that names no role gets the least-privileged one. A signup that
 * names a role has that role *requested*; an administrator grants it from
 * the access-request screen.
 */
const SELF_REGISTER_ROLE = 'Officer';

/**
 * The roles a visitor may select for themselves when registering.
 *
 * All four are offered, because the sign-up screen should show the whole
 * role model. The choice is never honoured on trust: the server records the
 * request and an administrator decides. Admin is included here only so the
 * *first* administrator on an empty installation can be created from the
 * public sign-up screen — every later request for it goes to an
 * administrator as well.
 *
 * Narrow this with `ALLOWED_SELF_REGISTER_ROLES` in the environment.
 */
const selfRegisterRoles = () => {
    const configured = (process.env.ALLOWED_SELF_REGISTER_ROLES || '')
        .split(',')
        .map(r => r.trim())
        .filter(Boolean);
    if (configured.length) {
        return configured.filter(r => ROLES.includes(r));
    }
    return ['Officer', 'Analyst', 'Commander', 'Admin'];
};

/**
 * May the very first administrator be created from the public sign-up
 * screen?
 *
 * An installation with no administrator cannot be administered at all, so
 * the first account that asks for the Admin role is granted it directly.
 * Every other account — including later requests for Admin — is reviewed by
 * an administrator first. Set `FIRST_ADMIN_REGISTRATION=false` to close this
 * off and require `npm run create:admin` instead.
 */
const firstAdminRegistrationEnabled = () =>
    process.env.FIRST_ADMIN_REGISTRATION !== 'false';

const PERMISSIONS = {
    // ── Admin ─────────────────────────────────────────────────────────────
    // Account management and the records of registered users. Nothing else:
    // no cases, no investigations, no intelligence, no field operations.
    Admin: [
        'users.read',
        'users.create',
        'users.update',
        'users.delete',
        'users.status',
        'users.role',
        'users.approve',
        'audit.read',
        'audit.anomalies',
        'permissions.read',
        'system.health'
    ],

    // ── Commander ─────────────────────────────────────────────────────────
    // Operational oversight, team coordination and resource monitoring.
    Commander: [
        'cases.read',
        'cases.create',
        'cases.update',
        'cases.close',
        'cases.assign',
        'forecast.read',
        'forecast.resolve',
        'profiler.watchlist',
        'registry.read',
        'vault.read',
        'vault.verify',
        'vault.transfer',
        'vault.delete',
        'operations.read',
        'operations.plan',
        'operations.deploy',
        'operations.report',
        'operations.review',
        'operations.message',
        'operations.locate',
        'operations.stats',
        'personnel.read',
        'personnel.update',
        'roster.read',
        'roster.manage',
        'resources.read',
        'resources.allocate',
        'resources.manage',
        'metrics.read',
        'comm.read',
        'comm.send',
        'comm.manage',
        'comm.broadcast',
        'emergency.sos',
        'emergency.read',
        'emergency.manage',
        'dashboard.read'
    ],

    // ── Analyst ───────────────────────────────────────────────────────────
    // Crime data analysis, forecasting, threat intelligence and analytical
    // reporting. Reads cases for context but never runs an investigation.
    Analyst: [
        'cases.read',
        'forecast.read',
        'forecast.predict',
        'threat.read',
        'threat.write',
        'threat.analyze',
        'profiler.read',
        'profiler.write',
        'profiler.watchlist',
        'registry.read',
        'registry.write',
        'registry.audit',
        'vault.read',
        'vault.upload',
        'vault.verify',
        'vault.delete',
        'comm.read',
        'comm.send',
        'emergency.read',
        'dashboard.read'
    ],

    // ── Officer ───────────────────────────────────────────────────────────
    // Assigned cases, field operations and operational updates. No analysis,
    // no command, no administration. The roster permission only ever reaches
    // the officer's own shifts — the SQL scopes it that way.
    Officer: [
        'cases.read',
        'cases.create',
        'cases.update',
        'registry.read',
        'vault.read',
        'vault.upload',
        'operations.read',
        'operations.report',
        'operations.message',
        'operations.locate',
        'roster.read',
        'comm.read',
        'comm.send',
        'emergency.sos',
        'emergency.read'
    ]
};

/** Every permission the platform knows about. */
const ALL_PERMISSIONS = [...new Set(Object.values(PERMISSIONS).flat())].sort();

/** The permissions a role holds. */
const permissionsFor = (role) => PERMISSIONS[role] || [];

/** Does a role hold a permission? */
const roleHas = (role, permission) => permissionsFor(role).includes(permission);

/** The roles that hold a permission. */
const rolesWith = (permission) => ROLES.filter(r => roleHas(r, permission));

module.exports = {
    ROLES,
    SELF_REGISTER_ROLE,
    selfRegisterRoles,
    firstAdminRegistrationEnabled,
    PERMISSIONS,
    ALL_PERMISSIONS,
    permissionsFor,
    roleHas,
    rolesWith
};
