#!/usr/bin/env node
/**
 * Create local environment files from the safe templates.
 *
 *   node scripts/init-env.js [--demo] [--force] [--db-password <value>]
 *
 * - Never overwrites an existing .env unless --force is passed.
 * - Generates fresh random JWT / refresh / AES / ML keys on this machine.
 * - Asks for the PostgreSQL password (or accepts --db-password / DB_PASSWORD);
 *   when no password can be obtained a CHANGE_ME placeholder is written so the
 *   file is obviously incomplete rather than silently insecure.
 * - Never prints secret values.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');

const ROOT = path.join(__dirname, '..');
const SERVER_DIR = path.join(ROOT, 'apps', 'server');
const CLIENT_DIR = path.join(ROOT, 'apps', 'client');

const args = process.argv.slice(2);
const hasFlag = (flag) => args.includes(flag);
const argValue = (flag) => {
    const i = args.indexOf(flag);
    return i !== -1 ? args[i + 1] : undefined;
};

const force = hasFlag('--force');
const demo = hasFlag('--demo');

const randHex = (bytes) => crypto.randomBytes(bytes).toString('hex');

const ask = (question) => new Promise((resolve) => {
    if (!process.stdin.isTTY) return resolve('');
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(question, (answer) => { rl.close(); resolve(String(answer || '').trim()); });
});

const buildServerEnv = (template, dbPassword) => {
    const generated = {
        DB_PASSWORD: dbPassword || 'CHANGE_ME_DB_PASSWORD',
        JWT_SECRET: randHex(48),
        JWT_REFRESH_SECRET: randHex(48),
        // AES-256 key: the server requires exactly 32 characters.
        AES_SECRET_KEY: randHex(16),
        ML_API_KEY: randHex(24)
    };
    if (demo) generated.OTP_CONSOLE_ONLY = 'true';

    return template.split(/\r?\n/).map((line) => {
        const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
        if (m && Object.prototype.hasOwnProperty.call(generated, m[1])) {
            return `${m[1]}=${generated[m[1]]}`;
        }
        if (demo && m && m[1] === 'OTP_CONSOLE_ONLY') return 'OTP_CONSOLE_ONLY=true';
        return line;
    }).join('\n');
};

(async () => {
    const serverExample = path.join(SERVER_DIR, '.env.example');
    const serverTarget = path.join(SERVER_DIR, '.env');
    const clientExample = path.join(CLIENT_DIR, '.env.example');
    const clientTarget = path.join(CLIENT_DIR, '.env');

    let dbPassword = argValue('--db-password') || process.env.DB_PASSWORD || '';
    const willCreateServer = force || !fs.existsSync(serverTarget);

    if (willCreateServer && !dbPassword && !demo) {
        dbPassword = await ask('PostgreSQL password for user postgres (leave empty to fill in later): ');
    }
    if (willCreateServer && !dbPassword && demo) {
        dbPassword = await ask('PostgreSQL password for user postgres: ');
    }

    if (willCreateServer) {
        if (!fs.existsSync(serverExample)) {
            console.error(`Template missing: ${serverExample}`);
            process.exit(1);
        }
        const template = fs.readFileSync(serverExample, 'utf8');
        const content = buildServerEnv(template, dbPassword);
        fs.writeFileSync(serverTarget, content, 'utf8');
        console.log(`Created ${path.relative(ROOT, serverTarget)} (fresh random secrets generated)`);
        if (!dbPassword) {
            console.log('  NOTE: DB_PASSWORD is still CHANGE_ME_DB_PASSWORD - set it to your PostgreSQL password.');
        }
    } else {
        console.log(`Kept existing ${path.relative(ROOT, serverTarget)} (use --force to regenerate)`);
    }

    if (force || !fs.existsSync(clientTarget)) {
        if (!fs.existsSync(clientExample)) {
            console.error(`Template missing: ${clientExample}`);
            process.exit(1);
        }
        fs.copyFileSync(clientExample, clientTarget);
        console.log(`Created ${path.relative(ROOT, clientTarget)}`);
    } else {
        console.log(`Kept existing ${path.relative(ROOT, clientTarget)} (use --force to regenerate)`);
    }

    console.log('');
    console.log('Next steps:');
    console.log('  1. Edit apps/server/.env to set DB_PASSWORD and, if you want real emails, EMAIL_USER / EMAIL_PASS.');
    console.log('  2. Keep apps/server/.env out of Git - it is ignored by .gitignore.');
    console.log('  3. ML_API_KEY is generated once in apps/server/.env; the ML service loads it automatically.');
})().catch((err) => {
    console.error('init-env failed:', err.message);
    process.exit(1);
});
