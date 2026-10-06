const express = require("express");

const {
  createRide,
  getRide,
  getMyRides,
  joinRide,
} = require("../controllers/rideController");

const authenticate = require("../middleware/authMiddleware");

const router = express.Router();

// ============================================================
// CREATE RIDE
// ============================================================

router.post(
  "/",
  authenticate,
  createRide
);

// ============================================================
// JOIN RIDE
// ============================================================

router.post(
  "/join",
  authenticate,
  joinRide
);

// ============================================================
// GET MY RIDES / RIDE HISTORY
// ============================================================

router.get(
  "/my",
  authenticate,
  getMyRides
);

// ============================================================
// GET RIDE BY ID
// ============================================================

router.get(
  "/:id",
  authenticate,
  getRide
);

module.exports = router;