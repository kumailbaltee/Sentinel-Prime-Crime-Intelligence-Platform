/**
 * Module 11 — Emergency notification dispatcher.
 *
 * Every intended delivery is written to `emergency_notifications` *before*
 * anything is attempted, so the control room can always prove who was meant
 * to be told and what actually happened to the message.
 *
 * Three channels are understood:
 *
 *   dashboard  — Socket.io, delivered in-app. Always attempted: it is not an
 *                outbound message to the outside world.
 *   email      — only when `EMERGENCY_DISPATCH_ENABLED=true`.
 *   sms        — only when `EMERGENCY_DISPATCH_ENABLED=true` *and* an
 *                `EMERGENCY_SMS_WEBHOOK_URL` is configured.
 *
 * The switch defaults to off. With it off — the state the platform is
 * developed and tested in — email and SMS rows are recorded as `suppressed`
 * and nothing leaves the machine: no mail, no SMS, no page to a real pager.
 */
const db = require('../config/db');
const { emitToRole } = require('./socketManager');
const emailService = require('./emailService');

const CHANNELS = ['dashboard', 'email', 'sms'];

/** Outbound emergency delivery is opt-in. */
const dispatchEnabled = () => process.env.EMERGENCY_DISPATCH_ENABLED === 'true';

/** Which channels this installation uses. */
const configuredChannels = () => {
    const raw = (process.env.EMERGENCY_CHANNELS || 'dashboard')
        .split(',')
        .map((c) => c.trim().toLowerCase())
        .filter((c) => CHANNELS.includes(c));
    return raw.length ? [...new Set(raw)] : ['dashboard'];
};

const smsWebhookUrl = () => process.env.EMERGENCY_SMS_WEBHOOK_URL || '';

/** Insert one ledger row; never throws into the caller's request path. */
const record = async ({ alertId, channel, userId, address, status, detail }) => {
    try {
        const res = await db.query(
            `INSERT INTO emergency_notifications
                (alert_id, channel, recipient_user_id, recipient_address, status, detail, dispatched_at)
             VALUES ($1, $2, $3, $4, $5, $6, NOW())
             RETURNING id`,
            [alertId, channel, userId || null, address || null, status, detail || null]
        );
        return res.rows[0]?.id || null;
    } catch (err) {
        console.error('notificationDispatcher.record:', err.message);
        return null;
    }
};

/**
 * The people who must hear about an emergency: the control room (every
 * active Commander) and, for anything about their own alert, the officer who
 * raised it.
 */
const defaultRecipients = async (alert) => {
    try {
        const res = await db.query(
            `SELECT id, name, email FROM users
              WHERE is_active = TRUE AND approval_status = 'approved' AND role = 'Commander'
              ORDER BY id`
        );
        const recipients = res.rows.map((u) => ({
            user_id: u.id, name: u.name, address: u.email || null
        }));
        if (alert && alert.officer_id &&
            !recipients.some((r) => r.user_id === alert.officer_id)) {
            const officer = await db.query(
                `SELECT id, name, email FROM users WHERE id = $1`,
                [alert.officer_id]
            );
            if (officer.rows.length) {
                recipients.push({
                    user_id: officer.rows[0].id,
                    name: officer.rows[0].name,
                    address: officer.rows[0].email || null
                });
            }
        }
        return recipients;
    } catch (err) {
        console.error('notificationDispatcher.recipients:', err.message);
        return [];
    }
};

/** Deliver one alert over the dashboard channel (in-app, always allowed). */
const pushToDashboard = (event, payload) => {
    try {
        emitToRole('Commander', event, payload);
        emitToRole('Officer', event, payload);
        emitToRole('Analyst', event, payload);
        return true;
    } catch (err) {
        console.error('notificationDispatcher.dashboard:', err.message);
        return false;
    }
};

/**
 * Send an alert (or an alert update) down every configured channel.
 *
 * @param {object} alert   the `emergency_alerts` row
 * @param {string} event   socket event name for the dashboard channel
 * @param {object} summary text used for the email / SMS body
 * @returns {Promise<object>} ledger counts — { sent, suppressed, failed }
 */
