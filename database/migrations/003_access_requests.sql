-- ═══════════════════════════════════════════════════════════════════════════
-- MODULE 1 — ACCESS REQUEST APPROVAL
--
-- A visitor registers from the public sign-up screen and asks for the role
-- they intend to work in. The account is created in a *pending* state and an
-- access request is raised. An administrator reviews it from the
-- administration screen and either grants the requested role or refuses the
-- account.
--
-- The one exception is the very first administrator on an otherwise empty
-- installation. That account is created directly as an Admin so the platform
-- can be administered at all; the rule is controlled by
-- FIRST_ADMIN_REGISTRATION in the server environment.
--
-- Idempotent: safe to run more than once.
-- ═══════════════════════════════════════════════════════════════════════════

-- The approval state of an account.
--   'approved' — the account may sign in and holds the role in `role`.
--   'pending'  — the account is waiting for an administrator to review it.
--   'rejected' — the administrator refused the request.
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS approval_status VARCHAR(20) NOT NULL DEFAULT 'approved';

-- The role the account asked for. It is granted to `role` only once an
-- administrator approves the request.
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS requested_role VARCHAR(50) NULL;

-- The review trail for the access requests.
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
