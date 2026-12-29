const mailer = require('nodemailer');

/**
 * Module 1 — email delivery for one-time codes and password-reset links.
 *
 * The Gmail transport is used whenever EMAIL_USER / EMAIL_PASS are
 * configured. A development fallback (the code is printed in the server
 * console) is only used when the transport is not configured, so a
 * misconfigured mail server is visible rather than silent.
 *
 * A provider can also refuse to deliver for reasons that have nothing to do
 * with the application. The common one is the sending account reaching its
 * daily sending limit (Gmail answers 550-5.4.5), which stops every message
 * until the quota resets. When that happens the message is retried through an
 * optional second transport (EMAIL_FALLBACK_*), and if there is none the
 * reason is reported in plain words so the operator knows what to do.
 *
 * Messages for addresses that can never receive mail are not sent at all.
 * They only waste the provider's quota — and a quota that is wasted on
 * undeliverable messages is a quota that is not there when a real one-time
 * code has to be delivered.
 */

const logOtpToConsole = (email, otp) => {
    console.log('');
    console.log('================================================');
    console.log('  SENTINEL PRIME - ONE-TIME CODE');
    console.log('================================================');
    console.log(`  Email: ${email}`);
    console.log(`  Code : ${otp}`);
    console.log('  Valid for 5 minutes');
    console.log('================================================');
    console.log('');
};

const hasRealTransport = () =>
    Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS) &&
    process.env.EMAIL_USER !== 'test@gmail.com' &&
    process.env.EMAIL_PASS !== 'testpassword';

/* ── The optional second transport ──────────────────────────────────────────
 *
 * A second mailbox, used only when the primary provider refuses the
 * message. It is configured through the environment so that no credential is
 * ever written into the source tree:
 *
 *   EMAIL_FALLBACK_SERVICE=gmail          a second Gmail account
 *   EMAIL_FALLBACK_HOST=smtp.example.com  any other SMTP server
 *   EMAIL_FALLBACK_PORT=587
 *   EMAIL_FALLBACK_SECURE=false
 *   EMAIL_FALLBACK_USER=...
 *   EMAIL_FALLBACK_PASS=...
 *   EMAIL_FALLBACK_FROM=...               optional display address
 * ────────────────────────────────────────────────────────────────────────── */

const fallbackConfigured = () =>
    Boolean(process.env.EMAIL_FALLBACK_USER && process.env.EMAIL_FALLBACK_PASS) &&
    Boolean(process.env.EMAIL_FALLBACK_HOST || process.env.EMAIL_FALLBACK_SERVICE);

const transportTimeouts = () => ({
    // A provider that is slow or has run out of quota must not hold a
    // request open. The transport gives up quickly and the caller reports
    // the failure instead of hanging.
    connectionTimeout: Number(process.env.EMAIL_TIMEOUT_MS || 10000),
    greetingTimeout: Number(process.env.EMAIL_TIMEOUT_MS || 10000),
    socketTimeout: Number(process.env.EMAIL_TIMEOUT_MS || 15000)
});

/**
 * The forms of a password to try.
 *
 * A Google App Password is shown in groups of four ("abcd efgh ijkl mnop").
 * Gmail's SMTP server accepts that grouped form for some accounts and the
 * plain sixteen-character form for others, and it refuses the wrong one
 * outright with "535 Username and Password not accepted". A refused login is
 * also counted against the account, and a burst of refusals makes the
 * provider refuse the correct password as well — so the forms are tried
 * once, with a pause between them, and the one that works is remembered for
 * the rest of the process.
 *
 * The grouped form is rebuilt from the ungrouped one in groups of four,
 * which keeps the letters in the order they were issued.
 */
const AUTH_RETRY_DELAY_MS = Number(process.env.EMAIL_AUTH_RETRY_DELAY_MS || 2000);
const AUTH_RETRY_COOLDOWN_MS = Number(process.env.EMAIL_AUTH_RETRY_COOLDOWN_MS || 30000);