const dispatchAlert = async (alert, { event = 'emergency_alert', summary } = {}) => {
    const counts = { sent: 0, suppressed: 0, failed: 0 };
    if (!alert) return counts;

    const channels = configuredChannels();
    const recipients = await defaultRecipients(alert);
    const body = summary ||
        `Emergency ${alert.alert_code}: ${alert.status}. ${alert.message || ''}`.trim();

    for (const channel of channels) {
        if (channel === 'dashboard') {
            const delivered = pushToDashboard(event, {
                alert_id: alert.id,
                alert_code: alert.alert_code,
                status: alert.status,
                priority: alert.priority,
                officer_id: alert.officer_id,
                latitude: alert.latitude,
                longitude: alert.longitude,
                district: alert.district,
                created_at: alert.created_at,
                summary: body
            });
            if (recipients.length) {
                for (const r of recipients) {
                    await record({
                        alertId: alert.id, channel, userId: r.user_id,
                        status: delivered ? 'sent' : 'failed',
                        detail: delivered ? 'Delivered over Socket.io to connected clients'
                                         : 'No socket clients connected'
                    });
                    counts[delivered ? 'sent' : 'failed'] += 1;
                }
            } else {
                await record({
                    alertId: alert.id, channel,
                    status: delivered ? 'sent' : 'failed',
                    detail: delivered ? 'Broadcast to every connected command client'
                                      : 'No socket clients connected'
                });
                counts[delivered ? 'sent' : 'failed'] += 1;
            }
            continue;
        }

        // Everything below leaves the machine, so it obeys the switch.
        if (!dispatchEnabled()) {
            for (const r of recipients) {
                await record({
                    alertId: alert.id, channel, userId: r.user_id, address: r.address,
                    status: 'suppressed',
                    detail: 'EMERGENCY_DISPATCH_ENABLED is not true — nothing was sent'
                });
                counts.suppressed += 1;
            }
            continue;
        }

        for (const r of recipients) {
            if (channel === 'email') {
                if (!r.address) {
                    await record({
                        alertId: alert.id, channel, userId: r.user_id,
                        status: 'suppressed', detail: 'Recipient has no email address'
                    });
                    counts.suppressed += 1;
                    continue;
                }
                try {
                    const outcome = await emailService.sendEmergencyAlert(
                        r.address,
                        `Sentinel Prime — ${alert.alert_code} ${alert.status}`,
                        body
                    );
                    const ok = Boolean(outcome && outcome.delivered);
                    await record({
                        alertId: alert.id, channel, userId: r.user_id, address: r.address,
                        status: ok ? 'sent' : 'failed',
                        detail: ok ? 'Accepted by the mail transport'
                                   : (outcome && outcome.error) || 'Mail transport refused the message'
                    });
                    counts[ok ? 'sent' : 'failed'] += 1;
                } catch (err) {
                    await record({
                        alertId: alert.id, channel, userId: r.user_id, address: r.address,
                        status: 'failed', detail: String(err.message).slice(0, 500)
                    });
                    counts.failed += 1;
                }
                continue;
            }

            // sms
            const webhook = smsWebhookUrl();
            if (!webhook) {
                await record({
                    alertId: alert.id, channel, userId: r.user_id,
                    status: 'suppressed',
                    detail: 'EMERGENCY_SMS_WEBHOOK_URL is not configured'
                });
                counts.suppressed += 1;
                continue;
            }
            if (!r.address) {
                await record({
                    alertId: alert.id, channel, userId: r.user_id,
                    status: 'suppressed', detail: 'Recipient has no phone number on file'
                });
                counts.suppressed += 1;
                continue;
            }
            try {
                const response = await fetch(webhook, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        to: r.address,
                        message: body,
                        alert_code: alert.alert_code
                    })
                });
                const ok = response.ok;
                await record({
                    alertId: alert.id, channel, userId: r.user_id, address: r.address,
                    status: ok ? 'sent' : 'failed',
                    detail: ok ? `SMS gateway accepted the message (HTTP ${response.status})`
                               : `SMS gateway replied HTTP ${response.status}`
                });
                counts[ok ? 'sent' : 'failed'] += 1;
            } catch (err) {
                await record({
                    alertId: alert.id, channel, userId: r.user_id, address: r.address,
                    status: 'failed', detail: String(err.message).slice(0, 500)
                });
                counts.failed += 1;
            }
        }
    }

    return counts;
};

module.exports = {
    CHANNELS,
    dispatchEnabled,
    configuredChannels,
    smsWebhookUrl,
    defaultRecipients,
    dispatchAlert,
    pushToDashboard
};
