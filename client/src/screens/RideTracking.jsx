import {
  useEffect,
  useRef,
  useState,
} from "react";

import socket from "../services/socket";
import useLocation from "../hooks/useLocation";

import RideMap from "../components/RideMap";
import RiderActions from "../components/RiderActions";
import RiderActionPopup from "../components/RiderActionPopup";
import StationaryRiderPopup from "../components/StationaryRiderPopup";
import { startAlarmSoundAndVibration, stopAlarmSoundAndVibration } from "../utils/alarm";

// ============================================================
// CONSTANTS
// ============================================================

const MAX_GPS_ACCURACY = 5000;
const DISCONNECTED_RIDER_TIMEOUT = 30 * 1000;
const GPS_DUPLICATE_WINDOW = 3000;
const MIN_COORDINATE_CHANGE = 0.000001;

// ============================================================
// POSTGIS EWKB HEX DECODER
// ============================================================

function isHexWkbString(value) {
  return (
    typeof value === "string" &&
    value.trim().length > 20 &&
    /^[0-9A-Fa-f]+$/.test(value.trim())
  );
}

function hexToBytes(hex) {
  const clean = hex.trim();
  const bytes = new Uint8Array(Math.floor(clean.length / 2));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.substr(i * 2, 2), 16);
  }
  return bytes;
}

function parseWkbHexLineString(hex) {
  try {
    const bytes = hexToBytes(hex);
    const view = new DataView(bytes.buffer);
    let offset = 0;
    const byteOrder = view.getUint8(offset);
    offset += 1;
    const littleEndian = byteOrder === 1;
    const geometryType = view.getUint32(offset, littleEndian);
    offset += 4;
    const hasSrid = (geometryType & 0x20000000) !== 0;
    const baseType = geometryType & 0xff;
    if (hasSrid) offset += 4;
    if (baseType !== 2) return [];
    const numPoints = view.getUint32(offset, littleEndian);
    offset += 4;
    const coordinates = [];
    for (let i = 0; i < numPoints; i++) {
      const x = view.getFloat64(offset, littleEndian);
      offset += 8;
      const y = view.getFloat64(offset, littleEndian);
      offset += 8;
      coordinates.push([x, y]);
    }
    return coordinates;
  } catch {
    return [];
  }
}

// ============================================================
// NORMALIZE RIDER LOCATION
// ============================================================

function normalizeRiderLocation(
  data,
  currentUserId,
  currentUserRole = null
) {
  if (!data) return null;

  const riderId = data.userId ?? data.user_id;

  if (!riderId) return null;

  if (
    data.latitude === null ||
    data.latitude === undefined ||
    data.longitude === null ||
    data.longitude === undefined
  ) {
    return null;
  }

  const latitude = Number(data.latitude);
  const longitude = Number(data.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  let accuracy = null;

  if (
    data.accuracy !== null &&
    data.accuracy !== undefined
  ) {
    accuracy = Number(data.accuracy);

    if (
      !Number.isFinite(accuracy) ||
      accuracy < 0 ||
      accuracy > MAX_GPS_ACCURACY
    ) {
      return null;
    }
  }

  let speed = null;

  if (
    data.speed !== null &&
    data.speed !== undefined
  ) {
    speed = Number(data.speed);

    if (!Number.isFinite(speed) || speed < 0) {
      speed = null;
    }
  }

  let heading = null;

  if (
    data.heading !== null &&
    data.heading !== undefined
  ) {
    heading = Number(data.heading);

    if (
      !Number.isFinite(heading) ||
      heading < 0 ||
      heading > 360
    ) {
      heading = null;
    }
  }

  return {
    userId: riderId,
    latitude,
    longitude,
    speed,
    heading,
    accuracy,

    recordedAt:
      data.recordedAt ??
      data.recorded_at ??
      new Date().toISOString(),

    isCurrentUser:
      String(riderId) === String(currentUserId),

    role:
      String(riderId) === String(currentUserId)
        ? currentUserRole
        : data.role ?? null,

    name: data.name ?? "Rider",

    phone:
      data.phone ??
      data.phoneNumber ??
      null,

    disconnected: false,
    disconnectedAt: null,
    waitingForGps: false,
  };
}

// ============================================================
// DISTANCE & BEARING HELPERS
// ============================================================

function haversineDistanceKm(
  lat1,
  lon1,
  lat2,
  lon2
) {
  const R = 6371;

  const dLat =
    ((lat2 - lat1) * Math.PI) / 180;

  const dLon =
    ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;

  return (
    R *
    2 *
    Math.atan2(
      Math.sqrt(a),
      Math.sqrt(1 - a)
    )
  );
}

function calculateBearing(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;

  const dLon = toRad(lon2 - lon1);
  const y = Math.sin(dLon) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);

  let brng = toDeg(Math.atan2(y, x));
  return (brng + 360) % 360;
}

// ============================================================
// EXTRACT ROUTE
// ============================================================

function extractRouteCoordinates(geometry) {
  if (!geometry) return [];

  let parsed = geometry;

  if (typeof parsed === "string") {
    const trimmed = parsed.trim();
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        return [];
      }
    } else if (isHexWkbString(trimmed)) {
      const coords = parseWkbHexLineString(trimmed);
      return coords.map(([lon, lat]) => ({ latitude: Number(lat), longitude: Number(lon) }));
    }
  }

  if (parsed?.type === "Feature") {
    parsed = parsed.geometry;
  }

  let rawCoords = [];
  if (parsed?.type === "LineString" && Array.isArray(parsed.coordinates)) {
    rawCoords = parsed.coordinates;
  } else if (Array.isArray(parsed)) {
    rawCoords = parsed;
  }

  return rawCoords
    .map((coordinate) => {
      if (!Array.isArray(coordinate) || coordinate.length < 2) {
        return null;
      }

      const longitude = Number(coordinate[0]);
      const latitude = Number(coordinate[1]);

      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        return null;
      }

      return {
        latitude,
        longitude,
      };
    })
    .filter(Boolean);
}

