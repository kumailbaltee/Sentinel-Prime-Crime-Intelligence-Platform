require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const db = require('./config/db');

async function run() {
    try {
        const r = await db.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name");
        console.log('\n=== EXISTING TABLES ===');
        r.rows.forEach(x => console.log(' -', x.table_name));
        
        // Check users table columns
        const cols = await db.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name='users' ORDER BY ordinal_position");
        console.log('\n=== users COLUMNS ===');
        cols.rows.forEach(c => console.log(' -', c.column_name, ':', c.data_type));
        
        process.exit(0);
    } catch(e) {
        console.error('ERROR:', e.message);
        process.exit(1);
    }
}
run();
