/**
 * Module 10 — Secure Inter-Agency Communication
 *
 * Responsibilities
 *   • End-to-end encrypted messaging between authorised agencies and personnel
 *   • Secure document transfer with SHA-256 verification
 *   • Emergency broadcast to every open channel
 *   • Priority tagging and sent → delivered → read confirmation
 *
 * Access model
 *   Membership, not role, decides who may read a channel: every query is
 *   scoped through `comm_channel_members`. The role decides who may *create*
 *   and *administer* channels (`comm.manage`) and who may push an emergency
 *   broadcast (`comm.broadcast`). Bodies are sealed with AES-256-CBC before
 *   they reach PostgreSQL, so a database dump carries no conversation.
 */
const db = require('../config/db');
const crypto = require('crypto');
const fs = require('fs');
const { logAudit } = require('../utils/auditLogger');
const { emit, emitToRole } = require('../utils/socketManager');
const { roleHas } = require('../config/permissions');
const {
    commUpload,
    hashFile,
    resolveCommPath,
    COMM_CLASSIFICATIONS
} = require('../config/commStorage');

const CHANNEL_TYPES = ['direct', 'group', 'inter_agency'];
const SENSITIVITIES = ['routine', 'sensitive', 'classified'];
const PRIORITIES = ['routine', 'priority', 'critical'];
const MESSAGE_KINDS = ['text', 'file'];
const ROOM = (channelId) => `comm:${channelId}`;
const PREVIEW_LENGTH = 200;
const BODY_LIMIT = 5000;
const BROADCAST_CHANNEL_LIMIT = 100;

// ─── AES-256-CBC sealing (same construction as Module 8 field radio) ───────

const getCommKey = () => {
    const key = process.env.AES_SECRET_KEY || '';
    if (key.length !== 32) {
        throw new Error('AES_SECRET_KEY must be exactly 32 characters long');
    }
    return key;
};

/** Seal a plaintext message body. */
const seal = (plaintext) => {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(getCommKey()), iv);
    let out = cipher.update(String(plaintext), 'utf8', 'hex');
    out += cipher.final('hex');
    return { encrypted: out, iv: iv.toString('hex') };
};

/** Open a sealed message body. */
const open = (encryptedHex, ivHex) => {
    try {
        const decipher = crypto.createDecipheriv(
            'aes-256-cbc', Buffer.from(getCommKey()), Buffer.from(ivHex, 'hex')
        );
        let out = decipher.update(encryptedHex, 'hex', 'utf8');
        out += decipher.final('utf8');
        return out;
    } catch (_) {
        return '[unable to decrypt — key rotated or record corrupted]';
    }
};

/** Bounded clearest-text preview, kept for command-centre triage. */
const previewOf = (plaintext) => String(plaintext || '').slice(0, PREVIEW_LENGTH);

// ─── Membership ─────────────────────────────────────────────────────────────

/** The caller's membership row for a channel, or null when not a member. */
const membershipFor = async (userId, channelId) => {
    const res = await db.query(
        `SELECT m.*, c.name, c.channel_type, c.sensitivity, c.is_archived
           FROM comm_channel_members m
           JOIN comm_channels c ON c.id = m.channel_id
          WHERE m.channel_id = $1 AND m.user_id = $2`,
        [channelId, userId]
    );
    return res.rows[0] || null;
};

/** Read a channel only when the caller is a member of it. */
const requireMembership = async (req, res, channelId) => {
    const membership = await membershipFor(req.user.id, channelId);
    if (!membership) {
        res.status(403).json({ error: 'You are not a member of this channel.' });
        return null;
    }
    return membership;
};

const parseChannelId = (value) => {
    const id = Number(value);
    return Number.isInteger(id) && id > 0 ? id : null;
};

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Push a value into a parameter list and return its placeholder number. */
const param = (params, value) => {
    params.push(value);
    return `$${params.length}`;
};

/**
 * Shape a message row for the API: decrypt the body for a member, attach the
 * file record and summarise who has it.
 */