// ============================================================
// TOTAL ROUTE DISTANCE
// ============================================================

function calculateRouteDistanceKm(
  route
) {
  if (!route || route.length < 2) {
    return 0;
  }

  let total = 0;

  for (
    let i = 1;
    i < route.length;
    i++
  ) {
    total += haversineDistanceKm(
      route[i - 1].latitude,
      route[i - 1].longitude,
      route[i].latitude,
      route[i].longitude
    );
  }

  return total;
}

// ============================================================
// PROJECT GPS POSITION ONTO ROAD ROUTE
// ============================================================

function getRouteProgressKm(
  route,
  currentLatitude,
  currentLongitude
) {
  if (
    !route ||
    route.length < 2 ||
    !Number.isFinite(
      currentLatitude
    ) ||
    !Number.isFinite(
      currentLongitude
    )
  ) {
    return { progress: null, closestIndex: 0 };
  }

  let travelledBeforeSegment = 0;
  let bestProgress = 0;
  let bestDistance = Infinity;
  let bestIndex = 0;

  const metersPerDegreeLat = 111320;

  const metersPerDegreeLon =
    111320 *
    Math.cos(
      (currentLatitude * Math.PI) /
        180
    );

  const gpsX =
    currentLongitude *
    metersPerDegreeLon;

  const gpsY =
    currentLatitude *
    metersPerDegreeLat;

  for (
    let i = 1;
    i < route.length;
    i++
  ) {
    const previous =
      route[i - 1];

    const current =
      route[i];

    const previousX =
      previous.longitude *
      metersPerDegreeLon;

    const previousY =
      previous.latitude *
      metersPerDegreeLat;

    const currentX =
      current.longitude *
      metersPerDegreeLon;

    const currentY =
      current.latitude *
      metersPerDegreeLat;

    const segmentX =
      currentX - previousX;

    const segmentY =
      currentY - previousY;

    const segmentLengthSquared =
      segmentX * segmentX +
      segmentY * segmentY;

    let t = 0;

    if (
      segmentLengthSquared > 0
    ) {
      t =
        ((gpsX - previousX) *
          segmentX +
          (gpsY - previousY) *
            segmentY) /
        segmentLengthSquared;

      t = Math.max(
        0,
        Math.min(1, t)
      );
    }

    const projectedX =
      previousX +
      t * segmentX;

    const projectedY =
      previousY +
      t * segmentY;

    const dx =
      gpsX - projectedX;

    const dy =
      gpsY - projectedY;

    const distanceToRoute =
      Math.sqrt(
        dx * dx +
          dy * dy
      );

    const segmentLengthKm =
      haversineDistanceKm(
        previous.latitude,
        previous.longitude,
        current.latitude,
        current.longitude
      );

    const progress =
      travelledBeforeSegment +
      segmentLengthKm * t;

    if (
      distanceToRoute <
      bestDistance
    ) {
      bestDistance =
        distanceToRoute;

      bestProgress = progress;
      bestIndex = i;
    }

    travelledBeforeSegment +=
      segmentLengthKm;
  }

  return { progress: bestProgress, closestIndex: bestIndex };
}

// ============================================================
// REMAINING ROUTE DISTANCE
// ============================================================

function calculateRemainingDistanceKm(
  totalDistanceKm,
  travelledDistanceKm
) {
  if (
    !Number.isFinite(
      totalDistanceKm
    ) ||
    !Number.isFinite(
      travelledDistanceKm
    )
  ) {
    return null;
  }

  return Math.max(
    0,
    totalDistanceKm -
      travelledDistanceKm
  );
}

// ============================================================
// FORMAT DISTANCE
// ============================================================

function formatDistance(
  distanceKm
) {
  if (
    distanceKm === null ||
    distanceKm === undefined ||
    !Number.isFinite(distanceKm)
  ) {
    return "--";
  }

  if (distanceKm < 1) {
    return `${Math.round(
      distanceKm * 1000
    )} m`;
  }

  return `${distanceKm.toFixed(
    1
  )} km`;
}

// ============================================================
// FORMAT ESTIMATED TIME (ETA) - REALISTIC HIGHWAY CALCULATION
// ============================================================

function formatEta(distanceKm, speedKmh) {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0) {
    return "0 min";
  }

  // Baseline highway/expressway cruising speed for Indian roads
  // (e.g. Samruddhi Mahamarg / NH corridor)
  const HIGHWAY_BASELINE_SPEED = 75; 

  // Use live GPS speed only if the vehicle is actively driving on open road (> 45 km/h);
  // otherwise default to standard highway speed (75 km/h) instead of dropping to 40 km/h.
  const effectiveSpeed =
    Number.isFinite(speedKmh) && speedKmh > 45
      ? Math.min(speedKmh, 110)
      : HIGHWAY_BASELINE_SPEED;

  const hours = distanceKm / effectiveSpeed;
  const totalMinutes = Math.round(hours * 60);

  if (totalMinutes < 60) {
    return `${Math.max(1, totalMinutes)} min`;
  }

  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return `${hrs}h ${mins}m`;
}

// ============================================================
// RIDE TRACKING
// ============================================================