const passwordCandidates = (raw) => {
    const value = String(raw || '').trim();
    if (!value) return [];

    const stripped = value.replace(/\s+/g, '');
    const grouped = stripped.length === 16
        ? stripped.replace(/(.{4})(?=.)/g, '$1 ')
        : stripped;

    return [...new Set([value, stripped, grouped])];
};

const workingPassword = new Map();   // transport name -> the password that worked
const lastAuthFailure = new Map();   // transport name -> when it was refused

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/** The transports to try, in order of preference. */
const transportSpecs = () => {
    const specs = [];

    if (hasRealTransport()) {
        specs.push({
            name: 'primary',
            service: 'gmail',
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASS,
            from: process.env.EMAIL_USER
        });
    }

    if (fallbackConfigured()) {
        const port = Number(process.env.EMAIL_FALLBACK_PORT || 587);
        const secure = process.env.EMAIL_FALLBACK_SECURE !== undefined
            ? process.env.EMAIL_FALLBACK_SECURE === 'true'
            : port === 465;
        specs.push({
            name: 'fallback',
            service: process.env.EMAIL_FALLBACK_SERVICE || null,
            host: process.env.EMAIL_FALLBACK_HOST,
            port,
            secure,
            user: process.env.EMAIL_FALLBACK_USER,
            pass: process.env.EMAIL_FALLBACK_PASS,
            from: process.env.EMAIL_FALLBACK_FROM || process.env.EMAIL_FALLBACK_USER
        });
    }

    return specs;
};

const transporterCache = new Map();

const buildTransporter = (spec, password) => {
    const key = `${spec.name}|${password}`;
    if (!transporterCache.has(key)) {
        const connection = spec.service
            ? { service: spec.service }
            : { host: spec.host, port: spec.port, secure: spec.secure };
        transporterCache.set(key, mailer.createTransport({
            ...connection,
            auth: { user: spec.user, pass: password },
            ...transportTimeouts()
        }));
    }
    return transporterCache.get(key);
};

/* ── Addresses that cannot receive mail ─────────────────────────────────────
 *
 * The reserved names of RFC 2606 / RFC 6761 (.test, .invalid, .example,
 * .localhost) never resolve, so a message sent to one is refused by the
 * provider and still counts against the sending account's quota. The
 * end-to-end suites register accounts at @sentinel.test, so without this
 * guard every test run burns a slice of the daily sending limit.
 * ────────────────────────────────────────────────────────────────────────── */

const NON_ROUTABLE_TLDS = new Set(['test', 'invalid', 'example', 'localhost']);
const NON_ROUTABLE_HOSTS = new Set(['example.com', 'example.net', 'example.org']);

const isNonRoutableAddress = (email) => {
    const value = String(email || '');
    const at = value.lastIndexOf('@');
    if (at === -1) return true;

    const domain = value.slice(at + 1).trim().toLowerCase();
    if (!domain) return true;
    if (NON_ROUTABLE_HOSTS.has(domain)) return true;
    return NON_ROUTABLE_TLDS.has(domain.split('.').pop());
};

/* ── Telling the operator what the provider actually said ────────────────── */

const QUOTA_ERROR = /5\.4\.5|sending limit|daily user sending|quota exceeded|too many messages|rate limit exceeded/i;
const AUTH_ERROR = /535|5\.7\.8|authentication failed|invalid credentials|bad credentials|invalid login/i;

const describeMailError = (err) => {
    const raw = (err && err.message) || 'Unknown mail transport error';

    if (QUOTA_ERROR.test(raw)) {
        return 'The mail provider refused the message because the sending account has reached ' +
               'its daily sending limit (Gmail 550-5.4.5). The code was printed in the server ' +
               'console. Wait for the quota to reset, or configure a second transport with ' +
               'EMAIL_FALLBACK_* in apps/server/.env.';
    }
    if (AUTH_ERROR.test(raw)) {
        return 'The mail provider rejected the credentials. EMAIL_USER / EMAIL_PASS must be a ' +
               'Google App Password (16 characters), not the account password.';
    }
    return raw;
};

/**
 * Find the form of the password the provider accepts, and remember it.
 * @returns {Promise<string>} the password to authenticate with
 */