const shapeMessage = (row, attachmentsByMessage, receiptsByMessage) => {
    const attachment = (attachmentsByMessage.get(row.message_id) || [])[0] || null;
    const receipts = receiptsByMessage.get(row.message_id) || {
        recipient_count: 0, delivered_count: 0, read_count: 0,
        delivered_at: null, read_at: null
    };
    const others = receipts.recipient_count || 0;
    let status = 'sent';
    if (others > 0 && receipts.read_count >= others) status = 'read';
    else if (others > 0 && receipts.delivered_count >= others) status = 'delivered';

    return {
        id: row.message_id,
        channel_id: row.channel_id,
        sender_id: row.sender_id,
        sender_name: row.sender_name || 'Removed account',
        sender_role: row.sender_role || null,
        message_type: row.message_type,
        body: open(row.body_encrypted, row.iv),
        preview: row.body_preview,
        priority: row.priority,
        status,
        is_broadcast: row.is_broadcast,
        created_at: row.created_at,
        attachment: attachment ? {
            id: attachment.id,
            file_name: attachment.file_name,
            file_size: Number(attachment.file_size),
            file_type: attachment.file_type,
            file_hash: attachment.file_hash,
            classification: attachment.classification
        } : null,
        receipts: {
            recipient_count: others,
            delivered_count: receipts.delivered_count,
            read_count: receipts.read_count,
            delivered_at: receipts.delivered_at,
            read_at: receipts.read_at
        }
    };
};

/** Load attachments + receipt summaries for a page of message ids. */
const loadMessageContext = async (messageIds, viewerId) => {
    const attachmentsByMessage = new Map();
    const receiptsByMessage = new Map();
    if (!messageIds.length) return { attachmentsByMessage, receiptsByMessage };

    const att = await db.query(
        `SELECT * FROM comm_attachments WHERE message_id = ANY($1::int[])`,
        [messageIds]
    );
    att.rows.forEach((row) => {
        const list = attachmentsByMessage.get(row.message_id) || [];
        list.push(row);
        attachmentsByMessage.set(row.message_id, list);
    });

    const rec = await db.query(
        `SELECT message_id,
                COUNT(*)::int                                            AS recipient_count,
                COUNT(*) FILTER (WHERE delivered_at IS NOT NULL)::int     AS delivered_count,
                COUNT(*) FILTER (WHERE read_at IS NOT NULL)::int          AS read_count,
                MAX(delivered_at) FILTER (WHERE user_id = $2)             AS delivered_at,
                MAX(read_at)      FILTER (WHERE user_id = $2)             AS read_at
           FROM comm_message_receipts
          WHERE message_id = ANY($1::int[])
          GROUP BY message_id`,
        [messageIds, viewerId]
    );
    rec.rows.forEach((row) => receiptsByMessage.set(row.message_id, row));

    return { attachmentsByMessage, receiptsByMessage };
};

// ─── 1. Channels ────────────────────────────────────────────────────────────

exports.getChannels = async (req, res) => {
    try {
        const userId = req.user.id;
        const res0 = await db.query(
            `SELECT c.id, c.channel_code, c.name, c.channel_type, c.description,
                    c.sensitivity, c.is_archived, c.created_at,
                    m.member_role  AS my_role,
                    m.agency       AS my_agency,
                    m.last_read_at,
                    (SELECT COUNT(*) FROM comm_channel_members mm
                      WHERE mm.channel_id = c.id)::int AS member_count,
                    (SELECT COUNT(*) FROM comm_messages msg
                      WHERE msg.channel_id = c.id
                        AND msg.sender_id <> $1
                        AND msg.created_at > COALESCE(m.last_read_at, TIMESTAMP '1970-01-01'))::int AS unread_count,
                    (SELECT msg.body_preview FROM comm_messages msg
                      WHERE msg.channel_id = c.id
                      ORDER BY msg.created_at DESC LIMIT 1) AS last_message_preview,
                    (SELECT msg.priority FROM comm_messages msg
                      WHERE msg.channel_id = c.id
                      ORDER BY msg.created_at DESC LIMIT 1) AS last_priority,
                    (SELECT msg.created_at FROM comm_messages msg
                      WHERE msg.channel_id = c.id
                      ORDER BY msg.created_at DESC LIMIT 1) AS last_message_at
               FROM comm_channels c
               JOIN comm_channel_members m
                 ON m.channel_id = c.id AND m.user_id = $1
              WHERE c.is_archived = FALSE
              ORDER BY (SELECT MAX(msg.created_at) FROM comm_messages msg
                         WHERE msg.channel_id = c.id) DESC NULLS LAST,
                       c.created_at DESC`,
            [userId]
        );

        res.json({ channels: res0.rows });
    } catch (err) {
        console.error('getChannels:', err.message);
        res.status(500).json({ error: 'Could not load communication channels.' });
    }
};

