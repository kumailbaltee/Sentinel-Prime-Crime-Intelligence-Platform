const pool = require('./src/config/db');
const fs = require('fs');
const path = require('path');

async function runSchema() {
  try {
    const schemaPath = path.join(__dirname, '../database/schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    
    console.log('Applying schema...');
    await pool.query(sql);
    console.log('Schema applied successfully.');
    
    // Check if admin user exists, if not create one
    const check = await pool.query("SELECT id FROM users WHERE email='admin@sentinel.com'");
    if(check.rows.length === 0) {
       const bcrypt = require('bcryptjs');
       const seedPassword = process.env.SEED_ADMIN_PASSWORD;
       if (!seedPassword) {
         console.error('Set SEED_ADMIN_PASSWORD before running this legacy script.');
         process.exit(1);
       }
       const hash = await bcrypt.hash(seedPassword, 10);
       await pool.query("INSERT INTO users (name, email, password_hash, role, is_active) VALUES ('Admin', 'admin@sentinel.com', $1, 'admin', true)", [hash]);
       console.log('Admin user created.');
    }
  } catch (err) {
    console.error('Error applying schema:', err);
  } finally {
    process.exit(0);
  }
}
runSchema();