function RideTracking({
  rideId,
  userId,
  role,
  joinedData,
  onRideEnded,
  onRideStateChange,
}) {
  const actualRideId =
    rideId ||
    joinedData?.rideId ||
    joinedData?.ride_id ||
    joinedData?.id;

  const actualUserId =
    userId ||
    joinedData?.userId ||
    joinedData?.user_id;

  const actualRole =
    role ||
    joinedData?.role ||
    "RIDER";

  const joinRequestRef =
    useRef(false);

  const lastSentGpsRef =
    useRef(null);

  const [
    riders,
    setRiders,
  ] = useState({});

  const [
    rideData,
    setRideData,
  ] = useState(
    joinedData?.ride ??
      joinedData ??
      null
  );

  const [
    ,
    setStatus,
  ] = useState(
    actualRideId &&
      actualUserId
      ? `Connecting - ${
          actualRole
        }`
      : "Ride ID and User ID are required"
  );

  const [
    rideJoined,
    setRideJoined,
  ] = useState(false);

  const [
    riderAction,
    setRiderAction,
  ] = useState(null);

  const [
    rideStarted,
    setRideStarted,
  ] = useState(false);

  const [
    ridePaused,
    setRidePaused,
  ] = useState(false);

  // State to collapse/expand the bottom status card for map visibility
  const [isStatusExpanded, setIsStatusExpanded] = useState(false);

  // ==========================================================
  // ACTUAL GPS START LOCATION
  // ==========================================================

  const [
    actualStartLocation,
    setActualStartLocation,
  ] = useState(null);

  const [
    currentUserPhone,
    setCurrentUserPhone,
  ] = useState(null);

  // ==========================================================
  // STATIONARY RIDER ALERT
  // ==========================================================

  const [
    stationaryAlert,
    setStationaryAlert,
  ] = useState(null);

  // ==========================================================
  // GPS
  // ==========================================================

  const {
    location,
    locationError,
    stopWatching,
  } = useLocation(
    rideStarted &&
      !ridePaused
  );

  useEffect(() => {
    if (
      typeof onRideStateChange ===
      "function"
    ) {
      onRideStateChange({
        started:
          rideStarted,
        paused:
          ridePaused,
      });
    }
  }, [
    rideStarted,
    ridePaused,
    onRideStateChange,
  ]);

  // ==========================================================
  // UPDATE RIDE DATA
  // ==========================================================

  useEffect(() => {
    const incomingRide =
      joinedData?.ride ??
      joinedData ??
      null;

    if (!incomingRide) {
      return;
    }

    const updateTimer =
      setTimeout(
        () => {
          setRideData(
            incomingRide
          );
        },
        0
      );

    return () =>
      clearTimeout(
        updateTimer
      );
  }, [joinedData]);

  // ==========================================================
  // LOAD EXISTING LOCATIONS
  // ==========================================================

  useEffect(() => {
    if (
      !joinedData ||
      !Array.isArray(
        joinedData.existingLocations
      )
    ) {
      return;
    }

    const existing = {};

    joinedData.existingLocations.forEach(
      (locationData) => {
        const rider =
          normalizeRiderLocation(
            locationData,
            actualUserId,
            actualRole
          );

        if (!rider) return;

        if (
          rider.isCurrentUser &&
          !rideStarted
        ) {
          return;
        }

        existing[
          String(rider.userId)
        ] = rider;
      }
    );

    const updateTimer =
      setTimeout(
        () => {
          setRiders(
            (previous) => ({
              ...previous,
              ...existing,
            })
          );
        },
        0
      );

    return () =>
      clearTimeout(
        updateTimer
      );
  }, [
    joinedData,
    actualUserId,
    actualRole,
    rideStarted,
  ]);

  // ==========================================================
  // SOCKET / JOIN RIDE
  // ==========================================================

  useEffect(() => {
    if (!actualRideId || !actualUserId) {
      return;
    }

    const cleanRideId =
      String(actualRideId).trim();

    const cleanUserId =
      String(actualUserId).trim();

    joinRequestRef.current =
      false;

    lastSentGpsRef.current =
      null;

    const joinRide = () => {
      if (
        !cleanRideId ||
        !cleanUserId ||
        joinRequestRef.current ||
        !socket.connected
      ) {
        return;
      }

      joinRequestRef.current =
        true;

      setStatus(
        "Joining ride..."
      );

      socket.emit(
        "join-ride",
        {
          rideId:
            cleanRideId,

        }
      );
    };

    const handleConnect = () => {
      joinRequestRef.current =
        false;

      lastSentGpsRef.current =
        null;

      setRideJoined(false);

      setStatus(
        "Connected - joining ride..."
      );

      joinRide();
    };

    const handleDisconnect = () => {
      setRideJoined(false);

      joinRequestRef.current =
        false;

      lastSentGpsRef.current =
        null;

      setStatus(
        "Connection lost - reconnecting..."
      );
    };

    const handleRideJoined = (
      data
    ) => {
      const joinedRole =
        data?.role ||
        actualRole ||
        "RIDER";

      setCurrentUserPhone(
        data?.phone ??
          data?.phoneNumber ??
          null
      );

      if (data?.ride) {
        setRideData(
          data.ride
        );
      }

      const joinedStatus =
        String(
          data?.ride?.status ||
            ""
        ).toUpperCase();

      if (
        joinedStatus ===
          "STARTED" ||
        joinedStatus ===
          "PAUSED"
      ) {
        setRideStarted(
          true
        );
      } else {
        setRideStarted(
          false
        );
      }

      setRidePaused(
        joinedStatus ===
          "PAUSED"
      );

      setRideJoined(true);

      setStatus(
        `Ride joined - ${joinedRole}`
      );

      if (
        Array.isArray(
          data?.existingLocations
        )
      ) {
        const existing = {};

        data.existingLocations.forEach(
          (locationData) => {
            const rider =
              normalizeRiderLocation(
                locationData,
                actualUserId,
                joinedRole
              );

            if (!rider) return;

            if (
              rider.isCurrentUser &&
              !rideStarted
            ) {
              return;
            }

            existing[
              String(rider.userId)
            ] = rider;
          }
        );

        setRiders(
          (previous) => ({
            ...previous,
            ...existing,
          })
        );
      }
    };

    const handleRiderConnected = (
      data
    ) => {
      if (!data?.userId) return;

      const riderId =
        String(data.userId);

      setRiders(
        (previous) => {
          const existing =
            previous[riderId];

          if (existing) {
            return {
              ...previous,

              [riderId]: {
                ...existing,

                role:
                  data.role ||
                  existing.role ||
                  "RIDER",

                name:
                  data.name ||
                  existing.name ||
                  "Rider",

                phone:
                  data.phone ||
                  data.phoneNumber ||
                  existing.phone ||
                  null,

                disconnected:
                  false,

                disconnectedAt:
                  null,

                waitingForGps:
                  false,
              },
            };
          }

          return {
            ...previous,

            [riderId]: {
              userId:
                riderId,

              latitude: null,
              longitude: null,
              speed: null,
              heading: null,
              accuracy: null,
              recordedAt: null,

              isCurrentUser:
                riderId ===
                String(actualUserId),

              role:
                data.role ||
                "RIDER",

              name:
                data.name ||
                "Rider",

              phone:
                data.phone ||
                data.phoneNumber ||
                null,

              disconnected:
                false,

              disconnectedAt:
                null,

              waitingForGps:
                true,
            },
          };
        }
      );
    };

    const handleRiderLocationUpdated = (
      data
    ) => {
      const rider =
        normalizeRiderLocation(
          data,
          actualUserId,
          actualRole
        );

      if (!rider) return;

      if (
        rider.isCurrentUser &&
        !rideStarted
      ) {
        return;
      }

      setRiders(
        (previous) => ({
          ...previous,

          [String(rider.userId)]: {
            ...rider,

            disconnected:
              false,

            disconnectedAt:
              null,

            waitingForGps:
              false,
          },
        })
      );
    };

    const handleRiderDisconnected = (
      data
    ) => {
      if (!data?.userId) return;

      const riderId =
        String(data.userId);

      setRiders(
        (previous) => {
          const existing =
            previous[riderId];

          if (!existing) {
            return previous;
          }

          return {
            ...previous,

            [riderId]: {
              ...existing,

              role:
                data.role ||
                existing.role ||
                null,

              disconnected:
                true,

              disconnectedAt:
                new Date().toISOString(),
            },
          };
        }
      );
    };


    const handleRiderLeft = (data) => {
      if (!data?.userId) return;

      const riderId = String(data.userId);

      setRiders((previous) => {
        const updated = { ...previous };
        delete updated[riderId];
        return updated;
      });
    };


    const handleRiderActionAlert = (
      data
    ) => {
      if (!data?.actionType) {
        return;
      }

      if (
        data.rideId &&
        String(data.rideId) !==
          String(cleanRideId)
      ) {
        return;
      }

      const actionType =
        String(
          data.actionType
        )
          .trim()
          .toUpperCase();

      const latitude =
        data.latitude !==
          null &&
        data.latitude !==
          undefined
          ? Number(
              data.latitude
            )
          : null;

      const longitude =
        data.longitude !==
          null &&
        data.longitude !==
          undefined
          ? Number(
              data.longitude
            )
          : null;

      setRiderAction({
        ...data,

        rideId:
          data.rideId ||
          cleanRideId,

        userId:
          data.userId ||
          null,

        name:
          data.name ||
          "Another rider",

        phone:
          data.phone ||
          data.phoneNumber ||
          null,

        role:
          data.role ||
          "RIDER",

        actionType,

        latitude:
          Number.isFinite(
            latitude
          )
            ? latitude
            : null,

        longitude:
          Number.isFinite(
            longitude
          )
            ? longitude
            : null,
      });

      startAlarmSoundAndVibration();
    };

    const handleRiderStationary = (
      data
    ) => {
      if (!data) return;

      if (
        data.rideId &&
        String(data.rideId) !==
          String(cleanRideId)
      ) {
        return;
      }

      if (
        String(data.userId) ===
        String(cleanUserId)
      ) {
        return;
      }

      const alertLevel =
        Number(
          data.alertLevel
        );

      if (
        alertLevel === 5 &&
        String(
          actualRole || ""
        ).toUpperCase() !==
          "LEADER"
      ) {
        return;
      }

      setStationaryAlert({
        ...data,

        stationaryMinutes:
          Number(
            data.stationaryMinutes
          ) || 0,

        alertLevel,
      });

      startAlarmSoundAndVibration();
    };

    const handleRiderStationaryCleared = (
      data
    ) => {
      if (!data) return;

      if (
        data.rideId &&
        String(data.rideId) !==
          String(cleanRideId)
      ) {
        return;
      }

      setStationaryAlert(
        (previous) => {
          if (!previous) {
            return null;
          }

          if (
            !data.userId ||
            String(
              previous.userId
            ) ===
              String(data.userId)
          ) {
            stopAlarmSoundAndVibration();
            return null;
          }

          return previous;
        }
      );
    };

    const handleRideEnded = (
      data
    ) => {
      stopWatching();
      stopAlarmSoundAndVibration();

      setRideStarted(false);
      setRidePaused(false);

      setActualStartLocation(
        null
      );

      setRiders({});

      setStationaryAlert(
        null
      );

      setStatus(
        "Ride has ended"
      );

      window.alert(
        data?.message ||
          "Ride has ended"
      );

      if (
        typeof onRideEnded ===
        "function"
      ) {
        onRideEnded();
      }
    };

    const handleRideStatusChanged =
      (data) => {
        if (
          data?.rideId &&
          String(data.rideId) !==
            String(cleanRideId)
        ) {
          return;
        }

        const nextStatus =
          String(
            data?.status ||
              ""
          ).toUpperCase();

        if (
          nextStatus ===
            "STARTED" ||
          nextStatus ===
            "PAUSED"
        ) {
          setRideStarted(
            true
          );
        } else if (
          nextStatus ===
          "CREATED"
        ) {
          setRideStarted(
            false
          );
        }

        setRidePaused(
          nextStatus ===
            "PAUSED"
        );

        setRideData(
          (previous) => ({
            ...(previous ||
              {}),
            status:
              nextStatus,
          })
        );
      };

    const handleSocketError = (
      error
    ) => {
      setStatus(
        error?.message ||
          "Socket error"
      );
    };

    socket.on(
      "connect",
      handleConnect
    );

    socket.on(
      "disconnect",
      handleDisconnect
    );

    socket.on(
      "ride-joined",
      handleRideJoined
    );

    socket.on(
      "rider-connected",
      handleRiderConnected
    );

    socket.on(
      "rider-location-updated",
      handleRiderLocationUpdated
    );

    socket.on(
      "rider-disconnected",
      handleRiderDisconnected
    );

    socket.on(
  "rider-left",
  handleRiderLeft
);

    socket.on(
      "rider-action-alert",
      handleRiderActionAlert
    );

    socket.on(
      "rider-stationary",
      handleRiderStationary
    );

    socket.on(
      "rider-stationary-cleared",
      handleRiderStationaryCleared
    );

    socket.on(
      "ride-ended",
      handleRideEnded
    );

    socket.on(
      "ride-status-changed",
      handleRideStatusChanged
    );

    socket.on(
      "socket-error",
      handleSocketError
    );

    let statusTimer = null;

    if (socket.connected) {
      joinRide();
    } else {
      statusTimer = setTimeout(
          () => {
            setStatus(
              "Connecting to ride..."
            );
          },
          0
        );

      socket.connect();
    }

    return () => {
      if (statusTimer) {
        clearTimeout(
          statusTimer
        );
      }

      socket.off(
        "connect",
        handleConnect
      );

      socket.off(
        "disconnect",
        handleDisconnect
      );

      socket.off(
        "ride-joined",
        handleRideJoined
      );

      socket.off(
        "rider-connected",
        handleRiderConnected
      );

      socket.off(
        "rider-location-updated",
        handleRiderLocationUpdated
      );

      socket.off(
        "rider-disconnected",
        handleRiderDisconnected
      );

      socket.off(
  "rider-left",
  handleRiderLeft
);

      socket.off(
        "rider-action-alert",
        handleRiderActionAlert
      );

      socket.off(
        "rider-stationary",
        handleRiderStationary
      );

      socket.off(
        "rider-stationary-cleared",
        handleRiderStationaryCleared
      );

      socket.off(
        "ride-ended",
        handleRideEnded
      );

      socket.off(
        "ride-status-changed",
        handleRideStatusChanged
      );

      socket.off(
        "socket-error",
        handleSocketError
      );
    };
  }, [
    actualRideId,
    actualUserId,
    actualRole,
    rideStarted,
    onRideEnded,
    stopWatching,
  ]);

  // ==========================================================
  // SEND REAL GPS
  // ==========================================================

  useEffect(() => {
    if (
      !location ||
      !rideJoined ||
      !rideStarted ||
      ridePaused ||
      !actualRideId ||
      !actualUserId ||
      !socket.connected
    ) {
      return;
    }

    const latitude =
      Number(
        location.latitude
      );

    const longitude =
      Number(
        location.longitude
      );

    const accuracy =
      Number(
        location.accuracy
      );

    if (
      !Number.isFinite(
        latitude
      ) ||
      !Number.isFinite(
        longitude
      ) ||
      !Number.isFinite(
        accuracy
      ) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180 ||
      accuracy < 0 ||
      accuracy > MAX_GPS_ACCURACY
    ) {
      return;
    }

    let speed = null;

    if (
      location.speed !==
        null &&
      location.speed !==
        undefined
    ) {
      const value =
        Number(
          location.speed
        );

      if (
        Number.isFinite(
          value
        ) &&
        value >= 0
      ) {
        speed = value;
      }
    }

    let heading = null;

    if (
      location.heading !==
        null &&
      location.heading !==
        undefined
    ) {
      const value =
        Number(
          location.heading
        );

      if (
        Number.isFinite(
          value
        ) &&
        value >= 0 &&
        value <= 360
      ) {
        heading = value;
      }
    }

    const now =
      Date.now();

    const previous =
      lastSentGpsRef.current;

    if (previous) {
      const latitudeDifference =
        Math.abs(
          latitude -
            previous.latitude
        );

      const longitudeDifference =
        Math.abs(
          longitude -
            previous.longitude
        );

      const timeDifference =
        now -
        previous.time;

      const sameCoordinates =
        latitudeDifference <
          MIN_COORDINATE_CHANGE &&
        longitudeDifference <
          MIN_COORDINATE_CHANGE;

      if (
        sameCoordinates &&
        timeDifference <
          GPS_DUPLICATE_WINDOW
      ) {
        return;
      }
    }

    const payload = {
  rideId: String(actualRideId).trim(),
  latitude,
  longitude,
  accuracy,
  speed,
  heading,
};

    lastSentGpsRef.current = {
      latitude,
      longitude,
      time: now,
    };

    socket.emit(
      "location-update",
      payload
    );
  }, [
    location,
    rideJoined,
    rideStarted,
    ridePaused,
    actualRideId,
    actualUserId,
  ]);

  // ==========================================================
  // ADD OWN REAL GPS TO MAP
  // ==========================================================

  useEffect(() => {
    if (
      !location ||
      !actualUserId ||
      !rideJoined ||
      !rideStarted
    ) {
      return;
    }

    const rider =
      normalizeRiderLocation(
        {
          userId: actualUserId,

          latitude:
            location.latitude,

          longitude:
            location.longitude,

          accuracy:
            location.accuracy,

          speed:
            location.speed,

          heading:
            location.heading,

          recordedAt:
            new Date().toISOString(),

          role:
            actualRole,

          phone:
            currentUserPhone ||
            null,
        },
        actualUserId,
        actualRole
      );

    if (!rider) return;

    const updateTimer =
      setTimeout(
        () => {
          setRiders(
            (previous) => ({
              ...previous,

              [String(actualUserId)]: {
                ...rider,

                isCurrentUser: true,

                disconnected:
                  false,

                disconnectedAt:
                  null,

                waitingForGps:
                  false,
              },
            })
          );
        },
        0
      );

    return () =>
      clearTimeout(
        updateTimer
      );
  }, [
    location,
    actualUserId,
    actualRole,
    rideJoined,
    rideStarted,
    currentUserPhone,
  ]);

  // ==========================================================
  // REMOVE DISCONNECTED RIDERS
  // ==========================================================

  useEffect(() => {
    const cleanupInterval =
      setInterval(() => {
        const now =
          Date.now();

        setRiders(
          (previous) => {
            let changed =
              false;

            const updated = {
              ...previous,
            };

            Object.entries(
              updated
            ).forEach(
              ([
                riderId,
                rider,
              ]) => {
                if (
                  !rider.disconnected ||
                  !rider.disconnectedAt
                ) {
                  return;
                }

                const disconnectedTime =
                  new Date(
                    rider.disconnectedAt
                  ).getTime();

                if (
                  Number.isFinite(
                    disconnectedTime
                  ) &&
                  now -
                    disconnectedTime >=
                    DISCONNECTED_RIDER_TIMEOUT
                ) {
                  delete updated[
                    riderId
                  ];

                  changed =
                    true;
                }
              }
            );

            return changed
              ? updated
              : previous;
          }
        );
      }, 5000);

    return () =>
      clearInterval(
        cleanupInterval
      );
  }, []);

  // ==========================================================
  // GPS ERROR
  // ==========================================================

  useEffect(() => {
    if (!locationError) return;

    const updateTimer =
      setTimeout(
        () => {
          if (location) {
            setStatus(
              `Live tracking - ${
                actualRole
              }`
            );
            return;
          }

          setStatus(
            `GPS: ${locationError}`
          );
        },
        0
      );

    return () =>
      clearTimeout(
        updateTimer
      );
  }, [
    locationError,
    location,
    actualRole,
  ]);

  // ==========================================================
  // START RIDE
  // ==========================================================

  const handleStartRide = () => {
    if (!rideJoined) {
      setStatus(
        "Wait until the ride has joined."
      );
      return;
    }

    if (!socket.connected) {
      setStatus(
        "Connection lost. Reconnect before starting the ride."
      );
      return;
    }

    if (
      location &&
      Number.isFinite(
        Number(
          location.latitude
        )
      ) &&
      Number.isFinite(
        Number(
          location.longitude
        )
      )
    ) {
      setActualStartLocation([
        Number(
          location.latitude
        ),
        Number(
          location.longitude
        ),
      ]);
    }

    const sendStartRide = () => {
      socket.emit(
        "start-ride",
        {},
        (response) => {
          if (
            !response?.success
          ) {
            setStatus(
              response?.message ||
                "Unable to start the ride."
            );
            return;
          }

          setRideStarted(
            true
          );

          setRidePaused(
            false
          );

          setStatus(
            "Ride started"
          );
        }
      );
    };

    sendStartRide();
  };

  // ==========================================================
  // ROUTE
  // ==========================================================

  const routeCoordinates =
    extractRouteCoordinates(
      rideData?.routeGeometry ??
        rideData?.route_geometry
    );

  const totalRouteDistance =
    calculateRouteDistanceKm(
      routeCoordinates
    );

  // ==========================================================
  // CURRENT RIDER ROUTE PROGRESS & TURN MANEUVER
  // ==========================================================

  const progressResult =
    rideStarted &&
    location &&
    routeCoordinates.length >= 2
      ? getRouteProgressKm(
          routeCoordinates,
          Number(location.latitude),
          Number(location.longitude)
        )
      : { progress: null, closestIndex: 0 };

  const gpsRouteProgress = progressResult.progress;
  const closestRouteIndex = progressResult.closestIndex;

  let compassBearing = 0;
  if (routeCoordinates.length >= 2 && location) {
    const targetIndex = Math.min(closestRouteIndex + 5, routeCoordinates.length - 1);
    const targetPoint = routeCoordinates[targetIndex];
    if (targetPoint) {
      compassBearing = calculateBearing(
        Number(location.latitude),
        Number(location.longitude),
        targetPoint.latitude,
        targetPoint.longitude
      );
    }
  }

  // ==========================================================
  // TRAVELLED DISTANCE
  // ==========================================================

  const travelledDistance =
    rideStarted
      ? Number.isFinite(
          gpsRouteProgress
        )
        ? Math.min(
            totalRouteDistance,
            Math.max(
              0,
              gpsRouteProgress
            )
          )
        : 0
      : null;

  // ==========================================================
  // REMAINING DISTANCE & ETA
  // ==========================================================

  const remainingDistance =
    rideStarted
      ? calculateRemainingDistanceKm(
          totalRouteDistance,
          travelledDistance
        )
      : null;

  const currentSpeedKmh = Number.isFinite(location?.speed) ? location.speed : 0;
  const destinationEta = formatEta(remainingDistance, currentSpeedKmh);

  const viaLocationsList = rideData?.viaLocations || [];
  const hasViaPoints = Array.isArray(viaLocationsList) && viaLocationsList.length > 0;

  const via1Eta = hasViaPoints && viaLocationsList.length >= 1 ? formatEta(remainingDistance * (1 / (viaLocationsList.length + 1)), currentSpeedKmh) : null;
  const via2Eta = hasViaPoints && viaLocationsList.length >= 2 ? formatEta(remainingDistance * (2 / (viaLocationsList.length + 1)), currentSpeedKmh) : null;

  // ==========================================================
  // GPS DISPLAY VALUES
  // ==========================================================

  const gpsAccuracy =
    location?.accuracy !==
      null &&
    location?.accuracy !==
      undefined
      ? Number(
          location.accuracy
        )
      : null;

  const gpsSpeedMs =
    location?.speed !==
      null &&
    location?.speed !==
      undefined
      ? Number(
          location.speed
        )
      : null;

  const gpsSpeedKmh =
    Number.isFinite(
      gpsSpeedMs
    )
      ? gpsSpeedMs
      : null;

  // ==========================================================
  // END RIDE
  // ==========================================================

  
  // ==========================================================
  // END MY RIDE - LEAVE INDIVIDUALLY
  // ==========================================================

  const handleEndRide = () => {
    const confirmed = window.confirm(
      "Are you sure you want to leave this ride?"
    );

    if (!confirmed) return;

    if (!socket.connected) {
      setStatus(
        "Connection lost. Unable to leave ride."
      );
      return;
    }

    socket.emit(
      "end-ride",
      {
        rideId: String(actualRideId).trim(),
      },
      (response) => {
        if (!response?.success) {
          setStatus(
            response?.message || "Unable to leave ride."
          );
          return;
        }

        stopWatching();
        stopAlarmSoundAndVibration();

        setRideStarted(false);
        setActualStartLocation(null);
        setRiders({});
        setStationaryAlert(null);

        setStatus("You have left the ride.");

        if (typeof onRideEnded === "function") {
          onRideEnded();
        }
      }
    );
  };

  // ==========================================================
  // UI
  // ==========================================================

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        background: "#e5e7eb",
        position: "relative",
        touchAction: "none",
      }}
    >
      {/* ====================================================
          STATIONARY RIDER POPUP
      ==================================================== */}

      <StationaryRiderPopup
        alert={
          stationaryAlert
        }
        onClose={() => {
          stopAlarmSoundAndVibration();
          if ("vibrate" in navigator) {
            navigator.vibrate(0);
          }
          setStationaryAlert(null);
        }}
      />

      {/* ====================================================
          RIDER ACTION POPUP
      ==================================================== */}

      <RiderActionPopup
        action={riderAction}
        currentLocation={location}
        onClose={() => {
          stopAlarmSoundAndVibration();
          setRiderAction(null);
        }}
      />

      {/* ====================================================
          FULL SCREEN MAP
      ==================================================== */}

      <div
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          zIndex: 1,
        }}
      >
        <RideMap
          riders={riders}
          rideData={rideData}
          rideStarted={
            rideStarted
          }
          actualStartLocation={
            actualStartLocation
          }
          isStatusExpanded={isStatusExpanded}
        />
      </div>


      {/* ====================================================
          LARGER GOOGLE MAPS STYLE COMPASS WIDGET (TOP RIGHT)
      ==================================================== */}

      {rideStarted && (
        <div
          style={{
            position: "absolute",
            right: "12px",
            top: "23px",
            zIndex: 400,
            width: "56px",
            height: "56px",
            borderRadius: "50%",
            background: "#ffffff",
            border: "1px solid rgba(0,0,0,0.15)",
            boxShadow: "0 4px 16px rgba(0,0,0,0.25)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            touchAction: "manipulation",
            padding: 0,
          }}
          onClick={() => {
            if (location && Number.isFinite(Number(location.latitude))) {
              setActualStartLocation([Number(location.latitude), Number(location.longitude)]);
            }
          }}
          title="Google Maps Style Compass"
        >
          <div
            style={{
              width: "44px",
              height: "44px",
              position: "relative",
              transform: `rotate(${-compassBearing}deg)`,
              transition: "transform 0.2s ease-out",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <span style={{ position: "absolute", top: "-2px", fontSize: "10px", fontWeight: 900, color: "#dc2626" }}>N</span>
            <span style={{ position: "absolute", bottom: "-2px", fontSize: "10px", fontWeight: 900, color: "#6b7280" }}>S</span>
            <span style={{ position: "absolute", left: "-1px", fontSize: "10px", fontWeight: 900, color: "#6b7280" }}>W</span>
            <span style={{ position: "absolute", right: "-1px", fontSize: "10px", fontWeight: 900, color: "#6b7280" }}>E</span>

            <svg width="28" height="28" viewBox="0 0 24 24" style={{ position: "absolute" }}>
              <polygon points="12,2 16,12 12,10" fill="#dc2626" />
              <polygon points="12,22 16,12 12,14" fill="#9ca3af" />
              <polygon points="12,2 8,12 12,10" fill="#ef4444" />
              <polygon points="12,22 8,12 12,14" fill="#d1d5db" />
            </svg>
          </div>
        </div>
      )}

      {/* ====================================================
          COLLAPSIBLE GPS / DISTANCE STATUS CARD (BOTTOM)
      ==================================================== */}

      {rideStarted && (
        <div
          style={{
            position: "absolute",
            left: "12px",
            right: "12px",
            bottom: "calc(90px + env(safe-area-inset-bottom))",
            zIndex: 900,
            background: "rgba(255,255,255,0.96)",
            color: "#111827",
            borderRadius: "16px",
            padding: "10px 14px",
            boxShadow: "0 4px 18px rgba(0,0,0,0.20)",
            fontSize: "11px",
            backdropFilter: "blur(8px)",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
          }}
        >
          {/* HEADER ROW WITH TOGGLE BUTTON & END RIDE FOR LEADER */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div
              style={{
                fontWeight: 900,
                fontSize: "12px",
                display: "flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <span>{location ? "📍 GPS Active" : "📍 Waiting for GPS"}</span>
              <span style={{ color: location ? "#16a34a" : "#d97706", fontWeight: 800 }}>
                ({location ? "LIVE" : "WAITING"})
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              {/* END RIDE BUTTON (SMALL, PLACED NEXT TO STATS TOGGLE) */}
              {rideStarted && (
                <button
                  type="button"
                  onClick={handleEndRide}
                  style={{
                    background: "#dc2626",
                    border: "none",
                    borderRadius: "8px",
                    padding: "4px 10px",
                    fontSize: "10px",
                    fontWeight: 900,
                    cursor: "pointer",
                    color: "#ffffff",
                    touchAction: "manipulation",
                  }}
                >
                  🏁 End Ride
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsStatusExpanded(!isStatusExpanded)}
                style={{
                  background: "#f3f4f6",
                  border: "1px solid #d1d5db",
                  borderRadius: "8px",
                  padding: "3px 8px",
                  fontSize: "10px",
                  fontWeight: 800,
                  cursor: "pointer",
                  color: "#374151",
                }}
              >
                {isStatusExpanded ? "▼ Hide Details" : "▲ View Stats"}
              </button>
            </div>
          </div>

          {/* COLLAPSIBLE CONTENT CONTAINER */}
          {isStatusExpanded && (
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "4px" }}>
              {location && (
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "5px 12px",
                    lineHeight: 1.3,
                  }}
                >
                  <span>
                    {Number(location.latitude).toFixed(5)}, {Number(location.longitude).toFixed(5)}
                  </span>
                  {Number.isFinite(gpsAccuracy) && <span>± {gpsAccuracy.toFixed(0)} m</span>}
                  {Number.isFinite(gpsSpeedKmh) && <span>{gpsSpeedKmh.toFixed(1)} km/h</span>}
                </div>
              )}

              {routeCoordinates.length >= 2 && (
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                    marginTop: "4px",
                    paddingTop: "6px",
                    borderTop: "1px solid #e5e7eb",
                    fontWeight: 700,
                  }}
                >
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                    <span>Route: {formatDistance(totalRouteDistance)}</span>
                    <span>Remaining: {formatDistance(remainingDistance)}</span>
                    <span>Travelled: {formatDistance(travelledDistance)}</span>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", color: "#2563eb" }}>
                    {hasViaPoints && via1Eta && <span>Estimated for V1: {via1Eta}</span>}
                    {hasViaPoints && via2Eta && <span>Estimated for V2: {via2Eta}</span>}
                    <span>
                      {hasViaPoints ? "Destination ETA" : "Estimated Time"}: {destinationEta}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ====================================================
          RIDE READY MESSAGE
      ==================================================== */}

      {!rideStarted &&
        rideJoined && (
          <div
            style={{
              position: "absolute",
              left: "12px",
              right: "12px",
              bottom: "calc(180px + env(safe-area-inset-bottom))",
              zIndex: 900,
              background: "rgba(17,24,39,0.92)",
              color: "white",
              borderRadius: "16px",
              padding: "12px 14px",
              textAlign: "center",
              fontSize: "12px",
              boxShadow: "0 4px 18px rgba(0,0,0,0.22)",
            }}
          >
            🏁 Ride ready — press Start Ride when you are ready.
          </div>
        )}

      {/* ====================================================
          GPS ERROR
      ==================================================== */}

      {locationError &&
        rideStarted &&
        !location && (
          <div
            style={{
              position: "absolute",
              left: "12px",
              right: "12px",
              bottom: "calc(150px + env(safe-area-inset-bottom))",
              zIndex: 900,
              background: "rgba(127,29,29,0.94)",
              color: "white",
              borderRadius: "16px",
              padding: "12px 14px",
              textAlign: "center",
              fontSize: "12px",
            }}
          >
            📍 {locationError}
          </div>
        )}

      {/* ====================================================
          RIDE PAUSED
      ==================================================== */}

      {ridePaused && (
        <div
          style={{
            position: "absolute",
            left: "12px",
            right: "12px",
            bottom:
              "calc(150px + env(safe-area-inset-bottom))",
            zIndex: 900,
            background:
              "rgba(180,83,9,0.96)",
            color: "white",
            borderRadius:
              "16px",
            padding:
              "12px 14px",
            textAlign:
              "center",
            fontSize:
              "12px",
            fontWeight:
              800,
            boxShadow:
              "0 4px 18px rgba(0,0,0,0.22)",
          }}
        >
          ⏸ Ride paused by the leader. GPS and ride actions are paused.
        </div>
      )}

      {/* ====================================================
          RIDER ACTIONS
      ==================================================== */}

      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          zIndex: 1000,
          padding: "8px 12px",
          paddingBottom: "max(10px, env(safe-area-inset-bottom))",
          background: "linear-gradient(transparent, rgba(0,0,0,0.12))",
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            pointerEvents: "auto",
          }}
        >
          <RiderActions
            rideId={actualRideId}
            userId={actualUserId}
            location={location}
            locationError={
              locationError
            }
            ridePaused={
              ridePaused
            }
            rideStarted={
              rideStarted
            }
            canStartRide={
              actualRole ===
              "LEADER"
            }
            onStartRide={
              handleStartRide
            }
          />
        </div>
      </div>
    </div>
  );
}

export default RideTracking;