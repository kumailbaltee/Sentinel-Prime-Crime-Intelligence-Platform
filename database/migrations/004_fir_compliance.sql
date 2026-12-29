-- ═══════════════════════════════════════════════════════════════════════════════
--  Migration 004 — FIR registration compliance (Modules 6 & 7)
--
--  Adds the fields Pakistan's FIR registration flow must record:
--    • province / city (validated against real Pakistani locations)
--    • incident time, nature of the offence and the cognizable-offence flag
--    • the applicant's CNIC
--    • the accused — names and addresses, or physical descriptions when the
--      accused is not known — in their own table
--    • witness CNIC (witness table already exists)
--    • a finalisation flag so a completed FIR cannot be quietly deleted
--
--  Supporting material (documents, photographs, medical reports, CCTV and
--  electronic records) is stored through the Digital Evidence Vault (M7) and
--  linked with the existing case_evidence table, so every file carries a
--  SHA-256 seal and a chain-of-custody entry from the moment it is attached.
--
--  Safe to run repeatedly against any database created from schema.sql.
--
--      psql -U postgres -d sentinel_prime -f database/migrations/004_fir_compliance.sql
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── cases: the registration fields ───────────────────────────────────────
ALTER TABLE cases ADD COLUMN IF NOT EXISTS province           VARCHAR(100);
ALTER TABLE cases ADD COLUMN IF NOT EXISTS city               VARCHAR(100);
ALTER TABLE cases ADD COLUMN IF NOT EXISTS incident_time      TIME NULL;
ALTER TABLE cases ADD COLUMN IF NOT EXISTS applicant_cnic     VARCHAR(15);
ALTER TABLE cases ADD COLUMN IF NOT EXISTS nature_of_offense  VARCHAR(150);
ALTER TABLE cases ADD COLUMN IF NOT EXISTS is_cognizable      BOOLEAN DEFAULT TRUE;
-- "Accused not identified" — the report is still valid when the accused
-- could only be described, never named.
ALTER TABLE cases ADD COLUMN IF NOT EXISTS accused_unknown     BOOLEAN DEFAULT FALSE;
ALTER TABLE cases ADD COLUMN IF NOT EXISTS accused_summary     TEXT;
-- A finalised FIR (under legal review / closed) may not be edited or
-- deleted by the reporting officer.
ALTER TABLE cases ADD COLUMN IF NOT EXISTS is_finalized        BOOLEAN DEFAULT FALSE;
ALTER TABLE cases ADD COLUMN IF NOT EXISTS finalized_at        TIMESTAMP NULL;
ALTER TABLE cases ADD COLUMN IF NOT EXISTS finalized_by        INT NULL REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_cases_created_by ON cases(created_by);
CREATE INDEX IF NOT EXISTS idx_cases_province   ON cases(province);
CREATE INDEX IF NOT EXISTS idx_cases_city       ON cases(city);

-- ─── case_accused: persons involved in the report ─────────────────────────
-- A row must carry either a name or a physical description (or both), so a
-- report never invents an identity that is genuinely unknown.
CREATE TABLE IF NOT EXISTS case_accused (
    id                    SERIAL PRIMARY KEY,
    case_id               INT NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    name                  VARCHAR(150) NULL,
    cnic                  VARCHAR(15)  NULL,
    address               TEXT NULL,
    physical_description  TEXT NULL,
    gender                VARCHAR(20) NULL,
    relationship          VARCHAR(100) NULL,
    created_by            INT NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at            TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT accused_has_identity CHECK (
        name IS NOT NULL OR physical_description IS NOT NULL
    )
);

CREATE INDEX IF NOT EXISTS idx_case_accused_case ON case_accused(case_id);

-- ─── case_witnesses: identity number for the record ───────────────────────
ALTER TABLE case_witnesses ADD COLUMN IF NOT EXISTS cnic VARCHAR(15);

-- ═══ The FIR registration API fills these tables through
--     apps/server/controllers/caseController.js (createCase / updateCase).
