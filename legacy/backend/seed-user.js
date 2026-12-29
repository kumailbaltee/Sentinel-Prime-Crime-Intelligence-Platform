const { Sequelize, DataTypes } = require("sequelize");
const bcrypt = require("bcryptjs");
require("dotenv").config();

const sequelize = new Sequelize(
    process.env.DB_NAME || "sentinel_prime_db",
    process.env.DB_USER || "postgres",
    process.env.DB_PASSWORD,
    {
        host: process.env.DB_HOST || "localhost",
        port: process.env.DB_PORT || 5432,
        dialect: "postgres",
        logging: false,
    }
);

const User = sequelize.define("User", {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    username: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    email: { type: DataTypes.STRING(100), allowNull: false, unique: true },
    password_hash: { type: DataTypes.STRING(255), allowNull: false },
    role: { type: DataTypes.STRING(20), defaultValue: "public" },
    is_active: { type: DataTypes.BOOLEAN, defaultValue: true },
    is_verified: { type: DataTypes.BOOLEAN, defaultValue: true },
    badge_number: { type: DataTypes.STRING(20), allowNull: true },
    department: { type: DataTypes.STRING(100), allowNull: true },
    rank: { type: DataTypes.STRING(50), allowNull: true }
}, { tableName: "users", timestamps: true });

async function seed() {
    try {
        await sequelize.authenticate();
        console.log("✅ Connected to DB");
        
        await sequelize.sync();
        
        const password = process.env.SEED_ADMIN_PASSWORD;
        if (!password) {
            console.error("Set SEED_ADMIN_PASSWORD before running this legacy seed script.");
            process.exit(1);
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        
        const [user, created] = await User.findOrCreate({
            where: { email: "admin@sentinel.com" },
            defaults: {
                username: "admin",
                email: "admin@sentinel.com",
                password_hash: hashedPassword,
                role: "admin",
                is_active: true,
                is_verified: true
            }
        });

        if (created) {
            console.log("✅ Admin user created!");
            console.log("📧 Email: admin@sentinel.com");
            console.log("🔑 Password: (value of SEED_ADMIN_PASSWORD)");
        } else {
            console.log("ℹ️ Admin user already exists.");
        }
        
    } catch (error) {
        console.error("❌ Error:", error.message);
    } finally {
        await sequelize.close();
    }
}

seed();
