-- ═══════════════════════════════════════════════════════════════════════════
--  Migration 007 — Module 10 (Secure Inter-Agency Communication)
--
--  Encrypted instant messaging, secure document transfer and emergency
--  broadcasts between authorised agencies and personnel.
--
--  Message bodies are sealed with AES-256-CBC (a fresh random IV per
--  message) before they reach the database — the same construction Module 8
--  uses for its field radio — so a database dump or a stolen backup carries
--  no readable conversation. A bounded clearest-text preview is kept for
--  command-centre triage, exactly as `field_messages.body_preview` does.
--
--  Idempotent: safe to run more than once. Backward compatible: no existing
--  table, column or controller is touched.
-- ═══════════════════════════════════════════════════════════════════════════

BEGIN;

-- ─── Conversation channels ────────────────────────────────────────────────
-- A channel is the unit of authorisation: membership decides who may read
-- and write. `inter_agency` channels carry traffic between stations/unit
-- teams; `direct` is a two-person channel; `group` is an ad-hoc room.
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

CREATE INDEX IF NOT EXISTS idx_comm_channels_type ON comm_channels (channel_type);

-- ─── Membership ────────────────────────────────────────────────────────────
-- `agency` is carried on the membership row so an inter-agency channel can
-- show which station or unit each participant speaks for, without joining
-- back through the profile columns on `users`.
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

CREATE INDEX IF NOT EXISTS idx_comm_members_channel ON comm_channel_members (channel_id);
CREATE INDEX IF NOT EXISTS idx_comm_members_user    ON comm_channel_members (user_id);

-- ─── Messages ──────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS comm_messages (
    id SERIAL PRIMARY KEY,
    channel_id INT NOT NULL REFERENCES comm_channels(id) ON DELETE CASCADE,
    sender_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    -- 'text' | 'file'
    message_type VARCHAR(20) NOT NULL DEFAULT 'text',
    -- hex(iv) : hex(ciphertext) — AES-256-CBC, fresh IV per message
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

CREATE INDEX IF NOT EXISTS idx_comm_messages_channel ON comm_messages (channel_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_comm_messages_priority ON comm_messages (priority);

-- ─── Delivery confirmation ─────────────────────────────────────────────────
-- One row per (message, recipient). `delivered_at` is written when the
-- recipient's client acknowledges the push; `read_at` when it opens the
-- thread. Together they give the sent → delivered → read ladder the UI shows.
CREATE TABLE IF NOT EXISTS comm_message_receipts (
    id SERIAL PRIMARY KEY,
    message_id INT NOT NULL REFERENCES comm_messages(id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    delivered_at TIMESTAMP NULL,
    read_at TIMESTAMP NULL,
    UNIQUE (message_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_comm_receipts_message ON comm_message_receipts (message_id);

-- ─── Secure file transfer ──────────────────────────────────────────────────
-- Intelligence documents travel as attachments on a channel. The bytes live
-- outside the web root in `apps/server/storage/communications/`; the row
-- records the original name, the declared type and a SHA-256 digest so a
-- recipient can verify what arrived matches what was sent.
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

CREATE INDEX IF NOT EXISTS idx_comm_attachments_channel ON comm_attachments (channel_id);
CREATE INDEX IF NOT EXISTS idx_comm_attachments_message ON comm_attachments (message_id);

-- ─── updated_at trigger ────────────────────────────────────────────────────
DO $$ BEGIN
  CREATE TRIGGER update_comm_channels_modtime
    BEFORE UPDATE ON comm_channels
    FOR EACH ROW EXECUTE FUNCTION update_modified_column();
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

COMMIT;
