import { useEffect, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import socket from "../services/socket";

import "leaflet/dist/leaflet.css";

// ----------------------------------------------------------
// FIX LEAFLET DEFAULT MARKER ICONS
// ----------------------------------------------------------

delete L.Icon.Default.prototype._getIconUrl;

L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

// ----------------------------------------------------------
// FIT MAP TO ROUTE
// ----------------------------------------------------------

function FitRoute({ route }) {
  const map = useMap();

  useEffect(() => {
    if (!route || route.length === 0) {
      return;
    }

    const bounds = L.latLngBounds(route);

    map.fitBounds(bounds, {
      padding: [30, 30],
    });
  }, [route, map]);

  return null;
}

// ----------------------------------------------------------
// LOCATION ICON
// ----------------------------------------------------------

function getLocationIcon(suggestion) {
  const type =
    suggestion?.type ||
    suggestion?.class ||
    "";

  const iconMap = {
    hotel: "🏨",
    motel: "🏨",
    guest_house: "🏠",

    cafe: "☕",
    restaurant: "🍴",
    fast_food: "🍔",
    bar: "🍹",
    pub: "🍺",

    park: "🌳",
    garden: "🌳",
    attraction: "📸",
    museum: "🏛️",
    viewpoint: "🌄",
    monument: "🗿",

    mall: "🛍️",
    supermarket: "🛒",
    marketplace: "🛒",
    shop: "🛍️",

    hospital: "🏥",
    clinic: "⚕️",
    pharmacy: "💊",

    school: "🏫",
    college: "🎓",
    university: "🎓",

    train_station: "🚆",
    station: "🚉",
    bus_station: "🚌",

    airport: "✈️",

    residential: "🏘️",
    neighbourhood: "📍",
    suburb: "📍",
    village: "📍",
    town: "🏙️",
    city: "🏙️",
  };

  return iconMap[type] || "📍";
}

// ----------------------------------------------------------
// LOCATION TYPE NAME
// ----------------------------------------------------------

function getLocationType(suggestion) {
  const type =
    suggestion?.type ||
    suggestion?.class ||
    "";

  const typeNames = {
    hotel: "Hotel",
    motel: "Motel",
    guest_house: "Guest House",

    cafe: "Cafe",
    restaurant: "Restaurant",
    fast_food: "Fast Food",
    bar: "Bar",
    pub: "Pub",

    park: "Park",
    garden: "Garden",
    attraction: "Attraction",
    museum: "Museum",
    viewpoint: "Viewpoint",
    monument: "Monument",

    mall: "Mall",
    supermarket: "Supermarket",
    marketplace: "Market",
    shop: "Shop",

    hospital: "Hospital",
    clinic: "Clinic",
    pharmacy: "Pharmacy",

    school: "School",
    college: "College",
    university: "University",

    train_station: "Railway Station",
    station: "Station",
    bus_station: "Bus Station",

    airport: "Airport",

    residential: "Residential Area",
    neighbourhood: "Neighbourhood",
    suburb: "Suburb",
    village: "Village",
    town: "Town",
    city: "City",
  };

  return typeNames[type] || "Place";
}

// ----------------------------------------------------------
// LOCATION SUGGESTIONS
// ----------------------------------------------------------

function LocationSuggestions({
  suggestions,
  onSelect,
  darkMode,
  colors,
}) {
  if (
    !suggestions ||
    suggestions.length === 0
  ) {
    return null;
  }

  return (
    <div
      style={{
        position: "absolute",
        top: "calc(100% + 4px)",
        left: 0,
        right: 0,
        zIndex: 5000,
        background: colors.card,
        border: `1px solid ${colors.border}`,
        borderRadius: "12px",
        boxShadow: colors.shadow,
        overflow: "hidden",
        maxHeight: "360px",
        overflowY: "auto",
      }}
    >
      {suggestions.map(
        (suggestion, index) => (
          <button
            key={
              suggestion.place_id ||
              `${suggestion.lat}-${suggestion.lon}-${index}`
            }
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
              onSelect(suggestion);
            }}
            style={{
              width: "100%",
              display: "flex",
              alignItems: "flex-start",
              gap: "10px",
              padding: "12px 13px",
              border: "none",
              borderBottom:
                index < suggestions.length - 1
                  ? `1px solid ${colors.border}`
                  : "none",
              background: colors.card,
              textAlign: "left",
              cursor: "pointer",
            }}
          >
            {/* ICON */}
            <div
              style={{
                width: "34px",
                height: "34px",
                minWidth: "34px",
                borderRadius: "50%",
                background: colors.subCard,
                color: colors.text,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "17px",
                fontWeight: 900,
                border: `1px solid ${colors.border}`,
              }}
            >
              {getLocationIcon(
                suggestion
              )}
            </div>

            {/* TEXT */}
            <div
              style={{
                minWidth: 0,
                flex: 1,
              }}
            >
              {/* PLACE NAME */}
              <div
                style={{
                  fontSize: "14px",
                  fontWeight: 800,
                  color: colors.text,
                  lineHeight: 1.35,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {suggestion.name ||
                  suggestion.namedetails?.name ||
                  suggestion.display_name?.split(",")[0] ||
                  "Location"}
              </div>

              {/* TYPE */}
              <div
                style={{
                  marginTop: "2px",
                  fontSize: "10px",
                  fontWeight: 700,
                  color: darkMode ? "#d9b879" : "#6b5a48",
                }}
              >
                {getLocationType(
                  suggestion
                )}
              </div>

              {/* ADDRESS */}
              <div
                style={{
                  marginTop: "2px",
                  fontSize: "11px",
                  color: colors.subText,
                  lineHeight: 1.4,
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {suggestion.display_name || "Location"}
              </div>
            </div>
          </button>
        )
      )}
    </div>
  );
}

// ----------------------------------------------------------
// CREATE RIDE
// ----------------------------------------------------------

function CreateRide({
  onCreated,
  onBack,
}) {
  const [name, setName] = useState("");

  const [startAddress, setStartAddress] =
    useState("");

  const [destinationAddress, setDestinationAddress] =
    useState("");

  // --------------------------------------------------------
  // VIA LOCATIONS
  // --------------------------------------------------------

  const [viaLocations, setViaLocations] =
    useState([]);

  // --------------------------------------------------------
  // COORDINATES
  // --------------------------------------------------------

  const [startCoordinates, setStartCoordinates] =
    useState(null);

  const [destinationCoordinates, setDestinationCoordinates] =
    useState(null);

  const [viaCoordinates, setViaCoordinates] =
    useState([]);

  // --------------------------------------------------------
  // ROUTE
  // --------------------------------------------------------

  const [route, setRoute] = useState([]);

  const [routeReady, setRouteReady] =
    useState(false);

  const [loading, setLoading] =
    useState(false);

  const [currentLocationLoading, setCurrentLocationLoading] =
    useState(false);

  const [status, setStatus] =
    useState("");

  // --------------------------------------------------------
  // LOCATION SUGGESTIONS
  // --------------------------------------------------------

  const [startSuggestions, setStartSuggestions] =
    useState([]);

  const [
    destinationSuggestions,
    setDestinationSuggestions,
  ] = useState([]);

  const [viaSuggestions, setViaSuggestions] =
    useState([]);

  const [activeSuggestion, setActiveSuggestion] =
    useState(null);

  // --------------------------------------------------------
  // THEME DETECTION
  // --------------------------------------------------------

  const [darkMode, setDarkMode] = useState(() => {
    return (
      document.documentElement.getAttribute("data-theme") === "dark" ||
      localStorage.getItem("rideAppTheme") === "dark" ||
      localStorage.getItem("rideDarkMode") === "true"
    );
  });

  useEffect(() => {
    const handleThemeChange = () => {
      setDarkMode(
        document.documentElement.getAttribute("data-theme") === "dark" ||
        localStorage.getItem("rideAppTheme") === "dark" ||
        localStorage.getItem("rideDarkMode") === "true"
      );
    };

    window.addEventListener("storage", handleThemeChange);
    window.addEventListener("rideThemeChanged", handleThemeChange);

    const observer = new MutationObserver(() => {
      handleThemeChange();
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => {
      window.removeEventListener("storage", handleThemeChange);
      window.removeEventListener("rideThemeChanged", handleThemeChange);
      observer.disconnect();
    };
  }, []);

  // --------------------------------------------------------
  // THEME PALETTE
  // --------------------------------------------------------

  const colors = darkMode
    ? {
        background: "#171411",
        card: "#211d18",
        subCard: "#29231d",
        border: "#4a4036",
        text: "#f8f1e5",
        subText: "#d6c9b5",
        mutedText: "#a99b87",
        inputBg: "#29231d",
        primaryButton: "#5a4a3b",
        secondaryButton: "#211d18",
        secondaryButtonText: "#f8f1e5",
        statusBg: "#29231d",
        shadow: "0 20px 60px rgba(0,0,0,0.55)",
      }
    : {
        background: "#f5f0e6",
        card: "#ffffff",
        subCard: "#eee5d5",
        border: "#d8cdbb",
        text: "#4a4036",
        subText: "#756b5d",
        mutedText: "#9a8d7c",
        inputBg: "#ffffff",
        primaryButton: "#6b5a48",
        secondaryButton: "#ffffff",
        secondaryButtonText: "#4a4036",
        statusBg: "#eee5d5",
        shadow: "0 20px 60px rgba(74,64,54,0.12)",
      };

  // --------------------------------------------------------
  // SOCKET
  // --------------------------------------------------------

  useEffect(() => {
    if (!socket.connected) {
      socket.connect();
    }
  }, []);

  // --------------------------------------------------------
  // SEARCH LOCATIONS (INDIA ONLY)
  // --------------------------------------------------------

  const searchLocations = async (query) => {
    const cleanQuery = String(query || "").trim();

    if (cleanQuery.length < 2) {
      return [];
    }

    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&namedetails=1&limit=20&dedupe=1&countrycodes=in&accept-language=en&q=${encodeURIComponent(
          cleanQuery
        )}`
      );

      if (!response.ok) {
        return [];
      }

      const data = await response.json();

      if (!Array.isArray(data)) {
        return [];
      }

      const indiaResults = data.filter(
        (item) =>
          item &&
          item.address?.country_code?.toLowerCase() === "in" &&
          Number.isFinite(Number(item.lat)) &&
          Number.isFinite(Number(item.lon))
      );

      const placePriority = {
        hotel: 1,
        motel: 1,
        guest_house: 1,

        cafe: 2,
        restaurant: 2,
        fast_food: 2,
        bar: 2,
        pub: 2,

        park: 3,
        garden: 3,
        attraction: 3,
        museum: 3,
        viewpoint: 3,
        monument: 3,

        mall: 4,
        supermarket: 4,
        marketplace: 4,
        shop: 4,

        hospital: 5,
        clinic: 5,
        pharmacy: 5,

        school: 6,
        college: 6,
        university: 6,

        train_station: 7,
        station: 7,
        bus_station: 7,

        airport: 8,

        residential: 9,
        neighbourhood: 10,
        suburb: 11,
        village: 12,
        town: 13,
        city: 14,
        municipality: 15,
        administrative: 16,
      };

      const sortedResults = [...indiaResults].sort((a, b) => {
        const aType = a.type || a.class || "";
        const bType = b.type || b.class || "";

        const aPriority = placePriority[aType] || 50;
        const bPriority = placePriority[bType] || 50;

        return aPriority - bPriority;
      });

      return sortedResults;
    } catch (error) {
      console.warn("Location suggestion search failed:", error);
      return [];
    }
  };

  // --------------------------------------------------------
  // START LOCATION SUGGESTIONS
  // --------------------------------------------------------

  useEffect(() => {
    if (
      activeSuggestion !== "start" ||
      startAddress.trim().length < 2
    ) {
      const resetTimer =
        setTimeout(
          () => {
            setStartSuggestions(
              []
            );
          },
          0
        );

      return () =>
        clearTimeout(
          resetTimer
        );
    }

    let cancelled = false;

    const timer = setTimeout(async () => {
      const results = await searchLocations(startAddress);
      if (!cancelled) {
        setStartSuggestions(results);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [startAddress, activeSuggestion]);

  // --------------------------------------------------------
  // DESTINATION SUGGESTIONS
  // --------------------------------------------------------

  useEffect(() => {
    if (
      activeSuggestion !== "destination" ||
      destinationAddress.trim().length < 2
    ) {
      const resetTimer =
        setTimeout(
          () => {
            setDestinationSuggestions(
              []
            );
          },
          0
        );

      return () =>
        clearTimeout(
          resetTimer
        );
    }

    let cancelled = false;

    const timer = setTimeout(async () => {
      const results = await searchLocations(destinationAddress);
      if (!cancelled) {
        setDestinationSuggestions(results);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [destinationAddress, activeSuggestion]);

  // --------------------------------------------------------
  // VIA LOCATION SUGGESTIONS
  // --------------------------------------------------------

  useEffect(() => {
    if (
      activeSuggestion === null ||
      !activeSuggestion.startsWith("via-")
    ) {
      const resetTimer =
        setTimeout(
          () => {
            setViaSuggestions(
              []
            );
          },
          0
        );

      return () =>
        clearTimeout(
          resetTimer
        );
    }

    const index = Number(activeSuggestion.replace("via-", ""));

    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= viaLocations.length ||
      viaLocations[index].trim().length < 2
    ) {
      const resetTimer =
        setTimeout(
          () => {
            setViaSuggestions(
              []
            );
          },
          0
        );

      return () =>
        clearTimeout(
          resetTimer
        );
    }

    let cancelled = false;

    const timer = setTimeout(async () => {
      const results = await searchLocations(viaLocations[index]);
      if (!cancelled) {
        setViaSuggestions(results);
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [viaLocations, activeSuggestion]);

  // --------------------------------------------------------
  // GEOCODE LOCATION (INDIA ONLY)
  // --------------------------------------------------------

  const getCoordinates = async (location) => {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=10&countrycodes=in&q=${encodeURIComponent(
        location
      )}`
    );

    if (!response.ok) {
      throw new Error("Unable to find location.");
    }

    const data = await response.json();

    if (!data || data.length === 0) {
      throw new Error(`Location not found in India: ${location}`);
    }

    const indiaResult = data.find(
      (item) =>
        item &&
        item.address?.country_code?.toLowerCase() === "in" &&
        Number.isFinite(Number(item.lat)) &&
        Number.isFinite(Number(item.lon))
    );

    if (!indiaResult) {
      throw new Error(`Location not found in India: ${location}`);
    }

    return {
      latitude: Number(indiaResult.lat),
      longitude: Number(indiaResult.lon),
    };
  };

  // --------------------------------------------------------
  // USE CURRENT LOCATION AS START
  // --------------------------------------------------------

  const handleUseCurrentLocation = () => {
    if (loading || currentLocationLoading) {
      return;
    }

    if (!navigator.geolocation) {
      setStatus("Location services are not supported by this browser.");
      return;
    }

    setCurrentLocationLoading(true);
    setStatus("Getting your exact location...");
    setStartSuggestions([]);
    setActiveSuggestion(null);

    let watchId = null;
    let timeoutId = null;

    const cleanup = () => {
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    watchId = navigator.geolocation.watchPosition(
      async (position) => {
        cleanup();

        const latitude = Number(position.coords.latitude);
        const longitude = Number(position.coords.longitude);

        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180
        ) {
          setCurrentLocationLoading(false);
          setStatus("Invalid GPS coordinates received.");
          return;
        }

        setStartCoordinates({
          latitude,
          longitude,
        });

        setRouteReady(false);
        setRoute([]);

        try {
          const response = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${encodeURIComponent(
              latitude
            )}&lon=${encodeURIComponent(
              longitude
            )}&accept-language=en`
          );

          if (response.ok) {
            const data = await response.json();

            if (data?.display_name) {
              setStartAddress(data.display_name);
            } else {
              setStartAddress(
                `Current Location (${latitude.toFixed(6)}, ${longitude.toFixed(6)})`
              );
            }
          } else {
            setStartAddress(
              `Current Location (${latitude.toFixed(6)}, ${longitude.toFixed(6)})`
            );
          }
        } catch (error) {
          console.warn("Reverse geocoding current location failed:", error);
          setStartAddress(
            `Current Location (${latitude.toFixed(6)}, ${longitude.toFixed(6)})`
          );
        } finally {
          setCurrentLocationLoading(false);
          setStatus("Current location selected as starting point.");
        }
      },
      (error) => {
        console.error("CURRENT LOCATION ERROR:", error);
        cleanup();
        setCurrentLocationLoading(false);

        let message = "Unable to get your current location.";
        if (error?.code === 1) {
          message = "Location permission was denied. Please allow location access.";
        } else if (error?.code === 2) {
          message = "Your current location could not be determined.";
        } else if (error?.code === 3) {
          message = "Getting your current location timed out. Please try again.";
        }

        setStatus(message);
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );

    timeoutId = setTimeout(() => {
      cleanup();
      setCurrentLocationLoading(false);
      setStatus("Location request timed out. Please try again.");
    }, 15000);
  };

  // --------------------------------------------------------
  // SELECT START LOCATION
  // --------------------------------------------------------

  const selectStartLocation = (suggestion) => {
    if (suggestion.address?.country_code?.toLowerCase() !== "in") {
      return;
    }

    const coordinates = {
      latitude: Number(suggestion.lat),
      longitude: Number(suggestion.lon),
    };

    setStartAddress(
      suggestion.display_name || suggestion.name || ""
    );

    setStartCoordinates(coordinates);
    setStartSuggestions([]);
    setActiveSuggestion(null);

    setRouteReady(false);
    setRoute([]);
  };

  // --------------------------------------------------------
  // SELECT DESTINATION
  // --------------------------------------------------------

  const selectDestinationLocation = (suggestion) => {
    if (suggestion.address?.country_code?.toLowerCase() !== "in") {
      return;
    }

    const coordinates = {
      latitude: Number(suggestion.lat),
      longitude: Number(suggestion.lon),
    };

    setDestinationAddress(
      suggestion.display_name || suggestion.name || ""
    );

    setDestinationCoordinates(coordinates);
    setDestinationSuggestions([]);
    setActiveSuggestion(null);

    setRouteReady(false);
    setRoute([]);
  };

  // --------------------------------------------------------
  // SELECT VIA LOCATION
  // --------------------------------------------------------

  const selectViaLocation = (index, suggestion) => {
    if (suggestion.address?.country_code?.toLowerCase() !== "in") {
      return;
    }

    const updated = [...viaLocations];
    const address = suggestion.display_name || suggestion.name || "";
    updated[index] = address;

    const updatedCoordinates = [...viaCoordinates];
    updatedCoordinates[index] = {
      address,
      latitude: Number(suggestion.lat),
      longitude: Number(suggestion.lon),
    };

    setViaLocations(updated);
    setViaCoordinates(updatedCoordinates);
    setViaSuggestions([]);
    setActiveSuggestion(null);

    setRouteReady(false);
    setRoute([]);
  };

  // --------------------------------------------------------
  // ADD VIA LOCATION
  // --------------------------------------------------------

  const addViaLocation = () => {
    setViaLocations([...viaLocations, ""]);
    setViaCoordinates([...viaCoordinates, null]);
    setRouteReady(false);
    setRoute([]);
  };

  // --------------------------------------------------------
  // UPDATE VIA LOCATION
  // --------------------------------------------------------

  const updateViaLocation = (index, value) => {
    const updated = [...viaLocations];
    updated[index] = value;
    setViaLocations(updated);

    const updatedCoordinates = [...viaCoordinates];
    updatedCoordinates[index] = null;
    setViaCoordinates(updatedCoordinates);

    setRouteReady(false);
    setRoute([]);
  };

  // --------------------------------------------------------
  // REMOVE VIA LOCATION
  // --------------------------------------------------------

  const removeViaLocation = (index) => {
    const updated = viaLocations.filter((_, i) => i !== index);
    setViaLocations(updated);

    const updatedCoordinates = viaCoordinates.filter((_, i) => i !== index);
    setViaCoordinates(updatedCoordinates);

    if (activeSuggestion === `via-${index}`) {
      setActiveSuggestion(null);
    }

    setRouteReady(false);
    setRoute([]);
  };

  // --------------------------------------------------------
  // GET ROUTE SEGMENT
  // --------------------------------------------------------

  const getRouteSegment = async (from, to) => {
    const url =
      `https://router.project-osrm.org/route/v1/driving/` +
      `${from.longitude},${from.latitude};` +
      `${to.longitude},${to.latitude}` +
      `?overview=full&geometries=geojson`;

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("Unable to calculate route.");
    }

    const data = await response.json();

    if (!data.routes || data.routes.length === 0) {
      throw new Error("No route found between locations.");
    }

    return data.routes[0].geometry.coordinates.map(
      ([longitude, latitude]) => [latitude, longitude]
    );
  };

  // --------------------------------------------------------
  // PREVIEW ROUTE
  // --------------------------------------------------------

  const handlePreviewRoute = async () => {
    if (!name.trim()) {
      setStatus("Please enter a ride name.");
      return;
    }

    if (!startAddress.trim()) {
      setStatus("Please enter the starting location.");
      return;
    }

    if (!destinationAddress.trim()) {
      setStatus("Please enter the destination.");
      return;
    }

    for (let i = 0; i < viaLocations.length; i++) {
      if (!viaLocations[i].trim()) {
        setStatus(`Please enter Via Location ${i + 1} or remove it.`);
        return;
      }
    }

    if (loading) {
      return;
    }

    try {
      setLoading(true);
      setRouteReady(false);
      setRoute([]);
      setStatus("Finding starting location...");

      const start =
        startCoordinates ||
        (await getCoordinates(startAddress.trim()));

      const vias = [];

      for (let i = 0; i < viaLocations.length; i++) {
        setStatus(`Finding Via Location ${i + 1}...`);
        const coordinates = await getCoordinates(viaLocations[i].trim());
        vias.push({
          address: viaLocations[i].trim(),
          ...coordinates,
        });
      }

      setStatus("Finding destination...");
      const destination = await getCoordinates(destinationAddress.trim());

      const points = [start, ...vias, destination];
      const completeRoute = [];

      for (let i = 0; i < points.length - 1; i++) {
        setStatus(
          `Calculating route ${i + 1} of ${points.length - 1}...`
        );

        const segment = await getRouteSegment(points[i], points[i + 1]);

        if (i === 0) {
          completeRoute.push(...segment);
        } else {
          completeRoute.push(...segment.slice(1));
        }
      }

      setStartCoordinates(start);
      setDestinationCoordinates(destination);
      setViaCoordinates(vias);
      setRoute(completeRoute);
      setRouteReady(true);
      setStatus("Route found. Check the map and create your ride.");
    } catch (error) {
      console.error("ROUTE PREVIEW ERROR:", error);
      setStatus(error.message || "Unable to calculate route.");
      setStartCoordinates(null);
      setDestinationCoordinates(null);
      setViaCoordinates([]);
      setRoute([]);
      setRouteReady(false);
    } finally {
      setLoading(false);
    }
  };

  // --------------------------------------------------------
  // CREATE RIDE
  // --------------------------------------------------------

  const handleCreateRide = () => {
  if (!socket.connected) {
    setStatus(
      "Not connected to the ride server."
    );
    return;
  }

    if (!routeReady) {
      setStatus("Please preview the route first.");
      return;
    }

    if (!startCoordinates || !destinationCoordinates) {
      setStatus("Route coordinates are missing.");
      return;
    }

    if (loading) {
      return;
    }

    setLoading(true);
    setStatus("Creating ride...");

    const createRide = () => {
      socket.emit(
        "create-ride",
        {
          name: name.trim(),
          startAddress: startAddress.trim(),
          destinationAddress: destinationAddress.trim(),
          startLatitude: startCoordinates.latitude,
          startLongitude: startCoordinates.longitude,
          destinationLatitude: destinationCoordinates.latitude,
          destinationLongitude: destinationCoordinates.longitude,
          maxRiders: null,
          routeGeometry: route.map(([latitude, longitude]) => [
            longitude,
            latitude,
          ]),
          viaLocations: viaCoordinates.map((via) => ({
            address: via.address,
            latitude: via.latitude,
            longitude: via.longitude,
          })),
        },
        (response) => {
          console.log("Create ride response:", response);
          setLoading(false);

          if (!response || !response.success) {
            setStatus(response?.message || "Failed to create ride.");
            return;
          }

          setStatus("Ride created successfully.");

          if (onCreated) {
            onCreated(response);
          }
        }
      );
    };

    if (socket.connected) {
      createRide();
    } else {
      setStatus("Connecting to server...");
      socket.once("connect", createRide);
      socket.connect();
    }
  };

  // --------------------------------------------------------
  // UI
  // --------------------------------------------------------

  return (
    <div
      style={{
        minHeight: "100vh",
        height: "100%",
        width: "100%",
        boxSizing: "border-box",
        background: colors.background,
        padding: "20px 16px 40px",
        overflowY: "scroll",
        WebkitOverflowScrolling: "touch",
        transition: "background-color 0.25s ease",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "460px",
          margin: "0 auto",
          background: colors.card,
          borderRadius: "22px",
          padding: "24px",
          boxSizing: "border-box",
          boxShadow: colors.shadow,
          border: `1px solid ${colors.border}`,
          transition: "all 0.25s ease",
        }}
      >
        {/* HEADER */}
        <div style={{ marginBottom: "20px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: "14px",
            }}
          >
            <button
              type="button"
              onClick={onBack}
              disabled={loading}
              style={{
                border: `1px solid ${colors.border}`,
                background: colors.subCard,
                borderRadius: "10px",
                padding: "8px 14px",
                color: colors.text,
                fontWeight: 800,
                fontSize: "13px",
                cursor: loading ? "not-allowed" : "pointer",
              }}
            >
              ← Back
            </button>

            <div style={{ fontSize: "32px" }}>
              🏍️
            </div>
          </div>

          <h1
            style={{
              margin: 0,
              fontSize: "26px",
              fontWeight: 900,
              color: colors.text,
            }}
          >
            Create Ride
          </h1>

          <p
            style={{
              marginTop: "4px",
              marginBottom: 0,
              fontSize: "13px",
              color: colors.subText,
            }}
          >
            Plan your route and add optional stops.
          </p>
        </div>

        {/* RIDE NAME */}
        <label
          style={{
            display: "block",
            marginBottom: "6px",
            fontSize: "13px",
            fontWeight: 800,
            color: colors.text,
          }}
        >
          Ride Name
        </label>

        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Weekend Bike Ride"
          disabled={loading}
          style={{
            width: "100%",
            boxSizing: "border-box",
            padding: "13px",
            border: `1px solid ${colors.border}`,
            borderRadius: "11px",
            fontSize: "14px",
            background: colors.card,
            color: colors.text,
            outline: "none",
          }}
        />

        {/* START */}
        <label
          style={{
            display: "block",
            marginTop: "16px",
            marginBottom: "6px",
            fontSize: "13px",
            fontWeight: 800,
            color: colors.text,
          }}
        >
          Starting Location
        </label>

        <div
          style={{
            position: "relative",
            zIndex: activeSuggestion === "start" ? 4000 : 1,
          }}
        >
          <input
            value={startAddress}
            onFocus={() => {
              setActiveSuggestion("start");
            }}
            onChange={(e) => {
              setStartAddress(e.target.value);
              setStartCoordinates(null);
              setRouteReady(false);
              setRoute([]);
              setActiveSuggestion("start");
            }}
            onBlur={() => {
              setTimeout(() => {
                setActiveSuggestion(null);
              }, 180);
            }}
            placeholder="Search hotel, cafe, garden, city..."
            disabled={loading || currentLocationLoading}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "13px",
              border: `1px solid ${colors.border}`,
              borderRadius: "11px",
              fontSize: "14px",
              background: colors.card,
              color: colors.text,
              outline: "none",
            }}
          />

          <LocationSuggestions
            suggestions={startSuggestions}
            onSelect={selectStartLocation}
            darkMode={darkMode}
            colors={colors}
          />

          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={loading || currentLocationLoading}
            style={{
              width: "100%",
              marginTop: "8px",
              padding: "11px 12px",
              border: `1px solid ${colors.border}`,
              borderRadius: "11px",
              background: colors.subCard,
              color: colors.text,
              fontSize: "13px",
              fontWeight: 800,
              cursor:
                loading || currentLocationLoading
                  ? "not-allowed"
                  : "pointer",
            }}
          >
            {currentLocationLoading
              ? "📍 Getting Current Location..."
              : "📍 Use My Current Location"}
          </button>
        </div>

        {/* VIA LOCATIONS */}
        <div style={{ marginTop: "18px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "8px",
            }}
          >
            <label
              style={{
                fontSize: "13px",
                fontWeight: 800,
                color: colors.text,
              }}
            >
              Via Locations
            </label>

            <span
              style={{
                fontSize: "11px",
                color: colors.mutedText,
              }}
            >
              Optional
            </span>
          </div>

          {viaLocations.map((location, index) => (
            <div
              key={index}
              style={{
                display: "flex",
                gap: "8px",
                marginBottom: "8px",
                position: "relative",
                zIndex:
                  activeSuggestion === `via-${index}` ? 3000 : 1,
              }}
            >
              <div
                style={{
                  flex: 1,
                  position: "relative",
                }}
              >
                <input
                  value={location}
                  onFocus={() => {
                    setActiveSuggestion(`via-${index}`);
                  }}
                  onChange={(e) =>
                    updateViaLocation(index, e.target.value)
                  }
                  onBlur={() => {
                    setTimeout(() => {
                      setActiveSuggestion(null);
                    }, 180);
                  }}
                  placeholder={`Via Location ${index + 1}`}
                  disabled={loading}
                  style={{
                    width: "100%",
                    boxSizing: "border-box",
                    padding: "12px",
                    border: `1px solid ${colors.border}`,
                    borderRadius: "11px",
                    fontSize: "14px",
                    background: colors.card,
                    color: colors.text,
                    outline: "none",
                  }}
                />

                <LocationSuggestions
                  suggestions={
                    activeSuggestion === `via-${index}`
                      ? viaSuggestions
                      : []
                  }
                  onSelect={(suggestion) =>
                    selectViaLocation(index, suggestion)
                  }
                  darkMode={darkMode}
                  colors={colors}
                />
              </div>

              <button
                type="button"
                onClick={() => removeViaLocation(index)}
                disabled={loading}
                style={{
                  width: "42px",
                  height: "42px",
                  border: "1px solid #7f1d1d",
                  borderRadius: "10px",
                  background: darkMode ? "#3b1f1f" : "#fee2e2",
                  color: darkMode ? "#fca5a5" : "#991b1b",
                  fontSize: "18px",
                  fontWeight: 900,
                  cursor: "pointer",
                }}
              >
                −
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={addViaLocation}
            disabled={loading}
            style={{
              width: "100%",
              padding: "11px",
              border: `1px dashed ${colors.border}`,
              borderRadius: "11px",
              background: colors.subCard,
              color: colors.text,
              fontSize: "13px",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            + Add Via Location
          </button>
        </div>

        {/* DESTINATION */}
        <label
          style={{
            display: "block",
            marginTop: "18px",
            marginBottom: "6px",
            fontSize: "13px",
            fontWeight: 800,
            color: colors.text,
          }}
        >
          Destination
        </label>

        <div
          style={{
            position: "relative",
            zIndex: activeSuggestion === "destination" ? 4000 : 1,
          }}
        >
          <input
            value={destinationAddress}
            onFocus={() => {
              setActiveSuggestion("destination");
            }}
            onChange={(e) => {
              setDestinationAddress(e.target.value);
              setDestinationCoordinates(null);
              setRouteReady(false);
              setRoute([]);
              setActiveSuggestion("destination");
            }}
            onBlur={() => {
              setTimeout(() => {
                setActiveSuggestion(null);
              }, 180);
            }}
            placeholder="Search hotel, cafe, garden, city..."
            disabled={loading}
            style={{
              width: "100%",
              boxSizing: "border-box",
              padding: "13px",
              border: `1px solid ${colors.border}`,
              borderRadius: "11px",
              fontSize: "14px",
              background: colors.card,
              color: colors.text,
              outline: "none",
            }}
          />

          <LocationSuggestions
            suggestions={destinationSuggestions}
            onSelect={selectDestinationLocation}
            darkMode={darkMode}
            colors={colors}
          />
        </div>

        {/* PREVIEW */}
        <button
          type="button"
          onClick={handlePreviewRoute}
          disabled={loading || currentLocationLoading}
          style={{
            width: "100%",
            marginTop: "18px",
            padding: "14px",
            border: `1px solid ${colors.border}`,
            borderRadius: "12px",
            background: colors.subCard,
            color: colors.text,
            fontSize: "14px",
            fontWeight: 900,
            cursor:
              loading || currentLocationLoading
                ? "not-allowed"
                : "pointer",
          }}
        >
          {loading ? "Finding Route..." : "🗺️ Preview Route"}
        </button>

        {/* MAP */}
        {route.length > 0 && (
          <div
            style={{
              marginTop: "16px",
              height: "300px",
              borderRadius: "14px",
              overflow: "hidden",
              border: `1px solid ${colors.border}`,
            }}
          >
            <MapContainer
              center={route[0]}
              zoom={7}
              style={{
                width: "100%",
                height: "100%",
              }}
              scrollWheelZoom={true}
            >
              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              <FitRoute route={route} />

              {/* START */}
              {startCoordinates && (
                <Marker
                  position={[
                    startCoordinates.latitude,
                    startCoordinates.longitude,
                  ]}
                />
              )}

              {/* VIA */}
              {viaCoordinates.map(
                (via, index) =>
                  via && (
                    <Marker
                      key={`via-${index}`}
                      position={[via.latitude, via.longitude]}
                    />
                  )
              )}

              {/* DESTINATION */}
              {destinationCoordinates && (
                <Marker
                  position={[
                    destinationCoordinates.latitude,
                    destinationCoordinates.longitude,
                  ]}
                />
              )}

              {/* COMPLETE ROUTE */}
              <Polyline
                positions={route}
                pathOptions={{
                  color: "#2563eb",
                  weight: 6,
                  opacity: 0.9,
                  lineCap: "round",
                  lineJoin: "round",
                }}
              />
            </MapContainer>
          </div>
        )}

        {/* STATUS */}
        {status && (
          <div
            style={{
              marginTop: "14px",
              padding: "10px 12px",
              borderRadius: "11px",
              background: status.includes("successfully")
                ? darkMode
                  ? "#183522"
                  : "#dcfce7"
                : colors.statusBg,
              color: status.includes("successfully")
                ? darkMode
                  ? "#a7f3c0"
                  : "#166534"
                : colors.text,
              fontSize: "13px",
              fontWeight: 700,
              border: `1px solid ${colors.border}`,
              textAlign: "center",
            }}
          >
            {status}
          </div>
        )}

        {/* CREATE */}
        <button
          type="button"
          onClick={handleCreateRide}
          disabled={loading || !routeReady}
          style={{
            width: "100%",
            marginTop: "16px",
            padding: "14px",
            border: "none",
            borderRadius: "12px",
            background:
              loading || !routeReady ? "#9a8d7c" : colors.primaryButton,
            color: "white",
            fontSize: "15px",
            fontWeight: 900,
            cursor:
              loading || !routeReady ? "not-allowed" : "pointer",
          }}
        >
          {loading ? "Creating Ride..." : "🚗 Create Ride"}
        </button>

        {/* BACK */}
        <button
          type="button"
          onClick={onBack}
          disabled={loading}
          style={{
            width: "100%",
            marginTop: "9px",
            padding: "13px",
            border: `1px solid ${colors.border}`,
            borderRadius: "12px",
            background: colors.secondaryButton,
            color: colors.secondaryButtonText,
            fontSize: "14px",
            fontWeight: 800,
            cursor: loading ? "not-allowed" : "pointer",
          }}
        >
          ← Back
        </button>
      </div>
    </div>
  );
}

export default CreateRide;