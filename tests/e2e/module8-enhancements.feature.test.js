/**
 * Module 8 — Field Operations Command Center: completion features.
 *
 * Covers the behaviours added for the final delivery:
 *   • officer availability conflict prevention (no double-booking)
 *   • mission lifecycle transition guards
 *   • the report review workflow (pending → approved / corrections, and
 *     approved = immutable)
 *   • the simulated-GPS flag on recorded positions
 *   • per-role data scoping (an Officer never sees another unit's telemetry)
 *   • Socket.io mission-membership admission through the join ack
 *
 * Requires the API server on :5000 and PostgreSQL + Redis (same as the rest
 * of the e2e suites).
 */
const path = require('path');
const { call, json, connect, createAllRoles, purgeOperationalData } = require('./helpers.js');
const { io: ioClient } = require(path.join(__dirname, '..', '..', 'apps', 'client', 'node_modules', 'socket.io-client'));

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
    if (cond) { pass++; console.log('  PASS  ' + name); }
    else { fail++; console.log('  FAIL  ' + name + '  ' + detail); }
};

const API_ORIGIN = (process.env.API_URL || 'http://127.0.0.1:5000/api').replace(/\/api$/, '');

(async () => {
const { redis, pool } = await connect();

try {
    await purgeOperationalData(pool);
    const roles = await createAllRoles(pool, redis);
    const { Admin, Commander, Officer, Analyst } = roles;

    // A second officer so the scoping rules have something to hide.
    const second = await (async () => {
        const { createAccount, signIn } = require('./helpers.js');
        const acct = await createAccount(pool, redis, { role: 'Officer', name: 'Suite Officer Two' });
        const token = await signIn(pool, redis, acct.email, acct.password);
        return { ...acct, token };
    })();

    console.log('=== M8 — Mission lifecycle and availability ===');

    // ── plan two missions ──────────────────────────────────────────────────
    const m1 = await json('/operations', 'POST', {
        title: 'Probe night patrol', mission_type: 'Patrol', priority: 'high',
        district: 'Lahore', location_name: 'Probe Sector'
    }, Commander.token);
    check('a commander can plan a mission', !!m1.id, JSON.stringify(m1).slice(0, 150));
    check('the mission receives a sequential code', /^OP-\d{4}-\d{4}$/.test(m1.mission_code || ''), m1.mission_code);

    const m2 = await json('/operations', 'POST', {
        title: 'Probe second patrol', mission_type: 'Patrol', priority: 'medium',
        district: 'Lahore'
    }, Commander.token);
    check('a second mission can be planned', !!m2.id, JSON.stringify(m2).slice(0, 120));

    // ── transition guards ──────────────────────────────────────────────────
    const reopen = await call(`/operations/${m1.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ status: 'planned' })
    });
    // planned → planned is a no-op that the guard allows; the interesting
    // case is a terminal state. Complete it first, then try to reopen.
    const start = await call(`/operations/${m1.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ status: 'active' })
    });
    check('planned → active is allowed', start.status === 200, `status=${start.status}`);

    // ── deployment + availability conflict ─────────────────────────────────
    const dep = await json(`/operations/${m1.id}/officers`, 'POST', { officer_id: Officer.id, role: 'team_lead' }, Commander.token);
    check('an officer can be deployed', dep.status === 'deployed', JSON.stringify(dep).slice(0, 150));

    const conflict = await call(`/operations/${m2.id}/officers`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ officer_id: Officer.id, role: 'field_officer' })
    });
    check('double-booking the same officer is refused with 409', conflict.status === 409, `status=${conflict.status}`);
    check('the conflict names the blocking mission', !!conflict.body?.conflict?.mission_code, JSON.stringify(conflict.body).slice(0, 200));

    // The mission options carry each officer's availability so the UI can
    // grey them out before the server has to refuse.
    const opts = await json('/operations/options', 'GET', null, Commander.token);
    const deployedOpt = (opts.officers || []).find(o => o.id === Officer.id);
    check('options report the active mission of a deployed officer', !!deployedOpt?.active_mission_id, JSON.stringify(deployedOpt).slice(0, 200));

    // ── recall frees the officer ───────────────────────────────────────────
    const recalled = await json(`/operations/${m1.id}/officers/${Officer.id}`, 'DELETE', null, Commander.token);
    check('an officer can be recalled', !!recalled.message, JSON.stringify(recalled).slice(0, 120));

    const redeploy = await json(`/operations/${m2.id}/officers`, 'POST', { officer_id: Officer.id }, Commander.token);
    check('a recalled officer is available again', redeploy.status === 'deployed', JSON.stringify(redeploy).slice(0, 150));

    // ── terminal states are terminal ───────────────────────────────────────
    const cancelM2 = await call(`/operations/${m2.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ status: 'cancelled' })
    });
    check('an active mission can be cancelled', cancelM2.status === 200, `status=${cancelM2.status}`);

    const reactivate = await call(`/operations/${m2.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ status: 'active' })
    });
    check('a cancelled mission cannot be reopened', reactivate.status === 400, `status=${reactivate.status}`);

    console.log('\n=== M8 — GPS telemetry and the simulated flag ===');

    // A device-sourced position is real; anything else is stored flagged.
    const devLoc = await json('/operations/locations', 'POST', {
        mission_id: m1.id, latitude: 31.5546, longitude: 74.3436, status: 'on_task', source: 'device'
    }, Officer.token);
    check('a device position is accepted', devLoc.status === 201 || !!devLoc.officer_id, JSON.stringify(devLoc).slice(0, 150));
    check('a device position is not flagged simulated', devLoc.is_simulated === false, JSON.stringify(devLoc).slice(0, 150));

    const simLoc = await json('/operations/locations', 'POST', {
        mission_id: m1.id, latitude: 31.5200, longitude: 74.3300, status: 'en_route', source: 'simulated'
    }, Officer.token);
    check('a simulated position is stored flagged', simLoc.is_simulated === true, JSON.stringify(simLoc).slice(0, 150));

    const manualLoc = await json('/operations/locations', 'POST', {
        mission_id: m1.id, latitude: 31.5100, longitude: 74.3200, source: 'manual'
    }, Officer.token);
    check('a manually entered position is stored flagged', manualLoc.is_simulated === true, JSON.stringify(manualLoc).slice(0, 150));

    const badSource = await call('/operations/locations', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Officer.token}` },
        body: JSON.stringify({ mission_id: m1.id, latitude: 31.5, longitude: 74.3, source: 'fake_satellite' })
    });
    check('an unknown location source is refused', badSource.status === 400, `status=${badSource.status}`);

    const badCoord = await call('/operations/locations', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Officer.token}` },
        body: JSON.stringify({ mission_id: m1.id, latitude: 999, longitude: 74.3 })
    });
    check('an out-of-range coordinate is refused', badCoord.status === 400, `status=${badCoord.status}`);

    // ── scoping: the other officer sees nothing of this mission ────────────
    const denied = await call(`/operations/${m1.id}`, {
        method: 'GET', headers: { Authorization: `Bearer ${second.token}` }
    });
    check('an officer outside the mission cannot open it', denied.status === 403, `status=${denied.status}`);

    const secondLoc = await json('/operations/locations', 'POST', {
        mission_id: null, latitude: 24.8607, longitude: 67.0011, source: 'device'
    }, second.token);
    check('an officer can record an unattached position', !!secondLoc.officer_id, JSON.stringify(secondLoc).slice(0, 120));

    const visible = await json('/operations/locations', 'GET', null, second.token);
    const foreign = (visible.data || []).filter(l => l.mission_id === m1.id);
    check('an officer never sees positions of missions it is not on', foreign.length === 0,
        JSON.stringify(foreign).slice(0, 200));
    const own = (visible.data || []).filter(l => l.officer_id === second.id);
    check('an officer still sees its own position', own.length >= 1, `own=${own.length}`);

    const statsDenied = await call('/operations/stats', {
        method: 'GET', headers: { Authorization: `Bearer ${Officer.token}` }
    });
    check('an officer cannot read command statistics', statsDenied.status === 403, `status=${statsDenied.status}`);

    const adminDenied = await call('/operations', {
        method: 'GET', headers: { Authorization: `Bearer ${Admin.token}` }
    });
    check('the administrator holds no operational permissions', adminDenied.status === 403, `status=${adminDenied.status}`);

    console.log('\n=== M8 — Post-mission report review workflow ===');

    // A report on m1 (mission the officer belongs to — via commander here,
    // the officer was recalled from m1; deploy again for the report path).
    await json(`/operations/${m1.id}/officers`, 'POST', { officer_id: Officer.id }, Commander.token);

    const rep = await json(`/operations/${m1.id}/report`, 'POST', {
        summary: 'Probe patrol summary — route clear, two suspicious persons questioned.',
        outcome: 'partial', incidents_count: 1, arrests_made: 0, evidence_collected: 2,
        performance_rating: 4, activities_performed: 'Patrol of Sector A, Cordon at Check Post 3',
        observations: 'Unlicensed motorcycle observed near the sector boundary.'
    }, Officer.token);
    check('an officer submits a mission report', !!rep.id, JSON.stringify(rep).slice(0, 150));
    check('a new report waits for review', rep.review_status === 'pending', rep.review_status);

    // A report on a mission the officer does not belong to is refused.
    const foreignReport = await call(`/operations/${m2.id}/report`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${second.token}` },
        body: JSON.stringify({ summary: 'Should not be allowed' })
    });
    check('an officer outside the mission cannot report on it', foreignReport.status === 403, `status=${foreignReport.status}`);

    // The reporting officer cannot approve their own report.
    const selfApprove = await call(`/operations/reports/${rep.id}/review`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Officer.token}` },
        body: JSON.stringify({ decision: 'approved' })
    });
    check('an officer cannot approve a report (no review permission)', selfApprove.status === 403, `status=${selfApprove.status}`);

    // A commander requests corrections.
    const corr = await json(`/operations/reports/${rep.id}/review`, 'POST', {
        decision: 'correction_requested', note: 'Add the checkpoint log reference.'
    }, Commander.token);
    check('a commander can request corrections', corr.review_status === 'correction_requested', corr.review_status);
    check('the review note is stored', !!corr.review_note, JSON.stringify(corr.review_note));

    // A correction without a note is refused.
    const corrNoNote = await call(`/operations/reports/${rep.id}/review`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ decision: 'correction_requested' })
    });
    check('requesting corrections requires a note', corrNoNote.status === 400, `status=${corrNoNote.status}`);

    // Another officer cannot touch the report.
    const foreignEdit = await call(`/operations/reports/${rep.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${second.token}` },
        body: JSON.stringify({ summary: 'Hijacked' })
    });
    check('only the reporting officer may correct a report', foreignEdit.status === 403, `status=${foreignEdit.status}`);

    // The officer corrects it; it returns to the review queue.
    const fixed = await json(`/operations/reports/${rep.id}`, 'PUT', {
        summary: 'Probe patrol summary — corrected with checkpoint log ref CL-77.',
        observations: 'Checkpoint log CL-77 attached.'
    }, Officer.token);
    check('the reporting officer can correct the report', fixed.review_status === 'pending', fixed.review_status);
    check('a corrected report clears the old review', !fixed.review_note && !fixed.reviewed_by, JSON.stringify(fixed).slice(0, 200));

    // Approve — and then everything about it is final.
    const approved = await json(`/operations/reports/${rep.id}/review`, 'POST', {
        decision: 'approved', note: 'Reviewed and accepted.'
    }, Commander.token);
    check('a commander can approve the report', approved.review_status === 'approved', approved.review_status);

    const editFinal = await call(`/operations/reports/${rep.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Officer.token}` },
        body: JSON.stringify({ summary: 'Trying to change a final report' })
    });
    check('an approved report can no longer be edited', editFinal.status === 400, `status=${editFinal.status}`);

    const reReview = await call(`/operations/reports/${rep.id}/review`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ decision: 'correction_requested', note: 'changed my mind' })
    });
    check('an approved report cannot be reviewed again', reReview.status === 400, `status=${reReview.status}`);

    const analystReview = await call(`/operations/reports/${rep.id}/review`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Analyst.token}` },
        body: JSON.stringify({ decision: 'approved' })
    });
    check('an analyst holds no review permission', analystReview.status === 403, `status=${analystReview.status}`);

    const reports = await json('/operations/reports', 'GET', null, Officer.token);
    check('the scoped report list shows the reviewed report', (reports.data || []).some(r => r.id === rep.id && r.review_status === 'approved'),
        JSON.stringify(reports).slice(0, 200));
    check('the report list exposes the reviewer name', (reports.data || []).some(r => r.id === rep.id && r.reviewed_by_name),
        JSON.stringify((reports.data || [])[0] || {}).slice(0, 200));

    console.log('\n=== M8 — Socket.io mission membership admission ===');

    const joinMission = (token, missionId) => new Promise((resolve) => {
        const s = ioClient(API_ORIGIN, { auth: { token }, reconnection: false, timeout: 5000 });
        const timer = setTimeout(() => { s.close(); resolve({ timedOut: true }); }, 5000);
        s.on('connect', () => {
            s.emit('join:mission', missionId, (ack) => {
                clearTimeout(timer);
                const result = { ack };
                s.close();
                resolve(result);
            });
        });
        s.on('connect_error', (err) => {
            clearTimeout(timer);
            s.close();
            resolve({ error: err.message });
        });
    });

    const okJoin = await joinMission(Officer.token, m1.id);
    check('a deployed officer is admitted to the mission room', okJoin.ack?.ok === true, JSON.stringify(okJoin));

    const badJoin = await joinMission(second.token, m1.id);
    check('an officer outside the mission is refused the room', badJoin.ack?.ok === false, JSON.stringify(badJoin));

    const cmdJoin = await joinMission(Commander.token, m1.id);
    check('a commander is admitted to any mission room', cmdJoin.ack?.ok === true, JSON.stringify(cmdJoin));

    const analystJoin = await joinMission(Analyst.token, m1.id);
    check('an analyst is refused the mission room', analystJoin.ack?.ok === false, JSON.stringify(analystJoin));

    const anonymous = await new Promise((resolve) => {
        const s = ioClient(API_ORIGIN, { reconnection: false, timeout: 5000 });
        const timer = setTimeout(() => { s.close(); resolve({ timedOut: true }); }, 5000);
        s.on('connect', () => { clearTimeout(timer); s.close(); resolve({ connected: true }); });
        s.on('connect_error', (err) => { clearTimeout(timer); s.close(); resolve({ error: err.message }); });
    });
    check('an anonymous socket is refused at the handshake', !!anonymous.error, JSON.stringify(anonymous));

} catch (err) {
    fail++;
    console.log('  FAIL  suite crashed: ' + err.message);
    console.log(err.stack);
} finally {
    await purgeOperationalData(pool).catch(() => {});
    await pool.end().catch(() => {});
    try { redis.disconnect(); } catch (_) {}
    console.log('\n==========================================');
    console.log(`  PASSED: ${pass}    FAILED: ${fail}`);
    console.log('==========================================');
    process.exit(fail > 0 ? 1 : 0);
}
})();
