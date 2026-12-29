const { Client } = require("pg");
require("dotenv").config();

async function initDB() {
    const credentials = {
        host: process.env.DB_HOST || "localhost",
        port: process.env.DB_PORT || 5432,
        user: process.env.DB_USER || "postgres",
        password: process.env.DB_PASSWORD || "postgres",
    };

    console.log("🔍 Checking PostgreSQL connection...");
    console.log(`User: ${credentials.user}, Host: ${credentials.host}`);

    // First connect to default 'postgres' database to check/create our target DB
    const client = new Client({
        ...credentials,
        database: "postgres",
    });

    try {
        await client.connect();
        console.log("✅ Connected to PostgreSQL server.");

        const dbName = process.env.DB_NAME || "sentinel_prime_db";
        const res = await client.query(`SELECT 1 FROM pg_database WHERE datname = '${dbName}'`);

        if (res.rowCount === 0) {
            console.log(`🚧 Database '${dbName}' not found. Creating it...`);
            await client.query(`CREATE DATABASE ${dbName}`);
            console.log(`✅ Database '${dbName}' created successfully!`);
        } else {
            console.log(`✅ Database '${dbName}' already exists.`);
        }
    } catch (err) {
        console.error("❌ PostgreSQL Connection Error:", err.message);
        console.log("\n💡 Possible solutions:");
        console.log("1. Check if PostgreSQL service is running.");
        console.log("2. Verify the password in .env matches what you set during installation.");
        console.log("3. Try 'postgres' as the password if you didn't set 'baltee'.");
    } finally {
        await client.end();
    }
}

initDB();
