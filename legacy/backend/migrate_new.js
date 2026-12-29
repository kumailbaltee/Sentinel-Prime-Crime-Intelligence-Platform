const pool = require('./src/config/db');
const fs = require('fs');
async function run() {
  try {
    const sql = fs.readFileSync('new_tables.sql', 'utf8');
    await pool.query(sql);
    console.log('Migration successful');
    process.exit(0);
  } catch(e) {
    console.error(e);
    process.exit(1);
  }
}
run();
