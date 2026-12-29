/**
 * Client-side FIR validation — the browser mirror of
 * `apps/server/utils/pakistanLocations.js`.
 *
 * These helpers give the officer an immediate, specific message while they
 * are still filling the form in. The server runs exactly the same rules
 * before anything is written to the database, so nothing here is the only
 * line of defence.
 */

import { PROVINCES, findCity, isCityInProvince } from '../config/pakistanLocations';

export { PROVINCES, findCity, isCityInProvince };

// ── Contact numbers ────────────────────────────────────────────────────────

/**
 * Validate a Pakistani contact number.
 *
 * The number is reduced to digits, the international dialling prefixes
 * (+92 / 0092 / 92) are folded into the national form, and the result must
 * then look like a Pakistani number:
 *
 *   mobile    0300-1234567   +92-300-1234567   923001234567
 *   landline  042-111222333  051-1112223
 *
 * @returns {{ ok: boolean, value: string|null, error: string|null }}
 */
export const validatePKPhone = (raw) => {
    const original = String(raw || '').trim();
    if (!original) return { ok: false, value: null, error: 'Contact number is required' };
    if (!/^\+?[\d\s()\-./]+$/.test(original)) {
        return { ok: false, value: null, error: 'Contact number must contain digits only' };
    }

    let digits = original.replace(/\D/g, '');
    if (!digits) return { ok: false, value: null, error: 'Contact number must contain digits only' };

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

// ── CNIC ───────────────────────────────────────────────────────────────────

/**
 * Validate a Pakistani CNIC: #####-#######-# — 13 digits with the NAD
 * check digit. Dashes may be omitted while typing.
 */
export const validateCNIC = (raw) => {
    const original = String(raw || '').trim();
    if (!original) return { ok: false, value: null, error: 'CNIC number is required' };

    const compact = original.replace(/[\s-]/g, '');
    if (!/^\d{13}$/.test(compact)) {
        return { ok: false, value: null, error: 'A CNIC has 13 digits, e.g. 42101-1234567-1' };
    }

    let sum = 0;
    for (let i = 0; i < 12; i++) sum += parseInt(compact[i], 10) * (i + 1);
    const check = (11 - (sum % 11)) % 11;
    if (check !== parseInt(compact[12], 10)) {
        return { ok: false, value: null, error: 'CNIC check digit is invalid — check the card number' };
    }

    const formatted = `${compact.slice(0, 5)}-${compact.slice(5, 12)}-${compact.slice(12)}`;
    return { ok: true, value: formatted, error: null };
};

// ── Incident dates ─────────────────────────────────────────────────────────

/** Today's date in this browser's time zone, as YYYY-MM-DD. */
export const todayISO = () => {
    const now = new Date();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${mm}-${dd}`;
};

/**
 * Validate an incident date. Today is allowed; any future date is rejected —
 * an incident cannot have happened tomorrow.
 */
export const validateIncidentDate = (raw) => {
    const value = String(raw || '').trim();
    if (!value) return { ok: false, error: 'Incident date is required' };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return { ok: false, error: 'Incident date must be in YYYY-MM-DD format' };
    }
    const parsed = new Date(`${value}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) {
        return { ok: false, error: 'Incident date is not a real calendar date' };
    }
    if (value < '1947-08-14') {
        return { ok: false, error: 'Incident date cannot be earlier than 14 August 1947' };
    }
    if (value > todayISO()) {
        return { ok: false, error: 'Incident date cannot be in the future — an incident cannot have happened yet' };
    }
    return { ok: true, error: null };
};

/** Validate an HH:MM clock time (optional on a FIR). */
export const validateTimeOfDay = (raw) => {
    if (!raw) return { ok: true, value: null, error: null };
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(raw).trim())) {
        return { ok: false, value: null, error: 'Time must be in 24-hour HH:MM format' };
    }
    return { ok: true, value: String(raw).trim(), error: null };
};

// ── Address ────────────────────────────────────────────────────────────────

/**
 * Validate the address block of a FIR: the province must be one of
 * Pakistan's provinces, the city must exist and must belong to the province.
 */
export const validateAddress = ({ province, city }) => {
    const errors = {};
    if (!province) {
        errors.province = 'The province is required';
    } else if (!PROVINCES.includes(province)) {
        errors.province = `Province must be one of: ${PROVINCES.join(', ')}`;
    }
    if (!city) {
        errors.city = 'The city is required';
    } else if (!isCityInProvince(city, province)) {
        const known = findCity(city);
        errors.city = known
            ? `"${city}" belongs to ${known.province}, not the selected province — select a city that matches the province`
            : `"${city}" is not a recognised Pakistani city — select a city from the list`;
    }
    return errors;
};
