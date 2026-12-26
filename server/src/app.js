const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");

const authRoutes = require("./routes/auth");
const rideRoutes = require("./routes/rideRoutes");
const rideMemberRoutes = require("./routes/rideMemberRoutes");

const friendRoutes = require("./routes/friendRoutes");

const app = express();

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message:
      "Too many requests from this IP, please try again later.",
  },
});

// ============================================================
// MIDDLEWARE
// ============================================================

app.use(helmet());

app.use(generalLimiter);

const allowedOrigins = (
  process.env.CLIENT_URLS ||
  process.env.CLIENT_URL ||
  process.env.FRONTEND_URL ||
  ""
)
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

const capacitorOrigins = [
  "http://localhost",
  "https://localhost",
  "capacitor://localhost",
  "ionic://localhost",
];

allowedOrigins.push(
  ...capacitorOrigins
);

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



module.exports = app;