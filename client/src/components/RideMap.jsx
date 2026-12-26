import { useCallContext } from "../context/callContextState";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  Tooltip,
  useMap,
} from "react-leaflet";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import L from "leaflet";
import "leaflet/dist/leaflet.css";

// ============================================================
// LEAFLET DEFAULT ICON FIX
// ============================================================

delete L.Icon.Default.prototype._getIconUrl;

L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

// ============================================================
// CUSTOM RIDER ICON (GOOGLE MAPS NAVIGATION PUCK)
// ============================================================

function createRiderIcon({
  isCurrentUser,
  role,
  disconnected,
  heading,
  rideStarted,
}) {
  if (isCurrentUser && rideStarted) {
    const rotation = Number.isFinite(heading) ? heading : 0;
    return L.divIcon({
      className: "",
      html: `
        <div style="
          position: relative;
          width: 54px;
          height: 54px;
          display: flex;
          align-items: center;
          justify-content: center;
        ">
          <!-- DIRECTION BEAM -->
          <div style="
            position: absolute;
            width: 0;
            height: 0;
            border-left: 10px solid transparent;
            border-right: 10px solid transparent;
            border-bottom: 22px solid #2563eb;
            top: 2px;
            transform-origin: center 25px;
            transform: rotate(${rotation}deg);
            filter: drop-shadow(0 2px 5px rgba(37,99,235,0.5));
          "></div>

          <!-- HALO -->
          <div style="
            position: absolute;
            width: 32px;
            height: 32px;
            border-radius: 50%;
            background: rgba(37, 99, 235, 0.25);
            border: 1px solid rgba(37, 99, 235, 0.4);
          "></div>

          <!-- CENTER BLUE DOT -->
          <div style="
            position: absolute;
            width: 18px;
            height: 18px;
            border-radius: 50%;
            background: #1d4ed8;
            border: 3px solid #ffffff;
            box-shadow: 0 3px 10px rgba(0,0,0,0.35);
          "></div>
        </div>
      `,
      iconSize: [54, 54],
      iconAnchor: [27, 27],
      popupAnchor: [0, -27],
    });
  }

  let background = "#2563eb";

  if (!isCurrentUser && role === "LEADER") {
    background = "#16a34a";
  } else if (!isCurrentUser) {
    background = "#0ea5e9";
  }

  if (disconnected) {
    background = "#ca8a04";
  }

  return L.divIcon({
    className: "",
    html: `
      <div style="
        display:flex;
        align-items:center;
        justify-content:center;
        width:32px;
        height:32px;
      ">
        <div style="
          background:${background};
          width:18px;
          height:18px;
          border-radius:50%;
          box-shadow:0 3px 10px rgba(0,0,0,0.35);
          border:2px solid white;
        "></div>
      </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  });
}

// ============================================================
// ROUTE MARKERS
// ============================================================

function createStartIcon() {
  return L.divIcon({
    className: "",
    html: `
      <div style="
        width:36px;height:36px;border-radius:50%;
        background:#16a34a;color:white;
        display:flex;align-items:center;justify-content:center;
        font-size:16px;font-weight:900;
        border:3px solid white;
        box-shadow:0 3px 12px rgba(0,0,0,0.35);
      ">S</div>
    `,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
  });
}

function createViaIcon(index) {
  return L.divIcon({
    className: "",
    html: `
      <div style="
        width:34px;height:34px;border-radius:50%;
        background:#f59e0b;color:white;
        display:flex;align-items:center;justify-content:center;
        font-size:13px;font-weight:900;
        border:3px solid white;
        box-shadow:0 3px 12px rgba(0,0,0,0.35);
      ">V${index}</div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -17],
  });
}

function createDestinationIcon() {
  return L.divIcon({
    className: "",
    html: `
      <div style="
        width:36px;height:36px;border-radius:50%;
        background:#dc2626;color:white;
        display:flex;align-items:center;justify-content:center;
        font-size:16px;font-weight:900;
        border:3px solid white;
        box-shadow:0 3px 12px rgba(0,0,0,0.35);
      ">D</div>
    `,
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    popupAnchor: [0, -18],
  });
}

