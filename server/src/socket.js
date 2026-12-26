const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const pool = require("./config/db");
const callService = require("./services/callService");

const allowedOrigins = [
  "http://localhost:5173",
  "http://192.168.0.202:5173",
  process.env.CLIENT_URLS,
  process.env.CLIENT_URL,
  process.env.FRONTEND_URL,
]
  .flatMap((url) => (url ? url.split(",") : []))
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

async function isAuthorizedCallParticipant(
  callerId,
  receiverId
) {
  const result =
    await pool.query(
      `
      SELECT
        EXISTS (
          SELECT 1
          FROM friend_requests
          WHERE status = 'ACCEPTED'
            AND (
              (
                sender_id = $1
                AND receiver_id = $2
              )
              OR
              (
                sender_id = $2
                AND receiver_id = $1
              )
            )
        )
        OR
        EXISTS (
          SELECT 1
          FROM ride_members caller_member
          JOIN ride_members receiver_member
            ON receiver_member.ride_id =
              caller_member.ride_id
          WHERE caller_member.user_id = $1
            AND receiver_member.user_id = $2
            AND caller_member.status = 'JOINED'
            AND receiver_member.status = 'JOINED'
        ) AS authorized
      `,
      [
        callerId,
        receiverId,
      ]
    );

  return (
    result.rows[0]
      ?.authorized === true
  );
}

// ============================================================
// ALLOWED RIDER ACTIONS
// ============================================================

const ALLOWED_ACTIONS = [
  "BREAK",
  "REFUEL",
  "PROBLEM",
  "EMERGENCY",
];

// ============================================================
// STATIONARY RIDER SETTINGS
// ============================================================

// Rider must remain effectively stationary for 5 minutes
// before the leader receives the first notification.

const STATIONARY_LEADER_THRESHOLD =
  5 * 60 * 1000;

// Rider must remain effectively stationary for 10 minutes
// before everybody receives the notification.

const STATIONARY_ALL_RIDERS_THRESHOLD =
  10 * 60 * 1000;

// GPS jitter below this distance is treated as stationary.
//
// 30 meters prevents normal GPS drift from resetting the
// stationary timer.

const STATIONARY_MOVEMENT_THRESHOLD_KM =
  0.03;

// How frequently the server checks stationary riders.

const STATIONARY_CHECK_INTERVAL =
  10 * 1000;

// ============================================================
// IN-MEMORY STATIONARY TRACKING
// ============================================================

/*
  Structure:

  stationaryRiders = {
    "rideId:userId": {
      rideId,
      userId,

      latitude,
      longitude,

      accuracy,
      speed,
      heading,

      name,
      phone,
      role,

      lastMovementAt,

      leaderAlertSent,
      allRidersAlertSent
    }
  }
*/

const stationaryRiders =
  new Map();

// ============================================================
// OSRM ROAD ROUTE
// ============================================================

