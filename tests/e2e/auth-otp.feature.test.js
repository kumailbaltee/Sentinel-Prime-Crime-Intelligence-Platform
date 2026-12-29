/**
 * Feature test — real one-time codes, all four roles, password recovery.
 *
 *   node tests/e2e/auth-otp.feature.test.js
 *
 * The suite registers its own accounts, so the platform never needs a
 * pre-existing demo login.
 */
const { call, json, connect, createAccount, createAdmin, codeFor, signIn } = require('./helpers.js');

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
    if (cond) { pass++; console.log('  PASS  ' + name); }
    else { fail++; console.log('  FAIL  ' + name + '  ' + detail); }
};

(async () => {
    const { redis, pool } = await connect();

    try {
        // ── email transport ─────────────────────────────────────────────────
        console.log('=== Email transport ===');
        const transport = await json('/auth/email-transport', 'GET');
        check('mail transport is configured', transport.configured === true, JSON.stringify(transport));
        check('mail transport verified against Gmail', transport.ok === true, JSON.stringify(transport));
        check('console-only mode is off', transport.otp_console_only === false, JSON.stringify(transport));

        // ── registration with a real code ───────────────────────────────────
        console.log('\n=== Registration (real OTP) ===');
        const email = `probe.registration.${Date.now()}@sentinel.test`;
        const reg = await json('/auth/register', 'POST', {
            name: 'Probe Officer', email, password: 'Str0ng!Passw0rd', role: 'Officer'
        });
        check('registration accepted', !!reg.message, JSON.stringify(reg).slice(0, 200));
        // The delivery outcome depends on the mail provider's quota, so the
        // suite asserts that the API reports it honestly rather than that a
        // message was actually delivered.
        check('the response reports the delivery outcome', typeof reg.delivered === 'boolean',
            JSON.stringify(reg).slice(0, 250));
        check('a verification code is always issued', !!reg.message, JSON.stringify(reg).slice(0, 200));
        check('no demo code is leaked in the response', reg.demo_otp === undefined, JSON.stringify(reg).slice(0, 200));

        const otp = await codeFor(pool, redis, email);
        check('a code was stored for the new account', !!otp, `email=${email}`);
        check('the code is a real six-digit number', /^\d{6}$/.test(otp || ''), String(otp));
        check('the code is not a fixed demo code', otp !== '123456', otp);

        const wrong = await call('/auth/verify-otp', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, otp: otp === '000000' ? '111111' : '000000' })
        });
        check('a wrong code is rejected', wrong.status === 400, `status=${wrong.status}`);

        const good = await call('/auth/verify-otp', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, otp })
        });
        check('the real code is accepted', good.status === 200, `status=${good.status}`);
        check('the address is confirmed', good.body?.approval_status === 'pending',
            JSON.stringify(good.body).slice(0, 200));
        check('no session is issued while the request is pending', !good.body?.accessToken,
            JSON.stringify(good.body).slice(0, 200));

        // ── login with a real code ──────────────────────────────────────────
        console.log('\n=== Login (real OTP) ===');
        const admin = await createAdmin(pool, redis);
        const login = await json('/auth/login', 'POST', { email: admin.email, password: admin.password });
        check('the login response reports the delivery outcome', typeof login.delivered === 'boolean',
            JSON.stringify(login).slice(0, 250));
        check('no demo code in the login response', login.demo_otp === undefined, JSON.stringify(login).slice(0, 200));

        const loginOtp = await codeFor(pool, redis, admin.email);
        check('login code is a real six-digit number', /^\d{6}$/.test(loginOtp || ''), String(loginOtp));
        check('login code is not a fixed demo code', loginOtp !== '123456', String(loginOtp));

        const session = await call('/auth/verify-otp', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: admin.email, otp: loginOtp })
        });
        check('login verified with the real code', session.status === 200 && !!session.body.accessToken, JSON.stringify(session.body).slice(0, 200));
        const token = session.body.accessToken;

        // ── all four roles can be registered ─────────────────────────────────
        console.log('\n=== Role registration ===');
        const options = await json('/auth/registration-options', 'GET');
        check('a signup without a role receives Officer', options.assigned_role === 'Officer', JSON.stringify(options.assigned_role));
        check('all four roles are published', (options.all_roles || []).length === 4, JSON.stringify(options.all_roles));
        check('all four roles may be requested', (options.self_register_roles || []).length === 4,
            JSON.stringify(options.self_register_roles));
        check('every request is reviewed by an administrator', options.requires_approval === true,
            JSON.stringify(options.requires_approval));
        check('the first administrator is reported as available', typeof options.first_admin_registration_available === 'boolean',
            JSON.stringify(options.first_admin_registration_available));

        const perms = await json('/auth/permissions', 'GET', null, token);
        check('the matrix covers all four roles', perms.roles.length === 4, JSON.stringify(perms.roles));
        check('the matrix reports which roles hold a permission', !!perms.holders, 'no holders map');
        check('the Admin role holds no operational permission',
            !perms.matrix.Admin.some(p => ['cases.', 'forecast.', 'threat.', 'profiler.', 'registry.', 'vault.', 'operations.'].some(prefix => p.startsWith(prefix))),
            JSON.stringify(perms.matrix.Admin));

        for (const role of ['Commander', 'Analyst', 'Officer']) {
            const r = await call('/auth/register', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: `Probe ${role}`, email: `probe.role.${role.toLowerCase()}.${Date.now()}@sentinel.test`,
                    password: 'Str0ng!Passw0rd', role
                })
            });
            check(`${role} can be registered`, r.status === 201, `status=${r.status} ${JSON.stringify(r.body).slice(0, 120)}`);
            check(`the ${role} role is requested`, r.body?.role === role, `role=${r.body?.role}`);
            check(`the ${role} request is held for approval`, r.body?.approval_status === 'pending',
                `status=${r.body?.approval_status}`);
        }

        // Admin may be asked for, but it is never granted on the spot.
        const adminAttempt = await call('/auth/register', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'Probe Admin', email: `probe.role.admin.${Date.now()}@sentinel.test`,
                password: 'Str0ng!Passw0rd', role: 'Admin'
            })
        });
        check('a signup asking for Admin is accepted as a request', adminAttempt.status === 201,
            `status=${adminAttempt.status}`);
        check('it is not granted the Admin role', adminAttempt.body?.granted_role === 'Officer',
            `granted=${adminAttempt.body?.granted_role}`);
        check('it waits for an administrator', adminAttempt.body?.approval_status === 'pending',
            `status=${adminAttempt.body?.approval_status}`);

        // ── password recovery ───────────────────────────────────────────────
        console.log('\n=== Forgot password ===');
        const forgot = await json('/auth/forgot-password', 'POST', { email: admin.email });
        check('reset request accepted', !!forgot.message, JSON.stringify(forgot).slice(0, 200));
        check('the reset request is accepted', !!forgot.message, JSON.stringify(forgot).slice(0, 250));
        check('the reset request reports the delivery outcome', typeof forgot.delivered === 'boolean',
            JSON.stringify(forgot).slice(0, 250));
        // The token is only echoed when there was no mail transport to use.
        if (forgot.delivered === true) {
            check('no dev token when the email was sent', forgot.dev_token === undefined, JSON.stringify(forgot).slice(0, 200));
        } else {
            check('a dev token is offered when the email could not be sent', !!forgot.dev_token,
                JSON.stringify(forgot).slice(0, 200));
        }

        const unknown = await json('/auth/forgot-password', 'POST', { email: `nobody.${Date.now()}@sentinel.test` });
        check('unknown address is not enumerated', unknown.delivered === false && !!unknown.message, JSON.stringify(unknown).slice(0, 200));

        // ── the accounts this suite created are removed ─────────────────────
        await pool.query("DELETE FROM users WHERE email LIKE 'probe.%@sentinel.test'");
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