const resolvePassword = async (spec) => {
    const remembered = workingPassword.get(spec.name);
    if (remembered) return remembered;

    // A refusal was reported very recently. Trying again now would only
    // deepen the provider's suspicion of this account.
    const failedAt = lastAuthFailure.get(spec.name);
    if (failedAt && Date.now() - failedAt < AUTH_RETRY_COOLDOWN_MS) {
        throw new Error('The mail provider rejected the credentials (535) on the last attempt ' +
                        'and will not be retried for a short while.');
    }

    const candidates = passwordCandidates(spec.pass);
    let lastError = null;

    for (let index = 0; index < candidates.length; index++) {
        if (index > 0) {
            console.log(`[mail] the ${spec.name} transport refused the password; trying its other form`);
            await sleep(AUTH_RETRY_DELAY_MS);
        }
        try {
            await buildTransporter(spec, candidates[index]).verify();
            workingPassword.set(spec.name, candidates[index]);
            lastAuthFailure.delete(spec.name);
            return candidates[index];
        } catch (err) {
            lastError = err;
            // Only a refused password is worth another form; every other
            // failure will fail the same way the second time.
            if (!AUTH_ERROR.test(err.message || '')) break;
        }
    }

    lastAuthFailure.set(spec.name, Date.now());
    throw lastError || new Error('The mail provider rejected the credentials (535).');
};

/**
 * Deliver a message.
 *
 * The primary transport is tried first. If it refuses the message and a
 * fallback transport is configured, the message is retried through it — that
 * is what keeps one-time codes flowing when the primary account has used up
 * its daily quota.
 *
 * @returns {{ delivered: boolean, error: string|null }}
 */
const deliver = async ({ label, to, subject, text, html }) => {
    if (!hasRealTransport()) {
        return {
            delivered: false,
            error: 'No mail transport is configured (EMAIL_USER / EMAIL_PASS). ' +
                   'The code was printed in the server console instead.'
        };
    }

    let lastError = null;

    for (const spec of transportSpecs()) {
        let password;
        try {
            password = await resolvePassword(spec);
        } catch (err) {
            lastError = err;
            console.error(`${label} to ${to}: the ${spec.name} transport refused the credentials: ${err.message}`);
            continue;
        }

        try {
            const info = await buildTransporter(spec, password).sendMail({
                from: spec.from,
                to,
                subject,
                text,
                html
            });
            console.log(`${label} delivered to ${to} via the ${spec.name} transport (${info.messageId})`);
            return { delivered: true, error: null };
        } catch (err) {
            lastError = err;
            console.error(`${label} to ${to} via the ${spec.name} transport FAILED: ${err.message}`);

            // The password may have been revoked, or the remembered form may
            // have stopped being accepted. Forget it, so that the next
            // attempt resolves it again.
            if (AUTH_ERROR.test(err.message || '')) {
                workingPassword.delete(spec.name);
                lastAuthFailure.set(spec.name, Date.now());
            }
        }
    }

    return { delivered: false, error: describeMailError(lastError) };
};

/**
 * Send a one-time code.
 * @returns {{ delivered: boolean, error: string|null }}
 */
exports.sendOTPEmail = async (email, otp) => {
    // Always print the code in the server console as an operational fallback.
    logOtpToConsole(email, otp);

    if (isNonRoutableAddress(email)) {
        return {
            delivered: false,
            error: `${email} cannot receive mail, so no message was sent. ` +
                   'The code was printed in the server console instead.'
        };
    }

    return deliver({
        label: 'OTP email',
        to: email,
        subject: 'Sentinel Prime - Your Verification Code',
        text:
            `SENTINEL PRIME - CRIME INTELLIGENCE PLATFORM\n\n` +
            `Your verification code is: ${otp}\n\n` +
            `This code expires in 5 minutes. If you did not request it, ignore this message.\n`,
        html: `
            <div style="font-family: Arial, sans-serif; background-color:#f1f5f9; color:#0f172a; padding:40px; text-align:center;">
                <h1 style="color:#4338ca; letter-spacing:3px; margin:0 0 4px;">SENTINEL PRIME</h1>
                <p style="color:#64748b; font-size:12px; letter-spacing:1px; text-transform:uppercase; margin:0 0 24px;">
                    Crime Intelligence Platform
                </p>
                <p style="font-size:14px; margin:0 0 10px;">Your verification code is</p>
                <h2 style="background:#ffffff; border:1px solid #e2e8f0; padding:16px 28px; letter-spacing:10px;
                           border-radius:8px; display:inline-block; font-size:32px; color:#4338ca;">${otp}</h2>
                <p style="color:#64748b; font-size:13px; margin-top:20px;">This code expires in 5 minutes.</p>
                <p style="color:#94a3b8; font-size:11px; margin-top:6px;">
                    If you did not request this code, please ignore this message.
                </p>
            </div>
        `
    });
};

