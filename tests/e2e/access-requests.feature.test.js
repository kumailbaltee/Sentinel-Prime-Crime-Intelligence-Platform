/**
 * Feature test — the access-request approval workflow.
 *
 *   node tests/e2e/access-requests.feature.test.js
 *
 * Covers the rule the platform is built on: registering raises a *request*,
 * it never grants a role. The account holds nothing until an administrator
 * approves the request, and the approval is the only way a role is ever
 * granted.
 */
const { call, json, connect, createAccount, signIn, codeFor, purgeOperationalData } = require('./helpers.js');

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
    if (cond) { pass++; console.log('  PASS  ' + name); }
    else { fail++; console.log('  FAIL  ' + name + '  ' + detail); }
};

(async () => {
    const { redis, pool } = await connect();

    try {
        // ── an administrator exists, so requests have somewhere to go ───────
        console.log('=== Setup ===');
        const administrator = await createAccount(pool, redis, { role: 'Admin', name: 'Suite Administrator' });
        const adminToken = await signIn(pool, redis, administrator.email, administrator.password);
        check('the administrator can sign in', !!adminToken, 'no token');

        // ── 1. A registration raises a request ──────────────────────────────
        console.log('\n=== A signup raises a request ===');
        const email = `probe.request.${Date.now()}@sentinel.test`;
        const reg = await call('/auth/register', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'Requesting Officer', email, password: 'Str0ng!Passw0rd',
                role: 'Commander', rank: 'Sub-Inspector', station: 'Islamabad Central'
            })
        });
        check('the registration is accepted', reg.status === 201, `status=${reg.status}`);
        check('it reports that approval is required', reg.body?.requires_approval === true,
            JSON.stringify(reg.body));
        check('it is held as pending', reg.body?.approval_status === 'pending',
            JSON.stringify(reg.body));
        check('it holds no privileged role yet', reg.body?.granted_role === 'Officer',
            `granted=${reg.body?.granted_role}`);
        check('the role it asked for is recorded', reg.body?.requested_role === 'Commander',
            `requested=${reg.body?.requested_role}`);

        const stored = (await pool.query(
            'SELECT id, role, approval_status, requested_role FROM users WHERE email = $1', [email]
        )).rows[0];
        check('the account is stored as pending', stored?.approval_status === 'pending',
            `status=${stored?.approval_status}`);
        check('the stored role is the least-privileged one', stored?.role === 'Officer',
            `role=${stored?.role}`);
        check('the requested role is kept beside it', stored?.requested_role === 'Commander',
            `requested=${stored?.requested_role}`);

        const request = (await pool.query(
            'SELECT id, status, requested_role FROM access_requests WHERE user_id = $1', [stored.id]
        )).rows[0];
        check('an access request was raised', !!request, 'no request');
        check('the request is pending', request?.status === 'pending', `status=${request?.status}`);
        check('the request names the role', request?.requested_role === 'Commander',
            `requested=${request?.requested_role}`);

        // ── 2. A pending account cannot sign in ─────────────────────────────
        console.log('\n=== A pending account is refused ===');
        const login = await call('/auth/login', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password: 'Str0ng!Passw0rd' })
        });
        check('a pending account cannot sign in', login.status === 403, `status=${login.status}`);
        check('the refusal names the reason', login.body?.code === 'ACCOUNT_PENDING_APPROVAL',
            JSON.stringify(login.body));

        // The address may be confirmed, but no session is issued.
        const otp = await codeFor(pool, redis, email);
        const verified = await call('/auth/verify-otp', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, otp })
        });
        check('the address can still be confirmed', verified.status === 200, `status=${verified.status}`);
        check('the account is reported as pending', verified.body?.approval_status === 'pending',
            JSON.stringify(verified.body));
        check('no session is issued while it is pending', !verified.body?.accessToken,
            JSON.stringify(verified.body));

        // ── 3. Only an administrator may review the queue ──────────────────
        console.log('\n=== The queue is administrator-only ===');
        const officer = await createAccount(pool, redis, { role: 'Officer', name: 'Queue Officer' });
        const officerToken = await signIn(pool, redis, officer.email, officer.password);

        const officerList = await call('/admin/requests', {
            headers: { Authorization: `Bearer ${officerToken}` }
        });
        check('an officer cannot list the access requests', officerList.status === 403,
            `status=${officerList.status}`);

        const officerApprove = await call(`/admin/requests/${request.id}/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officerToken}` },
            body: JSON.stringify({})
        });
        check('an officer cannot approve an access request', officerApprove.status === 403,
            `status=${officerApprove.status}`);

        const anonymous = await call('/admin/requests');
        check('the queue is not open to anonymous callers', anonymous.status === 401,
            `status=${anonymous.status}`);

        const list = await call('/admin/requests', {
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        check('the administrator can list the access requests', list.status === 200, `status=${list.status}`);
        check('the queue reports the pending count', list.body?.pending >= 1, JSON.stringify(list.body?.pending));
        check('the request appears in the queue',
            (list.body?.requests || []).some(r => r.id === request.id),
            JSON.stringify((list.body?.requests || []).map(r => r.id)));

        // ── 4. Approving grants the role ────────────────────────────────────
        console.log('\n=== Approving grants the role ===');
        const approve = await call(`/admin/requests/${request.id}/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
            body: JSON.stringify({ note: 'Cleared for command staff' })
        });
        check('the approval succeeds', approve.status === 200, `status=${approve.status} ${JSON.stringify(approve.body)}`);
        check('it reports the granted role', approve.body?.user?.role === 'Commander',
            JSON.stringify(approve.body?.user));

        const after = (await pool.query(
            'SELECT role, approval_status, requested_role FROM users WHERE id = $1', [stored.id]
        )).rows[0];
        check('the account now holds the requested role', after?.role === 'Commander', `role=${after?.role}`);
        check('the account is approved', after?.approval_status === 'approved', `status=${after?.approval_status}`);
        check('the pending request is cleared', after?.requested_role === null, `requested=${after?.requested_role}`);

        const closed = (await pool.query(
            'SELECT status, reviewed_by, review_note FROM access_requests WHERE id = $1', [request.id]
        )).rows[0];
        check('the request is closed as approved', closed?.status === 'approved', `status=${closed?.status}`);
        check('the decision is attributed to the administrator', closed?.reviewed_by === administrator.id,
            `reviewer=${closed?.reviewed_by}`);
        check('the note is kept', closed?.review_note === 'Cleared for command staff',
            `note=${closed?.review_note}`);

        // The account can now sign in with the role it asked for.
        const loginAfter = await call('/auth/login', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password: 'Str0ng!Passw0rd' })
        });
        check('the approved account can sign in', loginAfter.status === 200, `status=${loginAfter.status}`);

        const session = await signIn(pool, redis, email, 'Str0ng!Passw0rd');
        check('it receives a session', !!session, 'no token');

        const me = await call('/auth/me', { headers: { Authorization: `Bearer ${session}` } });
        check('the session holds the approved role', me.body?.role === 'Commander', `role=${me.body?.role}`);
        check('the session reports the approval state', me.body?.approval_status === 'approved',
            `status=${me.body?.approval_status}`);

        // ── 5. Refusing closes the account ─────────────────────────────────
        console.log('\n=== Refusing closes the account ===');
        const refusedEmail = `probe.refused.${Date.now()}@sentinel.test`;
        await call('/auth/register', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'Refused Applicant', email: refusedEmail,
                password: 'Str0ng!Passw0rd', role: 'Analyst'
            })
        });
        const refusedUser = (await pool.query(
            'SELECT id FROM users WHERE email = $1', [refusedEmail]
        )).rows[0];
        const refusedRequest = (await pool.query(
            'SELECT id FROM access_requests WHERE user_id = $1', [refusedUser.id]
        )).rows[0];

        const reject = await call(`/admin/requests/${refusedRequest.id}/reject`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
            body: JSON.stringify({ note: 'Not cleared for this station' })
        });
        check('the refusal succeeds', reject.status === 200, `status=${reject.status}`);

        const refused = (await pool.query(
            'SELECT role, approval_status, is_active FROM users WHERE id = $1', [refusedUser.id]
        )).rows[0];
        check('the account is marked as refused', refused?.approval_status === 'rejected',
            `status=${refused?.approval_status}`);
        check('the account is disabled', refused?.is_active === false, `active=${refused?.is_active}`);
        check('no role was granted', refused?.role === 'Officer', `role=${refused?.role}`);

        const refusedLogin = await call('/auth/login', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: refusedEmail, password: 'Str0ng!Passw0rd' })
        });
        check('a refused account cannot sign in', refusedLogin.status === 403, `status=${refusedLogin.status}`);
        check('the refusal names the reason', refusedLogin.body?.code === 'ACCOUNT_REJECTED',
            JSON.stringify(refusedLogin.body));

        // ── 6. A decided request cannot be decided twice ────────────────────
        console.log('\n=== A request is decided once ===');
        const again = await call(`/admin/requests/${request.id}/approve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
            body: JSON.stringify({})
        });
        check('an already-approved request cannot be approved again', again.status === 400,
            `status=${again.status}`);

        // ── 7. The decision is on the record ───────────────────────────────
        console.log('\n=== The audit trail ===');
        const audit = (await pool.query(
            `SELECT action FROM audit_logs
              WHERE table_name = 'access_requests' AND record_id = $1
              ORDER BY id`,
            [request.id]
        )).rows.map(r => r.action);
        check('the approval is recorded', audit.includes('ACCESS_REQUEST_APPROVED'),
            JSON.stringify(audit));
        check('the request itself is recorded', audit.includes('ACCESS_REQUEST_RAISED'),
            JSON.stringify(audit));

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
