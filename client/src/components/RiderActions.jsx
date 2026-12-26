import { useEffect, useState } from "react";

import socket from "../services/socket";

// ============================================================
// ACTION DEFINITIONS
// ============================================================

const ACTIONS = [
  {
    type: "BREAK",
    label: "Break",
    emoji: "☕",
  },
  {
    type: "REFUEL",
    label: "Refuel",
    emoji: "⛽",
  },
  {
    type: "PROBLEM",
    label: "Problem",
    emoji: "🔧",
  },
  {
    type: "EMERGENCY",
    label: "Emergency",
    emoji: "🚨",
  },
];

// ============================================================
// RIDER ACTIONS
// ============================================================

function RiderActions({
  rideId,
  userId,
  location,
  locationError,
  ridePaused,
  rideStarted: rideStartedProp,
  canStartRide,
  onStartRide,
}) {
  const [sendingAction, setSendingAction] =
    useState(null);

  const [activeAction, setActiveAction] =
    useState(null);

  const [message, setMessage] =
    useState("");

  const rideStarted =
    rideStartedProp === true;

  // ==========================================================
  // THEME DETECTION
  // ==========================================================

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

  const theme = darkMode
    ? {
        barBg: "#211d18",
        btnBg: "#29231d",
        btnActiveBg: "#5a4a3b",
        border: "#4a4036",
        text: "#f8f1e5",
        subText: "#d6c9b5",
        shadow: "0 5px 20px rgba(0,0,0,0.45)",
      }
    : {
        barBg: "rgba(255,255,255,0.96)",
        btnBg: "#ffffff",
        btnActiveBg: "#eee5d5",
        border: "#d8cdbb",
        text: "#4a4036",
        subText: "#756b5d",
        shadow: "0 5px 20px rgba(74,64,54,0.18)",
      };

  // ==========================================================
  // AUTO START WHEN LIVE GPS ARRIVES
  // ==========================================================

  useEffect(() => {
    if (
      !rideStarted &&
      location &&
      canStartRide &&
      typeof onStartRide === "function"
    ) {
      onStartRide();
    }
  }, [
    location,
    rideStarted,
    canStartRide,
    onStartRide,
  ]);

  // ==========================================================
  // CLEAR MESSAGE
  // ==========================================================

  useEffect(() => {
    if (!message) {
      return;
    }

    const timer = setTimeout(() => {
      setMessage("");
    }, 3500);

    return () => {
      clearTimeout(timer);
    };
  }, [message]);

  // ==========================================================
  // START RIDE
  // ==========================================================

  const handleStartRide = () => {
    if (rideStarted) {
      return;
    }

    setMessage(
      "Ride started. Showing your route."
    );

    if (
      typeof onStartRide ===
      "function"
    ) {
      onStartRide();
    }
  };

  // ==========================================================
  // SEND RIDER ACTION
  // ==========================================================

  const sendAction = (
    actionType
  ) => {
    if (ridePaused) {
      setMessage(
        "Ride is paused by the leader."
      );
      return;
    }

    if (!rideId || !userId) {
      setMessage(
        "Ride information is missing."
      );

      return;
    }

    if (sendingAction) {
      return;
    }

    if (!location) {
      setMessage(
        locationError ||
          "Waiting for your GPS location..."
      );

      return;
    }

    const latitude =
      Number(location.latitude);

    const longitude =
      Number(location.longitude);

    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude)
    ) {
      setMessage(
        "Invalid GPS location."
      );

      return;
    }

    if (
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      setMessage(
        "GPS coordinates are invalid."
      );

      return;
    }

    const accuracy =
      location.accuracy !== null &&
      location.accuracy !== undefined
        ? Number(location.accuracy)
        : null;

    if (
      accuracy !== null &&
      !Number.isFinite(accuracy)
    ) {
      setMessage(
        "Invalid GPS accuracy."
      );

      return;
    }

    if (
      accuracy !== null &&
      accuracy > 5000
    ) {
      setMessage(
        "GPS accuracy is too poor. Please wait for a better signal."
      );

      return;
    }

    const speed =
      location.speed !== null &&
      location.speed !== undefined
        ? Number(location.speed)
        : null;

    const heading =
      location.heading !== null &&
      location.heading !== undefined
        ? Number(location.heading)
        : null;

    const payload = {
      rideId: rideId.trim(),
      userId: userId.trim(),

      actionType,

      latitude,
      longitude,

      accuracy,

      speed:
        Number.isFinite(speed)
          ? speed
          : null,

      heading:
        Number.isFinite(heading)
          ? heading
          : null,

      recordedAt:
        new Date().toISOString(),
    };

    console.log(
      "Sending rider action:",
      payload
    );

    setSendingAction(
      actionType
    );

    setActiveAction(
      actionType
    );

    socket.emit(
      "rider-action",
      payload,
      (response) => {
        console.log(
          "Rider action response:",
          response
        );

        setSendingAction(null);

        if (
          !response ||
          response.success !== true
        ) {
          setMessage(
            response?.message ||
              "Unable to send action."
          );

          return;
        }

        setMessage(
          `${actionType} alert sent to the ride.`
        );
      }
    );
  };

  // ==========================================================
  // CANCEL ACTIVE ACTION
  // ==========================================================

  const cancelAction = () => {
    setActiveAction(null);
    setSendingAction(null);
    setMessage("");
  };

  // ==========================================================
  // UI
  // ==========================================================

  return (
    <div
      style={{
        width: "100%",
        display: "flex",
        flexDirection: "column",
        gap: "8px",
      }}
    >
      {/* ====================================================
          START RIDE BUTTON
      ==================================================== */}

      {!rideStarted &&
        canStartRide && (
        <button
          type="button"
          onClick={handleStartRide}
          style={{
            width: "100%",

            minHeight: "58px",

            border: "none",

            borderRadius: "16px",

            background:
              "linear-gradient(135deg, #16a34a, #15803d)",

            color: "white",

            fontSize: "16px",

            fontWeight: 900,

            letterSpacing: "0.2px",

            boxShadow:
              "0 5px 20px rgba(0,0,0,0.28)",

            cursor: "pointer",

            WebkitTapHighlightColor:
              "transparent",

            touchAction:
              "manipulation",
          }}
        >
          🚀 Start Ride
        </button>
      )}

      {/* ====================================================
          STATUS MESSAGE
      ==================================================== */}

      {message && (
        <div
          style={{
            background: darkMode ? "#211d18" : "rgba(17, 24, 39, 0.94)",

            color: "#ffffff",

            borderRadius: "12px",

            border: `1px solid ${theme.border}`,

            padding:
              "9px 12px",

            fontSize: "12px",

            textAlign: "center",

            boxShadow:
              "0 4px 14px rgba(0,0,0,0.25)",
          }}
        >
          {message}
        </div>
      )}

      {/* ====================================================
          GPS STATUS
      ==================================================== */}

      {!location && (
        <div
          style={{
            background: theme.barBg,

            color: theme.text,

            borderRadius: "12px",

            border: `1px solid ${theme.border}`,

            padding:
              "8px 10px",

            fontSize: "11px",

            textAlign: "center",

            boxShadow:
              "0 3px 12px rgba(0,0,0,0.18)",
          }}
        >
          📍 Waiting for GPS...
        </div>
      )}

      {/* ====================================================
          ACTIVE ACTION
      ==================================================== */}

      {activeAction && (
        <div
          style={{
            background: theme.barBg,

            borderRadius: "14px",

            border: `1px solid ${theme.border}`,

            padding: "10px 12px",

            boxShadow: theme.shadow,

            display: "flex",

            alignItems: "center",

            justifyContent:
              "space-between",

            gap: "10px",
          }}
        >
          <div>
            <div
              style={{
                fontSize: "13px",
                fontWeight: 800,
                color: theme.text,
              }}
            >
              {
                ACTIONS.find(
                  (action) =>
                    action.type ===
                    activeAction
                )?.emoji
              }{" "}
              {activeAction}
            </div>

            <div
              style={{
                fontSize: "11px",
                color: theme.subText,
                marginTop: "2px",
              }}
            >
              Alert sent to other riders
            </div>
          </div>

          <button
            type="button"
            onClick={cancelAction}
            style={{
              border: `1px solid ${theme.border}`,

              background: theme.btnBg,

              color: theme.text,

              borderRadius: "10px",

              padding:
                "8px 12px",

              fontWeight: 700,

              fontSize: "12px",

              cursor: "pointer",
            }}
          >
            Clear
          </button>
        </div>
      )}

      {/* ====================================================
          ACTION BUTTONS
      ==================================================== */}

      <div
        style={{
          display: "grid",

          gridTemplateColumns:
            "repeat(4, minmax(0, 1fr))",

          gap: "7px",

          background: theme.barBg,

          border: `1px solid ${theme.border}`,

          borderRadius: "18px",

          padding: "8px",

          boxShadow: theme.shadow,
        }}
      >
        {ACTIONS.map(
          (action) => {
            const isSending =
              sendingAction ===
              action.type;

            const isActive =
              activeAction ===
              action.type;

            return (
              <button
                key={action.type}
                type="button"
                disabled={
                  Boolean(
                    sendingAction
                  ) ||
                  ridePaused
                }
                onClick={() =>
                  sendAction(
                    action.type
                  )
                }
                style={{
                  minHeight: "58px",

                  border: isActive
                    ? `2px solid ${theme.text}`
                    : `1px solid ${theme.border}`,

                  borderRadius:
                    "13px",

                  background:
                    isActive
                      ? theme.btnActiveBg
                      : theme.btnBg,

                  color: theme.text,

                  display: "flex",

                  flexDirection:
                    "column",

                  alignItems:
                    "center",

                  justifyContent:
                    "center",

                  gap: "3px",

                  fontSize: "11px",

                  fontWeight: 700,

                  opacity:
                    ridePaused ||
                    (
                      sendingAction &&
                      !isSending
                    )
                      ? 0.45
                      : 1,

                  cursor:
                    sendingAction ||
                    ridePaused
                      ? "not-allowed"
                      : "pointer",

                  WebkitTapHighlightColor:
                    "transparent",

                  touchAction:
                    "manipulation",
                }}
              >
                <span
                  style={{
                    fontSize: "21px",
                    lineHeight: 1,
                  }}
                >
                  {isSending
                    ? "⏳"
                    : action.emoji}
                </span>

                <span
                  style={{
                    color: theme.text,
                  }}
                >
                  {isSending
                    ? "Sending..."
                    : action.label}
                </span>
              </button>
            );
          }
        )}
      </div>
    </div>
  );
}

export default RiderActions;