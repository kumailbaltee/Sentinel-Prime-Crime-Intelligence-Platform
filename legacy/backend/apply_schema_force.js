const pool = require('./src/config/db');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

async function runSchema() {
  try {
    const schemaPath = path.join(__dirname, '../database/schema.sql');
    const sql = fs.readFileSync(schemaPath, 'utf8');
    
    console.log('Dropping public schema...');
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    
    console.log('Applying new schema...');
    await pool.query(sql);
    console.log('Schema applied successfully.');
    
    const seedPassword = process.env.SEED_ADMIN_PASSWORD;
    if (!seedPassword) {
      console.error('Set SEED_ADMIN_PASSWORD before running this legacy script.');
      process.exit(1);
    }
    const hash = await bcrypt.hash(seedPassword, 10);
    await pool.query("INSERT INTO users (name, email, password_hash, role, is_active) VALUES ('Admin', 'admin@sentinel.com', $1, 'admin', true)", [hash]);
    console.log('Admin user created from SEED_ADMIN_PASSWORD.');
    
  } catch (err) {
    console.error('Error applying schema:', err);
  } finally {
    process.exit(0);
  }
}
runSchema();
