const db = require('../config/db');
const { encryptAES, decryptAES } = require('../utils/encryption');

class Offender {
    static async findAll({ name, cnic, risk_category, page = 1, limit = 10 }) {
        const params = [];
        const conditions = ['o.is_deleted = FALSE'];

        if (name) {
            params.push(`%${name}%`);
            conditions.push(`o.name ILIKE $${params.length}`);
        }
        if (cnic) {
            params.push(cnic);
            conditions.push(`o.cnic = $${params.length}`);
        }

        const joinRisk = `
            LEFT JOIN (
                SELECT offender_id, risk_score, risk_category
                FROM risk_profiles
                WHERE id IN (SELECT MAX(id) FROM risk_profiles GROUP BY offender_id)
            ) rp ON o.id = rp.offender_id
        `;

        if (risk_category) {
            params.push(risk_category);
            conditions.push(`rp.risk_category = $${params.length}`);
        }

        const where = `WHERE ${conditions.join(' AND ')}`;
        const offset = (page - 1) * limit;

        const countResult = await db.query(
            `SELECT COUNT(*) as total FROM offenders o ${joinRisk} ${where}`,
            params
        );
        const total = parseInt(countResult.rows[0].total);

        params.push(parseInt(limit));
        params.push(parseInt(offset));

        const dataResult = await db.query(`
            SELECT o.*, rp.risk_score, rp.risk_category
            FROM offenders o
            ${joinRisk}
            ${where}
            ORDER BY o.updated_at DESC
            LIMIT $${params.length - 1} OFFSET $${params.length}
        `, params);

        const rows = dataResult.rows.map(row => {
            if (row.address && row.address.includes(':')) {
                try {
                    row.address = decryptAES(row.address);
                } catch(e) {}
            }
            return row;
        });

        return {
            data: rows,
            total,
            page: parseInt(page),
            totalPages: Math.ceil(total / limit)
        };
    }

    static async findById(id) {
        const result = await db.query(
            'SELECT * FROM offenders WHERE id = $1 AND is_deleted = FALSE',
            [id]
        );
        if (result.rows.length === 0) return null;
        const offender = result.rows[0];
        if (offender.address && offender.address.includes(':')) {
            try {
                offender.address = decryptAES(offender.address);
            } catch(e) {}
        }
        return offender;
    }

    static async create(data) {
        const { name, dob, cnic, gender, nationality, address, created_by } = data;
        const encryptedAddress = address ? encryptAES(address) : null;
        const result = await db.query(
            `INSERT INTO offenders (name, dob, cnic, gender, nationality, address, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
            [name, dob, cnic, gender || 'Male', nationality || 'Pakistani', encryptedAddress, created_by]
        );
        return result.rows[0].id;
    }

    static async update(id, data) {
        const fields = [];
        const params = [];
        const updateData = { ...data };
        
        if (updateData.address !== undefined) {
            updateData.address = updateData.address ? encryptAES(updateData.address) : null;
        }

        for (const [key, val] of Object.entries(updateData)) {
            params.push(val);
            fields.push(`${key} = $${params.length}`);
        }
        if (fields.length === 0) return;

        params.push(id);
        await db.query(
            `UPDATE offenders SET ${fields.join(', ')} WHERE id = $${params.length}`,
            params
        );
    }

    static async delete(id) {
        await db.query('UPDATE offenders SET is_deleted = TRUE WHERE id = $1', [id]);
    }
}

module.exports = Offender;