exports.getChannel = async (req, res) => {
    try {
        const channelId = parseChannelId(req.params.id);
        if (!channelId) return res.status(400).json({ error: 'Invalid channel id.' });

        const membership = await requireMembership(req, res, channelId);
        if (!membership) return;

        const channel = await db.query(
            `SELECT id, channel_code, name, channel_type, description, sensitivity,
                    is_archived, created_by, created_at, updated_at
               FROM comm_channels WHERE id = $1`,
            [channelId]
        );
        if (!channel.rows.length) return res.status(404).json({ error: 'Channel not found.' });

        const members = await db.query(
            `SELECT m.user_id, m.member_role, m.agency, m.joined_at, m.last_read_at,
                    u.name AS user_name, u.role AS user_role
               FROM comm_channel_members m
               JOIN users u ON u.id = m.user_id
              WHERE m.channel_id = $1
              ORDER BY m.member_role = 'owner' DESC, u.name ASC`,
            [channelId]
        );

        res.json({
            channel: channel.rows[0],
            members: members.rows,
            my_role: membership.member_role
        });
    } catch (err) {
        console.error('getChannel:', err.message);
        res.status(500).json({ error: 'Could not load the channel.' });
    }
};

/** Reference data for composing: types, sensitivities, priorities, and — for
 *  channel administrators — the directory of users who may be invited. */
exports.getOptions = async (req, res) => {
    try {
        const payload = {
            channel_types: CHANNEL_TYPES,
            sensitivities: SENSITIVITIES,
            priorities: PRIORITIES,
            classifications: COMM_CLASSIFICATIONS,
            members: []
        };

        // The member directory is personnel data; only a channel
        // administrator (`comm.manage` → Commander) receives it.
        if (roleHas(req.user.role, 'comm.manage')) {
            const users = await db.query(
                `SELECT id, name, role FROM users
                  WHERE is_active = TRUE AND approval_status = 'approved' AND role <> 'Admin'
                  ORDER BY role, name`
            );
            payload.members = users.rows;
        }

        res.json(payload);
    } catch (err) {
        console.error('getOptions:', err.message);
        res.status(500).json({ error: 'Could not load communication options.' });
    }
};

