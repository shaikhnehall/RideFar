const pool = require("../config/db");

const assignVehicle = async (req, res) => {
  try {
    const { rideId } = req.params;
    const { vehicleId } = req.body;

    if (!vehicleId) {
      return res.status(400).json({
        success: false,
        message: "Vehicle ID is required"
      });
    }

    // Check vehicle belongs to current user
    const vehicleResult = await pool.query(
      `
      SELECT id
      FROM vehicles
      WHERE id = $1
      AND user_id = $2
      `,
      [vehicleId, req.user.userId]
    );

    if (vehicleResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Vehicle not found or does not belong to you"
      });
    }

    // Check ride membership
    const memberResult = await pool.query(
      `
      SELECT id
      FROM ride_members
      WHERE ride_id = $1
      AND user_id = $2
      `,
      [rideId, req.user.userId]
    );

    if (memberResult.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: "You are not a member of this ride"
      });
    }

    // Assign vehicle
    const result = await pool.query(
      `
      UPDATE ride_members
      SET vehicle_id = $1
      WHERE ride_id = $2
      AND user_id = $3
      RETURNING
        id,
        ride_id,
        user_id,
        vehicle_id,
        role,
        status
      `,
      [
        vehicleId,
        rideId,
        req.user.userId
      ]
    );

    res.json({
      success: true,
      message: "Vehicle assigned to ride",
      membership: result.rows[0]
    });

  } catch (error) {
    console.error("Assign vehicle error:", error);

    res.status(500).json({
      success: false,
      message: "Server error"
    });
  }
};

module.exports = {
  assignVehicle
};