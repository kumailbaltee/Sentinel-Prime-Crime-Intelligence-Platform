-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
--  Migration 002 — align schema with the live controllers, then add
--  Module 7 (Digital Evidence Vault) and Module 8 (Field Operations).
--
--  Safe to run against a database created from the previous schema.sql.
--
--      psql -U postgres -d sentinel_prime -f database/migrations/002_module7_module8.sql
-- â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•

-- ─── Module 1: role values are PascalCase in the application layer ─────────
UPDATE user_roles SET role_name = 'Admin'     WHERE role_name = 'admin';
UPDATE user_roles SET role_name = 'Commander' WHERE role_name = 'commander';
UPDATE user_roles SET role_name = 'Analyst'   WHERE role_name = 'analyst';
UPDATE user_roles SET role_name = 'Officer'   WHERE role_name = 'officer';
INSERT INTO user_roles (role_name) VALUES ('Admin'), ('Commander'), ('Analyst'), ('Officer')
ON CONFLICT (role_name) DO NOTHING;

ALTER TABLE users ADD COLUMN IF NOT EXISTS badge_number VARCHAR(50);
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone         VARCHAR(20);
ALTER TABLE users ADD COLUMN IF NOT EXISTS rank          VARCHAR(100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS station       VARCHAR(150);
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_verified   BOOLEAN DEFAULT TRUE;
ALTER TABLE login_activity ADD COLUMN IF NOT EXISTS user_agent VARCHAR(500);

-- The otp_tokens column holds both 6-digit OTPs and the longer reset token.
ALTER TABLE otp_tokens ALTER COLUMN otp_code TYPE VARCHAR(128);
ALTER TABLE otp_tokens ADD COLUMN IF NOT EXISTS purpose VARCHAR(50) DEFAULT 'login';

-- ─── Module 4: offenders column alignment ──────────────────────────────────
ALTER TABLE offenders ADD COLUMN IF NOT EXISTS dob DATE;
ALTER TABLE offenders ADD COLUMN IF NOT EXISTS created_by INT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE offenders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE offenders ADD COLUMN IF NOT EXISTS photo_path   VARCHAR(500);
ALTER TABLE offenders ADD COLUMN IF NOT EXISTS risk_score   INT DEFAULT 0;
ALTER TABLE offenders ADD COLUMN IF NOT EXISTS risk_category VARCHAR(20) DEFAULT 'Low';
ALTER TABLE offenders ADD COLUMN IF NOT EXISTS status       VARCHAR(50) DEFAULT 'active';
ALTER TABLE offenders ADD COLUMN IF NOT EXISTS aliases      TEXT;
ALTER TABLE offenders ADD COLUMN IF NOT EXISTS modus_operandi TEXT;
-- legacy names -> canonical names
DO $$ BEGIN
  ALTER TABLE offenders RENAME COLUMN date_of_birth TO dob;
EXCEPTION WHEN duplicate_column OR undefined_column THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE offenders RENAME COLUMN registered_by TO created_by;
EXCEPTION WHEN duplicate_column OR undefined_column THEN NULL; END $$;
-- Copy any legacy values across only when the legacy column is still present.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
             WHERE table_name = 'offenders' AND column_name = 'date_of_birth') THEN
    UPDATE offenders SET dob = date_of_birth WHERE dob IS NULL AND date_of_birth IS NOT NULL;
  END IF;
END $$;

ALTER TABLE offender_offenses ADD COLUMN IF NOT EXISTS date DATE;
ALTER TABLE offender_offenses ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'pending';
DO $$ BEGIN
  ALTER TABLE offender_offenses RENAME COLUMN crime_date TO date;
EXCEPTION WHEN duplicate_column OR undefined_column THEN NULL; END $$;

ALTER TABLE offender_associations ADD COLUMN IF NOT EXISTS offender_id_1 INT;
ALTER TABLE offender_associations ADD COLUMN IF NOT EXISTS offender_id_2 INT;
ALTER TABLE offender_associations ADD COLUMN IF NOT EXISTS association_type VARCHAR(100) DEFAULT 'known_associate';
DO $$ BEGIN
  ALTER TABLE offender_associations RENAME COLUMN offender_id TO offender_id_1;
EXCEPTION WHEN duplicate_column OR undefined_column THEN NULL; END $$;

ALTER TABLE risk_profiles ADD COLUMN IF NOT EXISTS scored_by INT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE risk_profiles ADD COLUMN IF NOT EXISTS scored_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE risk_profiles ADD COLUMN IF NOT EXISTS model_used VARCHAR(100);

