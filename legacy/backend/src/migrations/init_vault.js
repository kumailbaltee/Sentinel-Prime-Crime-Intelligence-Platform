const pool = require('../config/db');

async function migrateVault() {
    console.log('🔄 Running Digital Evidence Vault migration...');

    // 1. Ensure digital_evidence table has all columns
    await pool.query(`
        CREATE TABLE IF NOT EXISTS digital_evidence (
            id SERIAL PRIMARY KEY,
            case_id INT NULL REFERENCES cases(id) ON DELETE SET NULL,
            uploaded_by INT NULL REFERENCES users(id),
            uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            file_type VARCHAR(100),
            description TEXT,
            title VARCHAR(255) NOT NULL,
            file_url VARCHAR(500)
        );
    `);

    // Add enhanced vault columns if they don't exist
    await pool.query(`
        ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS evidence_number VARCHAR(60) UNIQUE;
        ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'General';
        ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS tags TEXT DEFAULT '';
        ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS file_path VARCHAR(500);
        ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS file_name VARCHAR(255);
        ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS file_size BIGINT DEFAULT 0;
        ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS file_hash VARCHAR(64);
        ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;
        ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS parent_evidence_id INT NULL REFERENCES digital_evidence(id);
        ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS custody_status VARCHAR(60) DEFAULT 'In Vault';
        ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS current_custodian_id INT NULL REFERENCES users(id);
        ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT FALSE;
    `);

    // 2. Ensure chain_of_custody table exists
    await pool.query(`
        CREATE TABLE IF NOT EXISTS chain_of_custody (
            id SERIAL PRIMARY KEY,
            evidence_id INT NOT NULL REFERENCES digital_evidence(id) ON DELETE CASCADE,
            action_type VARCHAR(100) NOT NULL,
            transferred_by INT NOT NULL REFERENCES users(id),
            transferred_to INT NULL REFERENCES users(id),
            location VARCHAR(255) DEFAULT 'Central Evidence Vault',
            reason TEXT,
            file_hash_at_event VARCHAR(64),
            notes TEXT,
            timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );
    `);

    // 3. Create index for fast search
    await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_digital_evidence_case ON digital_evidence(case_id);
        CREATE INDEX IF NOT EXISTS idx_digital_evidence_status ON digital_evidence(custody_status);
        CREATE INDEX IF NOT EXISTS idx_chain_of_custody_ev ON chain_of_custody(evidence_id);
    `);

    console.log('✅ Digital Evidence Vault migration completed successfully!');
    process.exit(0);
}

migrateVault().catch(err => {
    console.error('❌ Migration failed:', err);
    process.exit(1);
});
