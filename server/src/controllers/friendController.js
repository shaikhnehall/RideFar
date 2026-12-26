const pool = require("../config/db");

// ============================================================
// SEND FRIEND REQUEST
// ============================================================

const sendFriendRequest = async (req, res) => {
  try {
    const senderId = req.user.userId;
    const receiverId = String(
      req.body?.userId || ""
    ).trim();

    if (!receiverId) {
      return res.status(400).json({
        success: false,
        message: "User ID is required.",
      });
    }

    if (senderId === receiverId) {
      return res.status(400).json({
        success: false,
        message: "You cannot add yourself as a friend.",
      });
    }

    const receiverResult = await pool.query(
      `
      SELECT
        id,
        name,
        phone,
        email
      FROM users
      WHERE id = $1
        AND is_active = true
      LIMIT 1
      `,
      [receiverId]
    );

    if (receiverResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    // ----------------------------------------------------------
    // CHECK EXISTING ACCEPTED FRIENDSHIP
    // ----------------------------------------------------------

    const acceptedResult = await pool.query(
      `
      SELECT id
      FROM friend_requests
      WHERE status = 'ACCEPTED'
        AND (
          (sender_id = $1 AND receiver_id = $2)
          OR
          (sender_id = $2 AND receiver_id = $1)
        )
      LIMIT 1
      `,
      [senderId, receiverId]
    );

    if (acceptedResult.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: "You are already friends with this user.",
      });
    }

    // ----------------------------------------------------------
    // CHECK PENDING REQUEST
    // ----------------------------------------------------------

    const pendingResult = await pool.query(
      `
      SELECT
        id,
        sender_id,
        receiver_id
      FROM friend_requests
      WHERE status = 'PENDING'
        AND (
          (sender_id = $1 AND receiver_id = $2)
          OR
          (sender_id = $2 AND receiver_id = $1)
        )
      LIMIT 1
      `,
      [senderId, receiverId]
    );

    if (pendingResult.rows.length > 0) {
      const request = pendingResult.rows[0];

      if (request.sender_id === senderId) {
        return res.status(409).json({
          success: false,
          message: "Friend request already sent.",
        });
      }

      return res.status(409).json({
        success: false,
        message:
          "This user has already sent you a friend request. Check your requests.",
      });
    }

    // ----------------------------------------------------------
    // CREATE REQUEST
    // ----------------------------------------------------------

    const result = await pool.query(
      `
      INSERT INTO friend_requests
      (
        sender_id,
        receiver_id,
        status
      )
      VALUES
      (
        $1,
        $2,
        'PENDING'
      )
      RETURNING
        id,
        sender_id,
        receiver_id,
        status,
        created_at
      `,
      [senderId, receiverId]
    );

    return res.status(201).json({
      success: true,
      message: "Friend request sent.",
      request: result.rows[0],
      user: receiverResult.rows[0],
    });
  } catch (error) {
    console.error(
      "SEND FRIEND REQUEST ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to send friend request.",
    });
  }
};

// ============================================================
// GET FRIEND DATA
// ============================================================