exports.createChannel = async (req, res) => {
    try {
        const { name, channel_type, sensitivity, description, member_ids } = req.body;

        if (!name || String(name).trim().length < 2) {
            return res.status(400).json({ error: 'A channel name of at least 2 characters is required.' });
        }
        const type = channel_type || 'group';
        if (!CHANNEL_TYPES.includes(type)) {
            return res.status(400).json({ error: `channel_type must be one of: ${CHANNEL_TYPES.join(', ')}` });
        }
        const sens = sensitivity || 'sensitive';
        if (!SENSITIVITIES.includes(sens)) {
            return res.status(400).json({ error: `sensitivity must be one of: ${SENSITIVITIES.join(', ')}` });
        }

        const invitees = [...new Set(
            (Array.isArray(member_ids) ? member_ids : [])
                .map(Number)
                .filter((n) => Number.isInteger(n) && n > 0)
                .filter((id) => id !== req.user.id)
        )];
        if (type === 'direct' && invitees.length !== 1) {
            return res.status(400).json({ error: 'A direct channel needs exactly one other member.' });
        }
        if (invitees.length > 49) {
            return res.status(400).json({ error: 'A channel may not hold more than 50 members.' });
        }

        const client = await db.connect();
        try {
            await client.query('BEGIN');

            let inviteesValid = invitees;
            if (invitees.length) {
                const found = await client.query(
                    `SELECT id FROM users
                      WHERE id = ANY($1::int[])
                        AND is_active = TRUE
                        AND approval_status = 'approved'`,
                    [invitees]
                );
                inviteesValid = found.rows.map((r) => r.id);
                if (inviteesValid.length !== invitees.length) {
                    await client.query('ROLLBACK');
                    return res.status(400).json({ error: 'One or more invitees are not active users.' });
                }
            }

            const year = new Date().getFullYear();
            const prefix = `CCM-${year}-`;
            // Serialise number allocation inside the transaction and take the
            // highest code issued so far, so a removed channel cannot make a
            // later channel reuse its number.
            await client.query("SELECT pg_advisory_xact_lock(hashtext('comm_channel_code'))");
            const seq = await client.query(
                `SELECT COALESCE(MAX(SUBSTR(channel_code, $2::int)::int), 0) AS c
                   FROM comm_channels
                  WHERE channel_code LIKE $1 || '%'
                    AND SUBSTR(channel_code, $2::int) ~ '^[0-9]+$'`,
                [prefix, prefix.length + 1]
            );
            const channelCode = `${prefix}${String((seq.rows[0]?.c || 0) + 1).padStart(4, '0')}`;

            const inserted = await client.query(
                `INSERT INTO comm_channels (channel_code, name, channel_type, description, sensitivity, created_by)
                 VALUES ($1, $2, $3, $4, $5, $6)
                 RETURNING *`,
                [channelCode, String(name).trim().slice(0, 255), type,
                 description ? String(description).slice(0, 1000) : null, sens, req.user.id]
            );
            const channel = inserted.rows[0];

            await client.query(
                `INSERT INTO comm_channel_members (channel_id, user_id, member_role, agency)
                 VALUES ($1, $2, 'owner', $3)`,
                [channel.id, req.user.id, req.body.agency || null]
            );
            if (inviteesValid.length) {
                await client.query(
                    `INSERT INTO comm_channel_members (channel_id, user_id, member_role)
                     SELECT $1, unnest($2::int[]), 'member'`,
                    [channel.id, inviteesValid]
                );
            }

            await client.query('COMMIT');

            await logAudit(req.user.id, 'CREATE_CHANNEL', 'comm_channels', channel.id,
                { name: channel.name, channel_type: type, members: inviteesValid.length },
                req.ip);

            emitToRole('Commander', 'comm_channel', {
                type: 'created', channel_id: channel.id, name: channel.name
            });

            res.status(201).json({ channel, invited: inviteesValid.length });
        } catch (err) {
            await client.query('ROLLBACK');
            throw err;
        } finally {
            client.release();
        }
    } catch (err) {
        console.error('createChannel:', err.message);
        res.status(500).json({ error: 'Could not create the channel.' });
    }
};

exports.addChannelMember = async (req, res) => {
    try {
        const channelId = parseChannelId(req.params.id);
        if (!channelId) return res.status(400).json({ error: 'Invalid channel id.' });

        const channel = await db.query(`SELECT * FROM comm_channels WHERE id = $1`, [channelId]);
        if (!channel.rows.length) return res.status(404).json({ error: 'Channel not found.' });

        const userId = Number(req.body.user_id);
        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(400).json({ error: 'A user id is required.' });
        }
        if (channel.rows[0].channel_type === 'direct') {
            return res.status(400).json({ error: 'A direct channel cannot take further members.' });
        }

        const user = await db.query(
            `SELECT id, name FROM users
              WHERE id = $1 AND is_active = TRUE AND approval_status = 'approved'`,
            [userId]
        );
        if (!user.rows.length) return res.status(400).json({ error: 'That user is not active.' });

        await db.query(
            `INSERT INTO comm_channel_members (channel_id, user_id, member_role, agency)
             VALUES ($1, $2, 'member', $3)
             ON CONFLICT (channel_id, user_id) DO NOTHING`,
            [channelId, userId, req.body.agency || null]
        );

        await logAudit(req.user.id, 'CHANNEL_ADD_MEMBER', 'comm_channel_members', channelId,
            { user_id: userId }, req.ip);

        res.json({ ok: true, user_id: userId, name: user.rows[0].name });
    } catch (err) {
        console.error('addChannelMember:', err.message);
        res.status(500).json({ error: 'Could not add the member.' });
    }
};

