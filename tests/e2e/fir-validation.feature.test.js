/**
 * Feature test — FIR registration, validation and the officer's own FIR
 * history (Modules 6 and the registration requirements).
 *
 *   node tests/e2e/fir-validation.feature.test.js
 *
 * Proves the whole registration chain end to end:
 *
 *   • a future incident date is refused on the API with a clear message
 *     (the incident cannot have happened yet),
 *   • an invalid Pakistani contact number is refused,
 *   • an invalid CNIC is refused (including a wrong NAD check digit),
 *   • a city that does not belong to the selected province is refused,
 *   • a missing or non-cognizable offence is refused,
 *   • a FIR without the material facts or without any accused entry is
 *     refused,
 *   • a complete, valid FIR is accepted and stored with its accused,
 *     witnesses and province/city,
 *   • "my registered FIRs" returns exactly the FIRs the officer registered,
 *   • an officer may edit their own FIR while it is still at the reporting
 *     stage, and the edit persists,
 *   • another officer may not edit (or open) a FIR they did not register,
 *   • a finalised FIR can no longer be edited or deleted.
 */
const path = require('path');
const {
    call, connect, createAccount, signIn, purgeOperationalData
} = require('./helpers.js');

let pass = 0, fail = 0;
const check = (name, cond, detail = '') => {
    if (cond) { pass++; console.log('  PASS  ' + name); }
    else { fail++; console.log('  FAIL  ' + name + (detail ? '  ' + detail : '')); }
};

/** A complete, valid FIR payload — every field the registration requires. */
const validFIR = (over = {}) => ({
    title: 'Mobile snatched near Liberty Market',
    crime_type: 'Robbery',
    is_cognizable: 'true',
    description: 'Two men on a motorcycle snatched a mobile phone from the complainant near Liberty Market and fled towards Main Boulevard.',
    incident_date: '2026-10-20',
    incident_time: '19:45',
    province: 'Punjab',
    city: 'Lahore',
    district: 'Lahore',
    incident_location: 'Liberty Market, Gulberg III, Lahore',
    incident_lat: '31.5163',
    incident_lng: '74.3452',
    complainant_name: 'Ayesha Khan',
    complainant_contact: '0300-1234567',
    applicant_cnic: '42101-1234567-1',
    accused: JSON.stringify([
        { name: 'Unknown Suspect', physical_description: 'Male, 5ft 8in, slim build, black jacket, fled on a red motorcycle' }
    ]),
    witnesses: JSON.stringify([
        { name: 'Bilal Ahmed', phone: '0321-1234567', address: 'Gulberg III, Lahore' }
    ]),
    ...over
});