const getFriends = async (req, res) => {
  try {
    const userId = req.user.userId;

    // ----------------------------------------------------------
    // FRIENDS
    // ----------------------------------------------------------

    const friendsResult = await pool.query(
      `
      SELECT
        fr.id AS friendship_id,

        CASE
          WHEN fr.sender_id = $1
            THEN receiver.id
          ELSE sender.id
        END AS id,

        CASE
          WHEN fr.sender_id = $1
            THEN receiver.name
          ELSE sender.name
        END AS name,

        CASE
          WHEN fr.sender_id = $1
            THEN receiver.phone
          ELSE sender.phone
        END AS phone,

        CASE
          WHEN fr.sender_id = $1
            THEN receiver.email
          ELSE sender.email
        END AS email,

        fr.created_at AS friends_since

      FROM friend_requests fr

      JOIN users sender
        ON sender.id = fr.sender_id

      JOIN users receiver
        ON receiver.id = fr.receiver_id

      WHERE fr.status = 'ACCEPTED'
        AND (
          fr.sender_id = $1
          OR fr.receiver_id = $1
        )

      ORDER BY fr.created_at DESC
      `,
      [userId]
    );

    // ----------------------------------------------------------
    // INCOMING REQUESTS
    // ----------------------------------------------------------

    const incomingResult = await pool.query(
      `
      SELECT
        fr.id,
        fr.sender_id,
        sender.name,
        sender.phone,
        sender.email,
        fr.created_at

      FROM friend_requests fr

      JOIN users sender
        ON sender.id = fr.sender_id

      WHERE fr.receiver_id = $1
        AND fr.status = 'PENDING'

      ORDER BY fr.created_at DESC
      `,
      [userId]
    );

    // ----------------------------------------------------------
    // OUTGOING REQUESTS
    // ----------------------------------------------------------

    const outgoingResult = await pool.query(
      `
      SELECT
        fr.id,
        fr.receiver_id,
        receiver.name,
        receiver.phone,
        receiver.email,
        fr.created_at

      FROM friend_requests fr

      JOIN users receiver
        ON receiver.id = fr.receiver_id

      WHERE fr.sender_id = $1
        AND fr.status = 'PENDING'

      ORDER BY fr.created_at DESC
      `,
      [userId]
    );

    return res.json({
      success: true,
      friends: friendsResult.rows,
      incomingRequests: incomingResult.rows,
      outgoingRequests: outgoingResult.rows,
    });
  } catch (error) {
    console.error(
      "GET FRIENDS ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to load friends.",
    });
  }
};

// ============================================================
// RESPOND TO FRIEND REQUEST
// ============================================================

const respondToFriendRequest = async (
  req,
  res
) => {
  const client = await pool.connect();

  try {
    const userId = req.user.userId;
    const requestId = String(
      req.params.id || ""
    ).trim();

    const action = String(
      req.body?.action || ""
    )
      .trim()
      .toUpperCase();

    if (!requestId) {
      return res.status(400).json({
        success: false,
        message: "Request ID is required.",
      });
    }

    if (
      action !== "ACCEPT" &&
      action !== "REJECT"
    ) {
      return res.status(400).json({
        success: false,
        message: "Action must be ACCEPT or REJECT.",
      });
    }

    await client.query("BEGIN");

    const requestResult = await client.query(
      `
      SELECT
        id,
        sender_id,
        receiver_id,
        status
      FROM friend_requests
      WHERE id = $1
        AND receiver_id = $2
      FOR UPDATE
      `,
      [requestId, userId]
    );

    if (requestResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Friend request not found.",
      });
    }

    const request = requestResult.rows[0];

    if (request.status !== "PENDING") {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: "This friend request has already been handled.",
      });
    }

    const newStatus =
      action === "ACCEPT"
        ? "ACCEPTED"
        : "REJECTED";

    await client.query(
      `
      UPDATE friend_requests
      SET
        status = $1,
        responded_at = NOW()
      WHERE id = $2
      `,
      [newStatus, requestId]
    );

    await client.query("COMMIT");

    return res.json({
      success: true,
      message:
        action === "ACCEPT"
          ? "Friend request accepted."
          : "Friend request rejected.",
      status: newStatus,
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}

    console.error(
      "RESPOND FRIEND REQUEST ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to respond to friend request.",
    });
  } finally {
    client.release();
  }
};

// ============================================================
// REMOVE ACCEPTED FRIEND
// ============================================================

