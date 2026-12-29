#!/usr/bin/env node
/**
 * Apply every migration in database/migrations/ in filename order.
 *
 * Fresh installations only need database/schema.sql + database/seed.sql (the
 * schema file already contains every table). This script is for databases
 * created from an older revision; the migrations are idempotent.
 *
 * Usage: npm run db:migrate
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SERVER_MODULES = path.join(ROOT, 'apps', 'server', 'node_modules');

require(path.join(SERVER_MODULES, 'dotenv')).config({ path: path.join(ROOT, 'apps', 'server', '.env') });
const { Client } = require(path.join(SERVER_MODULES, 'pg'));

(async () => {
    const dir = path.join(ROOT, 'database', 'migrations');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    const client = new Client({
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432', 10),
        user: process.env.DB_USER || 'postgres',
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME || 'sentinel_prime'
    });

    await client.connect();
    try {
        for (const file of files) {
            const sql = fs.readFileSync(path.join(dir, file), 'utf8');
            await client.query(sql);
            console.log(`applied ${file}`);
        }
        console.log(`Done - ${files.length} migration file(s) applied.`);
    } finally {
        await client.end();
    }
})().catch((err) => {
    console.error('Migration failed:', err.message);
    process.exit(1);
});
