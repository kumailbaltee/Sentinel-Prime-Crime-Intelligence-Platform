const db = require('../config/db');

const DISTRICT_CODES = {
    lahore:    'LAH', karachi:   'KAR', rawalpindi: 'RAW',
    islamabad: 'ISL', faisalabad:'FAI', peshawar:   'PES',
    quetta:    'QUE', multan:    'MUL'
};

async function generateCaseId(district) {
    const year = new Date().getFullYear();
    const districtKey = (district || '').toLowerCase().trim();
    const code = DISTRICT_CODES[districtKey] || district.substring(0, 3).toUpperCase();

    let caseId;
    let isUnique = false;

    while (!isUnique) {
        const rand = Math.floor(Math.random() * 99999) + 1;
        const padded = String(rand).padStart(5, '0');
        caseId = `FIR-${year}-${code}-${padded}`;

        const result = await db.query('SELECT id FROM cases WHERE case_id = $1', [caseId]);
        if (result.rows.length === 0) isUnique = true;
    }

    return caseId;
}

module.exports = { generateCaseId };