const removeFriend = async (req, res) => {
  try {
    const userId = req.user.userId;
    const friendshipId = String(
      req.params.id || ""
    ).trim();

    if (!friendshipId) {
      return res.status(400).json({
        success: false,
        message:
          "Friendship ID is required.",
      });
    }

    const result = await pool.query(
      `
      DELETE FROM friend_requests
      WHERE id = $1
        AND status = 'ACCEPTED'
        AND (
          sender_id = $2
          OR receiver_id = $2
        )
      RETURNING id
      `,
      [
        friendshipId,
        userId,
      ]
    );

    if (
      result.rows.length === 0
    ) {
      return res.status(404).json({
        success: false,
        message:
          "Friend not found.",
      });
    }

    return res.json({
      success: true,
      message:
        "Friend removed.",
    });
  } catch (error) {
    console.error(
      "REMOVE FRIEND ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to remove friend.",
    });
  }
};

// ============================================================
// SEND RIDE REQUEST
// ============================================================

const sendRideRequest = async (
  req,
  res
) => {
  try {
    const senderId = req.user.userId;

    const rideId = String(
      req.body?.rideId || ""
    ).trim();

    const receiverId = String(
      req.body?.friendId || ""
    ).trim();

    if (!rideId || !receiverId) {
      return res.status(400).json({
        success: false,
        message: "Ride ID and friend ID are required.",
      });
    }

    if (senderId === receiverId) {
      return res.status(400).json({
        success: false,
        message: "You cannot send a ride request to yourself.",
      });
    }

    // ----------------------------------------------------------
    // CHECK FRIENDSHIP
    // ----------------------------------------------------------

    const friendshipResult = await pool.query(
      `
      SELECT id
      FROM friend_requests
      WHERE status = 'ACCEPTED'
        AND (
          (sender_id = $1 AND receiver_id = $2)
          OR
          (sender_id = $2 AND receiver_id = $1)
        )
      LIMIT 1
      `,
      [senderId, receiverId]
    );

    if (friendshipResult.rows.length === 0) {
      return res.status(403).json({
        success: false,
        message: "You can only send ride requests to friends.",
      });
    }

    // ----------------------------------------------------------
    // CHECK SENDER RIDE MEMBERSHIP
    // ----------------------------------------------------------

    const membershipResult =
      await pool.query(
        `
        SELECT role, status
        FROM ride_members
        WHERE ride_id = $1
          AND user_id = $2
        LIMIT 1
        `,
        [
          rideId,
          senderId,
        ]
      );

    if (
      membershipResult.rows.length === 0 ||
      membershipResult.rows[0]
        .status !== "JOINED"
    ) {
      return res.status(403).json({
        success: false,
        message:
          "You must be an active member of this ride.",
      });
    }

    // ----------------------------------------------------------
    // CHECK RIDE
    // ----------------------------------------------------------

    const rideResult = await pool.query(
      `
      SELECT
        id,
        name,
        join_code,
        status,
        creator_id
      FROM rides
      WHERE id = $1
      LIMIT 1
      `,
      [rideId]
    );

    if (rideResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Ride not found.",
      });
    }

    const ride = rideResult.rows[0];

    if (
      ["COMPLETED", "CANCELLED"].includes(
        String(ride.status).toUpperCase()
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "This ride is no longer active.",
      });
    }

    // ----------------------------------------------------------
    // CHECK EXISTING PENDING REQUEST
    // ----------------------------------------------------------

    const existingResult = await pool.query(
      `
      SELECT id
      FROM ride_requests
      WHERE ride_id = $1
        AND sender_id = $2
        AND receiver_id = $3
        AND status = 'PENDING'
      LIMIT 1
      `,
      [
        rideId,
        senderId,
        receiverId,
      ]
    );

    if (existingResult.rows.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Ride request already sent.",
      });
    }

    // ----------------------------------------------------------
    // CREATE
    // ----------------------------------------------------------

    const result = await pool.query(
      `
      INSERT INTO ride_requests
      (
        ride_id,
        sender_id,
        receiver_id,
        status
      )
      VALUES
      (
        $1,
        $2,
        $3,
        'PENDING'
      )
      RETURNING
        id,
        ride_id,
        sender_id,
        receiver_id,
        status,
        created_at
      `,
      [
        rideId,
        senderId,
        receiverId,
      ]
    );

    return res.status(201).json({
      success: true,
      message: "Ride request sent.",
      request: result.rows[0],
      ride,
    });
  } catch (error) {
    console.error(
      "SEND RIDE REQUEST ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to send ride request.",
    });
  }
};