// ============================================================
// FORWARD-LOOKING OFFSET CALCULATION
// ============================================================

function getForwardLookOffsetCenter(map, lat, lng, zoom = 17.5) {
  const targetPoint = map.project([lat, lng], zoom);
  const shiftedPoint = targetPoint.add([0, -100]);
  return map.unproject(shiftedPoint, zoom);
}

// ============================================================
// MAP CONTROLLER (FOCUS ACTION TRIGGER)
// ============================================================

function MapFocusHandler({
  currentRider,
  focusTrigger,
  followEnabled,
  onManualMove,
}) {
  const map = useMap();
  const lastFocusTriggerRef =
    useRef(0);

  useEffect(() => {
    if (
      !followEnabled ||
      !currentRider
    ) {
      return;
    }

    const latitude = Number(currentRider.latitude);
    const longitude = Number(currentRider.longitude);

    if (
      Number.isFinite(
        latitude
      ) &&
      Number.isFinite(
        longitude
      )
    ) {
      const offsetCenter =
        getForwardLookOffsetCenter(
          map,
          latitude,
          longitude,
          17.5
        );

      if (
        focusTrigger !==
        lastFocusTriggerRef.current
      ) {
        lastFocusTriggerRef.current =
          focusTrigger;

        map.flyTo(
          offsetCenter,
          17.5,
          {
            animate: true,
            duration: 1.0,
          }
        );
      } else {
        map.panTo(
          offsetCenter,
          {
            animate: true,
            duration: 0.8,
          }
        );
      }
    }
  }, [
    focusTrigger,
    currentRider,
    followEnabled,
    map,
  ]);

  useEffect(() => {
    const handleManualMove =
      () => {
        map.stop();
        onManualMove();
      };

    map.on(
      "dragstart",
      handleManualMove
    );

    return () => {
      map.off(
        "dragstart",
        handleManualMove
      );
    };
  }, [
    map,
    onManualMove,
  ]);

  return null;
}

// ============================================================
// ROUTE INITIAL & LIVE TRACKING VIEW
// ============================================================

function RouteInitialView({
  route,
  startLocation,
  viaLocations,
  destinationLocation,
}) {
  const map = useMap();

  const fittedRouteKeyRef = useRef(null);

  const routeKey = useMemo(() => {
    if (!route || route.length < 2) return null;

    const first = route[0];
    const last = route[route.length - 1];

    return [
      route.length,
      first?.[0],
      first?.[1],
      last?.[0],
      last?.[1],
      startLocation?.[0],
      startLocation?.[1],
      destinationLocation?.[0],
      destinationLocation?.[1],
      viaLocations
        .map((via) => via.position?.join(","))
        .join("|"),
    ].join(":");
  }, [
    route,
    startLocation,
    viaLocations,
    destinationLocation,
  ]);

  // ==========================================================
  // BEFORE START RIDE -> SHOW COMPLETE ROUTE
  // ==========================================================

  useEffect(() => {
    if (!routeKey || !route || route.length < 2) {
      return;
    }

    if (fittedRouteKeyRef.current === routeKey) {
      return;
    }

    const bounds = L.latLngBounds(route);

    if (startLocation) {
      bounds.extend(startLocation);
    }

    if (Array.isArray(viaLocations)) {
      viaLocations.forEach((via) => {
        if (via?.position) {
          bounds.extend(via.position);
        }
      });
    }

    if (destinationLocation) {
      bounds.extend(destinationLocation);
    }

    if (!bounds.isValid()) return;

    map.fitBounds(bounds, {
      paddingTopLeft: [35, 120],
      paddingBottomRight: [35, 190],
      maxZoom: 20,
      animate: fittedRouteKeyRef.current !== null,
      duration: 0.8,
    });

    fittedRouteKeyRef.current = routeKey;
  }, [
    map,
    routeKey,
    route,
    startLocation,
    viaLocations,
    destinationLocation,
  ]);

  return null;
}

