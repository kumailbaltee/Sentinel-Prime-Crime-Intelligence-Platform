/**
 * Check that the `user_roles.permissions` mirror in database/seed.sql still
 * matches the authoritative matrix in apps/server/config/permissions.js.
 *
 *     node scripts/sync-permissions.js --check
 *
 * Exits non-zero when the two have drifted, so it can run in CI.
 */
const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..');
const { PERMISSIONS, ROLES } = require(path.join(REPO, 'apps', 'server', 'config', 'permissions'));

const seedPath = path.join(REPO, 'database', 'seed.sql');
const seed = fs.readFileSync(seedPath, 'utf-8');

const start = seed.indexOf('-- ─── MODULE 1: Roles and the permission map');
const end = seed.indexOf('-- ─── How the accounts are created');

if (start === -1 || end === -1) {
    console.error('Could not locate the permission block in database/seed.sql');
    process.exit(1);
}

const generated = ['-- ─── MODULE 1: Roles and the permission map'].join('\n');
void generated;

let drifted = false;

for (const role of ROLES) {
    const marker = `role_name = '${role}';`;
    const idx = seed.indexOf(marker);
    if (idx === -1) {
        console.log(`  ${role.padEnd(10)} MISSING from seed.sql`);
        drifted = true;
        continue;
    }
    const blockStart = seed.lastIndexOf('UPDATE user_roles', idx);
    const block = seed.slice(blockStart, idx);

    const match = block.match(/"permissions": \[(.*?)\]/s);
    if (!match) {
        console.log(`  ${role.padEnd(10)} UNPARSEABLE in seed.sql`);
        drifted = true;
        continue;
    }

    const listed = JSON.parse(`[${match[1]}]`);
    const same = JSON.stringify(listed) === JSON.stringify(PERMISSIONS[role]);
    if (!same) drifted = true;

    console.log(`  ${role.padEnd(10)} ${same ? 'MATCH' : 'MISMATCH'}  (${listed.length} permissions)`);
}

if (drifted) {
    console.error('\n  The seed no longer matches the server matrix.');
    console.error('  Run:  node scripts/sync-permissions.js');
    process.exit(1);
}

console.log('\n  database/seed.sql matches apps/server/config/permissions.js');
