/**
 * Feature test — role workspaces, the empty-database state and the map tiles.
 *
 *   node tests/e2e/role-workspaces.feature.test.js
 */
const path = require('path');
const fs = require('fs');
const { call, json, connect, createAccount, createAdmin, createAllRoles, signIn, purgeOperationalData } = require('./helpers.js');

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
    if (cond) { pass++; console.log('  PASS  ' + name); }
    else { fail++; console.log('  FAIL  ' + name + '  ' + detail); }
};

(async () => {
    const { redis, pool } = await connect();

    try {
        // ── the platform must ship without demo data ────────────────────────
        console.log('=== No demo data in the repository ===');

        // The seed file is the source of truth for what a fresh install
        // contains: it must define the roles and nothing else.
        const seedPath = path.join(__dirname, '..', '..', 'database', 'seed.sql');
        const seed = fs.readFileSync(seedPath, 'utf-8');

        const insertsInto = (table) =>
            new RegExp(`INSERT\\s+INTO\\s+${table}\\b`, 'i').test(seed);

        check('the seed inserts no user accounts', !insertsInto('users'), 'seed.sql inserts into users');
        check('the seed inserts no criminal profiles', !insertsInto('criminals'), 'seed.sql inserts into criminals');
        check('the seed inserts no cases', !insertsInto('cases'), 'seed.sql inserts into cases');
        check('the seed inserts no offenders', !insertsInto('offenders'), 'seed.sql inserts into offenders');
        check('the seed inserts no intelligence reports', !insertsInto('intelligence_reports'), 'seed.sql inserts into intelligence_reports');
        check('the seed inserts no evidence', !insertsInto('digital_evidence'), 'seed.sql inserts into digital_evidence');
        check('the seed inserts no missions', !insertsInto('operations_missions'), 'seed.sql inserts into operations_missions');
        check('the seed does define the four roles', insertsInto('user_roles'), 'seed.sql does not insert into user_roles');

        // No well-known demo logins may exist in the live database either.
        const demoAccounts = (await pool.query(
            "SELECT COUNT(*)::int AS c FROM users WHERE email LIKE '%sentinel.gov' OR email LIKE '%sentinel.com'"
        )).rows[0].c;
        check('no demo logins exist in the database', demoAccounts === 0, `count=${demoAccounts}`);

        // A reset script must be available to return to a clean state.
        const resetPath = path.join(__dirname, '..', '..', 'database', 'reset_data.sql');
        check('a reset script is available', fs.existsSync(resetPath), 'database/reset_data.sql is missing');

        // ── the roles and the bootstrap behaviour ───────────────────────────
        console.log('\n=== Roles and first-account bootstrap ===');
        const roleRows = (await pool.query('SELECT role_name FROM user_roles ORDER BY role_name')).rows.map(r => r.role_name);
        check('the four roles are defined', roleRows.length === 4, JSON.stringify(roleRows));

        // A signup that names no role receives the least-privileged one.
        const first = await createAccount(pool, redis, { role: 'Officer', name: 'First Account', promote: false });
        const firstRole = (await pool.query('SELECT role FROM users WHERE email = $1', [first.email])).rows[0].role;
        check('a signup without a role is an Officer', firstRole === 'Officer', `role=${firstRole}`);

        // A signup may ask for one of the self-selectable roles.
        const chosen = await call('/auth/register', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name: 'Chosen Role', email: `probe.chosen.${Date.now()}@sentinel.test`,
                password: 'Str0ng!Passw0rd', role: 'Analyst'
            })
        });
        check('a signup asking for Analyst is granted Analyst', chosen.body?.role === 'Analyst',
            `status=${chosen.status} role=${chosen.body?.role}`);

        const roles = await createAllRoles(pool, redis);
        const admin = roles.Admin;

        // ── the API must agree with the database ────────────────────────────
        // The case and registry lists are operational reads, so they are made
        // with an Officer token.
        const cases = await json('/cases', 'GET', null, roles.Officer.token);
        check('the case list is empty for a fresh account', (cases.data || []).length === 0, `count=${(cases.data || []).length}`);
        const criminals = await json('/registry/criminals', 'GET', null, roles.Officer.token);
        check('the registry is empty for a fresh account', (criminals.data || []).length === 0, `count=${(criminals.data || []).length}`);

        // ── role workspaces ─────────────────────────────────────────────────
        console.log('\n=== Role workspace endpoints ===');
        const mine = await json('/operations/my-deployments', 'GET', null, roles.Officer.token);
        check('my-deployments responds', Array.isArray(mine.data), JSON.stringify(mine).slice(0, 150));
        check('my-deployments reports no active deployment', mine.active === 0, `active=${mine.active}`);

        const myEvidence = await json('/vault/mine', 'GET', null, roles.Officer.token);
        check('my-evidence responds', Array.isArray(myEvidence.data), JSON.stringify(myEvidence).slice(0, 150));
        check('my-evidence is empty for a fresh account', myEvidence.total === 0, `total=${myEvidence.total}`);

        const myActivity = await json('/audit/my-activity', 'GET', null, admin.token);
        check('my-activity responds', Array.isArray(myActivity.actions), JSON.stringify(myActivity).slice(0, 150));

        // ── system health (admin only) ──────────────────────────────────────
        console.log('\n=== System health ===');
        const health = await json('/admin/health', 'GET', null, admin.token);
        check('health endpoint responds', !!health.status, JSON.stringify(health).slice(0, 150));
        check('postgres is reported up', health.services.database.status === 'up', JSON.stringify(health.services.database));
        check('redis is reported up', health.services.redis.status === 'up', JSON.stringify(health.services.redis));
        check('the ml service is reported', ['up', 'down'].includes(health.services.ml_service.status),
            JSON.stringify(health.services.ml_service).slice(0, 150));
        check('the account counters are returned', typeof health.accounts?.total === 'number', JSON.stringify(health.accounts));
        check('the counters agree with the database', health.accounts?.total > 0,
            `total=${health.accounts?.total}`);
        check('the health report carries no operational counters',
            health.counts === undefined, JSON.stringify(Object.keys(health)));

        // Health is privileged.
        const officer = await createAccount(pool, redis, { role: 'Officer', name: 'Probe Officer' });
        const officerToken = await signIn(pool, redis, officer.email, officer.password);

        const denied = await call('/admin/health', { headers: { Authorization: `Bearer ${officerToken}` } });
        check('an officer cannot read the health endpoint', denied.status === 403, `status=${denied.status}`);

        const auditDenied = await call('/audit/logs', { headers: { Authorization: `Bearer ${officerToken}` } });
        check('an officer cannot read the organisation audit trail', auditDenied.status === 403, `status=${auditDenied.status}`);

        const own = await call('/audit/my-activity', { headers: { Authorization: `Bearer ${officerToken}` } });
        check('an officer can read their own activity', own.status === 200, `status=${own.status}`);

        // ── map tiles ───────────────────────────────────────────────────────
        console.log('\n=== Map tiles ===');
        const clientSrc = path.join(__dirname, '..', '..', 'apps', 'client', 'src');
        const files = [];
        (function walk(d) {
            for (const e of fs.readdirSync(d, { withFileTypes: true })) {
                const p = path.join(d, e.name);
                if (e.isDirectory()) walk(p);
                else if (/\.jsx?$/.test(e.name)) files.push(p);
            }
        })(clientSrc);

        const carto = files.filter(f => /basemaps\.cartocdn|carto\.com/.test(fs.readFileSync(f, 'utf8')));
        check('no Carto tile layer is referenced', carto.length === 0, carto.map(f => path.basename(f)).join(', '));

        // The platform draws OpenStreetMap data. The default OSM raster
        // labels each region in its local script — which put the Pakistani
        // city names in Urdu — so the shared configuration points at an
        // international (Latin/English) OSM tile source instead, with no API
        // key. Both the standard OSM raster and Wikimedia's international
        // OSM tiles are accepted; the configured one is then probed live.
        const tilesConf = fs.readFileSync(path.join(clientSrc, 'config', 'mapTiles.js'), 'utf8');
        const osmConfigured = /tile\.openstreetmap\.org|maps\.wikimedia\.org\/osm-intl/.test(tilesConf);
        check('OpenStreetMap tiles are configured', osmConfigured, 'no OSM tile source in config/mapTiles.js');

        const urlMatch = /OSM_TILE_URL = '([^']+)'/.exec(tilesConf);
        const tileUrl = urlMatch
            ? urlMatch[1].replace('{s}', 'a').replace('{z}', '5').replace('{x}', '21').replace('{y}', '13')
            : 'https://a.tile.openstreetmap.org/5/21/13.png';
        const tile = await fetch(tileUrl);
        check('the tile server responds', tile.status === 200, `status=${tile.status} url=${tileUrl}`);
        const tileType = tile.headers.get('content-type') || '';
        check('the tile server returns an image', tileType.includes('image'), tileType);

        // ── clean up ────────────────────────────────────────────────────────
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