// ============================================================
// HELPERS
// ============================================================

function isValidRider(rider) {
  if (!rider || !rider.userId) return false;

  const latitude = Number(rider.latitude);
  const longitude = Number(rider.longitude);

  return (
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180
  );
}

function normalizeCoordinate(latitude, longitude) {
  const lat = Number(latitude);
  const lng = Number(longitude);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return null;
  }

  return [lat, lng];
}

function getClosestRouteIndex(
  route,
  latitude,
  longitude
) {
  if (
    !Array.isArray(route) ||
    route.length === 0
  ) {
    return 0;
  }

  let closestIndex = 0;
  let closestDistance =
    Number.POSITIVE_INFINITY;

  route.forEach(
    (point, index) => {
      const latDifference =
        Number(point[0]) -
        latitude;

      const lngDifference =
        Number(point[1]) -
        longitude;

      const distance =
        latDifference *
          latDifference +
        lngDifference *
          lngDifference;

      if (
        distance <
        closestDistance
      ) {
        closestDistance =
          distance;
        closestIndex =
          index;
      }
    }
  );

  return closestIndex;
}

function extractRouteGeometry(routeGeometry) {
  try {
    if (
      routeGeometry === null ||
      routeGeometry === undefined ||
      routeGeometry === ""
    ) {
      return null;
    }

    if (
      typeof routeGeometry === "object"
    ) {
      return routeGeometry;
    }

    if (
      typeof routeGeometry === "string"
    ) {
      const trimmed =
        routeGeometry.trim();

      if (!trimmed) {
        return null;
      }

      if (
        trimmed.startsWith("{") ||
        trimmed.startsWith("[")
      ) {
        try {
          return JSON.parse(trimmed);
        } catch (error) {
          console.error(
            "Unable to parse route geometry:",
            error
          );

          return null;
        }
      }

      if (isHexWkbString(trimmed)) {
        const coordinates =
          parseWkbHexLineString(trimmed);

        if (coordinates.length === 0) {
          return null;
        }

        return {
          type: "LineString",
          coordinates,
        };
      }

      console.error(
        "Invalid route geometry format:",
        routeGeometry
      );

      return null;
    }

    return null;
  } catch (error) {
    console.error(
      "Unable to parse route geometry:",
      error
    );

    return null;
  }
}

function isHexWkbString(value) {
  return (
    typeof value === "string" &&
    value.trim().length > 20 &&
    /^[0-9A-Fa-f]+$/.test(value.trim())
  );
}

function hexToBytes(hex) {
  const clean = hex.trim();
  const bytes = new Uint8Array(
    Math.floor(clean.length / 2)
  );

  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(
      clean.substr(i * 2, 2),
      16
    );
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

    const geometryType = view.getUint32(
      offset,
      littleEndian
    );
    offset += 4;

    const hasSrid =
      (geometryType & 0x20000000) !== 0;

    const baseType = geometryType & 0xff;

    if (hasSrid) {
      offset += 4;
    }

    if (baseType !== 2) {
      return [];
    }

    const numPoints = view.getUint32(
      offset,
      littleEndian
    );
    offset += 4;

    const coordinates = [];

    for (let i = 0; i < numPoints; i++) {
      const x = view.getFloat64(
        offset,
        littleEndian
      );
      offset += 8;

      const y = view.getFloat64(
        offset,
        littleEndian
      );
      offset += 8;

      coordinates.push([x, y]);
    }

    return coordinates;
  } catch (error) {
    console.error(
      "Unable to parse WKB route geometry:",
      error
    );

    return [];
  }
}

function extractCoordinatePairs(geometry) {
  if (!geometry) return [];

  let value = geometry;

  if (value.type === "Feature") {
    value = value.geometry;
  }

  if (
    value?.type === "LineString" &&
    Array.isArray(value.coordinates)
  ) {
    return value.coordinates;
  }

  if (Array.isArray(value)) {
    return value;
  }

  return [];
}