exports.removeChannelMember = async (req, res) => {
    try {
        const channelId = parseChannelId(req.params.id);
        const userId = Number(req.params.userId);
        if (!channelId || !Number.isInteger(userId)) {
            return res.status(400).json({ error: 'Invalid channel or member id.' });
        }

        const target = await db.query(
            `SELECT member_role FROM comm_channel_members
              WHERE channel_id = $1 AND user_id = $2`,
            [channelId, userId]
        );
        if (!target.rows.length) return res.status(404).json({ error: 'Member not found in this channel.' });
        if (target.rows[0].member_role === 'owner') {
            return res.status(400).json({ error: 'The channel owner cannot be removed.' });
        }

        await db.query(
            `DELETE FROM comm_channel_members WHERE channel_id = $1 AND user_id = $2`,
            [channelId, userId]
        );

        await logAudit(req.user.id, 'CHANNEL_REMOVE_MEMBER', 'comm_channel_members', channelId,
            { user_id: userId }, req.ip);

        res.json({ ok: true, user_id: userId });
    } catch (err) {
        console.error('removeChannelMember:', err.message);
        res.status(500).json({ error: 'Could not remove the member.' });
    }
};

// ─── 2. Messages ────────────────────────────────────────────────────────────

exports.getMessages = async (req, res) => {
    try {
        const channelId = parseChannelId(req.params.id);
        if (!channelId) return res.status(400).json({ error: 'Invalid channel id.' });

        const membership = await requireMembership(req, res, channelId);
        if (!membership) return;

        const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
        const before = Number(req.query.before) || 0;
        const priority = req.query.priority && req.query.priority !== 'All'
            ? req.query.priority : null;
        if (priority && !PRIORITIES.includes(priority)) {
            return res.status(400).json({ error: 'Unknown priority filter.' });
        }

        const params = [channelId];
        let where = 'm.channel_id = $1';
        if (before) {
            params.push(before);
            where += ` AND m.id < $${params.length}`;
        }
        if (priority) {
            params.push(priority);
            where += ` AND m.priority = $${params.length}`;
        }
        params.push(limit);

        const rows = await db.query(
            `SELECT m.id AS message_id, m.channel_id, m.sender_id, m.message_type,
                    m.body_encrypted, m.iv, m.body_preview, m.priority,
                    m.is_broadcast, m.created_at,
                    u.name AS sender_name, u.role AS sender_role
               FROM comm_messages m
               LEFT JOIN users u ON u.id = m.sender_id
              WHERE ${where}
              ORDER BY m.id DESC
              LIMIT $${params.length}`,
            params
        );

        const ids = rows.rows.map((r) => r.message_id);

        // Pulling the thread confirms delivery of anything the viewer has not
        // acknowledged yet — the same contract the client's socket ack uses.
        // Receipt rows are created with NULL timestamps when a message is
        // sent, so an existing row must be promoted to delivered rather than
        // skipped by `NOT EXISTS` (which left every receipt stuck at "sent").
        if (ids.length) {
            await db.query(
                `INSERT INTO comm_message_receipts (message_id, user_id, delivered_at)
                 SELECT m.id, $1, NOW()
                   FROM comm_messages m
                  WHERE m.id = ANY($2::int[])
                    AND m.sender_id <> $1
                 ON CONFLICT (message_id, user_id) DO UPDATE
                   SET delivered_at = COALESCE(comm_message_receipts.delivered_at, EXCLUDED.delivered_at)`,
                [req.user.id, ids]
            );
        }

        const context = await loadMessageContext(ids, req.user.id);

        const shaped = rows.rows
            .map((row) => shapeMessage(row, context.attachmentsByMessage, context.receiptsByMessage))
            .reverse();

        res.json({
            channel_id: channelId,
            messages: shaped,
            has_more: rows.rows.length === limit
        });
    } catch (err) {
        console.error('getMessages:', err.message);
        res.status(500).json({ error: 'Could not load messages.' });
    }
};

