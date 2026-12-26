import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

// ============================================================
// CONSTANTS
// ============================================================

const MAX_GPS_ACCURACY = 1000;

const STATIONARY_DISTANCE_METERS = 3;

const MAX_REASONABLE_SPEED_KMH = 250;

// ============================================================
// COORDINATE VALIDATION
// ============================================================

function isValidCoordinate(
  latitude,
  longitude
) {
  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

// ============================================================
// HAVERSINE DISTANCE
// Returns distance in meters
// ============================================================

function calculateDistanceMeters(
  latitude1,
  longitude1,
  latitude2,
  longitude2
) {
  const earthRadius = 6371000;

  const lat1 =
    (latitude1 * Math.PI) / 180;

  const lat2 =
    (latitude2 * Math.PI) / 180;

  const deltaLatitude =
    ((latitude2 - latitude1) *
      Math.PI) /
    180;

  const deltaLongitude =
    ((longitude2 - longitude1) *
      Math.PI) /
    180;

  const a =
    Math.sin(
      deltaLatitude / 2
    ) ** 2 +
    Math.cos(lat1) *
      Math.cos(lat2) *
      Math.sin(
        deltaLongitude / 2
      ) ** 2;

  const c =
    2 *
    Math.atan2(
      Math.sqrt(a),
      Math.sqrt(1 - a)
    );

  return (
    earthRadius * c
  );
}

// ============================================================
// SPEED CALCULATION
// ============================================================

function calculateSpeedKmh(
  previousPosition,
  currentPosition
) {
  if (
    !previousPosition ||
    !currentPosition
  ) {
    return null;
  }

  const previousTimestamp =
    Number(
      previousPosition.timestamp
    );

  const currentTimestamp =
    Number(
      currentPosition.timestamp
    );

  if (
    !Number.isFinite(
      previousTimestamp
    ) ||
    !Number.isFinite(
      currentTimestamp
    )
  ) {
    return null;
  }

  const timeSeconds =
    (
      currentTimestamp -
      previousTimestamp
    ) / 1000;

  if (
    !Number.isFinite(
      timeSeconds
    ) ||
    timeSeconds <= 0
  ) {
    return null;
  }

  const distanceMeters =
    calculateDistanceMeters(
      previousPosition.latitude,
      previousPosition.longitude,
      currentPosition.latitude,
      currentPosition.longitude
    );

  if (
    !Number.isFinite(
      distanceMeters
    )
  ) {
    return null;
  }

  if (
    distanceMeters <=
    STATIONARY_DISTANCE_METERS
  ) {
    return 0;
  }

  const speedMetersPerSecond =
    distanceMeters /
    timeSeconds;

  const speedKmh =
    speedMetersPerSecond * 3.6;

  if (
    !Number.isFinite(
      speedKmh
    ) ||
    speedKmh < 0 ||
    speedKmh >
      MAX_REASONABLE_SPEED_KMH
  ) {
    return null;
  }

  return speedKmh;
}

// ============================================================
// NORMALIZE POSITION
// ============================================================

function normalizePosition(
  position,
  previousPosition
) {
  if (!position?.coords) {
    return null;
  }

  const latitude =
    Number(
      position.coords.latitude
    );

  const longitude =
    Number(
      position.coords.longitude
    );

  const accuracy =
    Number(
      position.coords.accuracy
    );

  // ----------------------------------------------------------
  // COORDINATE VALIDATION
  // ----------------------------------------------------------

  if (
    !isValidCoordinate(
      latitude,
      longitude
    )
  ) {
    console.warn(
      "Ignoring invalid GPS coordinates:",
      {
        latitude,
        longitude,
      }
    );

    return null;
  }

  // ----------------------------------------------------------
  // ACCURACY VALIDATION
  // ----------------------------------------------------------

  if (
    !Number.isFinite(
      accuracy
    ) ||
    accuracy <= 0 ||
    accuracy > MAX_GPS_ACCURACY
  ) {
    console.warn(
      "Ignoring GPS reading because accuracy is invalid:",
      accuracy
    );

    return null;
  }

  const timestamp =
    Number(
      position.timestamp
    ) ||
    Date.now();

  // ==========================================================
  // SPEED
  // ==========================================================

  let speedKmh = null;

  if (
    position.coords.speed !== null &&
    position.coords.speed !== undefined
  ) {
    const speedMetersPerSecond =
      Number(
        position.coords.speed
      );

    if (
      Number.isFinite(
        speedMetersPerSecond
      ) &&
      speedMetersPerSecond >= 0
    ) {
      speedKmh =
        speedMetersPerSecond *
        3.6;
    }
  }

  // ==========================================================
  // FALLBACK SPEED CALCULATION
  // ==========================================================

  if (
    speedKmh === null
  ) {
    speedKmh =
      calculateSpeedKmh(
        previousPosition,
        {
          latitude,
          longitude,
          timestamp,
        }
      );
  }

  if (
    speedKmh !== null &&
    (
      !Number.isFinite(
        speedKmh
      ) ||
      speedKmh < 0 ||
      speedKmh >
        MAX_REASONABLE_SPEED_KMH
    )
  ) {
    speedKmh = null;
  }

  // ==========================================================
  // HEADING
  // ==========================================================

  let heading = null;

  if (
    position.coords.heading !== null &&
    position.coords.heading !== undefined
  ) {
    const value =
      Number(
        position.coords.heading
      );

    if (
      Number.isFinite(value) &&
      value >= 0 &&
      value <= 360
    ) {
      heading = value;
    }
  }

  // ==========================================================
  // RETURN REAL GPS DATA
  // ==========================================================

  return {
    latitude,
    longitude,

    accuracy,

    speed:
      speedKmh !== null
        ? Number(
            speedKmh.toFixed(2)
          )
        : null,

    heading,

    timestamp,
  };
}

// ============================================================
// USE LOCATION
// ============================================================

export default function useLocation(
  enabled = true
) {
  const [
    location,
    setLocation,
  ] = useState(null);

  const [
    locationError,
    setLocationError,
  ] = useState(null);

  const [
    isTracking,
    setIsTracking,
  ] = useState(false);

  const watchIdRef =
    useRef(null);

  const mountedRef =
    useRef(false);

  const previousPositionRef =
    useRef(null);

  // ==========================================================
  // STOP WATCHING
  // ==========================================================

  const stopWatching =
    useCallback(() => {
      if (
        watchIdRef.current !== null &&
        navigator.geolocation
      ) {
        console.log(
          "Stopping GPS watch:",
          watchIdRef.current
        );

        navigator.geolocation.clearWatch(
          watchIdRef.current
        );

        watchIdRef.current =
          null;
      }

      previousPositionRef.current =
        null;

      if (
        mountedRef.current
      ) {
        setIsTracking(false);
        setLocation(null);
        setLocationError(null);
      }
    }, []);

  // ==========================================================
  // START WATCHING
  // ==========================================================

  const startWatching =
    useCallback(() => {
      if (
        !navigator.geolocation
      ) {
        const message =
          "Geolocation is not supported by this browser.";

        console.error(
          message
        );

        if (
          mountedRef.current
        ) {
          setLocationError(
            message
          );

          setIsTracking(
            false
          );
        }

        return;
      }

      if (
        watchIdRef.current !== null
      ) {
        return;
      }

      previousPositionRef.current =
        null;

      setLocationError(null);

      setIsTracking(true);

      console.log(
        "Starting REAL device GPS..."
      );

      const watchId =
        navigator.geolocation.watchPosition(
          (position) => {
            console.log(
              "RAW DEVICE GPS:",
              {
                latitude:
                  position.coords.latitude,

                longitude:
                  position.coords.longitude,

                accuracy:
                  position.coords.accuracy,

                speed:
                  position.coords.speed,

                heading:
                  position.coords.heading,

                timestamp:
                  position.timestamp,
              }
            );

            const previousPosition =
              previousPositionRef.current;

            const normalized =
              normalizePosition(
                position,
                previousPosition
              );

            if (
              !normalized
            ) {
              console.warn(
                "GPS reading rejected."
              );

              return;
            }

            if (
              !mountedRef.current
            ) {
              return;
            }

            previousPositionRef.current =
              normalized;

            setLocation(
              normalized
            );

            setLocationError(
              null
            );

            console.log(
              "ACCEPTED REAL GPS:",
              normalized
            );
          },

          (positionError) => {
            console.error(
              "GPS ERROR:",
              {
                code:
                  positionError?.code,

                message:
                  positionError?.message,
              }
            );

            if (
              !mountedRef.current
            ) {
              return;
            }

            let message =
              positionError?.message ||
              "Unable to obtain GPS location.";

            if (
              positionError?.code === 1
            ) {
              message =
                "GPS permission denied. Please allow location access for this app.";
            }

            if (
              positionError?.code === 2
            ) {
              message =
                "Device GPS position is currently unavailable.";
            }

            if (
              positionError?.code === 3
            ) {
              message =
                "GPS request timed out. Waiting for another GPS reading...";
            }

            setLocationError(
              message
            );
          },

          {
            enableHighAccuracy:
              true,

            maximumAge:
              0,

            timeout:
              15000,
          }
        );

      watchIdRef.current =
        watchId;

      console.log(
        "GPS watch started:",
        watchId
      );
    }, []);

  // ==========================================================
  // ENABLE / DISABLE GPS
  // ==========================================================

  useEffect(() => {
    mountedRef.current =
      true;

    if (enabled) {
      startWatching();
    } else {
      stopWatching();
    }

    return () => {
      mountedRef.current =
        false;

      if (
        watchIdRef.current !== null &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(
          watchIdRef.current
        );

        watchIdRef.current =
          null;
      }

      previousPositionRef.current =
        null;
    };
  }, [
    enabled,
    startWatching,
    stopWatching,
  ]);

  // ==========================================================
  // RETURN
  // ==========================================================

  return {
    location,

    locationError,

    isTracking,

    startWatching,

    stopWatching,
  };
}