/**
 * Create the first administrator account.
 *
 * The platform ships with **no accounts at all**. Every user registers
 * through the sign-up screen, and a self-registered account always receives
 * the least-privileged role (Officer) — a visitor can never grant
 * themselves a privileged role.
 *
 * That leaves one bootstrap step: an administrator has to be created before
 * any role can be granted. This script is that step. It hardcodes nothing —
 * it asks for the details and creates a single, already-verified account.
 *
 *     node apps/server/create-admin.js
 *     node apps/server/create-admin.js --email you@gmail.com --name 'Your Name' --password 'YourPassword1!'
 *
 * It is deliberately not a seed: running it changes nothing until you supply
 * an email address and a password of your own.
 */

require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const db = require('./config/db');
const { hashPassword } = require('./utils/encryption');
const { evaluatePassword } = require('./utils/passwordPolicy');
const { ROLES } = require('./config/permissions');

const args = process.argv.slice(2);
const argOf = (name) => {
    const i = args.indexOf(`--${name}`);
    return i !== -1 ? args[i + 1] : undefined;
};

const ask = (label, fallback) => {
    // eslint-disable-next-line no-console
    console.log(`  ${label}${fallback ? ` [${fallback}]` : ''}: `);
    return new Promise((resolve) => {
        const readline = require('readline');
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        rl.question('', (answer) => { rl.close(); resolve(answer.trim() || fallback); });
    });
};

(async () => {
    try {
        await db.query('SELECT 1');

        // eslint-disable-next-line no-console
        console.log('\n  Sentinel Prime — create an administrator\n');
        // eslint-disable-next-line no-console
        console.log('  Nothing is created until you supply an email address and a password');
        // eslint-disable-next-line no-console
        console.log('  of your own. Every other account is created from the sign-up screen.\n');

        const email    = argOf('email')    || await ask('Email address');
        const name     = argOf('name')     || await ask('Full name');
        const password = argOf('password') || await ask('Password');

        if (!email || !name || !password) {
            // eslint-disable-next-line no-console
            console.error('\n  Email, name and password are all required.\n');
            process.exit(1);
        }
        if (!/^\S+@\S+\.\S+$/.test(email)) {
            // eslint-disable-next-line no-console
            console.error('\n  That is not a valid email address.\n');
            process.exit(1);
        }

        const strength = evaluatePassword(password);
        if (!strength.valid) {
            // eslint-disable-next-line no-console
            console.error(`\n  Password does not meet the policy: ${strength.errors.join('; ')}\n`);
            process.exit(1);
        }

        const existing = await db.query('SELECT id FROM users WHERE email = $1', [email]);
        if (existing.rows.length) {
            // eslint-disable-next-line no-console
            console.error(`\n  An account already exists for ${email}.\n`);
            process.exit(1);
        }

        const hashed = hashPassword(password);
        const inserted = await db.query(
            `INSERT INTO users (name, email, password_hash, role, is_verified, is_active)
             VALUES ($1, $2, $3, 'Admin', TRUE, TRUE) RETURNING id`,
            [name, email, hashed]
        );

        // eslint-disable-next-line no-console
        console.log(`\n  Administrator created: ${name} <${email}>`);
        // eslint-disable-next-line no-console
        console.log('  It is already verified — sign in with the password you chose.');
        // eslint-disable-next-line no-console
        console.log('  From the user-management screen you can now grant any of:');
        // eslint-disable-next-line no-console
        console.log(`    ${ROLES.join(', ')}\n`);

        await db.query('SELECT 1');
        process.exit(0);
    } catch (err) {
        // eslint-disable-next-line no-console
        console.error('  Error:', err.message);
        process.exit(1);
    }
})();