/** Push one message (text, file, or both) into a channel the caller belongs to. */
exports.sendMessage = [
    commUpload.single('file'),
    async (req, res) => {
        try {
            const channelId = parseChannelId(req.params.id);
            if (!channelId) return res.status(400).json({ error: 'Invalid channel id.' });

            const membership = await requireMembership(req, res, channelId);
            if (!membership) {
                if (req.file) fs.unlink(req.file.path, () => {});
                return;
            }
            if (membership.is_archived) {
                if (req.file) fs.unlink(req.file.path, () => {});
                return res.status(400).json({ error: 'This channel is archived.' });
            }

            const text = req.body && req.body.text ? String(req.body.text).trim() : '';
            const priority = req.body && req.body.priority ? req.body.priority : 'routine';
            const classification = req.body && req.body.classification
                ? req.body.classification : 'general';

            if (!PRIORITIES.includes(priority)) {
                if (req.file) fs.unlink(req.file.path, () => {});
                return res.status(400).json({ error: `priority must be one of: ${PRIORITIES.join(', ')}` });
            }
            if (!COMM_CLASSIFICATIONS.includes(classification)) {
                if (req.file) fs.unlink(req.file.path, () => {});
                return res.status(400).json({ error: `classification must be one of: ${COMM_CLASSIFICATIONS.join(', ')}` });
            }
            if (!text && !req.file) {
                return res.status(400).json({ error: 'A message needs a body or an attachment.' });
            }
            if (text.length > BODY_LIMIT) {
                if (req.file) fs.unlink(req.file.path, () => {});
                return res.status(400).json({ error: `Message body may not exceed ${BODY_LIMIT} characters.` });
            }

            const hasFile = Boolean(req.file);
            const bodyText = text || `Attachment: ${req.file.originalname}`;
            const sealed = seal(bodyText);

            const inserted = await db.query(
                `INSERT INTO comm_messages
                    (channel_id, sender_id, message_type, body_encrypted, iv,
                     body_preview, priority, is_broadcast)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE)
                 RETURNING id, channel_id, sender_id, message_type, priority,
                           is_broadcast, created_at`,
                [channelId, req.user.id, hasFile ? 'file' : 'text',
                 sealed.encrypted, sealed.iv, previewOf(bodyText), priority]
            );
            const message = inserted.rows[0];

            let attachment = null;
            if (hasFile) {
                const digest = hashFile(req.file.path);
                const att = await db.query(
                    `INSERT INTO comm_attachments
                        (message_id, channel_id, uploaded_by, file_name, stored_name,
                         file_size, file_type, file_hash, classification)
                     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
                     RETURNING id, file_name, file_size, file_type, file_hash, classification`,
                    [message.id, channelId, req.user.id,
                     String(req.file.originalname).slice(0, 255),
                     req.file.filename, req.file.size,
                     req.file.mimetype || 'application/octet-stream',
                     digest, classification]
                );
                attachment = att.rows[0];
            }

            // Delivery confirmation: one row per other member, filled in as
            // each client acknowledges the push.
            await db.query(
                `INSERT INTO comm_message_receipts (message_id, user_id)
                 SELECT $1, m.user_id
                   FROM comm_channel_members m
                  WHERE m.channel_id = $2 AND m.user_id <> $3
                 ON CONFLICT DO NOTHING`,
                [message.id, channelId, req.user.id]
            );

            const receiptCount = await db.query(
                'SELECT COUNT(*)::int AS c FROM comm_message_receipts WHERE message_id = $1',
                [message.id]
            );

            const payload = {
                id: message.id,
                channel_id: channelId,
                sender_id: req.user.id,
                sender_name: req.user.name || null,
                sender_role: req.user.role || null,
                message_type: message.message_type,
                body: bodyText,
                preview: previewOf(bodyText),
                priority,
                status: 'sent',
                is_broadcast: false,
                created_at: message.created_at,
                attachment,
                receipts: {
                    recipient_count: receiptCount.rows[0]?.c || 0,
                    delivered_count: 0,
                    read_count: 0
                }
            };

            // Room members get the full message; the role rooms get a
            // content-free pointer so a client that is not in the thread
            // refetches through the membership-checked REST endpoint.
            emit('comm_message', payload, ROOM(channelId));
            emitToRole('Commander', 'comm_message', { ...payload, body: undefined });
            emitToRole('Officer', 'comm_message', { ...payload, body: undefined });
            emitToRole('Analyst', 'comm_message', { ...payload, body: undefined });

            await logAudit(req.user.id, 'SEND_MESSAGE', 'comm_messages', message.id,
                { channel_id: channelId, priority, has_attachment: hasFile }, req.ip);

            res.status(201).json({ message: payload });
        } catch (err) {
            console.error('sendMessage:', err.message);
            if (req.file) fs.unlink(req.file.path, () => {});
            res.status(500).json({ error: 'Could not send the message.' });
        }
    }
];

