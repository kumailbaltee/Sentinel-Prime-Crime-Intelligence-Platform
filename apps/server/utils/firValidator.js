/**
 * FIR registration validation.
 *
 * One place decides whether a first-information report is complete enough to
 * enter the record. Both `createCase` and `updateCase` run every payload
 * through it, so the registration form and the API can never disagree about
 * what a valid FIR contains.
 *
 * The rules follow the registration requirements:
 *   • the report must concern a cognizable offence,
 *   • the material facts, incident date/time and location must be given,
 *   • the accused must be named or physically described (never invented),
 *   • witness details are recorded when available,
 *   • supporting material is optional and travels through the evidence vault,
 *   • the applicant's CNIC must be genuine.
 */
const {
    PROVINCES,
    COGNIZABLE_OFFENSES,
    findCity,
    isCityInProvince,
    validatePKPhone,
    validateCNIC,
    validateIncidentDate,
    validateTimeOfDay
} = require('./pakistanLocations');

/** Rough geographic envelope of Pakistan — coordinates must fall inside it. */
const PAKISTAN_BOUNDS = { latMin: 23.0, latMax: 37.5, lngMin: 60.0, lngMax: 78.0 };

const asArray = (value) => {
    if (Array.isArray(value)) return value;
    if (typeof value === 'string' && value.trim()) {
        try {
            const parsed = JSON.parse(value);
            return Array.isArray(parsed) ? parsed : [];
        } catch (_) { return []; }
    }
    return [];
};

const asBool = (value) =>
    value === true || value === 'true' || value === 1 || value === '1';

const clean = (value) => (typeof value === 'string' ? value.trim() : value);

/** A numeric field that may arrive as a string from a form. */
const optionalNumber = (value) => {
    if (value === undefined || value === null || value === '') return { ok: true, value: null };
    const n = Number(value);
    return Number.isFinite(n) ? { ok: true, value: n } : { ok: false, value: null };
};

/**
 * Validate the accused entries.
 *
 * Every entry must carry either a name or a physical description — a report
 * may say "accused not identified, described as …", but it may never leave
 * the section empty without the caller acknowledging that the accused is
 * unknown.
 */
const validateAccused = (entries, errors) => {
    const cleanEntries = [];
    entries.forEach((entry, i) => {
        const row = {
            name: clean(entry.name) || null,
            cnic: clean(entry.cnic) || null,
            address: clean(entry.address) || null,
            physical_description: clean(entry.physical_description || entry.description) || null,
            gender: clean(entry.gender) || null,
            relationship: clean(entry.relationship) || null
        };
        if (!row.name && !row.physical_description) {
            errors[`accused[${i}]`] = 'Each accused entry needs a name or a physical description';
            return;
        }
        if (row.cnic) {
            const check = validateCNIC(row.cnic);
            if (!check.ok) { errors[`accused[${i}].cnic`] = check.error; return; }
            row.cnic = check.value;
        }
        if (row.gender && !['Male', 'Female', 'Other', 'Unknown'].includes(row.gender)) {
            errors[`accused[${i}].gender`] = 'Gender must be Male, Female, Other or Unknown';
            return;
        }
        cleanEntries.push(row);
    });
    return cleanEntries;
};

/** Validate the witness entries — recorded when available, never invented. */
const validateWitnesses = (entries, errors) => {
    const cleanEntries = [];
    entries.forEach((entry, i) => {
        const row = {
            name: clean(entry.name) || null,
            cnic: clean(entry.cnic) || null,
            phone: clean(entry.phone) || null,
            address: clean(entry.address) || null,
            statement: clean(entry.statement) || null
        };
        if (!row.name) {
            errors[`witness[${i}]`] = 'A witness entry needs a name';
            return;
        }
        if (row.phone) {
            const check = validatePKPhone(row.phone);
            if (!check.ok) { errors[`witness[${i}].phone`] = check.error; return; }
            row.phone = check.value;
        }
        if (row.cnic) {
            const check = validateCNIC(row.cnic);
            if (!check.ok) { errors[`witness[${i}].cnic`] = check.error; return; }
            row.cnic = check.value;
        }
        cleanEntries.push(row);
    });
    return cleanEntries;
};

/**
 * Validate a FIR payload.
 *
 * @param {object} body   the request body (a JSON object or multipart fields)
 * @param {object} opts
 *   `partial` — an edit: only validate the fields that are present,
 *   `existing` — the record being edited, used to inherit omitted fields.
 * @returns {{ ok: boolean, errors: object, clean: object, accused: array, witnesses: array, accusedUnknown: boolean }}
 */
