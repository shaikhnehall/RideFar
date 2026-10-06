// ============================================================
// ROUTE SERVICE
// Calculates a road route through:
// START -> VIA LOCATIONS -> DESTINATION
// ============================================================

const OSRM_BASE_URL =
  "https://router.project-osrm.org/route/v1/driving";

// ============================================================
// GET ROAD ROUTE
// ============================================================

async function getRoadRoute({
  start,
  viaLocations = [],
  destination,
}) {
  if (
    !start ||
    !destination
  ) {
    throw new Error(
      "Start and destination coordinates are required"
    );
  }

  // ----------------------------------------------------------
  // Build route points in EXACT order
  //
  // START
  //   ↓
  // VIA 1
  //   ↓
  // VIA 2
  //   ↓
  // ...
  //   ↓
  // DESTINATION
  // ----------------------------------------------------------

  const points = [
    start,
    ...viaLocations,
    destination,
  ];

  // ----------------------------------------------------------
  // Validate coordinates
  // ----------------------------------------------------------

  const validPoints =
    points.filter((point) => {
      const latitude =
        Number(
          point.latitude
        );

      const longitude =
        Number(
          point.longitude
        );

      return (
        Number.isFinite(
          latitude
        ) &&
        Number.isFinite(
          longitude
        ) &&
        latitude >= -90 &&
        latitude <= 90 &&
        longitude >= -180 &&
        longitude <= 180
      );
    });

  if (
    validPoints.length < 2
  ) {
    throw new Error(
      "At least two valid route points are required"
    );
  }

  // ----------------------------------------------------------
  // OSRM uses:
  //
  // longitude,latitude
  //
  // NOT:
  //
  // latitude,longitude
  // ----------------------------------------------------------

  const coordinates =
    validPoints
      .map(
        (point) =>
          `${Number(
            point.longitude
          )},${Number(
            point.latitude
          )}`
      )
      .join(";");

  // ----------------------------------------------------------
  // IMPORTANT
  //
  // This makes OSRM route through EVERY point.
  //
  // Example:
  //
  // Aurangabad -> Mumbai -> Delhi
  //
  // becomes:
  //
  // 75.x,19.x;
  // 72.x,19.x;
  // 77.x,28.x
  // ----------------------------------------------------------

  const url =
    `${OSRM_BASE_URL}/` +
    `${coordinates}` +
    `?overview=full` +
    `&geometries=geojson` +
    `&steps=false`;

  console.log(
    "REQUESTING ROAD ROUTE:"
  );

  console.log(
    "Route points:",
    validPoints
  );

  console.log(
    "OSRM URL:",
    url
  );

  const response =
    await fetch(url);

  if (!response.ok) {
    throw new Error(
      `Routing service returned ${response.status}`
    );
  }

  const data =
    await response.json();

  if (
    data.code !== "Ok" ||
    !data.routes ||
    !data.routes.length
  ) {
    throw new Error(
      "Unable to calculate road route"
    );
  }

  const route =
    data.routes[0];

  if (
    !route.geometry ||
    route.geometry.type !==
      "LineString"
  ) {
    throw new Error(
      "Routing service returned invalid geometry"
    );
  }

  return {
    geometry:
      route.geometry,

    distance:
      route.distance,

    duration:
      route.duration,

    points:
      validPoints,
  };
}

module.exports = {
  getRoadRoute,
};