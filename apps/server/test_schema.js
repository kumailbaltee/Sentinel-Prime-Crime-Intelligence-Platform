require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const pool = new Pool({
    user: process.env.DB_USER,
    host: process.env.DB_HOST,
    database: process.env.DB_NAME,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT || 5432,
});

async function run() {
    try {
        console.log('Dropping public schema...');
        await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
        
        console.log('Running schema.sql...');
        const schemaPath = path.join(__dirname, '../database/schema.sql');
        const sql = fs.readFileSync(schemaPath, 'utf8');
        
        await pool.query(sql);
        console.log('schema.sql executed successfully.');
        process.exit(0);
    } catch (err) {
        console.error('Failed to run schema.sql:', err);
        process.exit(1);
    }
}

run();
