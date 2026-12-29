/**
 * Reset the installation: remove every account so that the next sign-up
 * becomes the first administrator.
 *
 * The platform grants the Admin role directly to the **first** account that
 * asks for it on an installation with no administrator, so a leftover admin
 * from an earlier run would send every later sign-up to the approval queue
 * instead. This script clears that state.
 *
 *     node apps/server/reset-installation.js
 *     node apps/server/reset-installation.js --yes
 *
 * It removes the accounts and the access requests that belong to them. The
 * audit trail and the operational records — cases, evidence, reports — are
 * left alone, because they are the installation's history rather than its
 * accounts.
 */

require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const db = require('./config/db');
const redis = require('./config/redis');

const args = process.argv.slice(2);
const assumedYes = args.includes('--yes') || args.includes('-y');

const ask = (question) => new Promise((resolve) => {
    const readline = require('readline');
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => { rl.close(); resolve(answer.trim().toLowerCase()); });
});

(async () => {
    try {
        await db.query('SELECT 1');

        // eslint-disable-next-line no-console
        console.log('\n  Sentinel Prime — reset the installation\n');

        const accounts = await db.query(
            `SELECT id, name, email, role, approval_status FROM users ORDER BY id`);
        const requests = await db.query(
            `SELECT id, user_id, requested_role, status FROM access_requests ORDER BY id`);

        if (!accounts.rows.length) {
            // eslint-disable-next-line no-console
            console.log('  There are no accounts to remove.');
            // eslint-disable-next-line no-console
            console.log('  The next registration will be made the first administrator.\n');
            await db.query('SELECT 1');
            process.exit(0);
        }

        // eslint-disable-next-line no-console
        console.log('  These accounts will be removed:');
        for (const a of accounts.rows) {
            // eslint-disable-next-line no-console
            console.log(`    #${a.id}  ${a.name} <${a.email}>  role=${a.role}  status=${a.approval_status}`);
        }
        if (requests.rows.length) {
            // eslint-disable-next-line no-console
            console.log('\n  These access requests will be removed:');
            for (const r of requests.rows) {
                // eslint-disable-next-line no-console
                console.log(`    #${r.id}  account #${r.user_id}  requested ${r.requested_role}  (${r.status})`);
            }
        }

        if (!assumedYes) {
            // eslint-disable-next-line no-console
            console.log('\n  The audit trail and the operational records are kept.');
            // eslint-disable-next-line no-console
            console.log('  The next registration will be made the first administrator.');
            const answer = await ask('\n  Remove these accounts? (yes/no): ');
            if (answer !== 'yes' && answer !== 'y') {
                // eslint-disable-next-line no-console
                console.log('\n  Nothing was changed.\n');
                await db.query('SELECT 1');
                process.exit(0);
            }
        }

        const ids = accounts.rows.map(a => a.id);

        // access_requests and otp_tokens are removed with their account; the
        // other tables keep the actor as a nullable reference.
        const removed = await db.query('DELETE FROM users');
        // eslint-disable-next-line no-console
        console.log(`\n  Accounts removed        : ${removed.rowCount}`);
        // eslint-disable-next-line no-console
        console.log(`  Access requests removed : ${requests.rows.length}`);

        // Any one-time code still held for those accounts would otherwise
        // outlive them.
        try {
            for (const id of ids) await redis.del(`otp:${id}`);
            // eslint-disable-next-line no-console
            console.log('  One-time codes cleared   : yes');
        } catch (err) {
            // eslint-disable-next-line no-console
            console.log(`  One-time codes cleared   : no (${err.message})`);
        }

        const admins = await db.query(
            `SELECT COUNT(*)::int AS c FROM users WHERE role = 'Admin' AND is_active = TRUE`);
        // eslint-disable-next-line no-console
        console.log(`\n  Administrators remaining : ${admins.rows[0].c}`);
        // eslint-disable-next-line no-console
        console.log('  Open http://localhost:3000/register to create the first administrator.\n');

        await db.query('SELECT 1');
        process.exit(0);
    } catch (err) {
        // eslint-disable-next-line no-console
        console.error('  Error:', err.message);
        process.exit(1);
    }
})();
