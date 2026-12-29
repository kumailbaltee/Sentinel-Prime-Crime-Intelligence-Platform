/**
 * Pakistan reference data and validators.
 *
 * Single server-side source of truth for:
 *   • the eight provincial-level administrative units of Pakistan,
 *   • the major cities of each province (English names, real coordinates),
 *   • Pakistani mobile number validation (03XX-XXXXXXX / +923XX-XXXXXXX),
 *   • CNIC validation (#####-#######-#, with the NAD check digit),
 *   • incident-date validation (a FIR can never carry a future date).
 *
 * The FIR registration flow validates through this module on the server and
 * through its mirror, `apps/client/src/utils/validation.js`, in the browser —
 * so a user always sees a clear message and the API can never be bypassed.
 */

// ── Provinces / administrative units ──────────────────────────────────────

const PROVINCES = [
    'Punjab',
    'Sindh',
    'Khyber Pakhtunkhwa',
    'Balochistan',
    'Islamabad Capital Territory',
    'Azad Jammu & Kashmir',
    'Gilgit-Baltistan'
];

// ── Cities (English names with real geographic coordinates) ───────────────

const CITIES = [
    // Punjab
    { name: 'Lahore',        province: 'Punjab', latitude: 31.5204, longitude: 74.3587 },
    { name: 'Faisalabad',    province: 'Punjab', latitude: 31.4504, longitude: 73.1350 },
    { name: 'Rawalpindi',    province: 'Punjab', latitude: 33.5651, longitude: 73.0169 },
    { name: 'Multan',        province: 'Punjab', latitude: 30.1575, longitude: 71.5249 },
    { name: 'Gujranwala',    province: 'Punjab', latitude: 32.1877, longitude: 74.1945 },
    { name: 'Sargodha',      province: 'Punjab', latitude: 32.0836, longitude: 72.6711 },
    { name: 'Bahawalpur',    province: 'Punjab', latitude: 29.3956, longitude: 71.6836 },
    { name: 'Sialkot',       province: 'Punjab', latitude: 32.4945, longitude: 74.5229 },
    { name: 'Sahiwal',       province: 'Punjab', latitude: 30.6739, longitude: 73.1089 },
    { name: 'Jhang',         province: 'Punjab', latitude: 31.2680, longitude: 72.3259 },
    { name: 'Dera Ghazi Khan', province: 'Punjab', latitude: 30.0498, longitude: 70.6403 },
    { name: 'Gujrat',        province: 'Punjab', latitude: 32.5738, longitude: 74.0783 },

    // Sindh
    { name: 'Karachi',       province: 'Sindh', latitude: 24.8607, longitude: 67.0011 },
    { name: 'Hyderabad',     province: 'Sindh', latitude: 25.3960, longitude: 68.3578 },
    { name: 'Sukkur',        province: 'Sindh', latitude: 27.7052, longitude: 68.8574 },
    { name: 'Larkana',       province: 'Sindh', latitude: 27.5594, longitude: 68.2100 },
    { name: 'Nawabshah',     province: 'Sindh', latitude: 26.4207, longitude: 68.3833 },
    { name: 'Mirpur Khas',   province: 'Sindh', latitude: 25.5260, longitude: 69.0120 },

    // Khyber Pakhtunkhwa
    { name: 'Peshawar',      province: 'Khyber Pakhtunkhwa', latitude: 34.0151, longitude: 71.5249 },
    { name: 'Abbottabad',    province: 'Khyber Pakhtunkhwa', latitude: 34.1688, longitude: 73.2215 },
    { name: 'Mardan',        province: 'Khyber Pakhtunkhwa', latitude: 34.1989, longitude: 72.0429 },
    { name: 'Swat',          province: 'Khyber Pakhtunkhwa', latitude: 34.7796, longitude: 72.3573 },
    { name: 'Kohat',         province: 'Khyber Pakhtunkhwa', latitude: 33.5889, longitude: 71.4429 },
    { name: 'Dera Ismail Khan', province: 'Khyber Pakhtunkhwa', latitude: 31.8350, longitude: 70.9091 },

    // Balochistan
    { name: 'Quetta',        province: 'Balochistan', latitude: 30.1798, longitude: 66.9750 },
    { name: 'Turbat',        province: 'Balochistan', latitude: 26.0012, longitude: 63.0485 },
    { name: 'Khuzdar',       province: 'Balochistan', latitude: 27.8120, longitude: 66.6100 },
    { name: 'Gwadar',        province: 'Balochistan', latitude: 25.1268, longitude: 62.3263 },

    // Islamabad Capital Territory
    { name: 'Islamabad',     province: 'Islamabad Capital Territory', latitude: 33.6844, longitude: 73.0479 },

    // Azad Jammu & Kashmir
    { name: 'Muzaffarabad',  province: 'Azad Jammu & Kashmir', latitude: 34.3700, longitude: 73.4711 },
    { name: 'Mirpur',        province: 'Azad Jammu & Kashmir', latitude: 33.1483, longitude: 73.7519 },

    // Gilgit-Baltistan
    { name: 'Gilgit',        province: 'Gilgit-Baltistan', latitude: 35.9208, longitude: 74.3080 },
    { name: 'Skardu',        province: 'Gilgit-Baltistan', latitude: 35.3260, longitude: 75.5360 }
];

