-- ═══════════════════════════════════════════════════════════════════════════════
--  Sentinel Prime — Crime Intelligence Platform
--  PostgreSQL schema (snake_case convention) for Modules 1-8
--
--  Module 1  Secure Access & Identity Management
--  Module 2  Crime Forecast Engine
--  Module 3  Threat Intelligence Analyzer
--  Module 4  Criminal Behavior Profiler
--  Module 5  Criminal Intelligence Registry
--  Module 6  Case & Investigation Management
--  Module 7  Digital Evidence Vault
--  Module 8  Field Operations Command Center
--
--  Column names here are the contract shared with apps/server/controllers.
-- ═══════════════════════════════════════════════════════════════════════════════

-- ═══ MODULE 1: Auth & Access Management ═════════════════════════════════════

CREATE TABLE IF NOT EXISTS user_roles (
  id SERIAL PRIMARY KEY,
  role_name VARCHAR(50) UNIQUE NOT NULL,
  permissions JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

INSERT INTO user_roles (role_name) VALUES ('Admin'), ('Commander'), ('Analyst'), ('Officer')
ON CONFLICT (role_name) DO NOTHING;

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'Officer',
    badge_number VARCHAR(50),
    phone VARCHAR(20),
    rank VARCHAR(100),
    station VARCHAR(150),
    -- Module 9 — officer profile fields on the existing identity table.
    joining_date DATE NULL,
    unit VARCHAR(100) NULL,
    -- 'active' | 'on_leave' | 'suspended' | 'retired'
    service_status VARCHAR(30) DEFAULT 'active',
    is_active BOOLEAN DEFAULT TRUE,
    is_verified BOOLEAN DEFAULT TRUE,
    -- Module 1 — access-request approval.
    -- 'approved' | 'pending' | 'rejected'
    approval_status VARCHAR(20) NOT NULL DEFAULT 'approved',
    -- The role the account asked for; granted to `role` once approved.
    requested_role VARCHAR(50) NULL,
    failed_attempts INT DEFAULT 0,
    locked_until TIMESTAMP NULL,
    last_login TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS access_requests (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    requested_role VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    reviewed_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMP NULL,
    review_note TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_access_requests_status ON access_requests (status);
CREATE INDEX IF NOT EXISTS idx_access_requests_user ON access_requests (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_access_requests_pending
    ON access_requests (user_id) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS otp_tokens (
    id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- Holds a 6-digit OTP and the longer password-reset token.
    otp_code VARCHAR(128) NOT NULL,
    purpose VARCHAR(50) DEFAULT 'login',
    expires_at TIMESTAMP NOT NULL,
    used BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS token_blacklist (
    id SERIAL PRIMARY KEY,
    token TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(255) NOT NULL,
    table_name VARCHAR(255) NOT NULL,
    record_id INT NULL,
    old_value JSONB NULL,
    new_value JSONB NULL,
    ip_address VARCHAR(45) NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS login_activity (
    id SERIAL PRIMARY KEY,
    user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    ip_address VARCHAR(45) NOT NULL,
    user_agent VARCHAR(500),
    status VARCHAR(50) NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ═══ MODULE 2: Crime Forecast Engine ═══════════════════════════════════════

CREATE TABLE IF NOT EXISTS crime_records (
    id SERIAL PRIMARY KEY,
    district VARCHAR(100) NOT NULL,
    crime_type VARCHAR(100) NOT NULL,
    date DATE NOT NULL,
    time_of_day VARCHAR(50) DEFAULT 'unknown',
    latitude DECIMAL(10,8),
    longitude DECIMAL(11,8),
    description TEXT,
    status VARCHAR(50) DEFAULT 'open',
    registered_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    evidence_file_path VARCHAR(500) NULL,
    is_deleted BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS predictions (
    id SERIAL PRIMARY KEY,
    district VARCHAR(100) NOT NULL,
    predicted_risk DECIMAL(5,4) NOT NULL,
    risk_level VARCHAR(20) NOT NULL,
    confidence DECIMAL(5,4),
    model_used VARCHAR(50),
    predicted_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    predicted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS risk_alerts (
    id SERIAL PRIMARY KEY,
    district VARCHAR(100) NOT NULL,
    risk_score DECIMAL(5,4) NOT NULL,
    risk_level VARCHAR(20) NOT NULL,
    alert_type VARCHAR(50) DEFAULT 'high_risk_prediction',
    status VARCHAR(50) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP NULL,
    resolved_by INT NULL REFERENCES users(id) ON DELETE SET NULL
);

-- ═══ MODULE 3: Threat Intelligence Analyzer ════════════════════════════════

CREATE TABLE IF NOT EXISTS intelligence_reports (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    submitted_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    threat_level VARCHAR(50) DEFAULT NULL,
    confidence DECIMAL(5,4) DEFAULT NULL,
    summary TEXT DEFAULT NULL,
    analysis_status VARCHAR(50) DEFAULT 'pending',
    is_deleted BOOLEAN DEFAULT FALSE,
    related_case_id INT NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS report_entities (
    id SERIAL PRIMARY KEY,
    report_id INT NOT NULL REFERENCES intelligence_reports(id) ON DELETE CASCADE,
    entity_text VARCHAR(255) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    confidence DECIMAL(5,4) DEFAULT NULL
);

-- ═══ MODULE 4: Criminal Behavior Profiler ═══════════════════════════════════

CREATE TABLE IF NOT EXISTS offenders (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    dob DATE NULL,
    cnic VARCHAR(15) UNIQUE,
    gender VARCHAR(50) DEFAULT 'Male',
    nationality VARCHAR(50) DEFAULT 'Pakistani',
    address TEXT,
    photo_path VARCHAR(500) NULL,
    risk_score INT DEFAULT 0,
    risk_category VARCHAR(20) DEFAULT 'Low',
    status VARCHAR(50) DEFAULT 'active',
    aliases TEXT NULL,
    modus_operandi TEXT NULL,
    created_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    is_deleted BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS offender_offenses (
    id SERIAL PRIMARY KEY,
    offender_id INT NOT NULL REFERENCES offenders(id) ON DELETE CASCADE,
    crime_type VARCHAR(150) NOT NULL,
    date DATE NOT NULL,
    location VARCHAR(200),
    sentence VARCHAR(255),
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS offender_associations (
    id SERIAL PRIMARY KEY,
    offender_id_1 INT NOT NULL REFERENCES offenders(id) ON DELETE CASCADE,
    offender_id_2 INT NOT NULL REFERENCES offenders(id) ON DELETE CASCADE,
    association_type VARCHAR(100) DEFAULT 'known_associate',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(offender_id_1, offender_id_2)
);

CREATE TABLE IF NOT EXISTS risk_profiles (
    id SERIAL PRIMARY KEY,
    offender_id INT NOT NULL REFERENCES offenders(id) ON DELETE CASCADE,
    risk_score INT NOT NULL,
    risk_category VARCHAR(20) NOT NULL,
    reoffend_probability DECIMAL(5,4),
    contributing_factors JSONB,
    model_used VARCHAR(100),
    scored_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    scored_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS watchlist (
    id SERIAL PRIMARY KEY,
    offender_id INT NOT NULL REFERENCES offenders(id) ON DELETE CASCADE,
    reason TEXT,
    status VARCHAR(50) DEFAULT 'active',
    added_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP NULL,
    UNIQUE(offender_id)
);

CREATE TABLE IF NOT EXISTS offender_timeline (
    id SERIAL PRIMARY KEY,
    offender_id INT NOT NULL REFERENCES offenders(id) ON DELETE CASCADE,
    event_type VARCHAR(100) NOT NULL,
    event_description TEXT NOT NULL,
    event_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ═══ MODULE 5: Criminal Intelligence Registry ═══════════════════════════════

CREATE TABLE IF NOT EXISTS criminals (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    dob DATE NOT NULL,
    cnic VARCHAR(20) NOT NULL UNIQUE,
    gender VARCHAR(50) DEFAULT 'Male',
    nationality VARCHAR(100) DEFAULT 'Pakistani',
    address TEXT,
    photo_url TEXT,
    status VARCHAR(50) DEFAULT 'active',
    created_by INT REFERENCES users(id) ON DELETE SET NULL,
    is_deleted BOOLEAN DEFAULT FALSE,
    deleted_by INT REFERENCES users(id) ON DELETE SET NULL,
    deleted_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS arrest_records (
    id SERIAL PRIMARY KEY,
    criminal_id INT NOT NULL REFERENCES criminals(id) ON DELETE CASCADE,
    arrest_date DATE NOT NULL,
    location VARCHAR(255),
    charge TEXT NOT NULL,
    arresting_officer_id INT REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS conviction_records (
    id SERIAL PRIMARY KEY,
    criminal_id INT NOT NULL REFERENCES criminals(id) ON DELETE CASCADE,
    crime_type VARCHAR(255) NOT NULL,
    conviction_date DATE NOT NULL,
    sentence TEXT,
    court VARCHAR(255),
    status VARCHAR(50) DEFAULT 'convicted',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ═══ MODULE 6: Case & Investigation Management ═════════════════════════════

CREATE TABLE IF NOT EXISTS cases (
    id SERIAL PRIMARY KEY,
    case_id VARCHAR(30) UNIQUE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(50) DEFAULT 'Open',
    priority VARCHAR(20) DEFAULT 'medium',
    fir_number VARCHAR(50) NULL,
    district VARCHAR(100),
    crime_type VARCHAR(100),
    complainant_name VARCHAR(150) NULL,
    complainant_contact VARCHAR(20) NULL,
    incident_date DATE NULL,
    incident_time TIME NULL,
    incident_location VARCHAR(255) NULL,
    incident_lat DECIMAL(10,8) NULL,
    incident_lng DECIMAL(11,8) NULL,
    -- FIR registration compliance (validated against real Pakistani locations)
    province VARCHAR(100) NULL,
    city VARCHAR(100) NULL,
    applicant_cnic VARCHAR(15) NULL,
    nature_of_offense VARCHAR(150) NULL,
    is_cognizable BOOLEAN DEFAULT TRUE,
    -- The accused could only be described, never named.
    accused_unknown BOOLEAN DEFAULT FALSE,
    accused_summary TEXT NULL,
    -- A finalised FIR may not be edited or deleted by the reporting officer.
    is_finalized BOOLEAN DEFAULT FALSE,
    finalized_at TIMESTAMP NULL,
    finalized_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    crime_record_id INT NULL REFERENCES crime_records(id) ON DELETE SET NULL,
    assigned_officer_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    is_deleted BOOLEAN DEFAULT FALSE,
    opened_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    closed_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS case_timeline (
    id SERIAL PRIMARY KEY,
    case_id INT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    event_type VARCHAR(100) NOT NULL,
    description TEXT NOT NULL,
    performed_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS case_officers (
    id SERIAL PRIMARY KEY,
    case_id INT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    officer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(50) DEFAULT 'investigator',
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(case_id, officer_id)
);

CREATE TABLE IF NOT EXISTS case_criminals (
    id SERIAL PRIMARY KEY,
    case_id INT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    criminal_id INT NOT NULL REFERENCES criminals(id) ON DELETE CASCADE,
    linked_by INT REFERENCES users(id) ON DELETE SET NULL,
    linked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(case_id, criminal_id)
);

CREATE TABLE IF NOT EXISTS case_milestones (
    id SERIAL PRIMARY KEY,
    case_id INT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    due_date DATE NULL,
    status VARCHAR(50) DEFAULT 'pending',
    completed_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS case_tasks (
    id SERIAL PRIMARY KEY,
    case_id INT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    assigned_to INT NULL REFERENCES users(id) ON DELETE SET NULL,
    due_date DATE NULL,
    priority VARCHAR(20) DEFAULT 'medium',
    status VARCHAR(20) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS case_witnesses (
    id SERIAL PRIMARY KEY,
    case_id INT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    cnic VARCHAR(15) NULL,
    phone VARCHAR(50) NULL,
    address TEXT NULL,
    statement TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Persons involved in a FIR — the accused. A row must carry either a name
-- or a physical description, so a report never invents an identity that is
-- genuinely unknown.
CREATE TABLE IF NOT EXISTS case_accused (
    id SERIAL PRIMARY KEY,
    case_id INT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    name VARCHAR(150) NULL,
    cnic VARCHAR(15) NULL,
    address TEXT NULL,
    physical_description TEXT NULL,
    gender VARCHAR(20) NULL,
    relationship VARCHAR(100) NULL,
    created_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT accused_has_identity CHECK (name IS NOT NULL OR physical_description IS NOT NULL)
);

-- ═══ MODULE 7: Digital Evidence Vault ═════════════════════════════════════
-- One evidence catalogue backs both the case-scoped attachments (Module 6)
-- and the tamper-evident, chain-of-custody vault (Module 7).

CREATE TABLE IF NOT EXISTS digital_evidence (
    id SERIAL PRIMARY KEY,
    evidence_number VARCHAR(30) UNIQUE,
    case_id INT NULL REFERENCES cases(id) ON DELETE SET NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    category VARCHAR(100) DEFAULT 'General',
    tags VARCHAR(500),
    file_path VARCHAR(500),
    file_url VARCHAR(500) NOT NULL,
    file_name VARCHAR(255),
    file_size BIGINT DEFAULT 0,
    file_type VARCHAR(100),
    file_hash VARCHAR(64),
    version INT DEFAULT 1,
    parent_evidence_id INT NULL REFERENCES digital_evidence(id) ON DELETE SET NULL,
    custody_status VARCHAR(50) DEFAULT 'In Vault',
    current_custodian_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    uploaded_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    is_deleted BOOLEAN DEFAULT FALSE
);

-- Link table between a case and a vault evidence item.
CREATE TABLE IF NOT EXISTS case_evidence (
    id SERIAL PRIMARY KEY,
    case_id INT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    evidence_id INT NOT NULL REFERENCES digital_evidence(id) ON DELETE CASCADE,
    linked_by INT REFERENCES users(id) ON DELETE SET NULL,
    linked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(case_id, evidence_id)
);

-- Append-only chain-of-custody ledger. Every access / transfer / verification
-- event is recorded, making the evidence trail legally defensible.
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

-- ═══ MODULE 8: Field Operations Command Center ═════════════════════════════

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
    -- FALSE = device sensor GPS. TRUE = manually entered or demo-simulated
    -- coordinates, which the interface always labels as simulated.
    is_simulated BOOLEAN DEFAULT FALSE,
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
    -- Module 8 completion — documented report content.
    outcome VARCHAR(30) DEFAULT 'successful',
    activities_performed TEXT,
    incidents_encountered TEXT,
    observations TEXT,
    additional_notes TEXT,
    -- Module 8 completion — commander review workflow.
    -- 'pending' | 'approved' | 'correction_requested'
    review_status VARCHAR(20) DEFAULT 'pending',
    review_note TEXT,
    reviewed_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    reviewed_at TIMESTAMP NULL,
    submitted_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Encrypted field radio: message bodies are sealed with AES-256-CBC before
-- they are written, so a database dump never exposes operational content.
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

-- ═══ Module 9 — Personnel & Resource Management ═══════════════════════════
-- Officer profiles reuse `users`; only the service-record ledger, the duty
-- roster and the resource inventory live in their own tables.

-- Append-only service history per officer.
CREATE TABLE IF NOT EXISTS officer_service_records (
    id SERIAL PRIMARY KEY,
    officer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- 'joining' | 'rank_change' | 'assignment' | 'training' | 'award'
    -- | 'discipline' | 'transfer' | 'note'
    record_type VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    previous_rank VARCHAR(100),
    new_rank VARCHAR(100),
    effective_date DATE,
    recorded_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Duty roster. end_time <= start_time means an overnight shift finishing
-- the next day; the overlap check understands that rule.
CREATE TABLE IF NOT EXISTS duty_rosters (
    id SERIAL PRIMARY KEY,
    officer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    shift_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    duty_location VARCHAR(255),
    duty_type VARCHAR(50) DEFAULT 'general',
    -- 'scheduled' | 'active' | 'completed' | 'cancelled'
    status VARCHAR(20) DEFAULT 'scheduled',
    notes TEXT,
    created_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Central equipment & vehicle inventory.
CREATE TABLE IF NOT EXISTS resources (
    id SERIAL PRIMARY KEY,
    resource_code VARCHAR(30) UNIQUE,
    -- 'equipment' | 'vehicle'
    resource_type VARCHAR(30) NOT NULL,
    name VARCHAR(255) NOT NULL,
    category VARCHAR(100),
    serial_number VARCHAR(100),
    make_model VARCHAR(150),
    -- 'good' | 'fair' | 'poor' | 'maintenance'
    condition_grade VARCHAR(20) DEFAULT 'good',
    -- 'available' | 'allocated' | 'under_maintenance' | 'unavailable'
    status VARCHAR(30) DEFAULT 'available',
    assigned_unit VARCHAR(100),
    current_holder_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    purchase_date DATE,
    notes TEXT,
    created_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Append-only allocation history for accountability.
CREATE TABLE IF NOT EXISTS resource_allocations (
    id SERIAL PRIMARY KEY,
    resource_id INT NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
    allocated_to_officer_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    mission_id INT NULL REFERENCES operations_missions(id) ON DELETE SET NULL,
    allocated_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    allocated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expected_return_date DATE,
    returned_at TIMESTAMP NULL,
    returned_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    return_condition VARCHAR(20),
    -- 'active' | 'returned'
    status VARCHAR(20) DEFAULT 'active',
    notes TEXT
);

-- ═══ Foreign key: intelligence_reports -> cases ═══════════════════════════
DO $$ BEGIN
  ALTER TABLE intelligence_reports
    ADD CONSTRAINT fk_ir_case FOREIGN KEY (related_case_id) REFERENCES cases(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ═══ updated_at trigger helper ═════════════════════════════════════════════
CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE 'plpgsql';

DO $$ BEGIN CREATE TRIGGER update_crime_records_modtime BEFORE UPDATE ON crime_records FOR EACH ROW EXECUTE FUNCTION update_modified_column(); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TRIGGER update_intelligence_reports_modtime BEFORE UPDATE ON intelligence_reports FOR EACH ROW EXECUTE FUNCTION update_modified_column(); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TRIGGER update_offenders_modtime BEFORE UPDATE ON offenders FOR EACH ROW EXECUTE FUNCTION update_modified_column(); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TRIGGER update_criminals_modtime BEFORE UPDATE ON criminals FOR EACH ROW EXECUTE FUNCTION update_modified_column(); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TRIGGER update_cases_modtime BEFORE UPDATE ON cases FOR EACH ROW EXECUTE FUNCTION update_modified_column(); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TRIGGER update_case_tasks_modtime BEFORE UPDATE ON case_tasks FOR EACH ROW EXECUTE FUNCTION update_modified_column(); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TRIGGER update_operations_missions_modtime BEFORE UPDATE ON operations_missions FOR EACH ROW EXECUTE FUNCTION update_modified_column(); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TRIGGER update_operation_reports_modtime BEFORE UPDATE ON operation_reports FOR EACH ROW EXECUTE FUNCTION update_modified_column(); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TRIGGER update_duty_rosters_modtime BEFORE UPDATE ON duty_rosters FOR EACH ROW EXECUTE FUNCTION update_modified_column(); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TRIGGER update_resources_modtime BEFORE UPDATE ON resources FOR EACH ROW EXECUTE FUNCTION update_modified_column(); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ═══ Indexes ═══════════════════════════════════════════════════════════════
CREATE INDEX IF NOT EXISTS idx_offenders_cnic         ON offenders(cnic);
CREATE INDEX IF NOT EXISTS idx_offenders_risk         ON offenders(risk_score);
CREATE INDEX IF NOT EXISTS idx_crime_records_district ON crime_records(district);
CREATE INDEX IF NOT EXISTS idx_crime_records_type     ON crime_records(crime_type);
CREATE INDEX IF NOT EXISTS idx_cases_status           ON cases(status);
CREATE INDEX IF NOT EXISTS idx_cases_number           ON cases(case_id);
CREATE INDEX IF NOT EXISTS idx_cases_district         ON cases(district);
CREATE INDEX IF NOT EXISTS idx_cases_created_by       ON cases(created_by);
CREATE INDEX IF NOT EXISTS idx_cases_province         ON cases(province);
CREATE INDEX IF NOT EXISTS idx_cases_city             ON cases(city);
CREATE INDEX IF NOT EXISTS idx_case_accused_case      ON case_accused(case_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user        ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_ts          ON audit_logs(timestamp);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action      ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_intelligence_reports_level ON intelligence_reports(threat_level);
CREATE INDEX IF NOT EXISTS idx_criminals_cnic         ON criminals(cnic);
CREATE INDEX IF NOT EXISTS idx_criminals_name         ON criminals(name);
CREATE INDEX IF NOT EXISTS idx_risk_profiles_offender  ON risk_profiles(offender_id);
CREATE INDEX IF NOT EXISTS idx_watchlist_offender      ON watchlist(offender_id);
CREATE INDEX IF NOT EXISTS idx_evidence_case          ON digital_evidence(case_id);
CREATE INDEX IF NOT EXISTS idx_evidence_hash          ON digital_evidence(file_hash);
CREATE INDEX IF NOT EXISTS idx_evidence_custody       ON digital_evidence(custody_status);
CREATE INDEX IF NOT EXISTS idx_evidence_number        ON digital_evidence(evidence_number);
CREATE INDEX IF NOT EXISTS idx_custody_evidence       ON chain_of_custody(evidence_id);
CREATE INDEX IF NOT EXISTS idx_custody_timestamp      ON chain_of_custody(timestamp);
CREATE INDEX IF NOT EXISTS idx_missions_status        ON operations_missions(status);
CREATE INDEX IF NOT EXISTS idx_missions_district      ON operations_missions(district);
CREATE INDEX IF NOT EXISTS idx_deployments_mission    ON operation_deployments(mission_id);
CREATE INDEX IF NOT EXISTS idx_deployments_officer    ON operation_deployments(officer_id);
CREATE INDEX IF NOT EXISTS idx_locations_officer      ON officer_locations(officer_id);
CREATE INDEX IF NOT EXISTS idx_locations_recorded     ON officer_locations(recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_operation_reports_review ON operation_reports(review_status);
CREATE INDEX IF NOT EXISTS idx_service_records_officer ON officer_service_records(officer_id);
CREATE INDEX IF NOT EXISTS idx_duty_rosters_officer   ON duty_rosters(officer_id);
CREATE INDEX IF NOT EXISTS idx_duty_rosters_date      ON duty_rosters(shift_date);
CREATE INDEX IF NOT EXISTS idx_resources_type         ON resources(resource_type);
CREATE INDEX IF NOT EXISTS idx_resources_status       ON resources(status);
CREATE INDEX IF NOT EXISTS idx_allocations_resource   ON resource_allocations(resource_id);
CREATE INDEX IF NOT EXISTS idx_allocations_officer    ON resource_allocations(allocated_to_officer_id);
CREATE INDEX IF NOT EXISTS idx_allocations_status     ON resource_allocations(status);


-- --- Module 10: Secure inter-agency communication --------------------------
-- Message bodies are sealed with AES-256-CBC (a fresh random IV per message)
-- before they reach the database, so a dump carries no conversation. The
-- membership table decides who may read a channel; the role matrix decides
-- who may create one. Mirrors database/migrations/007_module10_communication.sql.

CREATE TABLE IF NOT EXISTS comm_channels (
    id SERIAL PRIMARY KEY,
    channel_code VARCHAR(30) UNIQUE,
    name VARCHAR(255) NOT NULL,
    -- 'direct' | 'group' | 'inter_agency'
    channel_type VARCHAR(30) NOT NULL DEFAULT 'group',
    description TEXT,
    -- 'routine' | 'sensitive' | 'classified'
    sensitivity VARCHAR(20) NOT NULL DEFAULT 'sensitive',
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS comm_channel_members (
    id SERIAL PRIMARY KEY,
    channel_id INT NOT NULL REFERENCES comm_channels(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    -- 'owner' | 'member'
    member_role VARCHAR(20) NOT NULL DEFAULT 'member',
    agency VARCHAR(150),
    joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_read_at TIMESTAMP NULL,
    UNIQUE (channel_id, user_id)
);

CREATE TABLE IF NOT EXISTS comm_messages (
    id SERIAL PRIMARY KEY,
    channel_id INT NOT NULL REFERENCES comm_channels(id) ON DELETE CASCADE,
    sender_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    -- 'text' | 'file'
    message_type VARCHAR(20) NOT NULL DEFAULT 'text',
    -- hex(iv) : hex(ciphertext) - AES-256-CBC, fresh IV per message
    body_encrypted TEXT NOT NULL,
    iv VARCHAR(64) NOT NULL,
    -- First 200 characters in clear, for triage without decryption.
    body_preview VARCHAR(200),
    -- 'routine' | 'priority' | 'critical'
    priority VARCHAR(20) NOT NULL DEFAULT 'routine',
    -- 'sent' | 'delivered' | 'read'
    status VARCHAR(20) NOT NULL DEFAULT 'sent',
    is_broadcast BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS comm_message_receipts (
    id SERIAL PRIMARY KEY,
    message_id INT NOT NULL REFERENCES comm_messages(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    delivered_at TIMESTAMP NULL,
    read_at TIMESTAMP NULL,
    UNIQUE (message_id, user_id)
);

CREATE TABLE IF NOT EXISTS comm_attachments (
    id SERIAL PRIMARY KEY,
    message_id INT NULL REFERENCES comm_messages(id) ON DELETE SET NULL,
    channel_id INT NOT NULL REFERENCES comm_channels(id) ON DELETE CASCADE,
    uploaded_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    file_name VARCHAR(255) NOT NULL,
    stored_name VARCHAR(255) NOT NULL,
    file_size BIGINT NOT NULL DEFAULT 0,
    file_type VARCHAR(150),
    file_hash VARCHAR(64),
    -- 'intelligence_document' | 'case_file' | 'operational' | 'general'
    classification VARCHAR(50) NOT NULL DEFAULT 'general',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- --- Module 11: Emergency response and alerting ----------------------------
-- Positions are stored only when the client reports a browser geolocation
-- fix; a NULL coordinate means "no fix" and is never invented. Every
-- intended notification is recorded before it is attempted, so the ledger
-- shows suppressions as clearly as deliveries.
-- Mirrors database/migrations/008_module11_emergency.sql.

CREATE TABLE IF NOT EXISTS emergency_alerts (
    id SERIAL PRIMARY KEY,
    alert_code VARCHAR(30) UNIQUE,
    -- 'sos' | 'panic' | 'distress'
    alert_type VARCHAR(30) NOT NULL DEFAULT 'sos',
    officer_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    -- Operations mission this alert belongs to. Deliberately not a foreign
    -- key: an SOS can be raised outside any mission and must still be saved.
    mission_id INT NULL,
    message TEXT,
    priority VARCHAR(20) NOT NULL DEFAULT 'critical',
    -- Lifecycle: Active -> Acknowledged -> Responding -> Resolved
    status VARCHAR(20) NOT NULL DEFAULT 'Active',
    latitude DOUBLE PRECISION NULL,
    longitude DOUBLE PRECISION NULL,
    accuracy_meters DOUBLE PRECISION NULL,
    -- 'browser_geolocation' | 'manual' | NULL
    location_source VARCHAR(30),
    location_note VARCHAR(255),
    district VARCHAR(100),
    acknowledged_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    acknowledged_at TIMESTAMP NULL,
    responding_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    responding_at TIMESTAMP NULL,
    resolved_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMP NULL,
    resolution_note TEXT,
    -- Seconds from creation to the moment a unit started responding.
    response_time_seconds INT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS emergency_locations (
    id SERIAL PRIMARY KEY,
    alert_id INT NOT NULL REFERENCES emergency_alerts(id) ON DELETE CASCADE,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    accuracy_meters DOUBLE PRECISION,
    recorded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS emergency_notifications (
    id SERIAL PRIMARY KEY,
    alert_id INT NOT NULL REFERENCES emergency_alerts(id) ON DELETE CASCADE,
    -- 'dashboard' | 'email' | 'sms'
    channel VARCHAR(20) NOT NULL,
    recipient_user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    recipient_address VARCHAR(255),
    -- 'queued' | 'sent' | 'suppressed' | 'failed'
    status VARCHAR(20) NOT NULL DEFAULT 'queued',
    detail TEXT,
    dispatched_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- --- Module 10 / 11 indexes and triggers -----------------------------------
CREATE INDEX IF NOT EXISTS idx_comm_channels_type      ON comm_channels (channel_type);
CREATE INDEX IF NOT EXISTS idx_comm_members_channel    ON comm_channel_members (channel_id);
CREATE INDEX IF NOT EXISTS idx_comm_members_user       ON comm_channel_members (user_id);
CREATE INDEX IF NOT EXISTS idx_comm_messages_channel   ON comm_messages (channel_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comm_messages_priority  ON comm_messages (priority);
CREATE INDEX IF NOT EXISTS idx_comm_receipts_message   ON comm_message_receipts (message_id);
CREATE INDEX IF NOT EXISTS idx_comm_attachments_channel ON comm_attachments (channel_id);
CREATE INDEX IF NOT EXISTS idx_comm_attachments_message ON comm_attachments (message_id);
CREATE INDEX IF NOT EXISTS idx_emergency_alerts_status  ON emergency_alerts (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_emergency_alerts_officer ON emergency_alerts (officer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_emergency_locations_alert ON emergency_locations (alert_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_emergency_notifications_alert ON emergency_notifications (alert_id);
CREATE INDEX IF NOT EXISTS idx_emergency_notifications_status ON emergency_notifications (status);

DO $$ BEGIN
  CREATE TRIGGER update_comm_channels_modtime
    BEFORE UPDATE ON comm_channels
    FOR EACH ROW EXECUTE FUNCTION update_modified_column();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TRIGGER update_emergency_alerts_modtime
    BEFORE UPDATE ON emergency_alerts
    FOR EACH ROW EXECUTE FUNCTION update_modified_column();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