(async () => {
    const { redis, pool } = await connect();

    try {
        await purgeOperationalData(pool);

        const officer = await createAccount(pool, redis, { role: 'Officer', name: 'FIR Probing Officer' });
        officer.token = await signIn(pool, redis, officer.email, officer.password);

        const otherOfficer = await createAccount(pool, redis, { role: 'Officer', name: 'Second Officer' });
        otherOfficer.token = await signIn(pool, redis, otherOfficer.email, otherOfficer.password);

        const commander = await createAccount(pool, redis, { role: 'Commander', name: 'FIR Commander' });
        commander.token = await signIn(pool, redis, commander.email, commander.password);

        // ═══ Validation refusals ══════════════════════════════════════════
        console.log('\n=== FIR registration validation ===');

        // 1. Future incident date. Computed relative to today so the check
        //    stays honest as the calendar moves on.
        const futureDate = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
        const future = await call('/cases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officer.token}` },
            body: JSON.stringify(validFIR({ incident_date: futureDate }))
        });
        check('a future incident date is refused', future.status === 400, `status=${future.status}`);
        check('the future-date error explains why',
            /future/i.test(future.body?.details?.incident_date || ''),
            JSON.stringify(future.body?.details || future.body).slice(0, 200));

        // 2. Today is allowed (it is not in the future).
        const today = new Date().toISOString().slice(0, 10);
        const todayRes = await call('/cases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officer.token}` },
            body: JSON.stringify(validFIR({ incident_date: today }))
        });
        check('an incident dated today is accepted', todayRes.status === 201, `status=${todayRes.status}`);
        // Withdraw it immediately so it does not clutter the history checks.
        if (todayRes.status === 201) {
            await call(`/cases/${todayRes.body.id}`, {
                method: 'DELETE', headers: { Authorization: `Bearer ${officer.token}` }
            });
        }

        // 3. Invalid contact number.
        const badPhone = await call('/cases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officer.token}` },
            body: JSON.stringify(validFIR({ complainant_contact: '12345' }))
        });
        check('an invalid contact number is refused', badPhone.status === 400, `status=${badPhone.status}`);
        check('the contact error is specific',
            /Pakistani/i.test(badPhone.body?.details?.complainant_contact || ''),
            JSON.stringify(badPhone.body?.details || badPhone.body).slice(0, 200));

        // 4. Invalid CNIC (wrong check digit).
        const badCnic = await call('/cases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officer.token}` },
            body: JSON.stringify(validFIR({ applicant_cnic: '42101-1234567-2' }))
        });
        check('an invalid CNIC is refused', badCnic.status === 400, `status=${badCnic.status}`);
        check('the CNIC error mentions the check digit',
            /check digit/i.test(badCnic.body?.details?.applicant_cnic || ''),
            JSON.stringify(badCnic.body?.details || badCnic.body).slice(0, 200));

        // 5. City / province mismatch.
        const mismatch = await call('/cases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officer.token}` },
            body: JSON.stringify(validFIR({ province: 'Punjab', city: 'Karachi' }))
        });
        check('a city from another province is refused', mismatch.status === 400, `status=${mismatch.status}`);
        check('the address error names the real province',
            /Sindh/.test(mismatch.body?.details?.city || ''),
            JSON.stringify(mismatch.body?.details || mismatch.body).slice(0, 200));

        // 6. Unknown city.
        const unknownCity = await call('/cases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officer.token}` },
            body: JSON.stringify(validFIR({ city: 'Nowheresville' }))
        });
        check('an unrecognised city is refused', unknownCity.status === 400, `status=${unknownCity.status}`);

        // 7. Non-cognizable offence list / missing nature.
        const badOffense = await call('/cases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officer.token}` },
            body: JSON.stringify(validFIR({ crime_type: 'Jaywalking', is_cognizable: 'false' }))
        });
        check('a non-cognizable offence is refused', badOffense.status === 400, `status=${badOffense.status}`);
        check('the offence error asks for a cognizable offence',
            /cognizable/i.test(badOffense.body?.details?.crime_type || badOffense.body?.details?.is_cognizable || ''),
            JSON.stringify(badOffense.body?.details || badOffense.body).slice(0, 200));

        // 8. Material facts missing / too short.
        const noFacts = await call('/cases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officer.token}` },
            body: JSON.stringify(validFIR({ description: 'Robbed.' }))
        });
        check('insufficient material facts are refused', noFacts.status === 400, `status=${noFacts.status}`);

        // 9. No accused and not marked unknown.
        const noAccused = await call('/cases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officer.token}` },
            body: JSON.stringify(validFIR({ accused: '[]' }))
        });
        check('a FIR with no accused and no acknowledgement is refused', noAccused.status === 400, `status=${noAccused.status}`);

        // ═══ A complete, valid FIR ════════════════════════════════════════
        console.log('\n=== A complete FIR is registered and stored ===');

        const created = await call('/cases', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${officer.token}` },
            body: JSON.stringify(validFIR())
        });
        check('a complete FIR is accepted', created.status === 201, `status=${created.status} ${JSON.stringify(created.body).slice(0, 200)}`);
        const firId = created.body.id;
        check('the FIR receives a unique case number', /^FIR-\d{4}-[A-Z]{3}-\d{5}$/.test(created.body.case_id || ''), created.body.case_id);

        const detail = await call(`/cases/${firId}`, { headers: { Authorization: `Bearer ${officer.token}` } });
        check('the FIR detail returns the province and city',
            detail.body?.province === 'Punjab' && detail.body?.city === 'Lahore',
            `${detail.body?.province}/${detail.body?.city}`);
        check('the FIR detail returns the applicant CNIC', !!detail.body?.applicant_cnic, detail.body?.applicant_cnic);
        check('the FIR detail returns the incident time', detail.body?.incident_time?.startsWith?.('19:45') === true, detail.body?.incident_time);
        check('the accused entry is stored', (detail.body?.accused || []).length === 1, JSON.stringify(detail.body?.accused).slice(0, 150));
        check('the accused physical description is stored',
            /motorcycle/.test(detail.body?.accused?.[0]?.physical_description || ''), detail.body?.accused?.[0]?.physical_description);
        check('the witness entry is stored with its contact',
            (detail.body?.witnesses || []).some(w => /Bilal/.test(w.name) && /0321/.test(w.phone || '')),
            JSON.stringify(detail.body?.witnesses).slice(0, 200));
        check('the registering officer may edit this FIR', detail.body?.can_edit === true, String(detail.body?.can_edit));
        check('the registering officer may withdraw this FIR', detail.body?.can_delete === true, String(detail.body?.can_delete));

        // The record must survive a sign-out / sign-in — read it again with a
        // fresh token.
        const freshToken = await signIn(pool, redis, officer.email, officer.password);
        const mine = await call('/cases/mine', { headers: { Authorization: `Bearer ${freshToken}` } });
        check('the FIR survives a new session (persisted in the database)',
            (mine.body?.data || []).some(c => c.id === firId), JSON.stringify(mine.body).slice(0, 200));
        const mineRow = (mine.body?.data || []).find(c => c.id === firId);
        check('the "mine" row carries the edit permission', mineRow?.can_edit === true, String(mineRow?.can_edit));
        check('the "mine" row counts the accused', (mineRow?.accused_count ?? 0) === 1, String(mineRow?.accused_count));

        // ═══ Editing ══════════════════════════════════════════════════════
        console.log('\n=== Editing the officer\'s own FIR ===');

        const editRes = await call(`/cases/${firId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${freshToken}` },
            body: JSON.stringify({ title: 'Mobile snatched near Liberty Market (edited)', incident_time: '20:15' })
        });
        check('the owner may edit their own FIR', editRes.status === 200, `status=${editRes.status} ${JSON.stringify(editRes.body).slice(0, 150)}`);

        const afterEdit = await call(`/cases/${firId}`, { headers: { Authorization: `Bearer ${freshToken}` } });
        check('the edit is persisted', /edited/.test(afterEdit.body?.title || ''), afterEdit.body?.title);

        // An invalid edit is still refused.
        const badEdit = await call(`/cases/${firId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${freshToken}` },
            body: JSON.stringify({ incident_date: '2027-01-01' })
        });
        check('an edit with a future date is refused', badEdit.status === 400, `status=${badEdit.status}`);

        // ═══ Another officer is shut out ══════════════════════════════════
        console.log('\n=== Another officer cannot touch this FIR ===');

        const outsiderRead = await call(`/cases/${firId}`, { headers: { Authorization: `Bearer ${otherOfficer.token}` } });
        check('another officer cannot open the FIR', outsiderRead.status === 403, `status=${outsiderRead.status}`);

        const outsiderEdit = await call(`/cases/${firId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${otherOfficer.token}` },
            body: JSON.stringify({ title: 'Hijacked title' })
        });
        check('another officer cannot edit the FIR', outsiderEdit.status === 403, `status=${outsiderEdit.status}`);

        const outsiderMine = await call('/cases/mine', { headers: { Authorization: `Bearer ${otherOfficer.token}` } });
        check('the FIR never appears in another officer\'s history',
            !(outsiderMine.body?.data || []).some(c => c.id === firId), JSON.stringify(outsiderMine.body).slice(0, 150));

        const outsiderDelete = await call(`/cases/${firId}`, {
            method: 'DELETE', headers: { Authorization: `Bearer ${otherOfficer.token}` }
        });
        check('another officer cannot withdraw the FIR', outsiderDelete.status === 403, `status=${outsiderDelete.status}`);

        // ═══ Finalisation locks the record ════════════════════════════════
        console.log('\n=== Finalisation locks the FIR ===');

        // The status moves through the investigation workflow:
        // Open → Active → Under Review.
        const activate = await call(`/cases/${firId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${commander.token}` },
            body: JSON.stringify({ status: 'Active' })
        });
        check('a Commander may activate the FIR', activate.status === 200, `status=${activate.status} ${JSON.stringify(activate.body).slice(0, 150)}`);

        const advance = await call(`/cases/${firId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${commander.token}` },
            body: JSON.stringify({ status: 'Under Review' })
        });
        check('a Commander may send the FIR under review', advance.status === 200, `status=${advance.status} ${JSON.stringify(advance.body).slice(0, 150)}`);

        const locked = await call(`/cases/${firId}`, { headers: { Authorization: `Bearer ${freshToken}` } });
        check('the FIR reports itself finalised', locked.body?.is_finalized === true, String(locked.body?.is_finalized));
        check('a finalised FIR can no longer be edited', locked.body?.can_edit === false, String(locked.body?.can_edit));
        check('a finalised FIR cannot be withdrawn', locked.body?.can_delete === false, String(locked.body?.can_delete));

        const lockedEdit = await call(`/cases/${firId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${freshToken}` },
            body: JSON.stringify({ title: 'Should not be possible' })
        });
        check('the API refuses an edit of a finalised FIR', lockedEdit.status === 403, `status=${lockedEdit.status}`);
        check('the refusal explains the finalisation',
            /finalis/i.test(lockedEdit.body?.error || ''), lockedEdit.body?.error);

        const lockedDelete = await call(`/cases/${firId}`, {
            method: 'DELETE', headers: { Authorization: `Bearer ${freshToken}` }
        });
        check('the API refuses deletion of a finalised FIR', lockedDelete.status === 403, `status=${lockedDelete.status}`);
        check('the deletion refusal asks for authorisation',
            /authorisation|authorized/i.test(lockedDelete.body?.error || ''), lockedDelete.body?.error);

        // The record is still in the database — nothing was destroyed.
        const stillThere = (await pool.query('SELECT is_deleted FROM cases WHERE id = $1', [firId])).rows[0];
        check('the finalised FIR is still in the database', !!stillThere && stillThere.is_deleted === false, JSON.stringify(stillThere));

    } catch (err) {
        fail++;
        console.log('  FAIL  suite crashed: ' + (err.stack || err.message || err));
    } finally {
        try { await purgeOperationalData(pool); } catch (_) { /* best effort */ }
        await pool.end();
        redis.disconnect();
    }

    console.log(`\nPASSED: ${pass}    FAILED: ${fail}`);
    process.exit(fail === 0 ? 0 : 1);
})();