function getStartLocation(rideData) {
  if (!rideData) return null;

  return normalizeCoordinate(
    rideData.startLatitude ??
      rideData.start_latitude ??
      rideData.startLocation?.latitude ??
      rideData.start_location?.latitude,

    rideData.startLongitude ??
      rideData.start_longitude ??
      rideData.startLocation?.longitude ??
      rideData.start_location?.longitude
  );
}

function getViaLocations(rideData) {
  if (!rideData) return [];

  let viaLocations =
    rideData.viaLocations ??
    rideData.via_locations ??
    rideData.viaDestinations ??
    rideData.via_destinations ??
    [];

  if (typeof viaLocations === "string") {
    try {
      viaLocations = JSON.parse(viaLocations);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(viaLocations)) return [];

  return viaLocations
    .map((via) => {
      const position = normalizeCoordinate(
        via?.latitude ?? via?.lat,
        via?.longitude ??
          via?.lng ??
          via?.lon
      );

      return position
        ? { ...via, position }
        : null;
    })
    .filter(Boolean);
}

function getDestinationLocation(rideData) {
  if (!rideData) return null;

  return normalizeCoordinate(
    rideData.destinationLatitude ??
      rideData.destination_latitude ??
      rideData.destinationLocation?.latitude ??
      rideData.destination_location?.latitude,

    rideData.destinationLongitude ??
      rideData.destination_longitude ??
      rideData.destinationLocation?.longitude ??
      rideData.destination_location?.longitude
  );
}

// ============================================================
// RIDER POPUP
// ============================================================

function RiderPopup({ rider }) {
  return (
    <div
      style={{
        minWidth: "80px",
        textAlign: "center",
        fontSize: "14px",
        fontWeight: 800,
      }}
    >
      {rider.name || "Rider"}
    </div>
  );
}

// ============================================================
// RIDER LIST
// ============================================================

function RiderListPopup({ riders, onClose }) {
  const {
    call,
    startCall,
    startGroupCall,
  } = useCallContext();

  const riderEntries = Object.values(riders || {}).filter(
    (rider) => rider && !rider.isCurrentUser
  );

  const handleCall = async (rider) => {
    if (!rider.userId) {
      window.alert("Unable to identify this rider.");
      return;
    }

    try {
      await startCall(rider.userId);
    } catch (error) {
      console.error("Unable to start voice call:", error);
      window.alert("Unable to start the call. Please try again.");
    }
  };

  const handleGroupCall = async () => {
    const receiverEntries = riderEntries
      .filter((rider) => rider.userId)
      .map((rider) => ({
        receiverId: rider.userId,
        name: rider.name || "Rider",
      }));

    try {
      await startGroupCall(receiverEntries);
    } catch (error) {
      console.error(
        "Unable to start group call:",
        error
      );
      window.alert(
        "Unable to start the group call. Please try again."
      );
    }
  };

  return (
    <div
      style={{
        position: "absolute",
        top: "68px",
        left: "12px",
        width: "calc(100% - 24px)",
        maxWidth: "360px",
        zIndex: 2000,
        background: "rgba(255,255,255,0.98)",
        borderRadius: "16px",
        boxShadow: "0 8px 30px rgba(0,0,0,0.30)",
        overflow: "hidden",
        border: "1px solid #e5e7eb",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "13px 14px",
          background: "#111827",
          color: "white",
        }}
      >
        <div style={{ fontSize: "15px", fontWeight: 900 }}>
          👥 Joined Riders
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
          }}
        >
          <button
            type="button"
            onClick={handleGroupCall}
            disabled={
              riderEntries.length === 0 ||
              Boolean(call)
            }
            style={{
              padding: "8px 10px",
              border: "none",
              borderRadius: "9px",
              background:
                riderEntries.length > 0 &&
                !call
                  ? "#16a34a"
                  : "#6b7280",
              color: "white",
              fontSize: "11px",
              fontWeight: 900,
              cursor:
                riderEntries.length > 0 &&
                !call
                  ? "pointer"
                  : "not-allowed",
            }}
          >
            📞 GROUP CALL
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{
              width: "32px",
              height: "32px",
              border: "none",
              borderRadius: "50%",
              background: "rgba(255,255,255,0.15)",
              color: "white",
              fontSize: "20px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            ×
          </button>
        </div>
      </div>

      <div
        style={{
          maxHeight: "55vh",
          overflowY: "auto",
          padding: "8px",
        }}
      >
        {riderEntries.length === 0 ? (
          <div
            style={{
              padding: "22px 14px",
              textAlign: "center",
              color: "#6b7280",
              fontSize: "13px",
              fontWeight: 600,
            }}
          >
            No other riders have joined yet.
          </div>
        ) : (
          riderEntries.map((rider) => (
            <div
              key={String(rider.userId)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "10px",
                padding: "11px 9px",
                borderBottom: "1px solid #e5e7eb",
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: "14px",
                    fontWeight: 900,
                    color: "#111827",
                  }}
                >
                  {rider.name || "Rider"}
                </div>

                <div
                  style={{
                    marginTop: "3px",
                    fontSize: "11px",
                    fontWeight: 700,
                    color: rider.disconnected
                      ? "#b45309"
                      : rider.waitingForGps
                      ? "#d97706"
                      : "#16a34a",
                  }}
                >
                  {rider.disconnected
                    ? "● Disconnected"
                    : rider.waitingForGps
                    ? "● Waiting for GPS"
                    : "● Connected"}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleCall(rider)}
                disabled={!rider.userId || rider.disconnected}
                style={{
                  flexShrink: 0,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "5px",
                  minWidth: "72px",
                  padding: "9px 12px",
                  borderRadius: "10px",
                  background:
                    rider.userId && !rider.disconnected
                      ? "#16a34a"
                      : "#d1d5db",
                  color:
                    rider.userId && !rider.disconnected
                      ? "white"
                      : "#6b7280",
                  border: "none",
                  fontSize: "12px",
                  fontWeight: 900,
                  cursor:
                    rider.userId && !rider.disconnected
                      ? "pointer"
                      : "not-allowed",
                }}
              >
                📞 CALL
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// ============================================================
// RIDE MAP
// ============================================================

function RideMap({
  riders,
  rideData,
  rideStarted,
  isStatusExpanded,
}) {
  const [
    showRiderList,
    setShowRiderList,
  ] = useState(false);

  const [
    roadConnectionRoute,
    setRoadConnectionRoute,
  ] = useState(null);

  const [focusTrigger, setFocusTrigger] = useState(0);
  const [followEnabled, setFollowEnabled] =
    useState(false);

  const [dynamicHeading, setDynamicHeading] = useState(0);

  const allRiders = Object.values(
    riders || {}
  );

  const riderList =
    allRiders.filter(isValidRider);

  const riderCount = allRiders.length;

  const viaLocations =
    getViaLocations(rideData);

  const roadRoute = useMemo(() => {
    const geometry = extractRouteGeometry(
      rideData?.routeGeometry ??
        rideData?.route_geometry
    );

    const coordinatePairs =
      extractCoordinatePairs(geometry);

    return coordinatePairs
      .map((point) => {
        if (!Array.isArray(point) || point.length < 2) {
          return null;
        }

        const longitude = Number(point[0]);
        const latitude = Number(point[1]);

        return normalizeCoordinate(
          latitude,
          longitude
        );
      })
      .filter(Boolean);
  }, [
    rideData?.routeGeometry,
    rideData?.route_geometry,
  ]);

  const startLocation =
    getStartLocation(rideData) ||
    (roadRoute.length > 0
      ? roadRoute[0]
      : null);

  const destinationLocation =
    getDestinationLocation(rideData) ||
    (roadRoute.length > 0
      ? roadRoute[roadRoute.length - 1]
      : null);

  const currentRider =
    riderList.find(
      (rider) =>
        rider.isCurrentUser === true
    ) || null;

  const currentRiderLatitude =
    Number(
      currentRider?.latitude
    );

  const currentRiderLongitude =
    Number(
      currentRider?.longitude
    );

  const closestRouteIndex =
    useMemo(() => {
      if (
        !rideStarted ||
        !Number.isFinite(
          currentRiderLatitude
        ) ||
        !Number.isFinite(
          currentRiderLongitude
        ) ||
        roadRoute.length <
          2
      ) {
        return null;
      }

      return getClosestRouteIndex(
        roadRoute,
        currentRiderLatitude,
        currentRiderLongitude
      );
    }, [
      roadRoute,
      rideStarted,
      currentRiderLatitude,
      currentRiderLongitude,
    ]);

  const roadConnectionKey =
    closestRouteIndex === null
      ? null
      : [
          currentRiderLatitude,
          currentRiderLongitude,
          roadRoute[
            closestRouteIndex
          ]?.[0],
          roadRoute[
            closestRouteIndex
          ]?.[1],
        ].join(":");

  useEffect(() => {
    if (
      !roadConnectionKey ||
      closestRouteIndex === null
    ) {
      return;
    }

    const target =
      roadRoute[
        closestRouteIndex
      ];

    if (!target) {
      return;
    }

    const controller =
      new AbortController();

    const loadRoadConnection =
      async () => {
        try {
          const url =
            `https://router.project-osrm.org/route/v1/driving/` +
            `${currentRiderLongitude},${currentRiderLatitude};` +
            `${target[1]},${target[0]}` +
            `?overview=full&geometries=geojson`;

          const response =
            await fetch(
              url,
              {
                signal:
                  controller.signal,
              }
            );

          if (
            !response.ok
          ) {
            throw new Error(
              "Unable to calculate rider route."
            );
          }

          const data =
            await response.json();

          const coordinates =
            data?.routes?.[0]
              ?.geometry
              ?.coordinates;

          if (
            !Array.isArray(
              coordinates
            )
          ) {
            throw new Error(
              "Invalid rider route."
            );
          }

          const points =
            coordinates
              .map(
                (point) =>
                  normalizeCoordinate(
                    point[1],
                    point[0]
                  )
              )
              .filter(
                Boolean
              );

          if (
            points.length <
            2
          ) {
            return;
          }

          setRoadConnectionRoute({
            key:
              roadConnectionKey,
            points,
          });
        } catch (
          error
        ) {
          if (
            error.name !==
            "AbortError"
          ) {
            console.warn(
              "Unable to calculate rider connection route:",
              error
            );
          }
        }
      };

    loadRoadConnection();

    return () => {
      controller.abort();
    };
  }, [
    closestRouteIndex,
    currentRiderLatitude,
    currentRiderLongitude,
    roadConnectionKey,
    roadRoute,
  ]);

  const routeProgress =
    useMemo(() => {
      if (
        !rideStarted ||
        !Number.isFinite(
          currentRiderLatitude
        ) ||
        !Number.isFinite(
          currentRiderLongitude
        ) ||
        roadRoute.length <
          2
      ) {
        return {
          remainingRoute:
            roadRoute,
          hasProgress:
            false,
        };
      }

      const riderPosition =
        [
          currentRiderLatitude,
          currentRiderLongitude,
        ];

      const connection =
        roadConnectionRoute?.key ===
          roadConnectionKey
          ? roadConnectionRoute.points
          : null;

      return {
        remainingRoute:
          connection
            ? [
                ...connection,
                ...roadRoute.slice(
                  closestRouteIndex +
                    1
                ),
              ]
            : [
                riderPosition,
                ...roadRoute.slice(
                  closestRouteIndex
                ),
              ],
        hasProgress:
          true,
      };
    }, [
      roadRoute,
      rideStarted,
      currentRiderLatitude,
      currentRiderLongitude,
      closestRouteIndex,
      roadConnectionKey,
      roadConnectionRoute,
    ]);

  // Listen to device physical compass orientation if available
  useEffect(() => {
    const handleOrientation = (event) => {
      if (event.alpha !== null) {
        setDynamicHeading(360 - event.alpha);
      }
    };

    if (window.DeviceOrientationEvent) {
      window.addEventListener("deviceorientation", handleOrientation, true);
    }

    return () => {
      if (window.DeviceOrientationEvent) {
        window.removeEventListener("deviceorientation", handleOrientation, true);
      }
    };
  }, []);

  const center =
    startLocation ||
    (Array.isArray(roadRoute) &&
    roadRoute.length > 0
      ? roadRoute[0]
      : null) ||
    [19.076, 72.8777];

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        position: "relative",
      }}
    >
      <MapContainer
        center={center}
        zoom={7}
        minZoom={3}
        maxZoom={19}
        zoomControl={false}
        style={{
          width: "100%",
          height: "100%",
        }}
      >
        <TileLayer
          attribution="&copy; OpenStreetMap contributors"
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {/* START MARKER */}

        {startLocation && (
          <Marker
            position={startLocation}
            icon={createStartIcon()}
          >
            <Popup>
              <strong>Start Location</strong>
              <br />
              Ride starts here.
            </Popup>
          </Marker>
        )}

        {/* VIA MARKERS */}

        {viaLocations.map((via, index) => (
          <Marker
            key={
              via.id ||
              via._id ||
              `via-${index}`
            }
            position={via.position}
            icon={createViaIcon(index + 1)}
          >
            <Popup>
              <div
                style={{
                  minWidth: "160px",
                }}
              >
                <strong>
                  Via Location {index + 1}
                </strong>

                {via.name && (
                  <>
                    <br />
                    <span>{via.name}</span>
                  </>
                )}

                {via.address && (
                  <>
                    <br />
                    <span>{via.address}</span>
                  </>
                )}
              </div>
            </Popup>
          </Marker>
        ))}

        {/* DESTINATION MARKER */}

        {destinationLocation && (
          <Marker
            position={destinationLocation}
            icon={createDestinationIcon()}
          >
            <Popup>
              <strong>Destination</strong>
              <br />
              Ride destination.
            </Popup>
          </Marker>
        )}

        {/* ROAD ROUTE */}

        {roadRoute.length >= 2 && (
          <>
            <Polyline
              positions={roadRoute}
              pathOptions={{
                color: "#ffffff",
                weight: 11,
                opacity: 0.95,
                lineCap: "round",
                lineJoin: "round",
              }}
            />

            {routeProgress.hasProgress ? (
              <>
                <Polyline
                  positions={
                    routeProgress.remainingRoute
                  }
                  pathOptions={{
                    color: "#2563eb",
                    weight: 7,
                    opacity: 0.95,
                    lineCap: "round",
                    lineJoin: "round",
                  }}
                />
              </>
            ) : (
              <Polyline
                positions={roadRoute}
                pathOptions={{
                  color: "#d1d5db",
                  weight: 7,
                  opacity: 0.82,
                  lineCap: "round",
                  lineJoin: "round",
                }}
              />
            )}
          </>
        )}

        {/* RIDERS */}

        {riderList.map((rider) => {
          const position = [
            Number(rider.latitude),
            Number(rider.longitude),
          ];
          const isCurrent = rider.isCurrentUser === true;

          return (
            <Marker
              key={rider.userId}
              position={position}
              icon={createRiderIcon({
                isCurrentUser: isCurrent,
                role: rider.role || "RIDER",
                disconnected: rider.disconnected === true,
                heading: isCurrent
                  ? Number.isFinite(
                      currentRider?.heading
                    )
                    ? currentRider.heading
                    : dynamicHeading
                  : rider.heading,
                rideStarted: rideStarted,
              })}
              opacity={
                rider.disconnected
                  ? 0.65
                  : 1
              }
            >
              <Tooltip
                permanent
                direction="top"
                offset={[0, -34]}
                opacity={1}
                className={
                  String(
                    rider.role ||
                      ""
                  ).toUpperCase() ===
                  "LEADER"
                    ? "rider-name-tooltip rider-name-tooltip-leader"
                    : "rider-name-tooltip"
                }
              >
                <span
                  style={{
                    fontWeight: 800,
                    display: "inline-block",
                    padding: "3px 8px",
                    borderRadius: "6px",
                    background:
                      String(
                        rider.role ||
                          ""
                      ).toUpperCase() ===
                      "LEADER"
                        ? "#dc2626"
                        : "transparent",
                    color:
                      String(
                        rider.role ||
                          ""
                      ).toUpperCase() ===
                      "LEADER"
                        ? "#ffffff"
                        : "#111827",
                  }}
                >
                  {rider.name || "Rider"}
                </span>
              </Tooltip>

              <Popup
                closeButton
                autoPan
                maxWidth={300}
              >
                <RiderPopup rider={rider} />
              </Popup>
            </Marker>
          );
        })}

        {/* MAP VIEW CONTROLLER */}

        <RouteInitialView
          route={roadRoute}
          startLocation={startLocation}
          viaLocations={viaLocations}
          destinationLocation={
            destinationLocation
          }
        />

        <MapFocusHandler
          currentRider={currentRider}
          focusTrigger={focusTrigger}
          followEnabled={
            followEnabled
          }
          onManualMove={() =>
            setFollowEnabled(
              false
            )
          }
        />
      </MapContainer>

      {/* FOCUS ON RIDER BUTTON (DYNAMIC POSITION BASED ON STATS EXPANSION) */}
      <button
        type="button"
        title="Focus on my location"
        onClick={() => {
          setFollowEnabled(
            true
          );
          setFocusTrigger(
            (previous) =>
              previous + 1
          );
        }}
        style={{
          position: "absolute",
          right: "16px",
          bottom: isStatusExpanded
            ? "calc(265px + env(safe-area-inset-bottom))"
            : "calc(130px + env(safe-area-inset-bottom))",
          zIndex: 1350,
          width: "44px",
          height: "44px",
          borderRadius: "50%",
          background: "#ffffff",
          color: "#2563eb",
          border: "1px solid rgba(0,0,0,0.12)",
          boxShadow: "0 4px 14px rgba(0,0,0,0.25)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "24px",
          fontWeight: 900,
          cursor: "pointer",
          touchAction: "manipulation",
          transition: "bottom 0.25s ease, transform 0.15s ease",
        }}
        onMouseDown={(e) => (e.currentTarget.style.transform = "scale(0.92)")}
        onMouseUp={(e) => (e.currentTarget.style.transform = "scale(1)")}
      >
        ⌖
      </button>

      {/* RIDER LIST POPUP */}

      {showRiderList && (
        <RiderListPopup
          riders={riders}
          onClose={() =>
            setShowRiderList(false)
          }
        />
      )}

      {/* RIDER COUNT BUTTON */}

      <button
        type="button"
        onClick={() =>
          setShowRiderList(
            (previous) => !previous
          )
        }
        style={{
          position: "absolute",
          top: "20px",
          left: "12px",
          zIndex: 1400,
          background:
            showRiderList
              ? "#111827"
              : "rgba(17,24,39,0.92)",
          color: "white",
          padding: "8px 13px",
          borderRadius: "999px",
          border: "none",
          fontSize: "13px",
          fontWeight: 800,
          boxShadow:
            "0 3px 10px rgba(0,0,0,0.25)",
          cursor: "pointer",
          touchAction: "manipulation",
        }}
      >
        👥 {riderCount}{" "}
        {riderCount === 1
          ? "rider"
          : "riders"}
      </button>
    </div>
  );
}

export default RideMap;