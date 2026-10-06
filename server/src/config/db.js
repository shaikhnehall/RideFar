const { Pool } = require("pg");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,

  // Keep the pool controlled.
  max: 10,

  // Close idle connections after 30 seconds.
  idleTimeoutMillis: 30000,

  // Fail a connection attempt after 10 seconds.
  connectionTimeoutMillis: 10000,
});

// ============================================================
// DATABASE CONNECTION
// ============================================================

pool.on("connect", () => {
  console.log("PostgreSQL client connected to pool");
});

// ============================================================
// DATABASE ERROR
// ============================================================

pool.on("error", (error) => {
  console.error(
    "Unexpected PostgreSQL pool error:",
    error
  );
});

// ============================================================
// EXPORT
// ============================================================

module.exports = pool;