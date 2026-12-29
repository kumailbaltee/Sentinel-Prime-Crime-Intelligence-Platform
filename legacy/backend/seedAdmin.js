const bcrypt = require("bcryptjs");
const pool = require("./src/config/db");

async function seedAdmin() {
    try {
        const adminPassword = process.env.SEED_ADMIN_PASSWORD;
        if (!adminPassword) {
            console.error("Set SEED_ADMIN_PASSWORD before running this legacy script.");
            process.exit(1);
        }
        const password_hash = await bcrypt.hash(adminPassword, 10);
        
        // Use raw sql
        const query = `
            INSERT INTO users (name, email, password_hash, role, is_active)
            VALUES ('Admin', 'admin@sentinel.com', $1, 'admin', true)
            ON CONFLICT (email) 
            DO UPDATE SET password_hash = EXCLUDED.password_hash, role = EXCLUDED.role, is_active = true
            RETURNING id;
        `;
        const res = await pool.query(query, [password_hash]);
        
        console.log("Admin account created successfully with ID: " + res.rows[0].id);
        process.exit(0);
    } catch (err) {
        console.error(err);
        process.exit(1);
    }
}

seedAdmin();
