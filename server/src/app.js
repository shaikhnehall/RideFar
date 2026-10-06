const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const authRoutes = require("./routes/auth");
const rideRoutes = require("./routes/rideRoutes");
const rideMemberRoutes = require("./routes/rideMemberRoutes");

const friendRoutes = require("./routes/friendRoutes");

const app = express();

// ============================================================
// MIDDLEWARE
// ============================================================

app.use(helmet());

const allowedOrigins = (
  process.env.CLIENT_URLS ||
  process.env.CLIENT_URL ||
  process.env.FRONTEND_URL ||
  ""
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header
      // such as server-to-server/health requests.
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      console.warn(
        "CORS blocked origin:",
        origin
      );

      return callback(
        new Error("Not allowed by CORS")
      );
    },

    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],

    allowedHeaders: [
      "Content-Type",
      "Authorization",
    ],

    optionsSuccessStatus: 204,
  })
);

app.use(express.json());

// ============================================================
// HEALTH CHECK
// ============================================================

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "RideFar API is running",
  });
});

// ============================================================
// AUTHENTICATION
// ============================================================

app.use("/api/auth", authRoutes);

// ============================================================
// RIDES
// ============================================================

app.use("/api/rides", rideRoutes);



// ============================================================
// RIDE MEMBERS
// ============================================================

app.use(
  "/api/ride-members",
  rideMemberRoutes
);

// ============================================================
// FRIENDS
// ============================================================

app.use(
  "/api/friends",
  friendRoutes
);

// ============================================================
// EXPORT
// ============================================================

// ============================================================
// PRODUCTION STATIC ASSET SERVING & SPA FALLBACK
// ============================================================
if (process.env.NODE_ENV === "production") {
  const path = require("path");
  
  // Serve static files from the Vite build directory
  const frontendDistPath = path.join(__dirname, "../client/dist");
  app.use(express.static(frontendDistPath));

  // Handle client-side routing: redirect any non-API request to index.html
  app.get("/{*splat}", (req, res, next) => {
    if (req.originalUrl.startsWith("/api")) {
      return next(); // Let API 404s fall through normally
    }
    res.sendFile(path.join(frontendDistPath, "index.html"));
  });
}

module.exports = app;