/** Centre of Pakistan — the default map position everywhere in the platform. */
const PAKISTAN_CENTER = { latitude: 30.3753, longitude: 69.3451 };

const citiesForProvince = (province) =>
    CITIES.filter(c => c.province === province).map(c => c.name);

const findCity = (name) =>
    CITIES.find(c => c.name.toLowerCase() === String(name || '').trim().toLowerCase()) || null;

/** Does the city belong to the province (case-insensitive)? */
const isCityInProvince = (city, province) => {
    const found = findCity(city);
    if (!found) return false;
    return found.province.toLowerCase() === String(province || '').trim().toLowerCase();
};

// ── Cognizable offences offered on the FIR form ───────────────────────────
/**
 * The offence categories on the registration form are the cognizable ones —
 * offences the police may investigate without a court warrant (CrPC s.154).
 * The reporting officer's legal review still decides how each report proceeds.
 */
const COGNIZABLE_OFFENSES = [
    'Murder', 'Attempt to Murder', 'Hurt', 'Assault', 'Robbery', 'Dacoity',
    'Theft', 'Vehicle Theft', 'Kidnapping', 'Abduction', 'Rape',
    'Domestic Violence', 'Fraud', 'Cybercrime', 'Smuggling',
    'Illegal Arms Possession', 'Narcotics Offence', 'Extortion',
    'Property Crime', 'Other Cognizable Offence'
];

// ── Pakistani phone numbers ───────────────────────────────────────────────

/**
 * Accepted mobile formats (separators such as spaces, dashes and brackets
 * are tolerated):
 *   03001234567      0300-1234567      0300 1234567
 *   +923001234567    +92 300 1234567   923001234567
 *
 * Landline-style numbers (city code + number, e.g. 042-111222333) are also
 * accepted, because a complainant may only have a landline available.
 */
/**
 * Validate a Pakistani contact number.
 *
 * The number is first reduced to digits, the international dialling prefixes
 * (+92 / 0092 / 92) are folded into the national form, and the result must
 * then look like a Pakistani number:
 *
 *   mobile    03XXXXXXXXX        0300-1234567  +92-300-1234567  923001234567
 *   landline  0XX-XXXXXXX        042-111222333  051-1112223
 *
 * Anything shorter, longer or containing letters is refused with a message
 * that shows the shape of a real number.
 *
 * @returns {{ ok: boolean, value: string|null, error: string|null }}
 * `value` is the normalised national format when valid.
 */
const validatePKPhone = (raw) => {
    const original = String(raw || '').trim();
    if (!original) return { ok: false, value: null, error: 'Contact number is required' };

    // Only digits and the separators a phone field normally holds.
    if (!/^\+?[\d\s()\-./]+$/.test(original)) {
        return { ok: false, value: null, error: 'Contact number must contain digits only' };
    }

    let digits = original.replace(/\D/g, '');
    if (!digits) return { ok: false, value: null, error: 'Contact number must contain digits only' };

    // Fold international dialling prefixes into the national form.
    if (digits.startsWith('0092')) digits = `0${digits.slice(4)}`;
    else if (digits.startsWith('92') && digits.length >= 12) digits = `0${digits.slice(2)}`;
    else if (!digits.startsWith('0') && (digits.length === 10 || digits.length === 11)) {
        // Typed without the leading zero: 300-1234567, 42-37456789.
        digits = `0${digits}`;
    }

    if (/^03\d{9}$/.test(digits)) return { ok: true, value: digits, error: null };    // mobile
    if (/^0\d{9,11}$/.test(digits)) return { ok: true, value: digits, error: null };  // landline / UAN

    return {
        ok: false,
        value: null,
        error: 'Enter a valid Pakistani number, e.g. 0300-1234567 (mobile) or 042-111222333 (landline)'
    };
};

