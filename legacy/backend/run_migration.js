const fs = require('fs');
const pool = require('./src/config/db');

async function runMigration() {
  try {
    // 1. Drop ALL tables in public schema
    await pool.query(`
      DO $$ DECLARE
          r RECORD;
      BEGIN
          FOR r IN (SELECT tablename FROM pg_tables WHERE schemaname = current_schema()) LOOP
              EXECUTE 'DROP TABLE IF EXISTS ' || quote_ident(r.tablename) || ' CASCADE';
          END LOOP;
      END $$;
    `);
    console.log('All existing tables dropped');

    // 2. Read and run schema.sql
    const schemaSql = fs.readFileSync('../database/schema.sql', 'utf8');
    await pool.query(schemaSql);
    console.log('schema.sql executed successfully');

    // 3. Create an admin user for testing
    const bcrypt = require('bcryptjs');
    const seedPassword = process.env.SEED_ADMIN_PASSWORD;
    if (!seedPassword) {
      console.error('Set SEED_ADMIN_PASSWORD before running this legacy script.');
      process.exit(1);
    }
    const hash = await bcrypt.hash(seedPassword, 10);
    
    // Create 'admin' role
    await pool.query('INSERT INTO user_roles (role_name, permissions) VALUES ($1, $2)', ['admin', JSON.stringify(['all'])]);
    await pool.query('INSERT INTO user_roles (role_name, permissions) VALUES ($1, $2)', ['officer', JSON.stringify(['read', 'write'])]);
    
    // Insert admin user
    await pool.query(
      `INSERT INTO users (name, email, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, true)`,
      ['Admin User', 'admin@sentinel.com', hash, 'admin']
    );
    console.log('Admin user created: admin@sentinel.com (password from SEED_ADMIN_PASSWORD)');

    process.exit(0);
  } catch(e) {
    console.error('Migration failed:', e.message);
    process.exit(1);
  }
}
runMigration();