/**
 * Send the password-reset link.
 * @returns {{ delivered: boolean, error: string|null }}
 */
exports.sendResetEmail = async (email, resetLink) => {
    if (isNonRoutableAddress(email)) {
        console.log('');
        console.log('================================================');
        console.log('  SENTINEL PRIME - PASSWORD RESET LINK');
        console.log('================================================');
        console.log(`  Email: ${email}`);
        console.log(`  Link : ${resetLink}`);
        console.log('================================================');
        console.log('');
        return {
            delivered: false,
            error: `${email} cannot receive mail, so no message was sent. ` +
                   'The reset link was printed in the server console instead.'
        };
    }

    if (!hasRealTransport()) {
        console.log('');
        console.log('================================================');
        console.log('  SENTINEL PRIME - PASSWORD RESET LINK');
        console.log('================================================');
        console.log(`  Email: ${email}`);
        console.log(`  Link : ${resetLink}`);
        console.log('================================================');
        console.log('');
        return {
            delivered: false,
            error: 'No mail transport is configured. The reset link was printed in the server console.'
        };
    }

    return deliver({
        label: 'Password reset email',
        to: email,
        subject: 'Sentinel Prime - Password Reset',
        text:
            `SENTINEL PRIME - CRIME INTELLIGENCE PLATFORM\n\n` +
            `Use the link below to reset your password. It expires in 15 minutes.\n\n` +
            `${resetLink}\n\n` +
            `If you did not request a reset, ignore this message - your password will not change.\n`,
        html: `
            <div style="font-family: Arial, sans-serif; background-color:#f1f5f9; color:#0f172a; padding:40px; text-align:center;">
                <h1 style="color:#4338ca; letter-spacing:3px; margin:0 0 4px;">SENTINEL PRIME</h1>
                <p style="color:#64748b; font-size:12px; letter-spacing:1px; text-transform:uppercase; margin:0 0 24px;">
                    Crime Intelligence Platform
                </p>
                <p style="font-size:14px;">A password reset was requested for your account.</p>
                <a href="${resetLink}"
                   style="display:inline-block; margin-top:16px; background:#4338ca; color:#ffffff;
                          padding:12px 28px; border-radius:6px; text-decoration:none; font-weight:600;">
                    Set a new password
                </a>
                <p style="color:#64748b; font-size:13px; margin-top:22px;">This link expires in 15 minutes.</p>
                <p style="color:#94a3b8; font-size:11px; margin-top:6px;">
                    If you did not request a reset, ignore this message.
                </p>
            </div>
        `
    });
};

/** Verify that the configured mail transport can actually connect. */
exports.verifyTransport = async () => {
    if (!hasRealTransport()) {
        return { configured: false, ok: false, error: 'EMAIL_USER / EMAIL_PASS are not configured' };
    }

    const specs = transportSpecs();
    const status = {
        configured: true,
        ok: false,
        error: null,
        account: process.env.EMAIL_USER
    };

    try {
        await resolvePassword(specs[0]);
        status.ok = true;
    } catch (err) {
        status.error = err.message;
    }

    // The fallback is reported separately: the primary account may be
    // reachable while the daily quota is spent, and that is exactly the
    // situation the fallback exists for.
    if (fallbackConfigured()) {
        try {
            await resolvePassword(specs[1]);
            status.fallback = {
                configured: true,
                ok: true,
                error: null,
                account: process.env.EMAIL_FALLBACK_USER
            };
        } catch (err) {
            status.fallback = {
                configured: true,
                ok: false,
                error: err.message,
                account: process.env.EMAIL_FALLBACK_USER
            };
        }
    }

    return status;
};