/** Acknowledge delivery / reading of a message on behalf of the caller. */
exports.markReceipt = async (req, res) => {
    try {
        const messageId = Number(req.params.messageId);
        if (!Number.isInteger(messageId) || messageId <= 0) {
            return res.status(400).json({ error: 'Invalid message id.' });
        }
        const state = req.body && req.body.state === 'read' ? 'read' : 'delivered';

        const target = await db.query(
            `SELECT id, channel_id, sender_id FROM comm_messages WHERE id = $1`,
            [messageId]
        );
        if (!target.rows.length) return res.status(404).json({ error: 'Message not found.' });

        const membership = await requireMembership(req, res, target.rows[0].channel_id);
        if (!membership) return;
        if (target.rows[0].sender_id === req.user.id) {
            return res.json({ ok: true, state, sender: true });
        }

        await db.query(
            `INSERT INTO comm_message_receipts (message_id, user_id, delivered_at, read_at)
             VALUES ($1, $2,
                     CASE WHEN $3 = 'read' THEN NOW() ELSE NOW() END,
                     CASE WHEN $3 = 'read' THEN NOW() ELSE NULL END)
             ON CONFLICT (message_id, user_id) DO UPDATE
               SET delivered_at = COALESCE(comm_message_receipts.delivered_at, EXCLUDED.delivered_at),
                   read_at      = COALESCE(EXCLUDED.read_at, comm_message_receipts.read_at)`,
            [messageId, req.user.id, state]
        );

        emit('comm_receipt', {
            message_id: messageId,
            channel_id: target.rows[0].channel_id,
            user_id: req.user.id,
            state
        }, ROOM(target.rows[0].channel_id));

        res.json({ ok: true, state });
    } catch (err) {
        console.error('markReceipt:', err.message);
        res.status(500).json({ error: 'Could not update the receipt.' });
    }
};

/** Mark a whole thread read for the caller. */
exports.markChannelRead = async (req, res) => {
    try {
        const channelId = parseChannelId(req.params.id);
        if (!channelId) return res.status(400).json({ error: 'Invalid channel id.' });

        const membership = await requireMembership(req, res, channelId);
        if (!membership) return;

        await db.query(
            `UPDATE comm_channel_members SET last_read_at = NOW()
              WHERE channel_id = $1 AND user_id = $2`,
            [channelId, req.user.id]
        );
        await db.query(
            `UPDATE comm_message_receipts r
                SET read_at = NOW()
               FROM comm_messages m
              WHERE r.message_id = m.id
                AND r.user_id = $1
                AND m.channel_id = $2
                AND m.sender_id <> $1
                AND r.read_at IS NULL`,
            [req.user.id, channelId]
        );

        res.json({ ok: true });
    } catch (err) {
        console.error('markChannelRead:', err.message);
        res.status(500).json({ error: 'Could not update the channel.' });
    }
};

// ─── 3. Emergency broadcast ─────────────────────────────────────────────────

/**
 * Push one urgent message into every open channel.
 *
 * A broadcast is a normal message marked `is_broadcast`, so it inherits the
 * encryption, the receipts and the history of any other traffic — nothing
 * about the message table changes to accommodate it.
 */
