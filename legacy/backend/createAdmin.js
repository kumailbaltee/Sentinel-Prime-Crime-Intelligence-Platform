const pool = require('./src/config/db.js');
const bcrypt = require('bcryptjs');

async function createAdmin() {
  try {
    const adminPassword = process.env.SEED_ADMIN_PASSWORD;
    if (!adminPassword) {
      console.error('Set SEED_ADMIN_PASSWORD before running this legacy script.');
      process.exit(1);
    }
    const hash = await bcrypt.hash(adminPassword, 10);
    const roleRes = await pool.query('SELECT role_id FROM user_roles WHERE role_name = $1', ['admin']);
    const role_id = roleRes.rows[0].role_id;

    await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role_id, is_active)
       VALUES ($1, $2, $3, $4, true)
       ON CONFLICT (email) DO UPDATE SET password_hash = $3, role_id = $4, is_active = true`,
      ['Admin User', 'admin@sentinel.com', hash, role_id]
    );

    console.log('SUCCESS! Admin created:');
    console.log('Email: admin@sentinel.com');
    console.log('Password: (value of SEED_ADMIN_PASSWORD)');
    process.exit(0);
  } catch (e) {
    console.error('Error:', e.message);
    process.exit(1);
  }
}

createAdmin();