const validateFIRPayload = (body = {}, opts = {}) => {
    const partial = !!opts.partial;
    const errors = {};
    const out = {};

    const requireField = (name) => !partial || body[name] !== undefined;

    // ── Title ────────────────────────────────────────────────────────────
    if (requireField('title')) {
        const title = clean(body.title);
        if (!title) errors.title = 'A case title is required';
        else if (title.length < 5) errors.title = 'The title must be at least 5 characters';
        else if (title.length > 255) errors.title = 'The title must be under 255 characters';
        else out.title = title;
    }

    // ── Nature of the offence — must be cognizable ───────────────────────
    if (requireField('crime_type')) {
        const crimeType = clean(body.crime_type);
        if (!crimeType) {
            errors.crime_type = 'The nature of the offence is required';
        } else if (!COGNIZABLE_OFFENSES.includes(crimeType)) {
            errors.crime_type = 'Select a cognizable offence — only cognizable offences can be registered as an FIR';
        } else {
            out.crime_type = crimeType;
            out.nature_of_offense = crimeType;
        }
    }
    if (requireField('is_cognizable')) {
        if (!asBool(body.is_cognizable)) {
            errors.is_cognizable = 'An FIR may only be registered for a cognizable offence — confirm that this report concerns one';
        } else {
            out.is_cognizable = true;
        }
    }

    // ── Material facts ───────────────────────────────────────────────────
    if (requireField('description')) {
        const description = clean(body.description);
        if (!description) errors.description = 'The material facts of the incident are required';
        else if (description.length < 20) errors.description = 'Describe the material facts in at least 20 characters — what happened and how';
        else out.description = description;
    }

    // ── Incident date and time ───────────────────────────────────────────
    if (requireField('incident_date')) {
        const check = validateIncidentDate(body.incident_date);
        if (!check.ok) errors.incident_date = check.error;
        else out.incident_date = check.value;
    }
    if (requireField('incident_time')) {
        const check = validateTimeOfDay(body.incident_time);
        if (!check.ok) errors.incident_time = check.error;
        else out.incident_time = check.value || null;
    }

    // ── Address: province, city, street ──────────────────────────────────
    if (requireField('province')) {
        const province = clean(body.province);
        if (!province) errors.province = 'The province is required';
        else if (!PROVINCES.includes(province)) {
            errors.province = `Province must be one of: ${PROVINCES.join(', ')}`;
        } else out.province = province;
    }
    if (requireField('city')) {
        const city = clean(body.city);
        if (!city) {
            errors.city = 'The city is required';
        } else if (!isCityInProvince(city, out.province || body.province)) {
            const known = findCity(city);
            errors.city = known
                ? `"${city}" belongs to ${known.province}, not the selected province — select a city that matches the province`
                : `"${city}" is not a recognised Pakistani city — select a city from the list`;
        } else out.city = city;
    }
    if (requireField('district')) {
        // The district a FIR is filed under is its city.
        const district = clean(body.district) || out.city;
        if (!district) errors.district = 'The district is required';
        else out.district = district;
    }

    if (requireField('incident_location')) {
        const location = clean(body.incident_location);
        if (!location) errors.incident_location = 'The incident location (street, area or landmark) is required';
        else if (location.length < 5) errors.incident_location = 'Describe the incident location in at least 5 characters';
        else out.incident_location = location;
    }

    const lat = optionalNumber(body.incident_lat);
    const lng = optionalNumber(body.incident_lng);
    if (!lat.ok || !lng.ok) {
        errors.incident_coordinates = 'Latitude and longitude must be numbers';
    } else if (lat.value !== null && lng.value !== null) {
        const { latMin, latMax, lngMin, lngMax } = PAKISTAN_BOUNDS;
        if (lat.value < latMin || lat.value > latMax || lng.value < lngMin || lng.value > lngMax) {
            errors.incident_coordinates = 'The pinned coordinates fall outside Pakistan — check the map marker';
        } else {
            out.incident_lat = lat.value;
            out.incident_lng = lng.value;
        }
    }

    // ── Complainant ──────────────────────────────────────────────────────
    if (requireField('complainant_name')) {
        const name = clean(body.complainant_name);
        if (!name) errors.complainant_name = 'The complainant name is required';
        else if (name.length < 3) errors.complainant_name = 'Enter the full name of the complainant';
        else out.complainant_name = name;
    }
    if (requireField('complainant_contact')) {
        const check = validatePKPhone(body.complainant_contact);
        if (!check.ok) errors.complainant_contact = check.error;
        else out.complainant_contact = check.value;
    }

    // ── Applicant identification ─────────────────────────────────────────
    if (requireField('applicant_cnic')) {
        const check = validateCNIC(body.applicant_cnic);
        if (!check.ok) errors.applicant_cnic = check.error;
        else out.applicant_cnic = check.value;
    }

    // ── Optional assignment ──────────────────────────────────────────────
    // `null` is how an unassigned FIR comes back from the database, so it
    // counts as absent — only a real value is parsed.
    if (body.assigned_officer_id !== undefined && body.assigned_officer_id !== null && body.assigned_officer_id !== '') {
        const officerId = parseInt(body.assigned_officer_id, 10);
        if (!Number.isInteger(officerId) || officerId <= 0) {
            errors.assigned_officer_id = 'The assigned officer ID must be a positive number';
        } else out.assigned_officer_id = officerId;
    }

    // ── Persons involved (the accused) ───────────────────────────────────
    const accusedUnknown = asBool(body.accused_unknown);
    const accusedInput = asArray(body.accused);
    const accused = validateAccused(accusedInput, errors);
    if (!partial && accused.length === 0 && accusedInput.length === 0 && !accusedUnknown) {
        errors.accused = 'List the accused — or confirm that the accused are not known and give a description where possible';
    }

    // ── Witnesses ────────────────────────────────────────────────────────
    const witnesses = validateWitnesses(asArray(body.witnesses), errors);

    return {
        ok: Object.keys(errors).length === 0,
        errors,
        clean: out,
        accused,
        witnesses,
        accusedUnknown: accusedUnknown && accused.length === 0
    };
};

module.exports = { validateFIRPayload, PAKISTAN_BOUNDS };
