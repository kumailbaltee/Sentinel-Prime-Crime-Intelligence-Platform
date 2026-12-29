const { Client } = require("pg");

const client = new Client({
    host: "localhost",
    port: 5432,
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || "postgres",
});

client.connect()
    .then(() => {
        console.log("✅ Connected to PostgreSQL!");
        return client.query("SELECT NOW() as time");
    })
    .then((result) => {
        console.log("Server time:", result.rows[0].time);
        client.end();
    })
    .catch((err) => {
        console.error("❌ Error:", err.message);
        client.end();
    });
