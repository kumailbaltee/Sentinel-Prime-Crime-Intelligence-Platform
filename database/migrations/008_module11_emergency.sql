-- ═══════════════════════════════════════════════════════════════════════════
--  Migration 008 — Module 11 (Emergency Response & Alert System)
--
--  One-click SOS, supervisor / control-room notification, live GPS tracking
--  and a status lifecycle that records how long a rescue took to start.
--
--  Three tables:
--    emergency_alerts        the alert and its lifecycle
--    emergency_locations    GPS fixes pushed while the alert is open
--    emergency_notifications one row per intended delivery (dashboard / email /
--                           SMS), recording whether it was sent or suppressed
--
--  Notifications are *recorded* first and dispatched second: the row exists
--  even when the environment has outbound delivery switched off, so the desk
--  can always prove who was meant to be told.
--
--  Idempotent: safe to run more than once. Backward compatible: no existing
--  table, column or controller is touched.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ─── Alerts ────────────────────────────────────────────────────────────────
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
    -- Lifecycle: Active → Acknowledged → Responding → Resolved
    status VARCHAR(20) NOT NULL DEFAULT 'Active',
    -- Browser-supplied coordinates only. NULL means "no fix" — the system
    -- never invents a position for an alert.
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

CREATE INDEX IF NOT EXISTS idx_emergency_alerts_status  ON emergency_alerts (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_emergency_alerts_officer ON emergency_alerts (officer_id, created_at DESC);

-- ─── Live GPS fixes ────────────────────────────────────────────────────────
-- One row per accepted position while an alert is open. Positions come from
-- the requester's browser geolocation API; a fix without coordinates is
-- rejected upstream rather than stored as a fabricated point.
CREATE TABLE IF NOT EXISTS emergency_locations (
    id SERIAL PRIMARY KEY,
    alert_id INT NOT NULL REFERENCES emergency_alerts(id) ON DELETE CASCADE,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    accuracy_meters DOUBLE PRECISION,
    recorded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_emergency_locations_alert ON emergency_locations (alert_id, recorded_at DESC);

-- ─── Notification ledger ───────────────────────────────────────────────────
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

CREATE INDEX IF NOT EXISTS idx_emergency_notifications_alert ON emergency_notifications (alert_id);
CREATE INDEX IF NOT EXISTS idx_emergency_notifications_status ON emergency_notifications (status);

-- ─── updated_at trigger ────────────────────────────────────────────────────
DO $$ BEGIN
  CREATE TRIGGER update_emergency_alerts_modtime
    BEFORE UPDATE ON emergency_alerts
    FOR EACH ROW EXECUTE FUNCTION update_modified_column();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

COMMIT;
