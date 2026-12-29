require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const db = require('./config/db');
db.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'audit_logs' ORDER BY ordinal_position")
    .then(r => { r.rows.forEach(c => console.log(c.column_name)); process.exit(0); })
    .catch(e => { console.error(e); process.exit(1); });
