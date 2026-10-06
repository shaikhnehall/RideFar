const express = require("express");

const {
  assignVehicle
} = require("../controllers/rideMemberController");

const authenticate = require("../middleware/authMiddleware");

const router = express.Router();

router.patch(
  "/:rideId/vehicle",
  authenticate,
  assignVehicle
);

module.exports = router;