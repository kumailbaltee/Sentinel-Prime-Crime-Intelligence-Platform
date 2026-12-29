require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const db = require('./config/db');

async function check() {
    const r = await db.query(`
        SELECT column_name, data_type, character_maximum_length, is_nullable, column_default 
        FROM information_schema.columns 
        WHERE table_name = 'digital_evidence' 
        ORDER BY ordinal_position
    `);
    console.table(r.rows);
    process.exit(0);
}

check().catch(e => { console.error(e); process.exit(1); });
