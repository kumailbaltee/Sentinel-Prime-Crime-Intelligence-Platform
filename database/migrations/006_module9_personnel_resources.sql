-- ═══════════════════════════════════════════════════════════════════════════
--  Migration 006 — Module 9 (Personnel & Resource Management)
--
--  Officer profiles reuse the existing `users` accounts and role model —
--  there is no second identity system. This migration only adds the
--  documented profile fields the users table was missing, the service
--  record ledger, the duty roster, and the equipment/vehicle inventory
--  with its allocation history.
--
--  Idempotent: safe to run more than once. Backward compatible: existing
--  rows and every current controller keep working unchanged.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ─── Officer profile fields on the existing identity table ─────────────────
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS joining_date DATE NULL,
    ADD COLUMN IF NOT EXISTS unit VARCHAR(100) NULL,
    ADD COLUMN IF NOT EXISTS service_status VARCHAR(30) DEFAULT 'active';
-- service_status: 'active' | 'on_leave' | 'suspended' | 'retired'

-- ─── Service record ledger (append-only history per officer) ───────────────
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

CREATE INDEX IF NOT EXISTS idx_service_records_officer
    ON officer_service_records(officer_id);

-- ─── Duty roster / shift scheduling ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS duty_rosters (
    id SERIAL PRIMARY KEY,
    officer_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    shift_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    -- end_time <= start_time is treated as an overnight shift that finishes
    -- the next day; the overlap check understands that rule.
    duty_location VARCHAR(255),
    duty_type VARCHAR(50) DEFAULT 'general',
    -- 'scheduled' | 'active' | 'completed' | 'cancelled'
    status VARCHAR(20) DEFAULT 'scheduled',
    notes TEXT,
    created_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_duty_rosters_officer ON duty_rosters(officer_id);
CREATE INDEX IF NOT EXISTS idx_duty_rosters_date    ON duty_rosters(shift_date);

DO $$ BEGIN
  CREATE TRIGGER update_duty_rosters_modtime
    BEFORE UPDATE ON duty_rosters
    FOR EACH ROW EXECUTE FUNCTION update_modified_column();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ─── Central equipment & vehicle inventory ─────────────────────────────────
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

CREATE INDEX IF NOT EXISTS idx_resources_type   ON resources(resource_type);
CREATE INDEX IF NOT EXISTS idx_resources_status ON resources(status);

DO $$ BEGIN
  CREATE TRIGGER update_resources_modtime
    BEFORE UPDATE ON resources
    FOR EACH ROW EXECUTE FUNCTION update_modified_column();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ─── Allocation history (append-only accountability ledger) ────────────────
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
    -- Condition grade at the moment of return.
    return_condition VARCHAR(20),
    -- 'active' | 'returned'
    status VARCHAR(20) DEFAULT 'active',
    notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_allocations_resource ON resource_allocations(resource_id);
CREATE INDEX IF NOT EXISTS idx_allocations_officer  ON resource_allocations(allocated_to_officer_id);
CREATE INDEX IF NOT EXISTS idx_allocations_status   ON resource_allocations(status);

COMMIT;