async function getRoadRoute(points) {
  if (
    !Array.isArray(points) ||
    points.length < 2
  ) {
    return null;
  }

  try {
    const coordinates =
      points
        .map((point) => {
          return `${point.longitude},${point.latitude}`;
        })
        .join(";");

    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${coordinates}` +
      `?overview=full&geometries=geojson&steps=false&alternatives=false`;

    console.log(
      "================================="
    );

    console.log(
      "REQUESTING ROAD ROUTE FROM OSRM"
    );

    console.log(
      "OSRM URL:",
      url
    );

    console.log(
      "================================="
    );

    const response =
      await fetch(url);

    if (!response.ok) {
      throw new Error(
        `OSRM HTTP ${response.status}`
      );
    }

    const data =
      await response.json();

    if (
      data.code !== "Ok"
    ) {
      throw new Error(
        `OSRM returned ${data.code}`
      );
    }

    if (
      !data.routes ||
      data.routes.length === 0
    ) {
      throw new Error(
        "OSRM returned no routes"
      );
    }

    const route =
      data.routes[0];

    if (
      !route.geometry ||
      route.geometry.type !==
        "LineString" ||
      !Array.isArray(
        route.geometry.coordinates
      )
    ) {
      throw new Error(
        "Invalid route geometry returned by OSRM"
      );
    }

    console.log(
      "Road route calculated successfully."
    );

    console.log(
      "Route points:",
      route.geometry.coordinates.length
    );

    console.log(
      "Distance:",
      (
        route.distance / 1000
      ).toFixed(2),
      "km"
    );

    console.log(
      "Duration:",
      (
        route.duration / 3600
      ).toFixed(2),
      "hours"
    );

    return {
      geometry:
        route.geometry,

      distance:
        route.distance,

      duration:
        route.duration,
    };
  } catch (error) {
    console.error(
      "OSRM ROUTE ERROR:",
      error
    );

    return null;
  }
}

// ============================================================
// VALIDATE COORDINATE
// ============================================================

function isValidCoordinate(
  latitude,
  longitude
) {
  const lat =
    Number(latitude);

  const lng =
    Number(longitude);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return false;
  }

  if (
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return false;
  }

  return true;
}

// ============================================================
// HAVERSINE DISTANCE
// ============================================================

function haversineDistanceKm(
  lat1,
  lon1,
  lat2,
  lon2
) {
  const R = 6371;

  const dLat =
    ((lat2 - lat1) *
      Math.PI) /
    180;

  const dLon =
    ((lon2 - lon1) *
      Math.PI) /
    180;

  const a =
    Math.sin(dLat / 2) **
      2 +
    Math.cos(
      (lat1 * Math.PI) /
        180
    ) *
      Math.cos(
        (lat2 * Math.PI) /
          180
      ) *
      Math.sin(dLon / 2) **
        2;

  return (
    R *
    2 *
    Math.atan2(
      Math.sqrt(a),
      Math.sqrt(1 - a)
    )
  );
}

// ============================================================
// NORMALIZE VIA LOCATIONS
// ============================================================

function normalizeViaLocations(
  data
) {
  const rawVia =
    data?.viaLocations ||
    data?.via_locations ||
    data?.viaDestinations ||
    data?.via_destinations ||
    [];

  if (
    !Array.isArray(rawVia)
  ) {
    return [];
  }

  const viaLocations = [];

  for (
    const via of rawVia
  ) {
    const latitude =
      Number(
        via?.latitude ??
          via?.lat
      );

    const longitude =
      Number(
        via?.longitude ??
          via?.lng ??
          via?.lon
      );

    if (
      !isValidCoordinate(
        latitude,
        longitude
      )
    ) {
      console.warn(
        "Ignoring invalid via location:",
        via
      );

      continue;
    }

    viaLocations.push({
      latitude,
      longitude,

      address:
        via?.address ||
        via?.name ||
        null,

      name:
        via?.name ||
        via?.address ||
        "Via location",
    });
  }

  return viaLocations;
}

// ============================================================
// STATIONARY KEY
// ============================================================

function stationaryKey(
  rideId,
  userId
) {
  return `${String(
    rideId
  )}:${String(userId)}`;
}

// ============================================================
// CLEAR STATIONARY STATE
// ============================================================

function clearStationaryState(
  rideId,
  userId,
  io,
  shouldNotify = true
) {
  const key =
    stationaryKey(
      rideId,
      userId
    );

  const existing =
    stationaryRiders.get(
      key
    );

  if (!existing) {
    return;
  }

  stationaryRiders.delete(
    key
  );

  if (
    shouldNotify &&
    io
  ) {
    io.to(
      roomName(rideId)
    ).emit(
      "rider-stationary-cleared",
      {
        rideId,
        userId,
      }
    );
  }

  console.log(
    "RIDER MOVED - STATIONARY ALERT CLEARED",
    {
      rideId,
      userId,
    }
  );
}

// ============================================================
// REGISTER / UPDATE STATIONARY STATE
// ============================================================

function updateStationaryState(
  io,
  {
    rideId,
    userId,
    latitude,
    longitude,
    accuracy,
    speed,
    heading,
    name,
    phone,
    role,
  }
) {
  const key =
    stationaryKey(
      rideId,
      userId
    );

  const now =
    Date.now();

  const existing =
    stationaryRiders.get(
      key
    );

  // ----------------------------------------------------------
  // FIRST GPS POSITION
  // ----------------------------------------------------------

  if (!existing) {
    stationaryRiders.set(
      key,
      {
        rideId,
        userId,

        latitude,
        longitude,

        accuracy,
        speed,
        heading,

        name:
          name || "Rider",

        phone:
          phone || null,

        role:
          role || "RIDER",

        lastMovementAt:
          now,

        leaderAlertSent:
          false,

        allRidersAlertSent:
          false,
      }
    );

    return;
  }

  const distanceMoved =
    haversineDistanceKm(
      existing.latitude,
      existing.longitude,
      latitude,
      longitude
    );

  // ----------------------------------------------------------
  // RIDER MOVED
  // ----------------------------------------------------------

  if (
    distanceMoved >=
    STATIONARY_MOVEMENT_THRESHOLD_KM
  ) {
    clearStationaryState(
      rideId,
      userId,
      io,
      true
    );

    // Start a completely new stationary
    // period from this GPS position.

    stationaryRiders.set(
      key,
      {
        rideId,
        userId,

        latitude,
        longitude,

        accuracy,
        speed,
        heading,

        name:
          name || "Rider",

        phone:
          phone || null,

        role:
          role || "RIDER",

        lastMovementAt:
          now,

        leaderAlertSent:
          false,

        allRidersAlertSent:
          false,
      }
    );

    return;
  }

  // ----------------------------------------------------------
  // GPS JITTER / NOT MOVING
  // ----------------------------------------------------------

  existing.latitude =
    latitude;

  existing.longitude =
    longitude;

  existing.accuracy =
    accuracy;

  existing.speed =
    speed;

  existing.heading =
    heading;

  existing.name =
    name || existing.name;

  existing.phone =
    phone ?? existing.phone;

  existing.role =
    role || existing.role;

  stationaryRiders.set(
    key,
    existing
  );
}

// ============================================================
// BUILD STATIONARY ALERT
// ============================================================

function buildStationaryAlert(
  state,
  alertLevel
) {
  const now =
    Date.now();

  const stationaryMs =
    Math.max(
      0,
      now -
        state.lastMovementAt
    );

  const stationaryMinutes =
    Math.floor(
      stationaryMs / 60000
    );

  return {
    rideId:
      state.rideId,

    userId:
      state.userId,

    name:
      state.name ||
      "Rider",

    phone:
      state.phone ||
      null,

    role:
      state.role ||
      "RIDER",

    latitude:
      state.latitude,

    longitude:
      state.longitude,

    accuracy:
      state.accuracy,

    speed:
      state.speed,

    heading:
      state.heading,

    stationaryMinutes,

    stationarySince:
      new Date(
        state.lastMovementAt
      ).toISOString(),

    alertLevel,

    recordedAt:
      new Date().toISOString(),
  };
}

// ============================================================
// CHECK STATIONARY RIDERS
// ============================================================

async function getRideLeaderId(
  rideId
) {
  const result =
    await pool.query(
      `
      SELECT user_id
      FROM ride_members
      WHERE ride_id = $1
        AND role = 'LEADER'
        AND status = 'JOINED'
      LIMIT 1
      `,
      [
        rideId,
      ]
    );

  return (
    result.rows[0]
      ?.user_id ||
    null
  );
}

async function checkStationaryRiders(
  io
) {
  const now =
    Date.now();

  for (
    const [
      key,
      state,
    ] of stationaryRiders.entries()
  ) {
    const stationaryMs =
      now -
      state.lastMovementAt;

    if (
      stationaryMs <
      STATIONARY_LEADER_THRESHOLD
    ) {
      continue;
    }

    // --------------------------------------------------------
    // 5 MINUTES
    // LEADER ONLY
    // --------------------------------------------------------

    if (
      !state.leaderAlertSent
    ) {
      const alert =
        buildStationaryAlert(
          state,
          5
        );

      const leaderId =
        await getRideLeaderId(
          state.rideId
        );

      if (leaderId) {
        io.to(
          `user:${leaderId}`
        ).emit(
          "rider-stationary",
          alert
        );
      }

      state.leaderAlertSent =
        Boolean(
          leaderId
        );

      if (leaderId) {
        stationaryRiders.set(
          key,
          state
        );
      }

      console.log(
        "5 MINUTE STATIONARY ALERT",
        alert
      );
    }

    // --------------------------------------------------------
    // 10 MINUTES
    // ALL RIDERS
    // --------------------------------------------------------

    if (
      stationaryMs >=
        STATIONARY_ALL_RIDERS_THRESHOLD &&
      !state.allRidersAlertSent
    ) {
      const alert =
        buildStationaryAlert(
          state,
          10
        );

      io.to(
        roomName(
          state.rideId
        )
      ).emit(
        "rider-stationary",
        alert
      );

      state.allRidersAlertSent =
        true;

      stationaryRiders.set(
        key,
        state
      );

      console.log(
        "10 MINUTE STATIONARY ALERT - ALL RIDERS",
        alert
      );
    }
  }
}

// ============================================================
// CLEAN RIDE STATIONARY STATES
// ============================================================

function clearRideStationaryStates(
  rideId
) {
  const prefix =
    `${String(rideId)}:`;

  for (
    const key of stationaryRiders.keys()
  ) {
    if (
      key.startsWith(prefix)
    ) {
      stationaryRiders.delete(
        key
      );
    }
  }
}

// ============================================================
// SETUP SOCKET.IO
// ============================================================

function setupSocket(
  httpServer
) {
  const io = new Server(
  httpServer,
  {
    cors: {
      origin: (origin, callback) => {
        // Allow requests without an Origin header
        if (!origin) {
          return callback(null, true);
        }

        if (allowedOrigins.includes(origin)) {
          return callback(null, true);
        }

        console.warn(
          "Socket.IO CORS blocked origin:",
          origin
        );

        return callback(
          new Error("Not allowed by CORS")
        );
      },

      methods: [
        "GET",
        "POST",
      ],

      credentials: true,
    },
  }
);

      // ==========================================================
  // SOCKET.IO JWT AUTHENTICATION
  // ==========================================================

  io.use((socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token;

      if (!token) {
        return next(
          new Error("Authentication required")
        );
      }

      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET
      );

      if (!decoded?.userId) {
        return next(
          new Error(
            "Invalid authentication token"
          )
        );
      }

      // IMPORTANT:
      // Never trust userId supplied by the client.
      // Always use the ID obtained from the verified JWT.
      socket.userId =
        String(decoded.userId);

      next();
    } catch (error) {
      console.error(
        "Socket authentication failed:",
        error.name
      );

      next(
        new Error(
          "Invalid authentication token"
        )
      );
    }
  });

  console.log(
    "Socket.IO initialized"
  );

  // ==========================================================
  // STATIONARY RIDER MONITOR
  // ==========================================================

  setInterval(
    async () => {
      try {
        await checkStationaryRiders(
          io
        );
      } catch (error) {
        console.error(
          "STATIONARY RIDER CHECK ERROR:",
          error
        );
      }
    },
    STATIONARY_CHECK_INTERVAL
  );

  io.on(
    "connection",
    (socket) => {
      console.log(
        "================================="
      );

      console.log(
        "SOCKET CONNECTED"
      );

      console.log(
        "socketId:",
        socket.id
      );

      console.log(
        "================================="
      );

            // ======================================================
      // VOICE CALLING - AUTHENTICATED USER ROOM
      // ======================================================

      const userRoom = `user:${socket.userId}`;

      socket.join(userRoom);

      console.log("USER JOINED CALL ROOM:", userRoom);


      // ======================================================
      // VOICE CALLING
      // ======================================================

      // ------------------------------------------------------
      // CALL INVITE
      // ------------------------------------------------------

      socket.on("call:invite", async (data, callback) => {
        const respond = (result) => {
          if (typeof callback === "function") {
            callback(result);
          }
        };

        try {
          const callerId = String(socket.userId);
          const receiverId = String(data?.receiverId || "").trim();

          if (!receiverId) {
            return respond({
              success: false,
              message: "Receiver ID is required.",
            });
          }

          if (callerId === receiverId) {
            return respond({
              success: false,
              message: "You cannot call yourself.",
            });
          }

          const authorized =
            await isAuthorizedCallParticipant(
              callerId,
              receiverId
            );

          if (!authorized) {
            return respond({
              success: false,
              message:
                "You can only call friends or riders from the same ride.",
            });
          }

          // Check that receiver has an authenticated socket.
          const receiverSockets = await io
            .in(`user:${receiverId}`)
            .fetchSockets();

          if (receiverSockets.length === 0) {
            socket.emit("call:unavailable", {
              receiverId,
              reason: "offline",
            });

            return respond({
              success: false,
              message: "Receiver is not online.",
            });
          }

          // Get the caller's actual name from PostgreSQL.
const callerResult = await pool.query(
  `
  SELECT name
  FROM users
  WHERE id = $1
  LIMIT 1
  `,
  [callerId]
);

const callerName =
  callerResult.rows[0]?.name || "RideFar rider";

const call = callService.createCall(
  callerId,
  receiverId
);

// Notify the receiver with caller name.
io.to(`user:${receiverId}`).emit("call:incoming", {
  callId: call.callId,
  callerId,
  callerName,
});

          // Automatically expire unanswered calls.
          callService.setCallTimeout(
            call.callId,
            (timedOutCall) => {
              const ended = callService.endCall(
                timedOutCall.callId,
                "missed"
              );

              if (!ended) return;

              const eventData = {
                callId: ended.callId,
                reason: "missed",
              };

              io.to(`user:${ended.callerId}`).emit(
                "call:ended",
                eventData
              );

              io.to(`user:${ended.receiverId}`).emit(
                "call:ended",
                eventData
              );
            }
          );

          respond({
            success: true,
            callId: call.callId,
            status: call.status,
          });
        } catch (error) {
          console.error("CALL INVITE ERROR:", error);

          respond({
            success: false,
            message: error.message || "Unable to start call.",
          });
        }
      });

      // ------------------------------------------------------
      // GROUP CALL INVITE
      // ------------------------------------------------------

      socket.on(
        "call:group-invite",
        async (data, callback) => {
          const respond = (result) => {
            if (typeof callback === "function") {
              callback(result);
            }
          };

          try {
            const callerId = String(socket.userId);
            const receiverIds = [
              ...new Set(
                (data?.receiverIds || [])
                  .map((receiverId) =>
                    String(receiverId || "").trim()
                  )
                  .filter(
                    (receiverId) =>
                      receiverId &&
                      receiverId !== callerId
                  )
              ),
            ];

            if (receiverIds.length === 0) {
              return respond({
                success: false,
                message:
                  "No joined riders are available.",
              });
            }

            if (callService.getUserCall(callerId)) {
              return respond({
                success: false,
                message:
                  "You already have an active call.",
              });
            }

            const callerResult = await pool.query(
              `
              SELECT name
              FROM users
              WHERE id = $1
              LIMIT 1
              `,
              [callerId]
            );

            const callerName =
              callerResult.rows[0]?.name ||
              "RideFar rider";
            const callIds = [];
            const failedReceiverIds = [];

            for (const receiverId of receiverIds) {
              try {
                const authorized =
                  await isAuthorizedCallParticipant(
                    callerId,
                    receiverId
                  );

                if (!authorized) {
                  failedReceiverIds.push(receiverId);
                  continue;
                }

                const receiverSockets = await io
                  .in(`user:${receiverId}`)
                  .fetchSockets();

                if (
                  receiverSockets.length === 0
                ) {
                  failedReceiverIds.push(receiverId);
                  continue;
                }

                const call =
                  callService.createCall(
                    callerId,
                    receiverId,
                    true
                  );

                io.to(
                  `user:${receiverId}`
                ).emit("call:incoming", {
                  callId: call.callId,
                  callerId,
                  callerName,
                  isGroup: true,
                });

                callService.setCallTimeout(
                  call.callId,
                  (timedOutCall) => {
                    const ended =
                      callService.endCall(
                        timedOutCall.callId,
                        "missed"
                      );

                    if (!ended) return;

                    const eventData = {
                      callId: ended.callId,
                      reason: "missed",
                    };

                    io.to(
                      `user:${ended.callerId}`
                    ).emit(
                      "call:ended",
                      eventData
                    );

                    io.to(
                      `user:${ended.receiverId}`
                    ).emit(
                      "call:ended",
                      eventData
                    );
                  }
                );

                callIds.push(call.callId);
              } catch (error) {
                console.error(
                  "GROUP CALL INVITE ERROR:",
                  error
                );
                failedReceiverIds.push(receiverId);
              }
            }

            if (callIds.length === 0) {
              return respond({
                success: false,
                message:
                  "No joined rider could be called.",
                failedReceiverIds,
              });
            }

            respond({
              success: true,
              callIds,
              failedReceiverIds,
            });
          } catch (error) {
            console.error(
              "GROUP CALL INVITE ERROR:",
              error
            );

            respond({
              success: false,
              message:
                error.message ||
                "Unable to start group call.",
            });
          }
        }
      );

      // ------------------------------------------------------
      // ACCEPT CALL
      // ------------------------------------------------------

      socket.on("call:accept", (data, callback) => {
        const respond = (result) => {
          if (typeof callback === "function") {
            callback(result);
          }
        };

        try {
          const call = callService.acceptCall(
            data?.callId,
            socket.userId
          );

          io.to(`user:${call.callerId}`).emit(
            "call:accepted",
            {
              callId: call.callId,
              receiverId: call.receiverId,
            }
          );

          respond({
            success: true,
            callId: call.callId,
          });
        } catch (error) {
          respond({
            success: false,
            message: error.message,
          });
        }
      });

      // ------------------------------------------------------
      // REJECT CALL
      // ------------------------------------------------------

      socket.on("call:reject", (data, callback) => {
        const respond = (result) => {
          if (typeof callback === "function") {
            callback(result);
          }
        };

        try {
          const call = callService.rejectCall(
            data?.callId,
            socket.userId
          );

          const eventData = {
            callId: call.callId,
            reason: "rejected",
          };

          io.to(`user:${call.callerId}`).emit(
            "call:ended",
            eventData
          );

          io.to(`user:${call.receiverId}`).emit(
            "call:ended",
            eventData
          );

          respond({ success: true });
        } catch (error) {
          respond({
            success: false,
            message: error.message,
          });
        }
      });

      // ------------------------------------------------------
      // WEBRTC OFFER
      // ------------------------------------------------------

      socket.on("call:offer", (data, callback) => {
        const respond = (result) => {
          if (typeof callback === "function") {
            callback(result);
          }
        };

        try {
          const call = callService.getCall(data?.callId);

          if (
            !call ||
            !callService.isCaller(
              data?.callId,
              socket.userId
            ) ||
            call.status !== "accepted"
          ) {
            return respond({
              success: false,
              message: "Invalid call or caller.",
            });
          }

          if (!data?.offer || data.offer.type !== "offer") {
            return respond({
              success: false,
              message: "Invalid WebRTC offer.",
            });
          }

          io.to(`user:${call.receiverId}`).emit(
            "call:offer",
            {
              callId: call.callId,
              offer: data.offer,
            }
          );

          respond({ success: true });
        } catch (error) {
          respond({
            success: false,
            message: "Unable to send call offer.",
          });
        }
      });

      // ------------------------------------------------------
      // WEBRTC ANSWER
      // ------------------------------------------------------

      socket.on("call:answer", (data, callback) => {
        const respond = (result) => {
          if (typeof callback === "function") {
            callback(result);
          }
        };

        try {
          const call = callService.getCall(data?.callId);

          if (
            !call ||
            !callService.isReceiver(
              data?.callId,
              socket.userId
            ) ||
            call.status !== "accepted"
          ) {
            return respond({
              success: false,
              message: "Invalid call or receiver.",
            });
          }

          if (!data?.answer || data.answer.type !== "answer") {
            return respond({
              success: false,
              message: "Invalid WebRTC answer.",
            });
          }

          io.to(`user:${call.callerId}`).emit(
            "call:answer",
            {
              callId: call.callId,
              answer: data.answer,
            }
          );

          respond({ success: true });
        } catch (error) {
          respond({
            success: false,
            message: "Unable to send call answer.",
          });
        }
      });

      // ------------------------------------------------------
      // WEBRTC ICE CANDIDATE
      // ------------------------------------------------------

      socket.on("call:ice-candidate", (data, callback) => {
        const respond = (result) => {
          if (typeof callback === "function") {
            callback(result);
          }
        };

        try {
          const call = callService.getCall(data?.callId);

          if (
            !call ||
            !callService.isParticipant(
              data?.callId,
              socket.userId
            ) ||
            call.status !== "accepted"
          ) {
            return respond({
              success: false,
              message: "Invalid call.",
            });
          }

          if (!data?.candidate) {
            return respond({
              success: false,
              message: "ICE candidate is required.",
            });
          }

          const otherUserId =
            String(socket.userId) === call.callerId
              ? call.receiverId
              : call.callerId;

          io.to(`user:${otherUserId}`).emit(
            "call:ice-candidate",
            {
              callId: call.callId,
              candidate: data.candidate,
            }
          );

          respond({ success: true });
        } catch (error) {
          respond({
            success: false,
            message: "Unable to send ICE candidate.",
          });
        }
      });

      // ------------------------------------------------------
      // END CALL
      // ------------------------------------------------------

      socket.on("call:end", (data, callback) => {
        const respond = (result) => {
          if (typeof callback === "function") {
            callback(result);
          }
        };

        try {
          const call = callService.getCall(data?.callId);

          if (
            !call ||
            !callService.isParticipant(
              data?.callId,
              socket.userId
            )
          ) {
            return respond({
              success: false,
              message: "Call not found.",
            });
          }

          const ended = callService.endCall(
            call.callId,
            "ended"
          );

          const eventData = {
            callId: ended.callId,
            reason: "ended",
          };

          io.to(`user:${ended.callerId}`).emit(
            "call:ended",
            eventData
          );

          io.to(`user:${ended.receiverId}`).emit(
            "call:ended",
            eventData
          );

          respond({ success: true });
        } catch (error) {
          respond({
            success: false,
            message: "Unable to end call.",
          });
        }
      });


      // ======================================================
      // CREATE RIDE
      // ======================================================

      socket.on(
        "create-ride",
        async (
          data,
          callback
        ) => {
          const respond =
            (response) => {
              if (
                typeof callback ===
                "function"
              ) {
                callback(
                  response
                );
              }
            };

          const client =
            await pool.connect();

          try {
            const creatorId =
  String(
    socket.userId ||
      ""
  ).trim();

            const name =
              String(
                data?.name ||
                  ""
              ).trim();

            const startAddress =
              String(
                data?.startAddress ||
                  ""
              ).trim();

            const destinationAddress =
              String(
                data?.destinationAddress ||
                  ""
              ).trim();

            const startLatitude =
              Number(
                data?.startLatitude
              );

            const startLongitude =
              Number(
                data?.startLongitude
              );

            const destinationLatitude =
              Number(
                data?.destinationLatitude
              );

            const destinationLongitude =
              Number(
                data?.destinationLongitude
              );

            const maxRiders =
              data?.maxRiders !==
                null &&
              data?.maxRiders !==
                undefined &&
              data?.maxRiders !==
                ""
                ? Number(
                    data.maxRiders
                  )
                : null;

            const viaLocations =
              normalizeViaLocations(
                data
              );

            console.log(
              "================================="
            );

            console.log(
              "CREATE RIDE"
            );

            console.log(
              "Start:",
              startAddress,
              startLatitude,
              startLongitude
            );

            console.log(
              "Via locations:",
              viaLocations
            );

            console.log(
              "Destination:",
              destinationAddress,
              destinationLatitude,
              destinationLongitude
            );

            console.log(
              "================================="
            );

            if (
              !creatorId ||
              !name ||
              !startAddress ||
              !destinationAddress
            ) {
              respond({
                success:
                  false,

                message:
                  "Creator, ride name, start address and destination address are required.",
              });

              return;
            }

            if (
              !isValidCoordinate(
                startLatitude,
                startLongitude
              ) ||
              !isValidCoordinate(
                destinationLatitude,
                destinationLongitude
              )
            ) {
              respond({
                success:
                  false,

                message:
                  "Valid start and destination coordinates are required.",
              });

              return;
            }

            if (
              maxRiders !==
                null &&
              (
                !Number.isInteger(
                  maxRiders
                ) ||
                maxRiders <= 0
              )
            ) {
              respond({
                success:
                  false,

                message:
                  "Maximum riders must be a positive number.",
              });

              return;
            }

            const userResult =
              await client.query(
                `
                SELECT
                  id,
                  name,
                  phone
                FROM users
                WHERE id = $1
                  AND is_active = true
                `,
                [
                  creatorId,
                ]
              );

            if (
              userResult.rows
                .length === 0
            ) {
              respond({
                success:
                  false,

                message:
                  "Creator user does not exist or is inactive.",
              });

              return;
            }

            const creator =
              userResult.rows[0];

            const routeInput = [
              {
                latitude:
                  startLatitude,

                longitude:
                  startLongitude,
              },
            ];

            for (
              const via of
                viaLocations
            ) {
              routeInput.push({
                latitude:
                  via.latitude,

                longitude:
                  via.longitude,
              });
            }

            routeInput.push({
              latitude:
                destinationLatitude,

              longitude:
                destinationLongitude,
            });

            const roadRoute =
              await getRoadRoute(
                routeInput
              );

            if (!roadRoute) {
              respond({
                success:
                  false,

                message:
                  "Unable to calculate the road route. Please try again.",
              });

              return;
            }

            const joinCode =
              Math.random()
                .toString(
                  36
                )
                .substring(
                  2,
                  8
                )
                .toUpperCase();

            await client.query(
              "BEGIN"
            );

            const rideResult =
              await client.query(
                `
                INSERT INTO rides
                (
                  creator_id,
                  name,
                  start_address,
                  destination_address,

                  start_location,

                  destination_location,

                  route_geometry,

                  via_locations,

                  max_riders,

                  join_code,

                  status
                )
                VALUES
                (
                  $1,
                  $2,
                  $3,
                  $4,

                  ST_SetSRID(
                    ST_MakePoint(
                      $5,
                      $6
                    ),
                    4326
                  )::geography,

                  ST_SetSRID(
                    ST_MakePoint(
                      $7,
                      $8
                    ),
                    4326
                  )::geography,

                  ST_SetSRID(
                    ST_GeomFromGeoJSON(
                      $9
                    ),
                    4326
                  )::geography,

                  $10::jsonb,

                  $11,

                  $12,

                  'CREATED'
                )

                RETURNING
                  id,

                  creator_id,

                  name,

                  start_address,

                  destination_address,

                  max_riders,

                  join_code,

                  status,

                  created_at,

                  via_locations
                `,
                [
                  creatorId,

                  name,

                  startAddress,

                  destinationAddress,

                  startLongitude,

                  startLatitude,

                  destinationLongitude,

                  destinationLatitude,

                  JSON.stringify(
                    roadRoute.geometry
                  ),

                  JSON.stringify(
                    viaLocations
                  ),

                  maxRiders,

                  joinCode,
                ]
              );

            const ride =
              rideResult.rows[0];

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
                'LEADER',
                'JOINED'
              )
              `,
              [
                ride.id,
                creatorId,
              ]
            );

            await client.query(
              "COMMIT"
            );

            const room =
              `ride:${ride.id}`;

            await socket.join(
              room
            );

            socket.rideId =
              ride.id;

            socket.userId =
              creatorId;

            socket.role =
              "LEADER";

            socket.userName =
              creator.name;

            socket.userPhone =
              creator.phone;

            respond({
              success:
                true,

              message:
                "Ride created successfully.",

              rideId:
                ride.id,

              userId:
                creatorId,

              role:
                "LEADER",

              name:
                creator.name,

              phone:
                creator.phone,

              joinCode:
                ride.join_code,

              viaLocations,

              routeDistance:
                roadRoute.distance,

              routeDuration:
                roadRoute.duration,

              routeGeometry:
                roadRoute.geometry,

              ride,
            });

            console.log(
              "================================="
            );

            console.log(
              "RIDE CREATED SUCCESSFULLY"
            );

            console.log(
              "Ride ID:",
              ride.id
            );

            console.log(
              "Route distance:",
              (
                roadRoute.distance /
                1000
              ).toFixed(2),
              "km"
            );

            console.log(
              "Route duration:",
              (
                roadRoute.duration /
                3600
              ).toFixed(2),
              "hours"
            );

            console.log(
              "Route points:",
              roadRoute.geometry
                .coordinates
                .length
            );

            console.log(
              "================================="
            );
          } catch (error) {
            try {
              await client.query(
                "ROLLBACK"
              );
            } catch (
              rollbackError
            ) {
              console.error(
                "ROLLBACK ERROR:",
                rollbackError
              );
            }

            console.error(
              "CREATE RIDE ERROR:",
              error
            );

            respond({
              success:
                false,

              message:
                "Failed to create ride.",
            });
          } finally {
            client.release();
          }
        }
      );

      // ======================================================
      // JOIN RIDE
      // ======================================================

      socket.on(
        "join-ride",
        async (data) => {
          try {
            console.log(
              "================================="
            );

            console.log(
              "JOIN RIDE REQUEST"
            );

            console.log(
              "================================="
            );

            const rideId =
              String(
                data?.rideId ||
                  ""
              ).trim();

            const userId =
  String(
    socket.userId ||
      ""
  ).trim();

           if (!rideId || !userId) {
  socket.emit(
    "socket-error",
    {
      message:
        "Authentication and rideId are required",
    }
  );

  return;
}

            const userResult =
              await pool.query(
                `
                SELECT
                  id,
                  name,
                  email,
                  phone

                FROM users

                WHERE id = $1
                  AND is_active = true
                `,
                [
                  userId,
                ]
              );

            if (
              userResult.rows.length === 0
            ) {
              socket.emit(
                "socket-error",
                {
                  message:
                    "User does not exist or is inactive.",
                }
              );

              return;
            }

            const rideCheckResult =
              await pool.query(
                `
                SELECT
                  id,
                  max_riders,
                  status

                FROM rides

                WHERE id = $1
                `,
                [
                  rideId,
                ]
              );

            if (
              rideCheckResult.rows.length === 0
            ) {
              socket.emit(
                "socket-error",
                {
                  message:
                    "Ride does not exist.",
                }
              );

              return;
            }

            const rideCheck =
              rideCheckResult.rows[0];

            if (
              [
                "COMPLETED",
                "CANCELLED",
              ].includes(
                String(
                  rideCheck.status
                ).toUpperCase()
              )
            ) {
              socket.emit(
                "socket-error",
                {
                  message:
                    "This ride is no longer active.",
                }
              );

              return;
            }

            const membershipResult =
              await pool.query(
                `
                SELECT
                  rm.ride_id,
                  rm.user_id,
                  rm.role,
                  rm.status,

                  u.name,
                  u.email,
                  u.phone

                FROM ride_members rm

                JOIN users u
                  ON u.id = rm.user_id

                WHERE rm.ride_id = $1
                  AND rm.user_id = $2
                `,
                [
                  rideId,
                  userId,
                ]
              );

            if (
              membershipResult.rows.length > 0
            ) {
              const existingMember =
                membershipResult.rows[0];

              if (
                existingMember.status !==
                "JOINED"
              ) {
                await pool.query(
                  `
                  UPDATE ride_members

                  SET status = 'JOINED'

                  WHERE ride_id = $1
                    AND user_id = $2
                  `,
                  [
                    rideId,
                    userId,
                  ]
                );
              }
            } else {
              socket.emit(
                "socket-error",
                {
                  message:
                    "You are not a member of this ride.",
                }
              );

              return;
            }

            const finalMembershipResult =
              await pool.query(
                `
                SELECT
                  rm.ride_id,
                  rm.user_id,
                  rm.role,
                  rm.status,

                  u.name,
                  u.email,
                  u.phone

                FROM ride_members rm

                JOIN users u
                  ON u.id = rm.user_id

                WHERE rm.ride_id = $1
                  AND rm.user_id = $2
                  AND rm.status = 'JOINED'
                `,
                [
                  rideId,
                  userId,
                ]
              );

            if (
              finalMembershipResult.rows.length === 0
            ) {
              socket.emit(
                "socket-error",
                {
                  message:
                    "Unable to join ride.",
                }
              );

              return;
            }

            const member =
              finalMembershipResult.rows[0];

            const rideResult =
              await pool.query(
                `
                SELECT
                  id,

                  creator_id,

                  name,

                  start_address,

                  destination_address,

                  ST_Y(
                    start_location::geometry
                  ) AS "startLatitude",

                  ST_X(
                    start_location::geometry
                  ) AS "startLongitude",

                  ST_Y(
                    destination_location::geometry
                  ) AS "destinationLatitude",

                  ST_X(
                    destination_location::geometry
                  ) AS "destinationLongitude",

                  CASE
                    WHEN route_geometry IS NOT NULL
                    THEN ST_AsGeoJSON(
                      route_geometry::geometry
                    )::json
                    ELSE NULL
                  END AS "routeGeometry",

                  via_locations
                    AS "viaLocations",

                  planned_start_time
                    AS "plannedStartTime",

                  actual_start_time
                    AS "actualStartTime",

                  actual_end_time
                    AS "actualEndTime",

                  max_riders
                    AS "maxRiders",

                  join_code
                    AS "joinCode",

                  status,

                  created_at
                    AS "createdAt",

                  updated_at
                    AS "updatedAt"

                FROM rides

                WHERE id = $1
                `,
                [
                  rideId,
                ]
              );

            if (
              rideResult.rows.length === 0
            ) {
              socket.emit(
                "socket-error",
                {
                  message:
                    "Ride does not exist",
                }
              );

              return;
            }

            const ride =
              rideResult.rows[0];

            const roomNameValue =
              `ride:${rideId}`;

            await socket.join(
              roomNameValue
            );

            socket.rideId =
              rideId;

            socket.userId =
              userId;

            socket.role =
              member.role;

            socket.userName =
              member.name;

            socket.userPhone =
              member.phone;

            const locationsResult =
              await pool.query(
                `
                SELECT
                  rl.user_id
                    AS "userId",

                  ST_Y(
                    rl.location::geometry
                  ) AS latitude,

                  ST_X(
                    rl.location::geometry
                  ) AS longitude,

                  rl.speed,

                  rl.heading,

                  rl.accuracy,

                  rl.recorded_at
                    AS "recordedAt",

                  rm.role,

                  u.name,

                  u.phone

                FROM ride_locations rl

                JOIN ride_members rm
                  ON rm.ride_id =
                    rl.ride_id

                  AND rm.user_id =
                    rl.user_id

                JOIN users u
                  ON u.id =
                    rl.user_id

                WHERE rl.ride_id =
                  $1

                ORDER BY
                  rl.recorded_at DESC
                `,
                [
                  rideId,
                ]
              );

            const latestLocations =
              {};

            for (
              const location of
                locationsResult.rows
            ) {
              if (
                !latestLocations[
                  location.userId
                ]
              ) {
                latestLocations[
                  location.userId
                ] =
                  location;
              }
            }

            const existingLocations =
              Object.values(
                latestLocations
              );

            socket.emit(
              "ride-joined",
              {
                success:
                  true,

                rideId,

                userId,

                role:
                  member.role,

                name:
                  member.name,

                phone:
                  member.phone,

                existingLocations,

                ride,
              }
            );

            socket
              .to(roomNameValue)
              .emit(
                "rider-connected",
                {
                  userId,

                  role:
                    member.role,

                  name:
                    member.name,

                  phone:
                    member.phone,
                }
              );

            console.log(
              "User joined ride:",
              {
                rideId,

                userId,

                routeGeometry:
                  Boolean(
                    ride.routeGeometry
                  ),

                viaLocations:
                  ride.viaLocations,
              }
            );
          } catch (error) {
            console.error(
              "JOIN RIDE ERROR:",
              error
            );

            socket.emit(
              "socket-error",
              {
                message:
                  "Failed to join ride",
              }
            );
          }
        }
      );

      // ======================================================
      // START RIDE
      // ======================================================

      socket.on(
        "start-ride",
        async (
          data,
          callback
        ) => {
          const respond =
            (response) => {
              if (
                typeof callback ===
                "function"
              ) {
                callback(
                  response
                );
              }
            };

          try {
            const rideId =
              String(
                socket.rideId ||
                  ""
              ).trim();

            if (
              !rideId ||
              socket.role !==
                "LEADER"
            ) {
              return respond({
                success:
                  false,
                message:
                  "Only the ride leader can start the ride.",
              });
            }

            const result =
              await pool.query(
                `
                UPDATE rides
                SET
                  status = 'STARTED',
                  actual_start_time =
                    COALESCE(
                      actual_start_time,
                      NOW()
                    ),
                  updated_at =
                    NOW()
                WHERE id = $1
                  AND status IN (
                    'CREATED',
                    'WAITING',
                    'READY',
                    'STARTED'
                  )
                RETURNING status
                `,
                [
                  rideId,
                ]
              );

            if (
              result.rows.length ===
              0
            ) {
              return respond({
                success:
                  false,
                message:
                  "The ride cannot be started from its current status.",
              });
            }

            const status =
              result.rows[0]
                .status;

            io.to(
              roomName(
                rideId
              )
            ).emit(
              "ride-status-changed",
              {
                rideId,
                status,
              }
            );

            return respond({
              success:
                true,
              status,
            });
          } catch (
            error
          ) {
            console.error(
              "START RIDE ERROR:",
              error
            );

            return respond({
              success:
                false,
              message:
                "Unable to start the ride.",
            });
          }
        }
      );

      // ======================================================
      // PAUSE / RESUME RIDE
      // ======================================================

      socket.on(
        "set-ride-paused",
        async (
          data,
          callback
        ) => {
          const respond =
            (response) => {
              if (
                typeof callback ===
                "function"
              ) {
                callback(
                  response
                );
              }
            };

          try {
            const rideId =
              String(
                socket.rideId ||
                  ""
              ).trim();

            const paused =
              data?.paused ===
              true;

            if (
              !rideId ||
              socket.role !==
                "LEADER"
            ) {
              return respond({
                success:
                  false,
                message:
                  "Only the ride leader can pause or resume the ride.",
              });
            }

            const desiredStatus =
              paused
                ? "PAUSED"
                : "STARTED";

            const result =
              await pool.query(
                `
                UPDATE rides
                SET
                  status = $2,
                  updated_at =
                    NOW()
                WHERE id = $1
                  AND status IN (
                    'STARTED',
                    'PAUSED'
                  )
                RETURNING status
                `,
                [
                  rideId,
                  desiredStatus,
                ]
              );

            if (
              result.rows.length ===
              0
            ) {
              return respond({
                success:
                  false,
                message:
                  "The ride must be started before it can be paused.",
              });
            }

            const status =
              result.rows[0]
                .status;

            io.to(
              roomName(
                rideId
              )
            ).emit(
              "ride-status-changed",
              {
                rideId,
                status,
              }
            );

            return respond({
              success:
                true,
              status,
            });
          } catch (
            error
          ) {
            console.error(
              "SET RIDE PAUSED ERROR:",
              error
            );

            return respond({
              success:
                false,
              message:
                "Unable to update the ride.",
            });
          }
        }
      );

      // ======================================================
      // RIDER ACTION
      // ======================================================

      socket.on(
        "rider-action",
        async (
          data,
          callback
        ) => {
          try {
            const respond =
              (response) => {
                if (
                  typeof callback ===
                  "function"
                ) {
                  callback(
                    response
                  );
                }
              };

            if (
              !socket.rideId ||
              !socket.userId
            ) {
              respond({
                success:
                  false,

                message:
                  "You must join the ride first.",
              });

              return;
            }

            const rideId =
              socket.rideId;

            const userId =
              socket.userId;

            const actionType =
              String(
                data?.actionType ||
                  ""
              )
                .trim()
                .toUpperCase();

            if (
              !ALLOWED_ACTIONS.includes(
                actionType
              )
            ) {
              respond({
                success:
                  false,

                message:
                  "Invalid rider action.",
              });

              return;
            }

            const latitude =
              Number(
                data?.latitude
              );

            const longitude =
              Number(
                data?.longitude
              );

            const accuracy =
              data?.accuracy !==
                null &&
              data?.accuracy !==
                undefined
                ? Number(
                    data.accuracy
                  )
                : null;

            const speed =
              data?.speed !==
                null &&
              data?.speed !==
                undefined
                ? Number(
                    data.speed
                  )
                : null;

            const heading =
              data?.heading !==
                null &&
              data?.heading !==
                undefined
                ? Number(
                    data.heading
                  )
                : null;

            if (
              !isValidCoordinate(
                latitude,
                longitude
              )
            ) {
              respond({
                success:
                  false,

                message:
                  "Invalid GPS location.",
              });

              return;
            }

            if (
              accuracy !==
                null &&
              (
                !Number.isFinite(
                  accuracy
                ) ||
                accuracy < 0 ||
                accuracy > 5000
              )
            ) {
              respond({
                success:
                  false,

                message:
                  "GPS accuracy is invalid.",
              });

              return;
            }

            const safeSpeed =
              speed !== null &&
              Number.isFinite(
                speed
              ) &&
              speed >= 0
                ? speed
                : null;

            const safeHeading =
              heading !== null &&
              Number.isFinite(
                heading
              ) &&
              heading >= 0 &&
              heading <= 360
                ? heading
                : null;

            const action = {
              rideId,

              userId,

              name:
                socket.userName ||
                "Rider",

              phone:
                socket.userPhone ||
                null,

              role:
                socket.role ||
                "RIDER",

              actionType,

              latitude,

              longitude,

              accuracy,

              speed:
                safeSpeed,

              heading:
                safeHeading,

              recordedAt:
                new Date().toISOString(),
            };

            const rideStatusResult =
              await pool.query(
                `
                SELECT status
                FROM rides
                WHERE id = $1
                `,
                [
                  rideId,
                ]
              );

            if (
              rideStatusResult.rows[0]
                ?.status ===
              "PAUSED"
            ) {
              return respond({
                success:
                  false,
                message:
                  "The ride is paused.",
              });
            }

            respond({
              success:
                true,

              message:
                `${actionType} alert sent to the ride.`,

              action,
            });

            socket
              .to(
                `ride:${rideId}`
              )
              .emit(
                "rider-action-alert",
                action
              );
          } catch (error) {
            console.error(
              "RIDER ACTION ERROR:",
              error
            );

            if (
              typeof callback ===
              "function"
            ) {
              callback({
                success:
                  false,

                message:
                  "Failed to send rider action.",
              });
            }
          }
        }
      );

      // ======================================================
      // LOCATION UPDATE
      // ======================================================

      socket.on(
        "location-update",
        async (data) => {
          try {
            if (
              !socket.rideId ||
              !socket.userId
            ) {
              return;
            }

            const rideId =
              socket.rideId;

            const userId =
              socket.userId;

            const latitude =
              Number(
                data?.latitude
              );

            const longitude =
              Number(
                data?.longitude
              );

            const accuracy =
              data?.accuracy !==
                null &&
              data?.accuracy !==
                undefined
                ? Number(
                    data.accuracy
                  )
                : null;

            const speed =
              data?.speed !==
                null &&
              data?.speed !==
                undefined
                ? Number(
                    data.speed
                  )
                : null;

            const heading =
              data?.heading !==
                null &&
              data?.heading !==
                undefined
                ? Number(
                    data.heading
                  )
                : null;

            if (
              !isValidCoordinate(
                latitude,
                longitude
              )
            ) {
              return;
            }

            if (
              accuracy !==
                null &&
              (
                !Number.isFinite(
                  accuracy
                ) ||
                accuracy < 0 ||
                accuracy > 5000
              )
            ) {
              return;
            }

            const safeSpeed =
              speed !== null &&
              Number.isFinite(
                speed
              ) &&
              speed >= 0
                ? speed
                : null;

            const safeHeading =
              heading !== null &&
              Number.isFinite(
                heading
              ) &&
              heading >= 0 &&
              heading <= 360
                ? heading
                : null;

            const rideStatusResult =
              await pool.query(
                `
                SELECT status
                FROM rides
                WHERE id = $1
                `,
                [
                  rideId,
                ]
              );

            if (
              rideStatusResult.rows[0]
                ?.status ===
              "PAUSED"
            ) {
              return;
            }

            // ------------------------------------------------
            // EXISTING DATABASE LOCATION STORAGE
            // ------------------------------------------------

            await pool.query(
              `
              INSERT INTO ride_locations
              (
                ride_id,
                user_id,
                location,
                speed,
                heading,
                accuracy,
                recorded_at
              )
              VALUES
              (
                $1,
                $2,

                ST_SetSRID(
                  ST_MakePoint(
                    $3,
                    $4
                  ),
                  4326
                )::geography,

                $5,
                $6,
                $7,
                NOW()
              )

              ON CONFLICT
                (ride_id, user_id)

              DO UPDATE SET
                location =
                  EXCLUDED.location,

                speed =
                  EXCLUDED.speed,

                heading =
                  EXCLUDED.heading,

                accuracy =
                  EXCLUDED.accuracy,

                recorded_at =
                  NOW()
              `,
              [
                rideId,

                userId,

                longitude,

                latitude,

                safeSpeed,

                safeHeading,

                accuracy,
              ]
            );

            // ------------------------------------------------
            // STATIONARY RIDER DETECTION
            // ------------------------------------------------

            updateStationaryState(
              io,
              {
                rideId,
                userId,

                latitude,
                longitude,

                accuracy,
                speed:
                  safeSpeed,
                heading:
                  safeHeading,

                name:
                  socket.userName ||
                  "Rider",

                phone:
                  socket.userPhone ||
                  null,

                role:
                  socket.role ||
                  "RIDER",
              }
            );

            // ------------------------------------------------
            // BROADCAST LOCATION
            // ------------------------------------------------

            const locationPayload =
              {
                rideId,

                userId,

                latitude,

                longitude,

                speed:
                  safeSpeed,

                heading:
                  safeHeading,

                accuracy,

                recordedAt:
                  new Date().toISOString(),

                role:
                  socket.role ||
                  "RIDER",

                name:
                  socket.userName ||
                  "Rider",

                phone:
                  socket.userPhone ||
                  null,
              };

            io.to(
              roomName(
                rideId
              )
            ).emit(
              "rider-location-updated",
              locationPayload
            );
          } catch (error) {
            console.error(
              "LOCATION UPDATE ERROR:",
              error
            );
          }
        }
      );

      
      // ======================================================
      // END RIDE - INDIVIDUAL RIDER LEAVES
      // ======================================================

      socket.on(
        "end-ride",
        async (data, callback) => {
          const respond = (response) => {
            if (typeof callback === "function") {
              callback(response);
            }
          };

          try {
            if (!socket.rideId || !socket.userId) {
              return respond({
                success: false,
                message: "You must join the ride first.",
              });
            }

            const rideId = String(socket.rideId);
            const userId = String(socket.userId);
            const room = roomName(rideId);

            // Mark only the requesting rider as LEFT.
            const result = await pool.query(
              `
              UPDATE ride_members
              SET status = 'LEFT'
              WHERE ride_id = $1
                AND user_id = $2
                AND status = 'JOINED'
              RETURNING role
              `,
              [rideId, userId]
            );

            if (result.rows.length === 0) {
              return respond({
                success: false,
                message: "You are not currently joined to this ride.",
              });
            }

            // Clear only this rider's stationary tracking.
            clearStationaryState(
              rideId,
              userId,
              io,
              true
            );

            // Notify the remaining riders.
            socket.to(room).emit("rider-left", {
              rideId,
              userId,
              name: socket.userName || "Rider",
              role: result.rows[0].role || socket.role || "RIDER",
              message: `${socket.userName || "A rider"} left the ride.`,
            });

            // Remove only this socket from the ride room.
            await socket.leave(room);

            socket.rideId = null;
            socket.role = null;
            socket.userName = null;
            socket.userPhone = null;

            console.log("RIDER LEFT RIDE:", {
              rideId,
              userId,
            });

            return respond({
              success: true,
              message: "You have left the ride.",
              rideId,
              userId,
            });
          } catch (error) {
            console.error("LEAVE RIDE ERROR:", error);

            return respond({
              success: false,
              message: "Unable to leave the ride.",
            });
          }
        }
      );


      // ======================================================
      // DISCONNECT
      // ======================================================

      socket.on(
        "disconnect",
        async (reason) => {
          console.log(
            "SOCKET DISCONNECTED",
            {
              socketId:
                socket.id,

              reason,
            }
          );

          const endedCall =
            callService.endUserCall(
              socket.userId,
              "disconnected"
            );

          if (endedCall) {
            const eventData = {
              callId:
                endedCall.callId,
              reason:
                "disconnected",
            };

            io.to(
              `user:${endedCall.callerId}`
            ).emit(
              "call:ended",
              eventData
            );

            io.to(
              `user:${endedCall.receiverId}`
            ).emit(
              "call:ended",
              eventData
            );
          }

          if (
            socket.rideId &&
            socket.userId
          ) {
            const room =
              `ride:${socket.rideId}`;

            socket
              .to(room)
              .emit(
                "rider-disconnected",
                {
                  userId:
                    socket.userId,

                  role:
                    socket.role ||
                    "RIDER",

                  name:
                    socket.userName ||
                    "Rider",
                }
              );
          }
        }
      );
    }
  );

  return io;
}

// ============================================================
// ROOM HELPER
// ============================================================

function roomName(
  rideId
) {
  return `ride:${rideId}`;
}

// ============================================================
// EXPORT
// ============================================================

module.exports =
  setupSocket;