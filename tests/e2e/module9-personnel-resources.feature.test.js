/**
 * Module 9 — Personnel & Resource Management.
 *
 * Covers:
 *   • officer profiles reuse the `users` accounts (no second identity system,
 *     no credential exposure)
 *   • the service-record ledger, including the automatic rank-change entry
 *   • duty roster with conflict detection (including overnight shifts)
 *   • the equipment/vehicle inventory: allocation ledger, no double-booking,
 *     condition-aware returns
 *   • the metrics dashboard computed from real stored records
 *   • the role model: Commander manages, Officer reads own roster only,
 *     Admin/Analyst hold none of it
 *
 * Requires the API server on :5000 and PostgreSQL + Redis.
 */
const { call, json, connect, createAccount, signIn, createAllRoles, purgeOperationalData } = require('./helpers.js');

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
    if (cond) { pass++; console.log('  PASS  ' + name); }
    else { fail++; console.log('  FAIL  ' + name + '  ' + detail); }
};

(async () => {
const { redis, pool } = await connect();

try {
    await purgeOperationalData(pool);
    const roles = await createAllRoles(pool, redis);
    const { Admin, Commander, Analyst, Officer } = roles;

    // A second officer for roster conflict tests.
    const officer2Acct = await createAccount(pool, redis, { role: 'Officer', name: 'Suite Officer Two' });
    const officer2Token = await signIn(pool, redis, officer2Acct.email, officer2Acct.password);
    const officer2 = { ...officer2Acct, token: officer2Token };

    console.log('=== M9 — Officer profiles (reusing the users table) ===');

    const me = await json('/personnel/me', 'GET', null, Officer.token);
    check('any signed-in user can read their own profile', me.profile?.id === Officer.id, JSON.stringify(me.profile || {}).slice(0, 150));
    check('the profile never exposes credential material',
        !('password' in (me.profile || {})) && !('password_hash' in (me.profile || {})),
        Object.keys(me.profile || {}).join(','));
    check('the profile carries the new service fields', 'service_status' in (me.profile || {}) && 'unit' in (me.profile || {}),
        Object.keys(me.profile || {}).join(','));

    const list = await json('/personnel/officers', 'GET', null, Commander.token);
    check('a commander can list officer profiles', Array.isArray(list.data), JSON.stringify(list).slice(0, 120));
    check('the list never exposes credentials',
        (list.data || []).every(o => !('password' in o) && !('password_hash' in o)),
        JSON.stringify((list.data || [])[0] || {}).slice(0, 200));
    check('the list counts each officer\'s live footprint',
        (list.data || []).every(o => 'active_deployments' in o && 'upcoming_shifts' in o && 'held_resources' in o),
        JSON.stringify((list.data || [])[0] || {}).slice(0, 250));

    const filtered = await json(`/personnel/officers?q=${encodeURIComponent(Officer.email.split('@')[0].slice(0, 8))}`, 'GET', null, Commander.token);
    check('the list can be searched', Array.isArray(filtered.data), JSON.stringify(filtered).slice(0, 120));

    // ── profile updates ────────────────────────────────────────────────────
    const updated = await json(`/personnel/officers/${Officer.id}`, 'PUT', {
        rank: 'Inspector', unit: 'Probe Unit Alpha', phone: '0300-0000001',
        joining_date: '2020-01-15', service_status: 'active'
    }, Commander.token);
    check('a commander can update a profile', updated.rank === 'Inspector' && updated.unit === 'Probe Unit Alpha',
        JSON.stringify(updated).slice(0, 200));

    const rankRecord = await pool.query(
        "SELECT * FROM officer_service_records WHERE officer_id = $1 AND record_type = 'rank_change' ORDER BY id DESC LIMIT 1",
        [Officer.id]
    );
    check('a rank change writes a service record automatically', rankRecord.rows.length === 1 && rankRecord.rows[0].new_rank === 'Inspector',
        JSON.stringify(rankRecord.rows[0] || {}).slice(0, 200));

    const officerSelfUpdate = await call(`/personnel/officers/${Officer.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Officer.token}` },
        body: JSON.stringify({ unit: 'Self Promoted' })
    });
    check('an officer cannot edit profiles (no permission)', officerSelfUpdate.status === 403, `status=${officerSelfUpdate.status}`);

    const adminUpdate = await call(`/personnel/officers/${Officer.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Admin.token}` },
        body: JSON.stringify({ unit: 'Admin Touched' })
    });
    check('the administrator cannot edit operational profiles', adminUpdate.status === 403, `status=${adminUpdate.status}`);

    const analystList = await call('/personnel/officers', {
        method: 'GET', headers: { Authorization: `Bearer ${Analyst.token}` }
    });
    check('an analyst holds no personnel permission', analystList.status === 403, `status=${analystList.status}`);

    const badStatus = await call(`/personnel/officers/${Officer.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ service_status: 'on_mars' })
    });
    check('an unknown service status is refused', badStatus.status === 400, `status=${badStatus.status}`);

    // ── duplicate badge numbers ────────────────────────────────────────────
    await json(`/personnel/officers/${Officer.id}`, 'PUT', { badge_number: 'PROBE-1001' }, Commander.token);
    const clash = await call(`/personnel/officers/${officer2.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ badge_number: 'PROBE-1001' })
    });
    check('a service ID cannot be shared by two officers', clash.status === 409, `status=${clash.status}`);

    const ownBadge = await json(`/personnel/officers/${Officer.id}`, 'PUT', { badge_number: 'PROBE-1001' }, Commander.token);
    check('keeping your own service ID is not a clash', ownBadge.badge_number === 'PROBE-1001', JSON.stringify(ownBadge).slice(0, 120));

    // ── service records ────────────────────────────────────────────────────
    const svc = await json(`/personnel/officers/${Officer.id}/service-records`, 'POST', {
        record_type: 'training', title: 'Advanced surveillance course',
        description: 'Two-week course at the provincial training centre.',
        effective_date: '2025-06-01'
    }, Commander.token);
    check('a commander can add a service record', !!svc.id && svc.record_type === 'training', JSON.stringify(svc).slice(0, 150));

    const badRecord = await call(`/personnel/officers/${Officer.id}/service-records`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ record_type: 'made_up', title: 'Whatever' })
    });
    check('an unknown service record type is refused', badRecord.status === 400, `status=${badRecord.status}`);

    const profile = await json(`/personnel/officers/${Officer.id}`, 'GET', null, Commander.token);
    check('the profile view lists the service records',
        (profile.service_records || []).some(r => r.record_type === 'training'),
        JSON.stringify(profile.service_records || []).slice(0, 200));
    check('the service record shows who recorded it', (profile.service_records || []).some(r => r.recorded_by_name),
        JSON.stringify((profile.service_records || [])[0] || {}).slice(0, 200));

    const options = await json('/personnel/options', 'GET', null, Commander.token);
    check('personnel options publish the service statuses', (options.service_statuses || []).includes('active'), JSON.stringify(options).slice(0, 200));
    check('personnel options publish the record types', (options.service_record_types || []).includes('rank_change'), JSON.stringify(options).slice(0, 200));

    console.log('\n=== M9 — Duty roster with conflict detection ===');

    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const dayAfter = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

    const shift = await json('/roster', 'POST', {
        officer_id: Officer.id, shift_date: tomorrow, start_time: '08:00', end_time: '16:00',
        duty_location: 'Central Station', duty_type: 'patrol'
    }, Commander.token);
    check('a commander can schedule a shift', !!shift.id && shift.status === 'scheduled', JSON.stringify(shift).slice(0, 150));

    const overlap = await call('/roster', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ officer_id: Officer.id, shift_date: tomorrow, start_time: '14:00', end_time: '20:00' })
    });
    check('an overlapping shift is refused', overlap.status === 400, `status=${overlap.status}`);
    check('the conflict message names the existing shift', /conflict/i.test(overlap.body?.error || ''), JSON.stringify(overlap.body).slice(0, 200));

    const adjacent = await json('/roster', 'POST', {
        officer_id: Officer.id, shift_date: tomorrow, start_time: '16:00', end_time: '22:00'
    }, Commander.token);
    check('an adjacent (non-overlapping) shift is accepted', !!adjacent.id, JSON.stringify(adjacent).slice(0, 150));

    // Overnight awareness: 22:00 → 02:00 finishes the next day, so it must
    // clash with an early morning shift on the following date.
    const overnight = await call('/roster', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ officer_id: Officer.id, shift_date: tomorrow, start_time: '22:00', end_time: '02:00' })
    });
    // 22:00–02:00 on `tomorrow` overlaps nothing on `tomorrow` after 16:00–22:00
    // ends exactly at 22:00 — end == start of overnight is a boundary. Schedule
    // an early shift on dayAfter and confirm the clash with the overnight.
    check('a zero-length shift is refused', (await call('/roster', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ officer_id: Officer.id, shift_date: dayAfter, start_time: '10:00', end_time: '10:00' })
    })).status === 400, 'zero-length');

    const earlyNext = await call('/roster', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ officer_id: Officer.id, shift_date: dayAfter, start_time: '01:00', end_time: '07:00' })
    });
    // The overnight shift from `tomorrow` 22:00 runs into dayAfter 02:00, so
    // 01:00–07:00 on dayAfter overlaps it.
    check('an overnight shift blocks the next morning', earlyNext.status === 400, `status=${earlyNext.status}`);

    const noOfficer = await call('/roster', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ officer_id: 999999, shift_date: dayAfter, start_time: '09:00', end_time: '17:00' })
    });
    check('a shift must reference a real active account', noOfficer.status === 400, `status=${noOfficer.status}`);

    // An Officer only reads their own roster.
    const myRoster = await json('/roster', 'GET', null, Officer.token);
    check('an officer can read the roster endpoint', Array.isArray(myRoster.data), JSON.stringify(myRoster).slice(0, 120));
    check('an officer only sees their own shifts',
        (myRoster.data || []).every(s => s.officer_id === Officer.id),
        JSON.stringify((myRoster.data || []).slice(0, 3)).slice(0, 250));
    check('the roster rows carry the effective status', (myRoster.data || []).every(s => 'effective_status' in s),
        JSON.stringify((myRoster.data || [])[0] || {}).slice(0, 200));

    const officerCreate = await call('/roster', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Officer.token}` },
        body: JSON.stringify({ officer_id: Officer.id, shift_date: dayAfter, start_time: '12:00', end_time: '18:00' })
    });
    check('an officer cannot schedule shifts (no permission)', officerCreate.status === 403, `status=${officerCreate.status}`);

    const rosterOptions = await json('/roster/options', 'GET', null, Officer.token);
    check('roster options are readable by an officer', Array.isArray(rosterOptions.duty_types), JSON.stringify(rosterOptions).slice(0, 150));

    // Cancel keeps the row so the roster history survives.
    const cancelled = await json(`/roster/${adjacent.id}`, 'DELETE', null, Commander.token);
    check('a commander can cancel a shift', !!cancelled.message, JSON.stringify(cancelled).slice(0, 120));
    const stillThere = await pool.query('SELECT status FROM duty_rosters WHERE id = $1', [adjacent.id]);
    check('cancelling keeps the roster row', stillThere.rows.length === 1 && stillThere.rows[0].status === 'cancelled',
        JSON.stringify(stillThere.rows[0] || {}));

    console.log('\n=== M9 — Equipment & vehicle inventory ===');

    const kit = await json('/resources', 'POST', {
        resource_type: 'equipment', name: 'Probe Radio Set', category: 'Communications',
        serial_number: 'SN-PROBE-1', condition_grade: 'good'
    }, Commander.token);
    check('a commander can add equipment', !!kit.id && /^EQ-\d{4}-\d{4}$/.test(kit.resource_code || ''), JSON.stringify(kit).slice(0, 150));
    check('new equipment starts available', kit.status === 'available', kit.status);

    const vehicle = await json('/resources', 'POST', {
        resource_type: 'vehicle', name: 'Probe Patrol Vehicle', category: 'Patrol',
        make_model: 'Toyota Corolla', condition_grade: 'good'
    }, Commander.token);
    check('a vehicle receives a VH code', /^VH-\d{4}-\d{4}$/.test(vehicle.resource_code || ''), vehicle.resource_code);

    const badType = await call('/resources', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ resource_type: 'helicopter', name: 'Air support' })
    });
    check('an unknown resource type is refused', badType.status === 400, `status=${badType.status}`);

    const alloc = await json(`/resources/${kit.id}/allocate`, 'POST', {
        officer_id: Officer.id, notes: 'Issued for the probe patrol'
    }, Commander.token);
    check('an available item can be allocated', alloc.resource?.status === 'allocated', JSON.stringify(alloc).slice(0, 150));
    check('the allocation ledger records the holder', alloc.allocation?.allocated_to_officer_id === Officer.id, JSON.stringify(alloc.allocation || {}).slice(0, 150));

    const doubleAlloc = await call(`/resources/${kit.id}/allocate`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({ officer_id: officer2.id })
    });
    check('an allocated item cannot be issued twice', doubleAlloc.status === 409, `status=${doubleAlloc.status}`);

    const officerAlloc = await call(`/resources/${kit.id}/allocate`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Officer.token}` },
        body: JSON.stringify({ officer_id: Officer.id })
    });
    check('an officer cannot allocate inventory (no permission)', officerAlloc.status === 403, `status=${officerAlloc.status}`);

    // The inventory list reflects the live holder.
    const inventory = await json('/resources', 'GET', null, Commander.token);
    const held = (inventory.data || []).find(r => r.id === kit.id);
    check('the inventory shows the current holder', held?.holder_name && held?.status === 'allocated', JSON.stringify(held || {}).slice(0, 200));
    check('the inventory publishes status counts', typeof inventory.counts === 'object' && inventory.counts.allocated >= 1,
        JSON.stringify(inventory.counts || {}));

    // Return with damage routes the item to maintenance.
    const returned = await json(`/resources/${kit.id}/return`, 'POST', {
        return_condition: 'poor', notes: 'Water damage during the patrol'
    }, Commander.token);
    check('a return closes the ledger entry', returned.allocation?.status === 'returned', JSON.stringify(returned.allocation || {}).slice(0, 150));
    check('a damaged return routes the item to maintenance', returned.resource?.status === 'under_maintenance', returned.resource?.status);
    check('the return records the condition', returned.resource?.condition_grade === 'poor', returned.resource?.condition_grade);

    const noAllocReturn = await call(`/resources/${vehicle.id}/return`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Commander.token}` },
        body: JSON.stringify({})
    });
    check('returning an item that was never issued is refused', noAllocReturn.status === 404, `status=${noAllocReturn.status}`);

    // A good return puts it back into circulation.
    const vAlloc = await json(`/resources/${vehicle.id}/allocate`, 'POST', { officer_id: Officer.id }, Commander.token);
    check('the vehicle can be allocated', vAlloc.resource?.status === 'allocated', JSON.stringify(vAlloc).slice(0, 120));
    const vReturn = await json(`/resources/${vehicle.id}/return`, 'POST', { return_condition: 'good' }, Commander.token);
    check('a good return puts the vehicle back in circulation', vReturn.resource?.status === 'available', vReturn.resource?.status);

    const history = await json(`/resources/${kit.id}/history`, 'GET', null, Commander.token);
    check('the allocation ledger keeps every entry', (history.data || []).length >= 1, JSON.stringify(history).slice(0, 150));
    check('the ledger records the return metadata',
        (history.data || []).some(a => a.status === 'returned' && a.return_condition === 'poor'),
        JSON.stringify(history.data || []).slice(0, 250));

    const adminAlloc = await call(`/resources/${vehicle.id}/allocate`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Admin.token}` },
        body: JSON.stringify({ officer_id: Officer.id })
    });
    check('the administrator cannot allocate operational equipment', adminAlloc.status === 403, `status=${adminAlloc.status}`);

    console.log('\n=== M9 — Metrics dashboard (real records only) ===');

    // Build a little history: a completed mission with a report, the roster
    // shift above and the allocations — then confirm the metrics agree.
    const mission = await json('/operations', 'POST', {
        title: 'Probe metrics mission', mission_type: 'Patrol', district: 'Lahore'
    }, Commander.token);
    await json(`/operations/${mission.id}/officers`, 'POST', { officer_id: Officer.id }, Commander.token);
    await json(`/operations/${mission.id}/report`, 'POST', {
        summary: 'Probe metrics report.', incidents_count: 2, arrests_made: 1, performance_rating: 5
    }, Officer.token);

    // The roster shift above sits on tomorrow, so the dashboard is asked for
    // a window that honestly covers the records this suite created.
    const from = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const to = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    const metrics = await json(`/personnel/metrics?from=${from}&to=${to}`, 'GET', null, Commander.token);
    check('a commander can read the metrics', !!metrics.personnel && !!metrics.reports, JSON.stringify(metrics).slice(0, 200));
    check('the metrics count real personnel', metrics.personnel.total >= 2, `total=${metrics.personnel?.total}`);
    check('the metrics count real reports', metrics.reports.total >= 1, `total=${metrics.reports?.total}`);
    check('the metrics report the review pipeline', 'pending_review' in metrics.reports && 'approved' in metrics.reports,
        JSON.stringify(metrics.reports).slice(0, 200));
    check('the per-officer table carries factual counts only',
        (metrics.per_officer || []).every(o => 'completed_missions' in o && 'reports_submitted' in o && !('score' in o) && !('rating' in o)),
        JSON.stringify((metrics.per_officer || [])[0] || {}).slice(0, 250));
    check('the metrics count the roster shifts', metrics.shifts.total >= 1, `total=${metrics.shifts?.total}`);
    check('the metrics count the inventory', metrics.resources.total >= 2, `total=${metrics.resources?.total}`);

    const filteredMetrics = await json(`/personnel/metrics?from=${from}&to=${to}&unit=${encodeURIComponent('Probe Unit Alpha')}`, 'GET', null, Commander.token);
    check('the metrics accept a unit filter', filteredMetrics.range?.unit === 'Probe Unit Alpha', JSON.stringify(filteredMetrics.range || {}));

    const officerMetrics = await call('/personnel/metrics', {
        method: 'GET', headers: { Authorization: `Bearer ${Officer.token}` }
    });
    check('an officer cannot read the metrics dashboard', officerMetrics.status === 403, `status=${officerMetrics.status}`);

    const analystMetrics = await call('/personnel/metrics', {
        method: 'GET', headers: { Authorization: `Bearer ${Analyst.token}` }
    });
    check('an analyst cannot read the metrics dashboard', analystMetrics.status === 403, `status=${analystMetrics.status}`);

    const adminMetrics = await call('/personnel/metrics', {
        method: 'GET', headers: { Authorization: `Bearer ${Admin.token}` }
    });
    check('the administrator cannot read operational metrics', adminMetrics.status === 403, `status=${adminMetrics.status}`);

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
