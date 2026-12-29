ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS category VARCHAR(100) DEFAULT 'General';
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS parent_evidence_id INT NULL REFERENCES digital_evidence(id);

CREATE TABLE IF NOT EXISTS chain_of_custody (
    id SERIAL PRIMARY KEY,
    evidence_id INT NOT NULL,
    transferred_by INT NOT NULL,
    transferred_to INT NULL,
    action_type VARCHAR(100) NOT NULL,
    reason TEXT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (evidence_id) REFERENCES digital_evidence(id) ON DELETE CASCADE,
    FOREIGN KEY (transferred_by) REFERENCES users(id),
    FOREIGN KEY (transferred_to) REFERENCES users(id)
);
