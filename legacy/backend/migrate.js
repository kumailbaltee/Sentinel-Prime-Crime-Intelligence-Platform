const pool = require('./src/config/db');

async function run() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS document_approvals (
          id SERIAL PRIMARY KEY,
          document_type VARCHAR(50) NOT NULL,
          reference_id INT NOT NULL,
          status VARCHAR(50) DEFAULT 'pending',
          comments TEXT,
          reviewed_by_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('document_approvals created');
  } catch(e) {
    console.error(e.message);
  } finally {
    process.exit();
  }
}

run();
