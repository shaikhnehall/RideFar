const express = require("express");

const authenticate = require("../middleware/authMiddleware");

const {
  sendFriendRequest,
  getFriends,
  respondToFriendRequest,
  removeFriend,
  sendRideRequest,
  getRideRequests,
  clearOutgoingRideRequests,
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

router.delete(
  "/request/:id",
  authenticate,
  removeFriend
);

// ============================================================
// RIDE REQUESTS
// ============================================================

router.get(
  "/ride-requests",
  authenticate,
  getRideRequests
);

router.delete(
  "/ride-requests/outgoing",
  authenticate,
  clearOutgoingRideRequests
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