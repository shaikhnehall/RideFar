const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const pool = require("./config/db");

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

function checkStationaryRiders(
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

      io.to(
        roomName(
          state.rideId
        )
      ).emit(
        "rider-stationary",
        alert
      );

      state.leaderAlertSent =
        true;

      stationaryRiders.set(
        key,
        state
      );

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
    () => {
      try {
        checkStationaryRiders(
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

            const joiningUser =
              userResult.rows[0];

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
              if (
                rideCheck.max_riders !== null
              ) {
                const countResult =
                  await pool.query(
                    `
                    SELECT COUNT(*)::int AS count

                    FROM ride_members

                    WHERE ride_id = $1
                      AND status = 'JOINED'
                    `,
                    [
                      rideId,
                    ]
                  );

                const currentRiderCount =
                  countResult.rows[0].count;

                if (
                  currentRiderCount >=
                  rideCheck.max_riders
                ) {
                  socket.emit(
                    "socket-error",
                    {
                      message:
                        "This ride has reached the maximum number of riders.",
                    }
                  );

                  return;
                }
              }

              await pool.query(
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
                `,
                [
                  rideId,
                  userId,
                ]
              );

              console.log(
                "USER AUTOMATICALLY JOINED RIDE:",
                {
                  rideId,
                  userId,
                  name:
                    joiningUser.name,
                }
              );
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
      // END RIDE
      // ======================================================

      socket.on(
        "end-ride",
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
            console.log(
              "================================="
            );

            console.log(
              "END RIDE REQUEST"
            );

            console.log(
              "================================="
            );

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

            if (
              String(
                socket.role ||
                  ""
              ).toUpperCase() !==
              "LEADER"
            ) {
              respond({
                success:
                  false,

                message:
                  "Only the ride leader can end the ride.",
              });

              return;
            }

            const rideResult =
              await pool.query(
                `
                SELECT
                  id,
                  creator_id,
                  status
                FROM rides
                WHERE id = $1
                `,
                [rideId]
              );

            if (
              rideResult.rows.length ===
              0
            ) {
              respond({
                success:
                  false,

                message:
                  "Ride does not exist.",
              });

              return;
            }

            const ride =
              rideResult.rows[0];

            if (
              String(
                ride.creator_id
              ) !==
              String(userId)
            ) {
              respond({
                success:
                  false,

                message:
                  "Only the ride creator can end this ride.",
              });

              return;
            }

            if (
              String(
                ride.status
              ).toUpperCase() ===
              "COMPLETED"
            ) {
              respond({
                success:
                  false,

                message:
                  "Ride has already ended.",
              });

              return;
            }

            const updateResult =
              await pool.query(
                `
                UPDATE rides
                SET
                  status = 'COMPLETED',
                  actual_end_time = NOW(),
                  updated_at = NOW()
                WHERE id = $1
                RETURNING
                  id,
                  creator_id,
                  status,
                  actual_start_time,
                  actual_end_time
                `,
                [rideId]
              );

            if (
              updateResult.rows.length ===
              0
            ) {
              respond({
                success:
                  false,

                message:
                  "Failed to end ride.",
              });

              return;
            }

            const updatedRide =
              updateResult.rows[0];

            // Clear all stationary tracking
            // for this ride.

            clearRideStationaryStates(
              rideId
            );

            respond({
              success:
                true,

              message:
                "Ride ended successfully.",

              ride:
                updatedRide,
            });

            io.to(
              roomName(
                rideId
              )
            ).emit(
              "ride-ended",
              {
                rideId,

                status:
                  "COMPLETED",

                message:
                  "Ride has ended.",

                endedBy:
                  userId,

                endedByRole:
                  socket.role ||
                  "LEADER",

                actualEndTime:
                  updatedRide.actual_end_time,
              }
            );

            console.log(
              "================================="
            );

            console.log(
              "RIDE ENDED SUCCESSFULLY"
            );

            console.log(
              "Ride ID:",
              rideId
            );

            console.log(
              "Ended by:",
              userId
            );

            console.log(
              "Status:",
              "COMPLETED"
            );

            console.log(
              "================================="
            );
          } catch (error) {
            console.error(
              "END RIDE ERROR:",
              error
            );

            respond({
              success:
                false,

              message:
                "Failed to end ride.",
            });
          }
        }
      );

      // ======================================================
      // DISCONNECT
      // ======================================================

      socket.on(
        "disconnect",
        (reason) => {
          console.log(
            "SOCKET DISCONNECTED",
            {
              socketId:
                socket.id,

              reason,
            }
          );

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