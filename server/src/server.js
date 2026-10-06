require("dotenv").config();

const http = require("http");
const rateLimit = require("express-rate-limit");

const app = require("./app");
const pool = require("./config/db");

const {
  connectRedis,
} = require("./config/redis");

const setupSocket = require("./socket");

const PORT =
  process.env.PORT || 5000;

// ============================================================
// RATE LIMITING
// ============================================================

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests from this IP, please try again later.",
  },
});

app.use(generalLimiter);

// ============================================================
// START SERVER
// ============================================================

const startServer = async () => {
  try {
    // --------------------------------------------------------
    // TEST POSTGRESQL
    // --------------------------------------------------------

    await pool.query("SELECT NOW()");

    console.log(
      "PostgreSQL connected"
    );

    // --------------------------------------------------------
    // CONNECT REDIS
    // --------------------------------------------------------

    await connectRedis();

    console.log(
      "Redis connected"
    );

    // --------------------------------------------------------
    // CREATE HTTP SERVER
    // --------------------------------------------------------

    const httpServer =
      http.createServer(app);

    // --------------------------------------------------------
    // SETUP SOCKET.IO
    // --------------------------------------------------------

    setupSocket(httpServer);

    console.log(
      "Socket.IO setup complete"
    );

    // --------------------------------------------------------
    // START SERVER
    // --------------------------------------------------------

    httpServer.listen(
      PORT,
      "0.0.0.0",
      () => {
        console.log(
          `Server running on port ${PORT} on 0.0.0.0`
        );
      }
    );
  } catch (error) {
    console.error(
      "Failed to start server:",
      error
    );

    process.exit(1);
  }
};

// ============================================================
// START
// ============================================================

startServer();