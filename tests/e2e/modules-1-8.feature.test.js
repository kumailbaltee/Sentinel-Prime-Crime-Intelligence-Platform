const { call, json, connect, createAccount, signIn, createAllRoles, purgeOperationalData } = require('./helpers.js');

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
    if (cond) { pass++; console.log('  PASS  ' + name); }
    else { fail++; console.log('  FAIL  ' + name + '  ' + detail); }
};

(async () => {
const { redis, pool } = await connect();
let adminToken = null;

try {
    // ═══ M1: registration + OTP verification ═══════════════════════════════
    console.log('=== M1 — Secure Access & Identity Management ===');

    const weak = await call('/auth/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Weak Password', email: `weak.${Date.now()}@sentinel.test`, password: 'password', role: 'Officer' })
    });
    check('weak password rejected by policy', weak.status === 400, `status=${weak.status}`);
    check('policy explains why', Array.isArray(weak.body?.details?.errors) && weak.body.details.errors.length > 0,
        JSON.stringify(weak.body).slice(0, 150));

    // The sign-up screen reads its role list from a public endpoint.
    const options = await json('/auth/registration-options', 'GET');
    check('registration options are public', Array.isArray(options.self_register_roles), JSON.stringify(options).slice(0, 150));
    check('a signup receives the least-privileged role', options.assigned_role === 'Officer', JSON.stringify(options.assigned_role));
    check('all four roles are published', (options.all_roles || []).length === 4, JSON.stringify(options.all_roles));
    check('every request is reviewed by an administrator', options.requires_approval === true,
        JSON.stringify(options.requires_approval));
    check('the password policy is published', options.password_policy.length >= 5, `rules=${options.password_policy.length}`);

    // One account per role: the API enforces the permission matrix, so an
    // operational call has to be made with a role that holds it.
    const roles = await createAllRoles(pool, redis);
    adminToken = roles.Admin.token;
    check('an account can be registered and signed in', !!adminToken, 'no token');

    // The self-selectable roles are honoured; Admin is not among them.
    const asCommander = await call('/auth/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Probe Commander', email: `probe.second.admin.${Date.now()}@sentinel.test`, password: 'Str0ng!Passw0rd', role: 'Commander' })
    });
    check('a further account can be registered', asCommander.status === 201, `status=${asCommander.status}`);
    check('it requests the Commander role', asCommander.body?.role === 'Commander',
        `role=${asCommander.body?.role}`);
    check('it waits for an administrator', asCommander.body?.approval_status === 'pending',
        `status=${asCommander.body?.approval_status}`);

    const asAdmin = await call('/auth/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Probe Admin', email: `probe.third.admin.${Date.now()}@sentinel.test`, password: 'Str0ng!Passw0rd', role: 'Admin' })
    });
    check('a signup naming Admin is accepted as a request', asAdmin.status === 201, `status=${asAdmin.status}`);
    check('it is not granted the Admin role', asAdmin.body?.granted_role === 'Officer',
        `granted=${asAdmin.body?.granted_role}`);

    // ── permission matrix ──────────────────────────────────────────────────
    const perms = await json('/auth/permissions', 'GET', null, adminToken);
    check('RBAC matrix exposes all four roles', perms.roles.length === 4, JSON.stringify(perms.roles));
    check('RBAC matrix maps permissions per role', Object.keys(perms.matrix).length >= 4, JSON.stringify(Object.keys(perms.matrix)));
    check('RBAC matrix lists individual permissions', perms.all_permissions.length > 10, `count=${perms.all_permissions.length}`);
    check('RBAC matrix reports which roles hold a permission', !!perms.holders, 'no holders map');

    const policy = weak.body.details;
    check('password policy returns individual checks', policy?.checks?.length >= 5, `checks=${policy?.checks?.length}`);

    // ── forgot / reset password ────────────────────────────────────────────
    const forgot = await json('/auth/forgot-password', 'POST', { email: roles.Admin.email });
    check('forgot password request accepted', !!forgot.message, JSON.stringify(forgot).slice(0, 150));
    check('the reset request is accepted', !!forgot.message, JSON.stringify(forgot).slice(0, 200));
    check('the reset request reports the delivery outcome', typeof forgot.delivered === 'boolean',
        JSON.stringify(forgot).slice(0, 200));

    const tokenRow = (await pool.query(
        "SELECT otp_code FROM otp_tokens WHERE user_id = (SELECT id FROM users WHERE email=$1) AND purpose='reset' ORDER BY id DESC LIMIT 1",
        [roles.Admin.email]
    )).rows[0];

    if (tokenRow) {
        const reset = await json('/auth/reset-password', 'POST', { token: tokenRow.otp_code, newPassword: 'An0ther!Strong' });
        check('reset password accepted', !!reset.message, JSON.stringify(reset).slice(0, 150));

        const relogin = await signIn(pool, redis, roles.Admin.email, 'An0ther!Strong');
        check('the account can sign in with the new password', !!relogin, 'no token');

        // Put the original password back.
        const forget2 = await json('/auth/forgot-password', 'POST', { email: roles.Admin.email });
        const token2 = (await pool.query(
            "SELECT otp_code FROM otp_tokens WHERE user_id = (SELECT id FROM users WHERE email=$1) AND purpose='reset' ORDER BY id DESC LIMIT 1",
            [roles.Admin.email]
        )).rows[0];
        if (token2) await json('/auth/reset-password', 'POST', { token: token2.otp_code, newPassword: roles.Admin.password });
        const back = await signIn(pool, redis, roles.Admin.email, roles.Admin.password);
        check('the account can sign in again', !!back, 'no token');
    } else {
        check('reset token was recorded', false, 'no reset token in otp_tokens');
    }

    // ═══ M1: anomaly detection ═══════════════════════════════════════════
    const anomalies = await json('/audit/anomalies', 'GET', null, adminToken);
    check('anomaly detector returns a rule set', anomalies.rules.length === 4, JSON.stringify(anomalies.rules));
    check('anomaly detector reports findings', Array.isArray(anomalies.data), 'not an array');
    check('anomalies are explained in plain language',
        anomalies.data.length === 0 || anomalies.data.every(a => a.findings.every(f => typeof f.detail === 'string' && f.detail.length > 5)),
        JSON.stringify(anomalies.data[0] || {}).slice(0, 200));
    const la = await json('/audit/login-activity', 'GET', null, adminToken);
    check('login activity records the user agent', la.data.length === 0 || la.data.some(r => r.user_agent !== undefined), 'no rows');

    // ═══ M2: confidence interval + time profile ═══════════════════════════
    console.log('\n=== M2 — Crime Forecast Engine ===');
    const pred = await json('/forecast/predict', 'POST', { district: 'Lahore', date: '2026-03-26', time_of_day: 'Night' }, roles.Analyst.token);
    check('prediction returns a risk score', typeof pred.risk_score === 'number', JSON.stringify(pred).slice(0, 150));
    check('prediction returns a confidence interval', !!pred.confidence_interval, JSON.stringify(pred).slice(0, 200));
    check('interval lower bound is below the point estimate', pred.confidence_interval.lower <= pred.risk_score, JSON.stringify(pred.confidence_interval));
    check('interval upper bound is above the point estimate', pred.confidence_interval.upper >= pred.risk_score, JSON.stringify(pred.confidence_interval));
    check('interval is bounded to [0,1]', pred.confidence_interval.lower >= 0 && pred.confidence_interval.upper <= 1, JSON.stringify(pred.confidence_interval));
    check('prediction returns a time profile', pred.time_profile?.windows?.length === 4, JSON.stringify(pred.time_profile).slice(0, 200));
    check('time profile identifies the peak window', !!pred.time_profile?.peak_window, JSON.stringify(pred.time_profile).slice(0, 150));

    // ═══ M8: encrypted field radio ═══════════════════════════════════════
    console.log('\n=== M8 — Field Operations Command Center ===');

    const mission = await json('/operations', 'POST', {
        title: 'E2E probe mission', description: 'Created by the end-to-end test suite',
        mission_type: 'Patrol', priority: 'low', district: 'Islamabad',
        location_name: 'Test location', latitude: 33.6844, longitude: 73.0479
    }, roles.Commander.token);
    check('a mission can be planned', !!mission.mission_code, JSON.stringify(mission).slice(0, 150));

    const deployed = await createAccount(pool, redis, { role: 'Officer', name: 'Deployed Officer' });
    const outsider = await createAccount(pool, redis, { role: 'Officer', name: 'Outside Officer' });

    await json(`/operations/${mission.id}/officers`, 'POST', { officer_id: deployed.id, role: 'field_officer' }, roles.Commander.token);
    const deployedId = (await pool.query('SELECT id FROM users WHERE email = $1', [deployed.email])).rows[0].id;

    // The radio channel is restricted to the units deployed to the mission,
    // so the message is sent by the officer that was deployed.
    const deployedToken = await signIn(pool, redis, deployed.email, deployed.password);
    const sent = await json('/operations/messages', 'POST', {
        mission_id: mission.id, body: 'Unit 3 in position. Proceeding to the north gate.', priority: 'urgent'
    }, deployedToken);
    check('encrypted message accepted', !!sent.id, JSON.stringify(sent).slice(0, 200));
    check('message is flagged as encrypted', sent.encrypted === true, JSON.stringify(sent).slice(0, 150));
    check('message carries an IV', typeof sent.iv === 'string' && sent.iv.length === 32, String(sent.iv));

    const channel = await json(`/operations/messages?missionId=${mission.id}`, 'GET', null, deployedToken);
    check('channel history returned', channel.data.length >= 1, `count=${channel.data.length}`);
    check('message decrypts for participants', channel.data.some(m => m.body.includes('north gate')), JSON.stringify(channel.data[0]).slice(0, 200));

    const raw = (await pool.query('SELECT body_encrypted FROM field_messages ORDER BY id DESC LIMIT 1')).rows[0];
    check('ciphertext on disk does not contain the plaintext', !raw.body_encrypted.includes('north gate'), raw.body_encrypted.slice(0, 60));
    check('ciphertext on disk is hex', /^[0-9a-f]+$/.test(raw.body_encrypted), raw.body_encrypted.slice(0, 40));

    const missionDetail = await json(`/operations/${mission.id}`, 'GET', null, roles.Commander.token);
    const deployedIds = new Set((missionDetail.deployments || []).map(d => d.officer_id));
    check('the deployed officer is recorded', deployedIds.has(deployed.id), JSON.stringify([...deployedIds]));

    const outsiderToken = await signIn(pool, redis, outsider.email, outsider.password);
    const denied = await call(`/operations/messages?missionId=${mission.id}`, { headers: { Authorization: `Bearer ${outsiderToken}` } });
    check('non-participant is denied the channel', denied.status === 403, `status=${denied.status}`);

    const memberToken = await signIn(pool, redis, deployed.email, deployed.password);
    const allowed = await call(`/operations/messages?missionId=${mission.id}`, { headers: { Authorization: `Bearer ${memberToken}` } });
    check('deployed officer may read the channel', allowed.status === 200, `status=${allowed.status}`);

    // ═══ M6: investigation report ═══════════════════════════════════════
    console.log('\n=== M6 — Case & Investigation Management ===');
    const createdCase = await json('/cases', 'POST', {
        title: 'E2E probe case', complainant_name: 'Test Complainant', complainant_contact: '0300-0000000',
        incident_date: '2026-03-26', incident_time: '14:30', crime_type: 'Robbery',
        province: 'Islamabad Capital Territory', city: 'Islamabad', district: 'Islamabad',
        incident_location: 'Blue Area, Jinnah Avenue, Islamabad',
        applicant_cnic: '42101-1234567-1', is_cognizable: 'true',
        accused: JSON.stringify([
            { name: 'Unidentified Suspect', physical_description: 'Male, medium build, black jacket, fled on a motorcycle' }
        ]),
        witnesses: JSON.stringify([{ name: 'Bystander Witness', phone: '0300-1112223' }]),
        description: 'Created by the end-to-end test suite — robbery of a mobile phone near Blue Area.'
    }, roles.Officer.token);
    check('a FIR can be registered', !!createdCase.id, JSON.stringify(createdCase).slice(0, 150));
    check('the case receives a unique identifier', /^FIR-\d{4}-[A-Z]{3}-\d{5}$/.test(createdCase.case_id || ''), createdCase.case_id);

    const report = await json(`/cases/${createdCase.id}/report`, 'GET', null, roles.Officer.token);
    check('investigation report generated', !!report.report_title, JSON.stringify(report).slice(0, 150));
    check('report contains a case summary', !!report.case_summary, JSON.stringify(report).slice(0, 150));
    check('report contains milestone progress', !!report.milestones, JSON.stringify(report.milestones).slice(0, 150));

    // ═══ M3 / M4 / M5 ═══════════════════════════════════════════════════
    console.log('\n=== M3 / M4 / M5 ===');
    const createdReport = await json('/threat/reports', 'POST', {
        title: 'E2E probe intelligence', content: 'A test intelligence report submitted by the end-to-end suite.'
    }, roles.Analyst.token);
    check('an intelligence report can be submitted', !!createdReport.id, JSON.stringify(createdReport).slice(0, 150));

    const createdOffender = await json('/profiler/offenders', 'POST', {
        name: 'E2E Probe Offender', dob: '1990-01-01', cnic: '35201-9999999-9', gender: 'Male'
    }, roles.Analyst.token);
    check('an offender can be profiled', !!createdOffender.id, JSON.stringify(createdOffender).slice(0, 150));

    const createdCriminal = await json('/registry/criminals', 'POST', {
        name: 'E2E Probe Criminal', dob: '1990-01-01', cnic: '35201-8888888-8', nationality: 'Pakistani'
    }, roles.Analyst.token);
    check('a registry record can be created', !!createdCriminal.id, JSON.stringify(createdCriminal).slice(0, 150));

    const threats = await json('/threat/reports', 'GET', null, roles.Analyst.token);
    check('threat reports list', threats.data.length >= 1, `count=${threats.data.length}`);
    const offenders = await json('/profiler/offenders', 'GET', null, roles.Analyst.token);
    check('offenders list', offenders.data.length >= 1, `count=${offenders.data.length}`);
    const criminals = await json('/registry/criminals', 'GET', null, roles.Analyst.token);
    check('registry populated', criminals.data.length >= 1, `count=${criminals.data.length}`);

    // ── clean up the fixtures this suite created ────────────────────────────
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
