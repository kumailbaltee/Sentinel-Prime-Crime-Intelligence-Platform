const db = require('../config/db');

exports.logAudit = async (userId, action, tableName, recordId, newValue, ipAddress = null) => {
    try {
        await db.query(
            `INSERT INTO audit_logs (user_id, action, table_name, record_id, new_value, ip_address) 
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [userId, action, tableName, recordId, newValue ? JSON.stringify(newValue) : null, ipAddress]
        );
    } catch (err) {
        console.error('Audit Log Error:', err);
    }
};
