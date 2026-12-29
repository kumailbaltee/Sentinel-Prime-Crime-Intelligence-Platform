/**
 * Feature test — Module 7, the Digital Evidence Vault.
 *
 *   node tests/e2e/evidence-vault.feature.test.js
 *
 * Proves the whole chain: acquisition, SHA-256 sealing, integrity
 * verification, **tamper detection** (the stored file is modified on disk and
 * the re-verification must fail), the chain-of-custody ledger, the forensic
 * certificate and path-traversal refusal.
 */
const fs = require('fs');
const path = require('path');
const { json, connect, createAccount, signIn } = require('./helpers.js');

const REPO = path.join(__dirname, '..', '..');
const VAULT_ROOT = path.join(REPO, 'apps', 'server', 'storage', 'vault');

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
    if (cond) { pass++; console.log('  PASS  ' + name); }
    else { fail++; console.log('  FAIL  ' + name + '  ' + detail); }
};

(async () => {
    const { redis, pool } = await connect();

    try {
        // An Analyst holds vault.upload, vault.read, vault.verify and
        // vault.delete. The Admin role deliberately holds none of them.
        const analyst = await createAccount(pool, redis, { role: 'Analyst', name: 'Vault Analyst' });
        const token = await signIn(pool, redis, analyst.email, analyst.password);
        const auth = { Authorization: `Bearer ${token}` };

        // ── upload ──────────────────────────────────────────────────────────
        const payload = Buffer.from('Sentinel Prime module 7 integrity probe\n');
        const boundary = '----sentinelprobe' + Date.now();
        const parts = [
            `--${boundary}\r\nContent-Disposition: form-data; name="title"\r\n\r\nAutomated integrity probe\r\n`,
            `--${boundary}\r\nContent-Disposition: form-data; name="description"\r\n\r\nUploaded by the end-to-end test harness\r\n`,
            `--${boundary}\r\nContent-Disposition: form-data; name="category"\r\n\r\nDocument\r\n`,
            `--${boundary}\r\nContent-Disposition: form-data; name="tags"\r\n\r\ntest,probe\r\n`,
            `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="probe.txt"\r\nContent-Type: text/plain\r\n\r\n`,
            payload,
            `\r\n--${boundary}--\r\n`
        ];
        const body = Buffer.concat(parts.map(p => (Buffer.isBuffer(p) ? p : Buffer.from(p, 'utf8'))));

        const upRes = await fetch('http://localhost:5000/api/vault/upload', {
            method: 'POST',
            headers: { ...auth, 'Content-Type': `multipart/form-data; boundary=${boundary}` },
            body
        });
        const upText = await upRes.text();
        if (!upRes.ok) throw new Error(`POST /vault/upload -> ${upRes.status} :: ${upText.slice(0, 250)}`);
        const up = JSON.parse(upText);
        const ev = up.evidence;

        check('vault upload', !!ev.id, JSON.stringify(up).slice(0, 200));
        check('evidence number generated', /^DEV-\d{4}-\d{4}$/.test(ev.evidence_number), ev.evidence_number);
        check('SHA-256 seal computed', typeof ev.file_hash === 'string' && ev.file_hash.length === 64, ev.file_hash);

        const expected = require('crypto').createHash('sha256').update(payload).digest('hex');
        check('stored hash matches the uploaded bytes', ev.file_hash === expected, `${ev.file_hash} vs ${expected}`);

        // ── verify ──────────────────────────────────────────────────────────
        const v1 = await json(`/vault/${ev.id}/verify`, 'POST', null, token);
        check('integrity verification passes', v1.is_intact === true, JSON.stringify(v1));
        check('verification reports SHA-256', v1.algorithm === 'SHA-256');

        // ── chain of custody ────────────────────────────────────────────────
        const det = await json(`/vault/${ev.id}`, 'GET', null, token);
        const actions = det.chain_of_custody.map(c => c.action_type);
        check('custody ledger has acquisition entry', actions.includes('SECURED_IN_VAULT'), actions.join(','));
        check('custody ledger has verification entry', actions.includes('INTEGRITY_VERIFIED'), actions.join(','));

        // ── tamper detection ────────────────────────────────────────────────
        const stored = path.join(VAULT_ROOT, ev.file_path);
        if (fs.existsSync(stored)) {
            fs.appendFileSync(stored, 'TAMPERED');
            const v2 = await json(`/vault/${ev.id}/verify`, 'POST', null, token);
            check('tamper detection works', v2.is_intact === false, `is_intact=${v2.is_intact}`);
            check('tampered hash differs', v2.live_hash !== v2.stored_hash);
        } else {
            check('tamper detection works', false, `file not found at ${stored}`);
        }

        // ── download is audit logged ────────────────────────────────────────
        const dl = await fetch(`http://localhost:5000/api/vault/${ev.id}/download`, { headers: auth });
        check('authorised download works', dl.status === 200, `status=${dl.status}`);

        // ── forensic certificate ────────────────────────────────────────────
        const cert = await fetch(`http://localhost:5000/api/vault/${ev.id}/report`, { headers: auth });
        const certText = await cert.text();
        check('forensic certificate generated', certText.includes('CHAIN-OF-CUSTODY CERTIFICATE'), certText.slice(0, 120));
        check('certificate lists the sealed hash', certText.includes(ev.file_hash));

        // ── path traversal is refused ───────────────────────────────────────
        const trav = await fetch(`http://localhost:5000/api/vault/../../etc/passwd`, { headers: auth });
        check('path traversal refused', trav.status === 404 || trav.status === 400, `status=${trav.status}`);

        // ── cleanup ─────────────────────────────────────────────────────────
        await json(`/vault/${ev.id}`, 'DELETE', null, token);
        // Remove the row itself, and the probe account, so the suite leaves
        // the installation exactly as it found it.
        await pool.query('DELETE FROM digital_evidence WHERE id = $1', [ev.id]);
        await pool.query("DELETE FROM users WHERE email LIKE '%@sentinel.test'");
    } catch (err) {
        fail++;
        console.log('  FAIL  suite error: ' + err.message);
    } finally {
        await redis.quit().catch(() => {});
        await pool.end().catch(() => {});
    }

    console.log('');
    console.log('==========================================');
    console.log(`  PASSED: ${pass}    FAILED: ${fail}`);
    console.log('==========================================');
    process.exit(fail === 0 ? 0 : 1);
})();