ALTER TABLE watchlist ADD COLUMN IF NOT EXISTS added_by  INT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE watchlist ADD COLUMN IF NOT EXISTS added_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE watchlist ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMP;
DO $$ BEGIN
  ALTER TABLE watchlist DROP CONSTRAINT IF EXISTS watchlist_offender_id_key; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS idx_watchlist_offender_unique ON watchlist(offender_id);

ALTER TABLE offender_timeline ADD COLUMN IF NOT EXISTS event_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

-- ─── Module 5: criminals column alignment ───────────────────────────────────
ALTER TABLE criminals ADD COLUMN IF NOT EXISTS dob DATE;
ALTER TABLE criminals ADD COLUMN IF NOT EXISTS created_by INT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE criminals ADD COLUMN IF NOT EXISTS deleted_by INT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE criminals ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMP;
ALTER TABLE criminals ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE criminals ADD COLUMN IF NOT EXISTS gender VARCHAR(50) DEFAULT 'Male';
DO $$ BEGIN
  ALTER TABLE criminals RENAME COLUMN date_of_birth TO dob;
EXCEPTION WHEN duplicate_column OR undefined_column THEN NULL; END $$;

-- ─── Module 6: cases column alignment ───────────────────────────────────────
ALTER TABLE cases ADD COLUMN IF NOT EXISTS case_id VARCHAR(30);
ALTER TABLE cases ADD COLUMN IF NOT EXISTS district VARCHAR(100);
ALTER TABLE cases ADD COLUMN IF NOT EXISTS crime_type VARCHAR(100);
ALTER TABLE cases ADD COLUMN IF NOT EXISTS complainant_contact VARCHAR(20);
ALTER TABLE cases ADD COLUMN IF NOT EXISTS incident_date DATE;
ALTER TABLE cases ADD COLUMN IF NOT EXISTS incident_location VARCHAR(255);
ALTER TABLE cases ADD COLUMN IF NOT EXISTS incident_lat DECIMAL(10,8);
ALTER TABLE cases ADD COLUMN IF NOT EXISTS incident_lng DECIMAL(11,8);
ALTER TABLE cases ADD COLUMN IF NOT EXISTS priority VARCHAR(20) DEFAULT 'medium';
ALTER TABLE cases ADD COLUMN IF NOT EXISTS closed_at TIMESTAMP;
DO $$ BEGIN
  ALTER TABLE cases RENAME COLUMN case_number TO case_id;
EXCEPTION WHEN duplicate_column OR undefined_column THEN NULL; END $$;
CREATE UNIQUE INDEX IF NOT EXISTS idx_cases_case_id ON cases(case_id);

ALTER TABLE case_timeline ADD COLUMN IF NOT EXISTS performed_by INT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE case_timeline ADD COLUMN IF NOT EXISTS timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
DO $$ BEGIN
  ALTER TABLE case_timeline RENAME COLUMN created_by TO performed_by;
EXCEPTION WHEN duplicate_column OR undefined_column THEN NULL; END $$;

ALTER TABLE case_milestones ADD COLUMN IF NOT EXISTS due_date DATE;
DO $$ BEGIN
  ALTER TABLE case_milestones RENAME COLUMN target_date TO due_date;
EXCEPTION WHEN duplicate_column OR undefined_column THEN NULL; END $$;

ALTER TABLE case_evidence ADD COLUMN IF NOT EXISTS evidence_id INT REFERENCES digital_evidence(id) ON DELETE CASCADE;
ALTER TABLE case_evidence ADD COLUMN IF NOT EXISTS linked_by  INT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE case_evidence ADD COLUMN IF NOT EXISTS linked_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

-- â•â•â• MODULE 7: digital evidence vault â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
ALTER TABLE digital_evidence ALTER COLUMN case_id DROP NOT NULL;
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS evidence_number VARCHAR(30);
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS description      TEXT;
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS category         VARCHAR(100) DEFAULT 'General';
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS tags             VARCHAR(500);
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS file_path        VARCHAR(500);
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS file_name        VARCHAR(255);
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS file_size        BIGINT DEFAULT 0;
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS file_hash        VARCHAR(64);
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS version          INT DEFAULT 1;
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS parent_evidence_id INT NULL REFERENCES digital_evidence(id) ON DELETE SET NULL;
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS custody_status   VARCHAR(50) DEFAULT 'In Vault';
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS current_custodian_id INT NULL REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE digital_evidence ADD COLUMN IF NOT EXISTS is_deleted       BOOLEAN DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_evidence_number ON digital_evidence(evidence_number);
CREATE INDEX IF NOT EXISTS idx_evidence_hash    ON digital_evidence(file_hash);
CREATE INDEX IF NOT EXISTS idx_evidence_custody ON digital_evidence(custody_status);