// ============================================================
// GET RIDE REQUESTS
// ============================================================

const getRideRequests = async (
  req,
  res
) => {
  try {
    const userId = req.user.userId;

    const incomingResult = await pool.query(
      `
      SELECT
        rr.id,
        rr.ride_id,
        rr.sender_id,
        sender.name AS sender_name,
        sender.phone AS sender_phone,
        r.name AS ride_name,
        r.join_code,
        r.status AS ride_status,
        rr.created_at

      FROM ride_requests rr

      JOIN users sender
        ON sender.id = rr.sender_id

      JOIN rides r
        ON r.id = rr.ride_id

      WHERE rr.receiver_id = $1
        AND rr.status = 'PENDING'

      ORDER BY rr.created_at DESC
      `,
      [userId]
    );

    const outgoingResult = await pool.query(
      `
      SELECT
        rr.id,
        rr.ride_id,
        rr.receiver_id,
        receiver.name AS receiver_name,
        r.name AS ride_name,
        r.join_code,
        rr.status,
        rr.created_at

      FROM ride_requests rr

      JOIN users receiver
        ON receiver.id = rr.receiver_id

      JOIN rides r
        ON r.id = rr.ride_id

      WHERE rr.sender_id = $1
        AND rr.status = 'PENDING'

      ORDER BY rr.created_at DESC
      `,
      [userId]
    );

    return res.json({
      success: true,
      incomingRequests: incomingResult.rows,
      outgoingRequests: outgoingResult.rows,
    });
  } catch (error) {
    console.error(
      "GET RIDE REQUESTS ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to load ride requests.",
    });
  }
};

// ============================================================
// CLEAR OUTGOING PENDING RIDE REQUESTS
// ============================================================

const clearOutgoingRideRequests = async (
  req,
  res
) => {
  try {
    const result = await pool.query(
      `
      DELETE FROM ride_requests
      WHERE sender_id = $1
        AND status = 'PENDING'
      `,
      [
        req.user.userId,
      ]
    );

    return res.json({
      success: true,
      message:
        "Sent ride request history cleared.",
      deletedCount:
        result.rowCount || 0,
    });
  } catch (error) {
    console.error(
      "CLEAR OUTGOING RIDE REQUESTS ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Failed to clear sent ride requests.",
    });
  }
};

// ============================================================
// RESPOND TO RIDE REQUEST
// ============================================================