/* ═══════════════════════════════════════════════════════════════════════════
   ACCESS REQUEST NOTIFICATIONS

   Three messages belong to the approval workflow:

     1. the administrator is told that a request is waiting,
     2. the applicant is told that their request was received,
     3. the applicant is told the outcome.

   They all report whether the message was actually delivered, so a quota
   problem is visible rather than silent.
   ═══════════════════════════════════════════════════════════════════════════ */

const emailShell = (bodyHtml) => `
    <div style="font-family: Arial, sans-serif; background-color:#f1f5f9; color:#0f172a; padding:40px 16px; text-align:center;">
        <div style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:10px; padding:32px 28px; text-align:left;">
            <h1 style="color:#4338ca; letter-spacing:3px; margin:0 0 4px; font-size:18px;">SENTINEL PRIME</h1>
            <p style="color:#64748b; font-size:11px; letter-spacing:1px; text-transform:uppercase; margin:0 0 24px;">
                Crime Intelligence Platform
            </p>
            ${bodyHtml}
            <p style="color:#94a3b8; font-size:11px; margin-top:26px; border-top:1px solid #e2e8f0; padding-top:14px;">
                This message was sent automatically by the Sentinel Prime access control system.
            </p>
        </div>
    </div>
`;

/** Send a message, reporting the outcome rather than throwing. */
const sendTemplated = async (to, subject, html, text, label) => {
    if (isNonRoutableAddress(to)) {
        console.log('');
        console.log('================================================');
        console.log(`  SENTINEL PRIME - ${label.toUpperCase()}`);
        console.log('================================================');
        console.log(`  To     : ${to}`);
        console.log(`  Subject: ${subject}`);
        console.log(`  ${text}`);
        console.log('================================================');
        console.log('');
        return {
            delivered: false,
            error: `${to} cannot receive mail, so no message was sent. ` +
                   'The message was printed in the server console instead.'
        };
    }

    if (!hasRealTransport()) {
        console.log('');
        console.log('================================================');
        console.log(`  SENTINEL PRIME - ${label.toUpperCase()}`);
        console.log('================================================');
        console.log(`  To     : ${to}`);
        console.log(`  Subject: ${subject}`);
        console.log(`  ${text}`);
        console.log('================================================');
        console.log('');
        return {
            delivered: false,
            error: 'No mail transport is configured (EMAIL_USER / EMAIL_PASS). ' +
                   'The message was printed in the server console instead.'
        };
    }

    return deliver({ label: `${label} email`, to, subject, text, html });
};

/**
 * Tell an administrator that an access request is waiting for review.
 */
exports.sendAccessRequestToAdmin = async (admin, request) =>
    sendTemplated(
        admin.email,
        `Sentinel Prime - Access request from ${request.name}`,
        emailShell(`
            <p style="font-size:14px; margin:0 0 14px;">An access request is waiting for your review.</p>
            <table style="width:100%; border-collapse:collapse; font-size:13px;">
                <tr><td style="padding:6px 0; color:#64748b; width:110px;">Name</td><td style="padding:6px 0; font-weight:600;">${request.name}</td></tr>
                <tr><td style="padding:6px 0; color:#64748b;">Email</td><td style="padding:6px 0; font-family:monospace;">${request.email}</td></tr>
                <tr><td style="padding:6px 0; color:#64748b;">Role requested</td><td style="padding:6px 0; font-weight:600; color:#4338ca;">${request.requested_role}</td></tr>
                <tr><td style="padding:6px 0; color:#64748b;">Station</td><td style="padding:6px 0;">${request.station || '—'}</td></tr>
                <tr><td style="padding:6px 0; color:#64748b;">Badge no.</td><td style="padding:6px 0;">${request.badge_number || '—'}</td></tr>
            </table>
            <p style="font-size:13px; margin:20px 0 0;">
                Approve or refuse the request from Administration &rarr; Access Requests.
            </p>
        `),
        `SENTINEL PRIME - CRIME INTELLIGENCE PLATFORM\n\n` +
        `${request.name} (${request.email}) has requested the ${request.requested_role} role.\n\n` +
        `Review the request from Administration -> Access Requests in the platform.\n`,
        'Access request notification'
    );

