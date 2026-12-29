const pool = require('./src/config/db.js');

async function checkSchema() {
  const r = await pool.query(
    `SELECT column_name, is_nullable, column_default 
     FROM information_schema.columns 
     WHERE table_name='users'`
  );
  r.rows.forEach(c => console.log(c.column_name, '| nullable:', c.is_nullable, '| default:', c.column_default));
  process.exit(0);
}
checkSchema().catch(e => { console.error(e.message); process.exit(1); });