const respondToRideRequest = async (
  req,
  res
) => {
  const client = await pool.connect();

  try {
    const userId = req.user.userId;

    const requestId = String(
      req.params.id || ""
    ).trim();

    const action = String(
      req.body?.action || ""
    )
      .trim()
      .toUpperCase();

    if (!requestId) {
      return res.status(400).json({
        success: false,
        message: "Request ID is required.",
      });
    }

    if (
      action !== "ACCEPT" &&
      action !== "REJECT"
    ) {
      return res.status(400).json({
        success: false,
        message: "Action must be ACCEPT or REJECT.",
      });
    }

    await client.query("BEGIN");

    const requestResult = await client.query(
      `
      SELECT
        rr.id,
        rr.ride_id,
        rr.sender_id,
        rr.receiver_id,
        rr.status,

        r.name,
        r.join_code,
        r.start_address,
        r.destination_address,
        r.start_location,
        r.destination_location,
        r.route_geometry,
        r.via_locations,
        r.max_riders,
        r.status AS ride_status

      FROM ride_requests rr

      JOIN rides r
        ON r.id = rr.ride_id

      WHERE rr.id = $1
        AND rr.receiver_id = $2

      FOR UPDATE
      `,
      [requestId, userId]
    );

    if (requestResult.rows.length === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Ride request not found.",
      });
    }

    const request = requestResult.rows[0];

    if (request.status !== "PENDING") {
      await client.query("ROLLBACK");

      return res.status(409).json({
        success: false,
        message: "This ride request has already been handled.",
      });
    }

    if (
      [
        "COMPLETED",
        "CANCELLED",
      ].includes(
        String(
          request.ride_status
        ).toUpperCase()
      )
    ) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message:
          "This ride is no longer active.",
      });
    }

    // ----------------------------------------------------------
    // REJECT
    // ----------------------------------------------------------

    if (action === "REJECT") {
      await client.query(
        `
        UPDATE ride_requests
        SET
          status = 'REJECTED',
          responded_at = NOW()
        WHERE id = $1
        `,
        [requestId]
      );

      await client.query("COMMIT");

      return res.json({
        success: true,
        message: "Ride request rejected.",
      });
    }

    // ----------------------------------------------------------
    // CHECK EXISTING RIDE MEMBER
    // ----------------------------------------------------------

    const memberResult = await client.query(
      `
      SELECT
        id,
        role,
        status
      FROM ride_members
      WHERE ride_id = $1
        AND user_id = $2
      LIMIT 1
      `,
      [
        request.ride_id,
        userId,
      ]
    );

    let member;

    if (memberResult.rows.length > 0) {
      member = memberResult.rows[0];

      if (member.status === "LEFT") {
        const updatedMember =
          await client.query(
            `
            UPDATE ride_members
            SET
              status = 'JOINED',
              joined_at = NOW(),
              left_at = NULL
            WHERE id = $1
            RETURNING
              id,
              role,
              status
            `,
            [member.id]
          );

        member =
          updatedMember.rows[0];
      }
    } else {
      const countResult =
        await client.query(
          `
          SELECT
            COUNT(*)::INTEGER
              AS rider_count
          FROM ride_members
          WHERE ride_id = $1
            AND status NOT IN (
              'LEFT',
              'FINISHED'
            )
          `,
          [
            request.ride_id,
          ]
        );

      const riderCount =
        countResult.rows[0]
          .rider_count;

      if (
        request.max_riders !== null &&
        riderCount >=
          request.max_riders
      ) {
        await client.query(
          "ROLLBACK"
        );

        return res.status(400).json({
          success: false,
          message:
            "Ride is full.",
        });
      }

      const newMemberResult =
        await client.query(
          `
          INSERT INTO ride_members
          (
            ride_id,
            user_id,
            role,
            status
          )
          VALUES
          (
            $1,
            $2,
            'RIDER',
            'JOINED'
          )
          RETURNING
            id,
            role,
            status
          `,
          [
            request.ride_id,
            userId,
          ]
        );

      member =
        newMemberResult.rows[0];
    }

    // ----------------------------------------------------------
    // ACCEPT REQUEST
    // ----------------------------------------------------------

    await client.query(
      `
      UPDATE ride_requests
      SET
        status = 'ACCEPTED',
        responded_at = NOW()
      WHERE id = $1
      `,
      [requestId]
    );

    await client.query("COMMIT");

    return res.json({
      success: true,
      message: "Ride request accepted.",

      ride: {
        rideId: request.ride_id,
        userId,
        role: member.role,
        name: request.name,
        joinCode: request.join_code,
        join_code: request.join_code,
        startAddress:
          request.start_address,
        destinationAddress:
          request.destination_address,
        startLocation:
          request.start_location,
        destinationLocation:
          request.destination_location,
        routeGeometry:
          request.route_geometry,
        viaLocations:
          request.via_locations,
        rideStatus:
          request.ride_status,
      },
    });
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}

    console.error(
      "RESPOND RIDE REQUEST ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to respond to ride request.",
    });
  } finally {
    client.release();
  }
};

module.exports = {
  sendFriendRequest,
  getFriends,
  respondToFriendRequest,
  removeFriend,
  sendRideRequest,
  getRideRequests,
  clearOutgoingRideRequests,
  respondToRideRequest,
};