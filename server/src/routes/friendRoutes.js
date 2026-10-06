const express = require("express");

const authenticate = require("../middleware/authMiddleware");

const {
  sendFriendRequest,
  getFriends,
  respondToFriendRequest,
  sendRideRequest,
  getRideRequests,
  respondToRideRequest,
} = require("../controllers/friendController");

const router = express.Router();

// ============================================================
// FRIENDS
// ============================================================

router.get(
  "/",
  authenticate,
  getFriends
);

router.post(
  "/request",
  authenticate,
  sendFriendRequest
);

router.patch(
  "/request/:id",
  authenticate,
  respondToFriendRequest
);

// ============================================================
// RIDE REQUESTS
// ============================================================

router.get(
  "/ride-requests",
  authenticate,
  getRideRequests
);

router.post(
  "/ride-request",
  authenticate,
  sendRideRequest
);

router.patch(
  "/ride-request/:id",
  authenticate,
  respondToRideRequest
);

module.exports = router;