// ── CNIC (Computerised National Identity Card) ────────────────────────────

const CNIC_CLEAN_RE = /^\d{13}$/;

/**
 * Validate a Pakistani CNIC: #####-#######-# (13 digits with the NAD
 * modulo-11 check digit). The separators may be omitted while typing.
 */
const validateCNIC = (raw) => {
    const original = String(raw || '').trim();
    if (!original) return { ok: false, value: null, error: 'CNIC number is required' };

    const compact = original.replace(/[\s-]/g, '');
    if (!/^\d{13}$/.test(compact)) {
        return { ok: false, value: null, error: 'A CNIC has 13 digits, e.g. 42101-1234567-1' };
    }
    if (!CNIC_CLEAN_RE.test(compact)) {
        return { ok: false, value: null, error: 'CNIC must contain digits only' };
    }

    // NAD check digit: sum(digit × position) for the first 12 digits,
    // modulo 11; the complement is the 13th digit.
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += parseInt(compact[i], 10) * (i + 1);
    const remainder = sum % 11;
    const check = (11 - remainder) % 11;
    if (check !== parseInt(compact[12], 10)) {
        return { ok: false, value: null, error: 'CNIC check digit is invalid — check the card number' };
    }

    const formatted = `${compact.slice(0, 5)}-${compact.slice(5, 12)}-${compact.slice(12)}`;
    return { ok: true, value: formatted, error: null };
};

// ── Incident dates ────────────────────────────────────────────────────────

/** Pakistan came into being on 14 August 1947 — no FIR predates it. */
const EARLIEST_INCIDENT_DATE = '1947-08-14';

/** Today's date in the server's local time zone, as YYYY-MM-DD. */
const todayISO = () => {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${mm}-${dd}`;
};

/**
 * Validate an incident date for a FIR.
 *
 * A report may be filed today or later the same day, but a *future* incident
 * date is rejected — the incident cannot have happened tomorrow.
 *
 * The value may arrive as 'YYYY-MM-DD' from a form, or — when an existing
 * record is merged into a partial edit — as the `Date` object or timestamp
 * that node-postgres hands back for a DATE column. Both are folded into the
 * same YYYY-MM-DD form before the calendar and future checks run, so an edit
 * can never fail on the shape of a date the database itself produced.
 */
const validateIncidentDate = (raw) => {
    let value;
    if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
        // node-postgres parses a DATE column into a local-time Date.
        const mm = String(raw.getMonth() + 1).padStart(2, '0');
        const dd = String(raw.getDate()).padStart(2, '0');
        value = `${raw.getFullYear()}-${mm}-${dd}`;
    } else {
        const text = String(raw || '').trim();
        // A timestamp ('2026-10-20T00:00:00.000Z', '2026-10-20 00:00:00')
        // carries the date in its head — take it from there.
        const head = /^(\d{4}-\d{2}-\d{2})/.exec(text);
        value = head ? head[1] : text;
    }
    if (!value) return { ok: false, error: 'Incident date is required' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return { ok: false, error: 'Incident date must be in YYYY-MM-DD format' };
    }
    const parsed = new Date(`${value}T00:00:00Z`);
    if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
        return { ok: false, error: 'Incident date is not a real calendar date' };
    }
    if (value < EARLIEST_INCIDENT_DATE) {
        return { ok: false, error: `Incident date cannot be earlier than ${EARLIEST_INCIDENT_DATE}` };
    }
    if (value > todayISO()) {
        return { ok: false, error: 'Incident date cannot be in the future — an incident cannot have happened yet' };
    }
    return { ok: true, value, error: null };
};

/**
 * Validate an HH:MM clock time (optional on a FIR).
 *
 * A TIME column comes back from the database as 'HH:MM:SS', so the seconds
 * are folded away before the shape is checked — an edit never fails on the
 * shape of a time the database itself stored.
 */
const validateTimeOfDay = (raw) => {
    if (raw === undefined || raw === null || String(raw).trim() === '') {
        return { ok: true, value: null, error: null };
    }
    const value = String(raw).trim().slice(0, 5);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
        return { ok: false, value: null, error: 'Time must be in 24-hour HH:MM format' };
    }
    return { ok: true, value, error: null };
};

module.exports = {
    PROVINCES,
    CITIES,
    PAKISTAN_CENTER,
    COGNIZABLE_OFFENSES,
    citiesForProvince,
    findCity,
    isCityInProvince,
    validatePKPhone,
    validateCNIC,
    validateIncidentDate,
    validateTimeOfDay,
    todayISO,
    EARLIEST_INCIDENT_DATE
};
