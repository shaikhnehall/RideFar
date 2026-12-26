
const { Pool } = require("pg");

const useSsl =
  String(
    process.env.DATABASE_SSL ||
      ""
  ).toLowerCase() === "true";

const rejectUnauthorized =
  String(
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED ||
      "true"
  ).toLowerCase() !== "false";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,

  ssl: useSsl
    ? {
        rejectUnauthorized,
      }
    : false,

  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

// DATABASE CONNECTION
pool.on("connect", () => {
  console.log("PostgreSQL client connected to Supabase");
});

// DATABASE ERROR
pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error);
});

module.exports = pool;