CREATE TABLE IF NOT EXISTS chain_of_custody (
    id SERIAL PRIMARY KEY,
    evidence_id INT NOT NULL REFERENCES digital_evidence(id) ON DELETE CASCADE,
    action_type VARCHAR(100) NOT NULL,
    transferred_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    transferred_to INT NULL REFERENCES users(id) ON DELETE SET NULL,
    location VARCHAR(255),
    reason TEXT,
    file_hash_at_event VARCHAR(64),
    notes TEXT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_custody_evidence  ON chain_of_custody(evidence_id);
CREATE INDEX IF NOT EXISTS idx_custody_timestamp ON chain_of_custody(timestamp);

-- â•â•â• MODULE 8: field operations command center â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•â•
CREATE TABLE IF NOT EXISTS operations_missions (
    id SERIAL PRIMARY KEY,
    mission_code VARCHAR(30) UNIQUE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    mission_type VARCHAR(50) DEFAULT 'Patrol',
    status VARCHAR(50) DEFAULT 'planned',
    priority VARCHAR(20) DEFAULT 'medium',
    district VARCHAR(100),
    location_name VARCHAR(255),
    latitude DECIMAL(10,8),
    longitude DECIMAL(11,8),
    scheduled_start TIMESTAMP NULL,
    scheduled_end TIMESTAMP NULL,
    actual_start TIMESTAMP NULL,
    actual_end TIMESTAMP NULL,
    commander_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS operation_deployments (
    id SERIAL PRIMARY KEY,
    mission_id INT NOT NULL REFERENCES operations_missions(id) ON DELETE CASCADE,
    officer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) DEFAULT 'field_officer',
    status VARCHAR(50) DEFAULT 'deployed',
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    recalled_at TIMESTAMP NULL,
    UNIQUE(mission_id, officer_id)
);

CREATE TABLE IF NOT EXISTS officer_locations (
    id BIGSERIAL PRIMARY KEY,
    officer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    mission_id INT NULL REFERENCES operations_missions(id) ON DELETE SET NULL,
    latitude DECIMAL(10,8) NOT NULL,
    longitude DECIMAL(11,8) NOT NULL,
    accuracy_meters NUMERIC(8,2),
    status VARCHAR(50) DEFAULT 'on_task',
    battery_level INT,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS operation_reports (
    id SERIAL PRIMARY KEY,
    mission_id INT NOT NULL REFERENCES operations_missions(id) ON DELETE CASCADE,
    summary TEXT,
    incidents_count INT DEFAULT 0,
    arrests_made INT DEFAULT 0,
    evidence_collected INT DEFAULT 0,
    performance_rating INT,
    submitted_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_missions_status     ON operations_missions(status);
CREATE INDEX IF NOT EXISTS idx_missions_district   ON operations_missions(district);
CREATE INDEX IF NOT EXISTS idx_deployments_mission ON operation_deployments(mission_id);
CREATE INDEX IF NOT EXISTS idx_deployments_officer ON operation_deployments(officer_id);
CREATE INDEX IF NOT EXISTS idx_locations_officer   ON officer_locations(officer_id);
CREATE INDEX IF NOT EXISTS idx_locations_recorded  ON officer_locations(recorded_at DESC);

-- ─── Module 8: encrypted field radio ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS field_messages (
    id BIGSERIAL PRIMARY KEY,
    mission_id INT NULL REFERENCES operations_missions(id) ON DELETE CASCADE,
    sender_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    recipient_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    channel VARCHAR(50) DEFAULT 'mission',
    priority VARCHAR(20) DEFAULT 'normal',
    body_encrypted TEXT NOT NULL,
    body_preview VARCHAR(160),
    iv VARCHAR(64) NOT NULL,
    sent_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMP NULL
);
CREATE INDEX IF NOT EXISTS idx_field_messages_mission ON field_messages(mission_id);
CREATE INDEX IF NOT EXISTS idx_field_messages_sent    ON field_messages(sent_at DESC);

DO $$ BEGIN CREATE TRIGGER update_operations_missions_modtime BEFORE UPDATE ON operations_missions FOR EACH ROW EXECUTE FUNCTION update_modified_column(); EXCEPTION WHEN duplicate_object OR undefined_column THEN NULL; END $$;
