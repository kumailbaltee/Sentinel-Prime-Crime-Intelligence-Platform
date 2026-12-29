/**
 * Regenerate the `user_roles.permissions` mirror in database/seed.sql from
 * the authoritative matrix in apps/server/config/permissions.js.
 *
 *     node scripts/sync-permissions.js
 */
const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..');
const { PERMISSIONS, ROLES, SELF_REGISTER_ROLE } = require(path.join(REPO, 'apps', 'server', 'config', 'permissions'));

const sql = (list) => JSON.stringify(list).replace(/"/g, '"');

const seedPath = path.join(REPO, 'database', 'seed.sql');

let seed = fs.readFileSync(seedPath, 'utf-8');

// Replace the whole "Roles and the permission map" block.
const start = seed.indexOf('-- ─── MODULE 1: Roles and the permission map');
const end = seed.indexOf('-- ─── How the accounts are created');

if (start === -1 || end === -1) {
    console.error('Could not locate the permission block in database/seed.sql');
    process.exit(1);
}

let block = [
    '-- ─── MODULE 1: Roles and the permission map ─────────────────────────────────',
    '-- This block mirrors apps/server/config/permissions.js, which is the',
    '-- authoritative matrix the API enforces on every request.',
    '-- Regenerate with:  node scripts/sync-permissions.js',
    'INSERT INTO user_roles (role_name) VALUES ' +
        ROLES.map(r => `('${r}')`).join(', ') +
    ' ON CONFLICT (role_name) DO NOTHING;',
    ''
].join('\n');

for (const role of ROLES) {
    block += [
        `UPDATE user_roles SET permissions = '{`,
        `  "permissions": ${sql(PERMISSIONS[role])}`,
        `}'::jsonb WHERE role_name = '${role}';`,
        ''
    ].join('\n');
}

block += [
    '-- A self-registered account always receives the least-privileged role.',
    `-- An administrator raises it from the user-management screen.`,
    `-- (self-register role: ${SELF_REGISTER_ROLE})`,
    ''
].join('\n');

seed = seed.slice(0, start) + block + seed.slice(end);
fs.writeFileSync(seedPath, seed, 'utf-8');

console.log('database/seed.sql permission block regenerated from the server matrix:');
for (const role of ROLES) {
    console.log(`  ${role.padEnd(10)} ${PERMISSIONS[role].length} permissions`);
}
