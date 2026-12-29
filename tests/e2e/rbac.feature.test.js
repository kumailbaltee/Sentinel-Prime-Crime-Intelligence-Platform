/**
 * Feature test — role separation and access control.
 *
 *   node tests/e2e/rbac.feature.test.js
 *
 * This is the suite that proves the requirements:
 *
 *   • registration never grants a privileged role
 *   • each role reaches its own features and is refused the others
 *   • the Admin role is limited to user account management
 *   • the Officer role is limited to its own cases
 *   • the database permission mirror matches the server matrix
 */
const fs = require('fs');
const path = require('path');
const { call, json, connect, createAccount, signIn, purgeOperationalData } = require('./helpers.js');

const REPO = path.join(__dirname, '..', '..');

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
    if (cond) { pass++; console.log('  PASS  ' + name); }
    else { fail++; console.log('  FAIL  ' + name + '  ' + detail); }
};

(async () => {
    const { redis, pool } = await connect();

    try {
        // ═══ 1. Registration raises a request, it never grants a role ═══════
        console.log('=== Registration cannot escalate ===');

        // An administrator must exist before a request can be reviewed, so
        // the suite creates one the way an operator would.
        await createAccount(pool, redis, { role: 'Admin', name: 'Suite Administrator' });

        const escalate = await call('/auth/register', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'Escalation Attempt', email: `probe.escalate.${Date.now()}@sentinel.test`,
                password: 'Str0ng!Passw0rd', role: 'Admin'
            })
        });
        check('a signup naming Admin is accepted as a request', escalate.status === 201, `status=${escalate.status}`);
        check('it is held for approval', escalate.body?.approval_status === 'pending', JSON.stringify(escalate.body));
        check('it says that approval is required', escalate.body?.requires_approval === true, JSON.stringify(escalate.body));
        check('it holds no privileged role yet', escalate.body?.granted_role === 'Officer',
            `granted=${escalate.body?.granted_role}`);

        const escalateRow = (await pool.query(
            "SELECT role, approval_status, requested_role FROM users WHERE email LIKE 'probe.escalate.%' ORDER BY id DESC LIMIT 1"
        )).rows[0];
        check('the stored account holds the least-privileged role', escalateRow?.role === 'Officer',
            `role=${escalateRow?.role}`);
        check('the account is marked as pending', escalateRow?.approval_status === 'pending',
            `status=${escalateRow?.approval_status}`);
        check('the role it asked for is recorded', escalateRow?.requested_role === 'Admin',
            `requested=${escalateRow?.requested_role}`);

        const requestRow = (await pool.query(
            "SELECT status, requested_role FROM access_requests WHERE user_id = (SELECT id FROM users WHERE email LIKE 'probe.escalate.%' ORDER BY id DESC LIMIT 1)"
        )).rows[0];
        check('an access request was raised', requestRow?.status === 'pending', JSON.stringify(requestRow));
        check('the request names the Admin role', requestRow?.requested_role === 'Admin',
            `requested=${requestRow?.requested_role}`);

        // All four roles may be asked for; none of them is granted on the spot.
        for (const role of ['Officer', 'Analyst', 'Commander', 'Admin']) {
            const r = await call('/auth/register', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: `Probe ${role}`, email: `probe.sel.${role.toLowerCase()}.${Date.now()}@sentinel.test`,
                    password: 'Str0ng!Passw0rd', role
                })
            });
            check(`a signup asking for ${role} is accepted`, r.status === 201, `status=${r.status}`);
            check(`the ${role} request is held for approval`, r.body?.approval_status === 'pending',
                `status=${r.body?.approval_status}`);
            check(`the ${role} role is not granted on the spot`, r.body?.granted_role === 'Officer',
                `granted=${r.body?.granted_role}`);
        }

        // A registration with no role at all must still work.
        const noRole = await call('/auth/register', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'No Role Given', email: `probe.norole.${Date.now()}@sentinel.test`,
                password: 'Str0ng!Passw0rd'
            })
        });
        check('a signup without a role is accepted', noRole.status === 201, `status=${noRole.status}`);
        check('it requests the least-privileged role', noRole.body?.role === 'Officer', `role=${noRole.body?.role}`);

        // ═══ 2. The permission matrix ═════════════════════════════════════
        console.log('\n=== Permission matrix ===');
        const { PERMISSIONS, ROLES } = require(path.join(REPO, 'apps', 'server', 'config', 'permissions'));

        check('four roles are defined', ROLES.length === 4, JSON.stringify(ROLES));
        for (const role of ROLES) {
            check(`${role} holds at least one permission`, (PERMISSIONS[role] || []).length > 0);
        }

        // The database mirror must not drift from the matrix.
        const seed = fs.readFileSync(path.join(REPO, 'database', 'seed.sql'), 'utf-8');
        let mirrorOk = true;
        for (const role of ROLES) {
            const idx = seed.indexOf(`role_name = '${role}';`);
            if (idx === -1) { mirrorOk = false; break; }
            const block = seed.slice(seed.lastIndexOf('UPDATE user_roles', idx), idx);
            const m = block.match(/"permissions": \[(.*?)\]/s);
            if (!m || JSON.stringify(JSON.parse(`[${m[1]}]`)) !== JSON.stringify(PERMISSIONS[role])) {
                mirrorOk = false;
                console.log(`      ${role} has drifted`);
            }
        }
        check('the database permission mirror matches the server matrix', mirrorOk);

        // ═══ 3. One account per role ══════════════════════════════════════
        const admin   = await createAccount(pool, redis, { role: 'Admin',     name: 'RBAC Admin' });
        const cmd     = await createAccount(pool, redis, { role: 'Commander', name: 'RBAC Commander' });
        const analyst = await createAccount(pool, redis, { role: 'Analyst',   name: 'RBAC Analyst' });
        const officer = await createAccount(pool, redis, { role: 'Officer',   name: 'RBAC Officer' });

        const tokens = {
            Admin:     await signIn(pool, redis, admin.email,   admin.password),
            Commander: await signIn(pool, redis, cmd.email,     cmd.password),
            Analyst:   await signIn(pool, redis, analyst.email, analyst.password),
            Officer:   await signIn(pool, redis, officer.email, officer.password)
        };

        // The session must carry the role's permissions.
        for (const [role, token] of Object.entries(tokens)) {
            const me = await json('/auth/me', 'GET', null, token);
            check(`${role} receives its permission list with the session`,
                JSON.stringify(me.permissions) === JSON.stringify(PERMISSIONS[role]),
                `got ${(me.permissions || []).length}`);
        }

        // ═══ 4. The Admin role is limited to account management ═══════════
        console.log('\n=== Admin: account management only ===');

        const adminOk = [
            ['GET',  '/admin/users'],
            ['GET',  '/admin/health'],
            ['GET',  '/audit/logs'],
            ['GET',  '/audit/anomalies'],
            ['GET',  '/auth/permissions']
        ];
        for (const [method, p] of adminOk) {
            const r = await call(p, { method, headers: { Authorization: `Bearer ${tokens.Admin}` } });
            check(`Admin may ${method} ${p}`, r.status === 200, `status=${r.status}`);
        }

        const adminDenied = [
            ['GET',  '/cases'],
            ['GET',  '/forecast/hotspots'],
            ['GET',  '/threat/reports'],
            ['GET',  '/profiler/offenders'],
            ['GET',  '/registry/criminals'],
            ['GET',  '/vault'],
            ['GET',  '/operations'],
            ['GET',  '/dashboard/stats'],
            ['POST', '/operations/messages']
        ];
        for (const [method, p] of adminDenied) {
            const r = await call(p, {
                method,
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.Admin}` },
                body: method === 'POST' ? JSON.stringify({ body: 'x' }) : undefined
            });
            check(`Admin is refused ${method} ${p}`, r.status === 403, `status=${r.status}`);
        }

        // ═══ 5. The Officer role is limited to field work ═════════════════
        console.log('\n=== Officer: field operations only ===');

        const officerOk = [
            ['GET',  '/cases'],
            ['GET',  '/vault'],
            ['GET',  '/operations'],
            ['GET',  '/operations/my-deployments'],
            ['GET',  '/registry/criminals'],
            ['GET',  '/audit/my-activity']
        ];
        for (const [method, p] of officerOk) {
            const r = await call(p, { method, headers: { Authorization: `Bearer ${tokens.Officer}` } });
            check(`Officer may ${method} ${p}`, r.status === 200, `status=${r.status}`);
        }

        const officerDenied = [
            ['GET',  '/admin/users'],
            ['GET',  '/admin/health'],
            ['GET',  '/audit/logs'],
            ['GET',  '/auth/permissions'],
            ['GET',  '/threat/reports'],
            ['GET',  '/profiler/offenders'],
            ['GET',  '/forecast/hotspots'],
            ['POST', '/forecast/predict'],
            ['GET',  '/operations/stats'],
            ['POST', '/registry/criminals']
        ];
        for (const [method, p] of officerDenied) {
            const r = await call(p, {
                method,
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.Officer}` },
                body: method === 'POST' ? JSON.stringify({ title: 'x', complainant_name: 'y', incident_date: '2026-01-01', crime_type: 'Theft', district: 'Lahore' }) : undefined
            });
            check(`Officer is refused ${method} ${p}`, r.status === 403, `status=${r.status}`);
        }

        // ═══ 6. The Analyst role is limited to analysis ═══════════════════
        console.log('\n=== Analyst: analysis and intelligence only ===');

        const analystOk = [
            ['GET',  '/threat/reports'],
            ['GET',  '/profiler/offenders'],
            ['GET',  '/forecast/hotspots'],
            ['POST', '/forecast/predict'],
            ['GET',  '/registry/criminals'],
            ['GET',  '/cases']
        ];
        for (const [method, p] of analystOk) {
            const r = await call(p, {
                method,
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.Analyst}` },
                body: method === 'POST' ? JSON.stringify({ district: 'Lahore', date: '2026-03-26', time_of_day: 'Night' }) : undefined
            });
            check(`Analyst may ${method} ${p}`, r.status === 200, `status=${r.status}`);
        }

        const analystDenied = [
            ['GET',  '/admin/users'],
            ['GET',  '/audit/logs'],
            ['GET',  '/operations'],
            ['GET',  '/operations/stats'],
            ['POST', '/cases'],
            ['POST', '/operations/messages']
        ];
        for (const [method, p] of analystDenied) {
            const r = await call(p, {
                method,
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.Analyst}` },
                body: method === 'POST' ? JSON.stringify({ title: 'x', complainant_name: 'y', incident_date: '2026-01-01', crime_type: 'Theft', district: 'Lahore' }) : undefined
            });
            check(`Analyst is refused ${method} ${p}`, r.status === 403, `status=${r.status}`);
        }

        // ═══ 7. The Commander role is limited to command ═══════════════════
        console.log('\n=== Commander: operational command only ===');

        const cmdOk = [
            ['GET',  '/cases'],
            ['GET',  '/operations'],
            ['GET',  '/operations/stats'],
            ['GET',  '/forecast/alerts'],
            ['GET',  '/profiler/watchlist'],
            ['GET',  '/vault'],
            ['POST', '/operations']
        ];
        for (const [method, p] of cmdOk) {
            const r = await call(p, {
                method,
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.Commander}` },
                body: method === 'POST' ? JSON.stringify({ title: 'probe mission', district: 'Lahore' }) : undefined
            });
            check(`Commander may ${method} ${p}`, r.status < 300, `status=${r.status}`);
        }

        const cmdDenied = [
            ['GET',  '/admin/users'],
            ['GET',  '/admin/health'],
            ['GET',  '/audit/logs'],
            ['GET',  '/audit/anomalies'],
            ['GET',  '/auth/permissions'],
            ['GET',  '/threat/reports'],
            ['POST', '/forecast/predict']
        ];
        for (const [method, p] of cmdDenied) {
            const r = await call(p, {
                method,
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.Commander}` },
                body: method === 'POST' ? JSON.stringify({ district: 'Lahore', date: '2026-03-26', time_of_day: 'Night' }) : undefined
            });
            check(`Commander is refused ${method} ${p}`, r.status === 403, `status=${r.status}`);
        }

        // ═══ 8. Officer case ownership and closure ════════════════════════
        console.log('\n=== Officer: only its own cases ===');

        // A Commander creates a case and assigns it to the Officer, so the
        // ownership rules can be exercised.
        const created = await json('/cases', 'POST', {
            title: 'RBAC ownership probe',
            complainant_name: 'Test Complainant',
            complainant_contact: '0300-0000000',
            incident_date: '2026-03-26',
            incident_time: '10:15',
            crime_type: 'Robbery',
            is_cognizable: 'true',
            province: 'Islamabad Capital Territory',
            city: 'Islamabad',
            district: 'Islamabad',
            incident_location: 'Constitution Avenue, Islamabad',
            applicant_cnic: '42101-1234567-1',
            accused: JSON.stringify([
                { name: 'Unidentified Suspect', physical_description: 'Male, medium build, fled the scene on foot' }
            ]),
            witnesses: '[]',
            description: 'Created by the RBAC suite to exercise the ownership rules.'
        }, tokens.Commander);
        const caseId = created.id;

        await json(`/cases/${caseId}/officers`, 'POST', { officer_id: officer.id }, tokens.Commander);

        const officerOwn = await call(`/cases/${caseId}`, { headers: { Authorization: `Bearer ${tokens.Officer}` } });
        check('an Officer can open a case assigned to them', officerOwn.status === 200, `status=${officerOwn.status}`);

        // A second officer must not be able to open it.
        const other = await createAccount(pool, redis, { role: 'Officer', name: 'RBAC Other Officer' });
        const otherToken = await signIn(pool, redis, other.email, other.password);
        const otherRead = await call(`/cases/${caseId}`, { headers: { Authorization: `Bearer ${otherToken}` } });
        check('an Officer cannot open a case assigned to someone else', otherRead.status === 403, `status=${otherRead.status}`);

        // An Officer may progress their own case but not close it.
        const closeIt = await call(`/cases/${caseId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.Officer}` },
            body: JSON.stringify({ status: 'Closed' })
        });
        check('an Officer cannot close a case', closeIt.status === 403, `status=${closeIt.status}`);

        const cmdRead = await call(`/cases/${caseId}`, { headers: { Authorization: `Bearer ${tokens.Commander}` } });
        check('a Commander can open any case', cmdRead.status === 200, `status=${cmdRead.status}`);

        const analystRead = await call(`/cases/${caseId}`, { headers: { Authorization: `Bearer ${tokens.Analyst}` } });
        check('an Analyst can read a case for context', analystRead.status === 200, `status=${analystRead.status}`);

        // ═══ 9. Role assignment is an Admin-only action ═══════════════════
        console.log('\n=== Role assignment ===');

        const promoteByOfficer = await call(`/admin/users/${officer.id}/role`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.Officer}` },
            body: JSON.stringify({ role: 'Admin' })
        });
        check('an Officer cannot grant a role', promoteByOfficer.status === 403, `status=${promoteByOfficer.status}`);

        const promoteByAnalyst = await call(`/admin/users/${officer.id}/role`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.Analyst}` },
            body: JSON.stringify({ role: 'Admin' })
        });
        check('an Analyst cannot grant a role', promoteByAnalyst.status === 403, `status=${promoteByAnalyst.status}`);

        const promoteByAdmin = await call(`/admin/users/${officer.id}/role`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.Admin}` },
            body: JSON.stringify({ role: 'Commander' })
        });
        check('an Admin can grant a role', promoteByAdmin.status === 200, `status=${promoteByAdmin.status}`);

        const newRole = (await pool.query('SELECT role FROM users WHERE id = $1', [officer.id])).rows[0];
        check('the new role is stored', newRole?.role === 'Commander', `role=${newRole?.role}`);

        // The promoted account's session must now carry the new permissions.
        const promotedToken = await signIn(pool, redis, officer.email, officer.password);
        const promotedMe = await json('/auth/me', 'GET', null, promotedToken);
        check('the promoted account holds the new role\'s permissions',
            JSON.stringify(promotedMe.permissions) === JSON.stringify(PERMISSIONS.Commander),
            `role=${promotedMe.role}`);

        // An Admin cannot change their own role and lock themselves out.
        const selfRole = await call(`/admin/users/${admin.id}/role`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokens.Admin}` },
            body: JSON.stringify({ role: 'Officer' })
        });
        check('an Admin cannot change their own role', selfRole.status === 400, `status=${selfRole.status}`);

        // ═══ 10. An unauthenticated request is refused ═════════════════════
        console.log('\n=== Unauthenticated access ===');
        for (const p of ['/cases', '/admin/users', '/vault', '/operations', '/audit/logs']) {
            const r = await call(p);
            check(`${p} refuses an anonymous request`, r.status === 401, `status=${r.status}`);
        }

        await purgeOperationalData(pool);
    } catch (err) {
        fail++;
        console.log('  FAIL  suite error: ' + err.message);
    } finally {
        await redis.quit().catch(() => {});
        await pool.end().catch(() => {});
    }

    console.log('');
    console.log('==========================================');
    console.log(`  PASSED: ${pass}    FAILED: ${fail}`);
    console.log('==========================================');
    process.exit(fail === 0 ? 0 : 1);
})();
