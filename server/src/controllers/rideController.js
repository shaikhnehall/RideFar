const crypto = require("crypto");
const pool = require("../config/db");

// ============================================================
// CREATE RIDE
// ============================================================

const createRide = async (req, res) => {
  try {
    const {
      name,
      startAddress,
      destinationAddress,
      startLatitude,
      startLongitude,
      destinationLatitude,
      destinationLongitude,
      plannedStartTime,
      maxRiders,
    } = req.body;

    if (
      !name ||
      !startAddress ||
      !destinationAddress ||
      startLatitude === undefined ||
      startLongitude === undefined ||
      destinationLatitude === undefined ||
      destinationLongitude === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "All ride location fields are required",
      });
    }

    const startLat = Number(startLatitude);
    const startLng = Number(startLongitude);
    const destinationLat = Number(destinationLatitude);
    const destinationLng = Number(destinationLongitude);

    if (
      !Number.isFinite(startLat) ||
      !Number.isFinite(startLng) ||
      !Number.isFinite(destinationLat) ||
      !Number.isFinite(destinationLng)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid coordinates",
      });
    }

    if (
      startLat < -90 ||
      startLat > 90 ||
      startLng < -180 ||
      startLng > 180 ||
      destinationLat < -90 ||
      destinationLat > 90 ||
      destinationLng < -180 ||
      destinationLng > 180
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid coordinates",
      });
    }

    const joinCode = crypto
      .randomBytes(4)
      .toString("hex")
      .toUpperCase();

    const result = await pool.query(
      `
      INSERT INTO rides (
        creator_id,
        name,
        start_address,
        destination_address,
        start_location,
        destination_location,
        planned_start_time,
        max_riders,
        join_code,
        status
      )
      VALUES (
        $1,
        $2,
        $3,
        $4,
        ST_SetSRID(
          ST_MakePoint($5, $6),
          4326
        )::geography,
        ST_SetSRID(
          ST_MakePoint($7, $8),
          4326
        )::geography,
        $9,
        $10,
        $11,
        'CREATED'
      )
      RETURNING
        id,
        creator_id,
        name,
        start_address,
        destination_address,
        planned_start_time,
        max_riders,
        join_code,
        status,
        created_at
      `,
      [
        req.user.userId,
        name,
        startAddress,
        destinationAddress,
        startLng,
        startLat,
        destinationLng,
        destinationLat,
        plannedStartTime || null,
        maxRiders || null,
        joinCode,
      ]
    );

    const ride = result.rows[0];

    await pool.query(
      `
      INSERT INTO ride_members (
        ride_id,
        user_id,
        role,
        status
      )
      VALUES (
        $1,
        $2,
        'LEADER',
        'JOINED'
      )
      `,
      [
        ride.id,
        req.user.userId,
      ]
    );

    res.status(201).json({
      success: true,
      message: "Ride created successfully",

      ride: {
        ...ride,

        rideId: ride.id,
        userId: req.user.userId,
        role: "LEADER",
        joinCode: ride.join_code,
      },
    });
  } catch (error) {
    console.error("Create ride error:", error);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ============================================================
// GET RIDE BY ID
// ============================================================

const getRide = async (req, res) => {
  try {
    const { id } = req.params;

    const result = await pool.query(
      `
      SELECT
        r.id,
        r.name,
        r.start_address,
        r.destination_address,

        ST_Y(
          r.start_location::geometry
        ) AS start_latitude,

        ST_X(
          r.start_location::geometry
        ) AS start_longitude,

        ST_Y(
          r.destination_location::geometry
        ) AS destination_latitude,

        ST_X(
          r.destination_location::geometry
        ) AS destination_longitude,

        r.planned_start_time,
        r.actual_start_time,
        r.actual_end_time,
        r.max_riders,
        r.join_code,
        r.status,
        r.created_at,

        u.id AS creator_id,
        u.name AS creator_name

      FROM rides r

      JOIN users u
        ON u.id = r.creator_id

      JOIN ride_members rm
        ON rm.ride_id = r.id
        AND rm.user_id = $2

      WHERE r.id = $1
        AND rm.status IN (
          'JOINED',
          'READY',
          'RIDING',
          'PAUSED'
        )
      `,
      [
        id,
        req.user.userId,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Ride not found",
      });
    }

    res.json({
      success: true,
      ride: result.rows[0],
    });
  } catch (error) {
    console.error("Get ride error:", error);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ============================================================
// GET MY RIDES / HISTORY
// ============================================================

const getMyRides = async (req, res) => {
  try {
    const result = await pool.query(
      `
      SELECT
        r.id,
        r.creator_id,

        r.name,

        r.start_address,
        r.destination_address,

        ST_Y(
          r.start_location::geometry
        ) AS start_latitude,

        ST_X(
          r.start_location::geometry
        ) AS start_longitude,

        ST_Y(
          r.destination_location::geometry
        ) AS destination_latitude,

        ST_X(
          r.destination_location::geometry
        ) AS destination_longitude,

        r.planned_start_time,
        r.actual_start_time,
        r.actual_end_time,

        r.max_riders,
        r.join_code,
        r.status,
        r.created_at,

        rm.id AS membership_id,
        rm.role,
        rm.status AS membership_status,
        rm.joined_at,
        rm.left_at,

        CASE
          WHEN r.creator_id = $1
            THEN true
          ELSE false
        END AS created_by_me,

        CASE
          WHEN r.creator_id = $1
            THEN 'CREATED'
          ELSE 'JOINED'
        END AS history_type

      FROM ride_members rm

      JOIN rides r
        ON r.id = rm.ride_id

      WHERE rm.user_id = $1

      ORDER BY
        r.created_at DESC,
        rm.joined_at DESC
      `,
      [req.user.userId]
    );

    res.status(200).json({
      success: true,
      rides: result.rows,
    });
  } catch (error) {
    console.error("Get my rides error:", error);

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ============================================================
// CLEAR MY RIDE HISTORY
// ============================================================

const clearMyRideHistory = async (req, res) => {
  try {
    const result = await pool.query(
      `
      DELETE FROM ride_members
      WHERE user_id = $1
        AND (
          status IN (
            'LEFT',
            'FINISHED'
          )
          OR ride_id IN (
            SELECT id
            FROM rides
            WHERE status IN (
              'COMPLETED',
              'CANCELLED'
            )
          )
        )
      `,
      [req.user.userId]
    );

    return res.status(200).json({
      success: true,
      message: "Ride history cleared.",
      deletedCount:
        result.rowCount || 0,
    });
  } catch (error) {
    console.error(
      "Clear ride history error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Unable to clear ride history.",
    });
  }
};

// ============================================================
// JOIN RIDE
//
// ACCEPTS BOTH:
//
// 1. Ride UUID
// 2. Join Code
//
// Example:
//
// 924ad213-7cc4-42d9-b102-e84c51429fbc
//
// OR
//
// A7F3C921
// ============================================================

const joinRide = async (req, res) => {
  try {
    const { rideId, joinCode } = req.body;

    const input = String(
      rideId || joinCode || ""
    ).trim();

    if (!input) {
      return res.status(400).json({
        success: false,
        message: "Ride ID or join code is required",
      });
    }

    console.log(
      "JOIN RIDE REQUEST:",
      input
    );

    // ========================================================
    // FIND RIDE BY UUID OR JOIN CODE
    // ========================================================

    const rideResult = await pool.query(
      `
      SELECT
        id,
        creator_id,
        name,
        start_address,
        destination_address,

        ST_Y(
          start_location::geometry
        ) AS start_latitude,

        ST_X(
          start_location::geometry
        ) AS start_longitude,

        ST_Y(
          destination_location::geometry
        ) AS destination_latitude,

        ST_X(
          destination_location::geometry
        ) AS destination_longitude,

        planned_start_time,
        actual_start_time,
        actual_end_time,

        max_riders,
        join_code,
        status,
        created_at

      FROM rides

      WHERE
        id::text = $1
        OR UPPER(join_code) = UPPER($1)

      LIMIT 1
      `,
      [input]
    );

    if (rideResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message:
          "Ride not found. Enter a valid Ride ID or Join Code.",
      });
    }

    const ride = rideResult.rows[0];

    console.log(
      "Ride found:",
      ride.id
    );

    // ========================================================
    // CHECK RIDE STATUS
    // ========================================================

    if (
      ride.status === "COMPLETED" ||
      ride.status === "CANCELLED"
    ) {
      return res.status(400).json({
        success: false,
        message:
          "This ride is no longer available",
      });
    }

    // ========================================================
    // CHECK EXISTING MEMBER
    // ========================================================

    const existingMember =
      await pool.query(
        `
        SELECT
          id,
          role,
          status
        FROM ride_members
        WHERE ride_id = $1
        AND user_id = $2
        `,
        [
          ride.id,
          req.user.userId,
        ]
      );

    if (
      existingMember.rows.length > 0
    ) {
      const existing =
        existingMember.rows[0];

      return res.status(200).json({
        success: true,
        message:
          "You are already a member of this ride",

        ride: {
          ...ride,

          rideId: ride.id,
          userId: req.user.userId,
          role: existing.role,
          joinCode: ride.join_code,
        },

        membership: existing,
      });
    }

    // ========================================================
    // CHECK MAX RIDERS
    // ========================================================

    const countResult =
      await pool.query(
        `
        SELECT
          COUNT(*)::INTEGER AS rider_count
        FROM ride_members
        WHERE ride_id = $1
        AND status NOT IN (
          'LEFT',
          'FINISHED'
        )
        `,
        [ride.id]
      );

    const riderCount =
      countResult.rows[0].rider_count;

    if (
      ride.max_riders !== null &&
      riderCount >= ride.max_riders
    ) {
      return res.status(400).json({
        success: false,
        message: "Ride is full",
      });
    }

    // ========================================================
    // CREATE MEMBERSHIP
    // ========================================================

    const memberResult =
      await pool.query(
        `
        INSERT INTO ride_members (
          ride_id,
          user_id,
          role,
          status
        )
        VALUES (
          $1,
          $2,
          'RIDER',
          'JOINED'
        )
        RETURNING
          id,
          ride_id,
          user_id,
          role,
          status,
          joined_at
        `,
        [
          ride.id,
          req.user.userId,
        ]
      );

    const membership =
      memberResult.rows[0];

    // ========================================================
    // RETURN COMPLETE RIDE
    // ========================================================

    res.status(201).json({
      success: true,
      message:
        "Joined ride successfully",

      ride: {
        ...ride,

        rideId: ride.id,
        userId: req.user.userId,
        role: membership.role,
        joinCode: ride.join_code,
      },

      membership,
    });
  } catch (error) {
    console.error(
      "Join ride error:",
      error
    );

    res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
};

// ============================================================
// EXPORT
// ============================================================

module.exports = {
  createRide,
  getRide,
  getMyRides,
  clearMyRideHistory,
  joinRide,
};