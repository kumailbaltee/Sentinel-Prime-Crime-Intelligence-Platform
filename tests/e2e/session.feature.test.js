/**
 * Feature test — session lifetime and the refresh path.
 *
 *   node tests/e2e/session.feature.test.js
 *
 * Covers the failure the browser reported: the access token expires, the
 * client must be able to exchange its refresh token and carry on, and the
 * API must answer an expired token with 401 (not 403) so the client knows it
 * should refresh rather than that it is forbidden.
 */
const path = require('path');
const jwt = require(path.join(__dirname, '..', '..', 'apps', 'server', 'node_modules', 'jsonwebtoken'));
const { call, json, connect, createAccount, signIn, purgeOperationalData } = require('./helpers.js');

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
    if (cond) { pass++; console.log('  PASS  ' + name); }
    else { fail++; console.log('  FAIL  ' + name + '  ' + detail); }
};

(async () => {
    const { redis, pool } = await connect();

    try {
        // The server's secret, so a token can be minted with a short life.
        require(path.join(__dirname, '..', '..', 'apps', 'server', 'node_modules', 'dotenv'))
            .config({ path: path.join(__dirname, '..', '..', 'apps', 'server', '.env') });
        const JWT_SECRET = process.env.JWT_SECRET;
        const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;
        check('the server secrets are available', !!JWT_SECRET && !!JWT_REFRESH_SECRET);

        const officer = await createAccount(pool, redis, { role: 'Officer', name: 'Session Officer' });
        const token = await signIn(pool, redis, officer.email, officer.password);

        // A valid token reaches a protected endpoint.
        const ok = await call('/cases', { headers: { Authorization: `Bearer ${token}` } });
        check('a valid token reaches a protected endpoint', ok.status === 200, `status=${ok.status}`);

        // ── an expired access token ─────────────────────────────────────────
        const expired = jwt.sign(
            { id: officer.id, name: officer.name, role: 'Officer', email: officer.email },
            JWT_SECRET,
            { expiresIn: '-1s' }
        );
        const withExpired = await call('/cases', { headers: { Authorization: `Bearer ${expired}` } });
        check('an expired token is refused with 401, not 403', withExpired.status === 401, `status=${withExpired.status}`);
        check('the refusal names the expiry', withExpired.body?.code === 'TOKEN_EXPIRED',
            JSON.stringify(withExpired.body));

        // ── the refresh token still works ───────────────────────────────────
        const login = await json('/auth/login', 'POST', { email: officer.email, password: officer.password });
        const userRow = (await pool.query('SELECT id FROM users WHERE email = $1', [officer.email])).rows[0];
        const raw = await redis.get(`otp:${userRow.id}`);
        const verified = await json('/auth/verify-otp', 'POST', {
            email: officer.email, otp: String(raw).split(':').pop()
        });

        check('verification returns a refresh token', !!verified.refreshToken, JSON.stringify(Object.keys(verified)));
        check('verification returns an access token', !!verified.accessToken);

        const refreshed = await json('/auth/refresh-token', 'POST', { refreshToken: verified.refreshToken });
        check('the refresh token yields a new access token', !!refreshed.accessToken, JSON.stringify(refreshed));

        const withRefreshed = await call('/cases', { headers: { Authorization: `Bearer ${refreshed.accessToken}` } });
        check('the new access token reaches a protected endpoint', withRefreshed.status === 200, `status=${withRefreshed.status}`);

        // A refresh token can be used only once it has been blacklisted.
        await json('/auth/logout', 'POST', { refreshToken: verified.refreshToken });
        const afterLogout = await call('/auth/refresh-token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken: verified.refreshToken })
        });
        check('a blacklisted refresh token is refused', afterLogout.status === 403, `status=${afterLogout.status}`);

        // ── a request without a token is still a plain 401 ─────────────────
        const anonymous = await call('/cases');
        check('an anonymous request is refused with 401', anonymous.status === 401, `status=${anonymous.status}`);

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