/**
 * Tell the applicant that their request was received.
 */
exports.sendAccessRequestConfirmation = async (applicant, request) =>
    sendTemplated(
        applicant.email,
        'Sentinel Prime - Your access request was received',
        emailShell(`
            <p style="font-size:14px; margin:0 0 12px;">Dear ${request.name},</p>
            <p style="font-size:14px; margin:0 0 16px;">
                Your account has been created and your request for the
                <strong style="color:#4338ca;">${request.requested_role}</strong> role is
                with an administrator for review.
            </p>
            <p style="font-size:13px; margin:0; color:#475569;">
                You will be able to sign in as soon as the request is approved. You do not
                need to register again.
            </p>
        `),
        `SENTINEL PRIME - CRIME INTELLIGENCE PLATFORM\n\n` +
        `Dear ${request.name},\n\n` +
        `Your account has been created and your request for the ${request.requested_role} role ` +
        `is with an administrator for review. You will be able to sign in as soon as it is approved.\n`,
        'Access request confirmation'
    );

/**
 * Tell the applicant the outcome of the review.
 */
exports.sendAccessDecision = async (applicant, decision) =>
    sendTemplated(
        applicant.email,
        decision.approved
            ? 'Sentinel Prime - Your access request was approved'
            : 'Sentinel Prime - Your access request was refused',
        emailShell(`
            <p style="font-size:14px; margin:0 0 12px;">Dear ${decision.name},</p>
            ${decision.approved ? `
                <p style="font-size:14px; margin:0 0 16px;">
                    Your request has been approved. Your account now holds the
                    <strong style="color:#16a34a;">${decision.role}</strong> role and you can
                    sign in immediately.
                </p>
            ` : `
                <p style="font-size:14px; margin:0 0 16px;">
                    Your request has been refused. Your account has not been granted access
                    to the platform.
                </p>
            `}
            ${decision.note ? `
                <p style="font-size:13px; margin:0; padding:12px 14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; color:#475569;">
                    <strong>Administrator's note:</strong> ${decision.note}
                </p>
            ` : ''}
        `),
        `SENTINEL PRIME - CRIME INTELLIGENCE PLATFORM\n\n` +
        `Dear ${decision.name},\n\n` +
        (decision.approved
            ? `Your request has been approved. Your account now holds the ${decision.role} role and you can sign in immediately.\n`
            : `Your request has been refused and your account has not been granted access.\n`) +
        (decision.note ? `\nAdministrator's note: ${decision.note}\n` : ''),
        'Access decision'
    );

/**
 * Tell the control room that an emergency alert needs attention.
 *
 * Used only by the Module 11 dispatcher, and only when
 * `EMERGENCY_DISPATCH_ENABLED=true`. With the switch off this function is
 * never reached — the dispatcher records the intended delivery as
 * `suppressed` instead, so development never places a real message.
 */
exports.sendEmergencyAlert = async (to, subject, text) => {
    const escape = (value) => String(value || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    return sendTemplated(
        to,
        subject,
        emailShell(`
            <p style="font-size:15px; font-weight:600; margin:0 0 10px; color:#b91c1c;">
                Emergency alert
            </p>
            <p style="font-size:14px; line-height:1.6; margin:0; white-space:pre-wrap;">
                ${escape(text)}
            </p>
            <p style="font-size:12px; color:#64748b; margin:18px 0 0;">
                Open the Sentinel Prime command dashboard to acknowledge and respond.
            </p>
        `),
        String(text || ''),
        'Emergency alert'
    );
};
