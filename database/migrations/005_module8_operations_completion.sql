-- ═══════════════════════════════════════════════════════════════════════════
--  Migration 005 — Module 8 completion (Field Operations Command Center)
--
--  Brings the existing Module 8 tables in line with the documented feature
--  set without touching any column the current controllers depend on:
--
--    • officer_locations.is_simulated — a GPS update that did NOT come from
--      a device location sensor is stored flagged, so a demonstration
--      position can never be presented as real GPS data.
--    • operation_reports gains the documented report fields (outcome,
--      activities performed, incidents encountered, observations, extra
--      notes) and a commander review workflow (pending / approved /
--      correction_requested) so a report can be reviewed, corrections can
--      be requested, and an approved report is final.
--
--  Idempotent: safe to run more than once. Backward compatible: every new
--  column is nullable or defaulted, so existing rows keep working.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ─── GPS: clearly labelled simulated coordinates ───────────────────────────
-- FALSE (the default) means the coordinates came from the device location
-- sensor. TRUE means they were entered manually or produced by the demo
-- simulator — the UI labels those positions as simulated.
ALTER TABLE officer_locations
    ADD COLUMN IF NOT EXISTS is_simulated BOOLEAN DEFAULT FALSE;

-- ─── Post-mission reports: documented content + review workflow ────────────
ALTER TABLE operation_reports
    ADD COLUMN IF NOT EXISTS outcome VARCHAR(30) DEFAULT 'successful',
    ADD COLUMN IF NOT EXISTS activities_performed TEXT,
    ADD COLUMN IF NOT EXISTS incidents_encountered TEXT,
    ADD COLUMN IF NOT EXISTS observations TEXT,
    ADD COLUMN IF NOT EXISTS additional_notes TEXT,
    ADD COLUMN IF NOT EXISTS review_status VARCHAR(20) DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS review_note TEXT,
    ADD COLUMN IF NOT EXISTS reviewed_by INT NULL,
    ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP NULL,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

-- Backfill the review state of reports that predate the workflow: they were
-- written before reviews existed, so they wait for a first review.
UPDATE operation_reports SET review_status = 'pending' WHERE review_status IS NULL;

DO $$ BEGIN
  ALTER TABLE operation_reports
    ADD CONSTRAINT fk_operation_reports_reviewer
    FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_operation_reports_review
    ON operation_reports(review_status);

DO $$ BEGIN
  CREATE TRIGGER update_operation_reports_modtime
    BEFORE UPDATE ON operation_reports
    FOR EACH ROW EXECUTE FUNCTION update_modified_column();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

COMMIT;
