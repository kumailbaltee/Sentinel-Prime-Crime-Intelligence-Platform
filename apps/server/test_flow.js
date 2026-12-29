require('dotenv').config({ path: require('path').join(__dirname, '.env') });

/**
 * Quick end-to-end check against a running API.
 *
 * The original version of this script inserted dummy users, criminals, cases
 * and evidence straight into the database. The platform no longer ships
 * demo data, so this now delegates to the real feature suites, which create
 * their own fixtures and clean up after themselves.
 *
 *     node apps/server/test_flow.js
 */

const path = require('path');
const { spawn } = require('child_process');

const SUITES = [
    'modules-1-8.feature.test.js',
    'auth-otp.feature.test.js',
    'evidence-vault.feature.test.js',
    'role-workspaces.feature.test.js'
];

const dir = path.join(__dirname, '..', '..', 'tests', 'e2e');

(async () => {
    let failed = 0;

    for (const suite of SUITES) {
        console.log(`\n=== ${suite} ${'='.repeat(Math.max(0, 50 - suite.length))}`);
        const code = await new Promise((resolve) => {
            const child = spawn(process.execPath, [path.join(dir, suite)], {
                stdio: 'inherit',
                cwd: dir
            });
            child.on('close', resolve);
        });
        if (code !== 0) failed++;
    }

    console.log('\n' + '='.repeat(60));
    console.log(failed === 0
        ? '  ALL SUITES PASSED'
        : `  ${failed} SUITE(S) FAILED`);
    console.log('='.repeat(60));
    process.exit(failed === 0 ? 0 : 1);
})();