exports.broadcast = async (req, res) => {
    try {
        const text = req.body && req.body.text ? String(req.body.text).trim() : '';
        if (text.length < 5) {
            return res.status(400).json({ error: 'A broadcast needs at least 5 characters.' });
        }
        if (text.length > BODY_LIMIT) {
            return res.status(400).json({ error: `Broadcast may not exceed ${BODY_LIMIT} characters.` });
        }

        const channels = await db.query(
            `SELECT id FROM comm_channels
              WHERE is_archived = FALSE
              ORDER BY id
              LIMIT $1`,
            [BROADCAST_CHANNEL_LIMIT]
        );
        if (!channels.rows.length) {
            return res.status(400).json({ error: 'There are no open channels to broadcast to.' });
        }

        const sealed = seal(text);
        const channelIds = channels.rows.map((c) => c.id);
        const created = [];

        for (const channelId of channelIds) {
            const inserted = await db.query(
                `INSERT INTO comm_messages
                    (channel_id, sender_id, message_type, body_encrypted, iv,
                     body_preview, priority, is_broadcast)
                 VALUES ($1, $2, 'text', $3, $4, $5, 'critical', TRUE)
                 RETURNING id, channel_id, created_at`,
                [channelId, req.user.id, sealed.encrypted, sealed.iv, previewOf(text)]
            );
            const message = inserted.rows[0];

            await db.query(
                `INSERT INTO comm_message_receipts (message_id, user_id)
                 SELECT $1, m.user_id
                   FROM comm_channel_members m
                  WHERE m.channel_id = $2 AND m.user_id <> $3
                 ON CONFLICT DO NOTHING`,
                [message.id, channelId, req.user.id]
            );

            const receiptCount = await db.query(
                'SELECT COUNT(*)::int AS c FROM comm_message_receipts WHERE message_id = $1',
                [message.id]
            );
            const payload = {
                id: message.id,
                channel_id: channelId,
                sender_id: req.user.id,
                sender_name: req.user.name || null,
                sender_role: req.user.role || null,
                message_type: 'text',
                body: text,
                preview: previewOf(text),
                priority: 'critical',
                status: 'sent',
                is_broadcast: true,
                created_at: message.created_at,
                attachment: null,
                receipts: {
                    recipient_count: receiptCount.rows[0]?.c || 0,
                    delivered_count: 0,
                    read_count: 0
                }
            };
            emit('comm_message', payload, ROOM(channelId));
            created.push(message.id);
        }

        emitToRole('Commander', 'comm_broadcast', { count: created.length, text });
        emitToRole('Officer', 'comm_broadcast', { count: created.length, text });
        emitToRole('Analyst', 'comm_broadcast', { count: created.length, text });

        await logAudit(req.user.id, 'EMERGENCY_BROADCAST', 'comm_messages', created[0],
            { channels: created.length }, req.ip);

        res.status(201).json({ ok: true, channels: created.length, message_ids: created });
    } catch (err) {
        console.error('broadcast:', err.message);
        res.status(500).json({ error: 'Could not send the broadcast.' });
    }
};

// ─── 4. Secure file transfer ────────────────────────────────────────────────

exports.downloadAttachment = async (req, res) => {
    try {
        const attachmentId = Number(req.params.attachmentId);
        if (!Number.isInteger(attachmentId) || attachmentId <= 0) {
            return res.status(400).json({ error: 'Invalid attachment id.' });
        }

        const att = await db.query(
            `SELECT * FROM comm_attachments WHERE id = $1`, [attachmentId]
        );
        if (!att.rows.length) return res.status(404).json({ error: 'Attachment not found.' });

        const membership = await requireMembership(req, res, att.rows[0].channel_id);
        if (!membership) return;

        const filePath = resolveCommPath(att.rows[0].stored_name);
        if (!filePath || !fs.existsSync(filePath)) {
            return res.status(404).json({ error: 'The stored file is no longer available.' });
        }

        await logAudit(req.user.id, 'DOWNLOAD_ATTACHMENT', 'comm_attachments', attachmentId,
            { file_name: att.rows[0].file_name }, req.ip);

        res.setHeader('Content-Type', att.rows[0].file_type || 'application/octet-stream');
        res.download(filePath, att.rows[0].file_name, (err) => {
            if (err && !res.headersSent) {
                res.status(404).json({ error: 'Could not download the attachment.' });
            }
        });
    } catch (err) {
        console.error('downloadAttachment:', err.message);
        res.status(500).json({ error: 'Could not download the attachment.' });
    }
};

/** Verify a downloaded attachment against the digest recorded on send. */
exports.verifyAttachment = async (req, res) => {
    try {
        const attachmentId = Number(req.params.attachmentId);
        if (!Number.isInteger(attachmentId) || attachmentId <= 0) {
            return res.status(400).json({ error: 'Invalid attachment id.' });
        }
        const att = await db.query(
            `SELECT * FROM comm_attachments WHERE id = $1`, [attachmentId]
        );
        if (!att.rows.length) return res.status(404).json({ error: 'Attachment not found.' });

        const membership = await requireMembership(req, res, att.rows[0].channel_id);
        if (!membership) return;

        const filePath = resolveCommPath(att.rows[0].stored_name);
        if (!filePath || !fs.existsSync(filePath)) {
            return res.status(404).json({ error: 'The stored file is no longer available.' });
        }

        const actual = hashFile(filePath);
        const match = actual === att.rows[0].file_hash;
        res.json({
            id: attachmentId,
            file_name: att.rows[0].file_name,
            expected_hash: att.rows[0].file_hash,
            actual_hash: actual,
            match,
            verified_at: new Date().toISOString()
        });
    } catch (err) {
        console.error('verifyAttachment:', err.message);
        res.status(500).json({ error: 'Could not verify the attachment.' });
    }
};
