import { useEffect, useState } from "react";
import { stopAlarmSoundAndVibration } from "../utils/alarm";
import { useCallContext } from "../context/callContextState";

const ACTIONS = {
  BREAK: {
    label: "Break",
    emoji: "☕",
    title: "Rider is taking a break",
  },

  REFUEL: {
    label: "Refuel",
    emoji: "⛽",
    title: "Rider needs to refuel",
  },

  PROBLEM: {
    label: "Problem",
    emoji: "🔧",
    title: "Rider has a problem",
  },

  EMERGENCY: {
    label: "Emergency",
    emoji: "🚨",
    title: "EMERGENCY ALERT",
  },
};

function RiderActionPopup({
  action,
  onClose,
  currentLocation,
}) {

  const { startCall } = useCallContext();

  const [darkMode, setDarkMode] = useState(
    () =>
      document.documentElement.getAttribute(
        "data-theme"
      ) === "dark"
  );

  useEffect(() => {
    const updateTheme = () => {
      setDarkMode(
        document.documentElement.getAttribute(
          "data-theme"
        ) === "dark"
      );
    };

    updateTheme();

    const observer =
      new MutationObserver(updateTheme);

    observer.observe(
      document.documentElement,
      {
        attributes: true,
        attributeFilter: ["data-theme"],
      }
    );

    return () => observer.disconnect();
  }, []);

  if (!action) {
    return null;
  }

  const actionType =
    String(action.actionType || "PROBLEM").toUpperCase();

  const info =
    ACTIONS[actionType] || ACTIONS.PROBLEM;

  const isEmergency =
    actionType === "EMERGENCY";

  const latitude =
    Number(action.latitude);

  const longitude =
    Number(action.longitude);

  const hasRiderLocation =
    Number.isFinite(latitude) &&
    Number.isFinite(longitude);

  // ==========================================================
  // THEME COLORS
  // ==========================================================

  const colors = {
    popupBackground: darkMode
      ? "#29221a"
      : "#ffffff",

    primaryText: darkMode
      ? "#f8f1e7"
      : "#3f3528",

    secondaryText: darkMode
      ? "#d6c8b5"
      : "#6b5f50",

    mutedText: darkMode
      ? "#b8a995"
      : "#7c6f61",

    sectionBackground: darkMode
      ? "#352c21"
      : "#faf7f2",

    sectionBorder: darkMode
      ? "#594b3a"
      : "#e8dfd2",

    toggleBlueBackground: darkMode
      ? "#3b3024"
      : "#f5eee4",

    toggleBlueText: darkMode
      ? "#e8d7c0"
      : "#6b5845",
  };

  // ==========================================================
  // SHOW ROUTE
  // ==========================================================

  const showRoute = () => {
    stopAlarmSoundAndVibration(); // Stop alarm and vibration immediately

    if (!hasRiderLocation) {
      console.warn(
        "Rider action does not contain valid location:",
        action
      );
      onClose();
      return;
    }

    const myLatitude =
      Number(currentLocation?.latitude);

    const myLongitude =
      Number(currentLocation?.longitude);

    const hasMyLocation =
      Number.isFinite(myLatitude) &&
      Number.isFinite(myLongitude);

    let googleMapsUrl;

    if (hasMyLocation) {
      googleMapsUrl =
        `https://www.google.com/maps/dir/?api=1` +
        `&origin=${myLatitude},${myLongitude}` +
        `&destination=${latitude},${longitude}` +
        `&travelmode=driving`;
    } else {
      googleMapsUrl =
        `https://www.google.com/maps/search/?api=1` +
        `&query=${latitude},${longitude}`;
    }

    window.open(
      googleMapsUrl,
      "_blank",
      "noopener,noreferrer"
    );

    onClose();
  };

  // ==========================================================
  // CALL RIDER
  // ==========================================================

  const handleCall = async () => {
  stopAlarmSoundAndVibration();

  if ("vibrate" in navigator) {
    navigator.vibrate(0);
  }

  const receiverId =
    action.userId ||
    action.riderId ||
    action.senderId;

  if (!receiverId) {
    window.alert("Unable to identify this rider for an in-app call.");
    return;
  }

  try {
    await startCall(receiverId);
    onClose();
  } catch (error) {
    console.error("Unable to start voice call:", error);
    window.alert(error.message || "Unable to start the voice call.");
  }
};

  // ==========================================================
  // GOT IT
  // ==========================================================

  const handleGotIt = () => {
    stopAlarmSoundAndVibration(); // Stop alarm and vibration immediately
    onClose();
  };

  return (
    <div
      style={{
        position: "fixed",

        top: "50%",
        left: "50%",

        transform: "translate(-50%, -50%)",

        width: "min(92vw, 400px)",

        maxWidth: "400px",

        maxHeight:
          "calc(100dvh - 40px)",

        overflowY: "auto",

        zIndex: 999999,

        background:
          colors.popupBackground,

        borderRadius: "20px",

        padding: "20px",

        boxSizing: "border-box",

        boxShadow: darkMode
          ? "0 25px 80px rgba(0,0,0,0.65)"
          : "0 25px 80px rgba(75,59,42,0.28)",

        border: isEmergency
          ? "4px solid #dc2626"
          : darkMode
          ? "3px solid #8b7355"
          : "3px solid #c9b79c",

        transition:
          "background 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease",
      }}
    >
      {/* ======================================================
          HEADER
      ====================================================== */}

      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "14px",
        }}
      >
        <div
          style={{
            width: "58px",
            height: "58px",

            flexShrink: 0,

            borderRadius: "50%",

            background: isEmergency
              ? "#fee2e2"
              : darkMode
              ? "#3b3024"
              : "#f5eee4",

            display: "flex",
            alignItems: "center",
            justifyContent: "center",

            fontSize: "30px",

            border: isEmergency
              ? "2px solid #fecaca"
              : darkMode
              ? "2px solid #665642"
              : "2px solid #dfd0bc",
          }}
        >
          {info.emoji}
        </div>

        <div
          style={{
            flex: 1,
            minWidth: 0,
          }}
        >
          <div
            style={{
              fontSize: "11px",

              fontWeight: 900,

              color: isEmergency
                ? "#dc2626"
                : darkMode
                ? "#d8b98e"
                : "#8a6f4d",

              letterSpacing: "0.8px",
            }}
          >
            RIDER ACTION ALERT
          </div>

          <div
            style={{
              marginTop: "3px",

              fontSize: "19px",

              lineHeight: 1.2,

              fontWeight: 900,

              color: isEmergency
                ? "#dc2626"
                : colors.primaryText,
            }}
          >
            {info.title}
          </div>

          <div
            style={{
              marginTop: "5px",

              fontSize: "13px",

              color: colors.secondaryText,

              fontWeight: 600,
            }}
          >
            {action.name ||
              "Another rider"}
          </div>
        </div>
      </div>

      {/* ======================================================
          ACTION TYPE
      ====================================================== */}

      <div
        style={{
          marginTop: "16px",

          padding: "10px 12px",

          borderRadius: "12px",

          background: isEmergency
            ? "#fef2f2"
            : darkMode
            ? "#3b3024"
            : "#f5eee4",

          color: isEmergency
            ? "#991b1b"
            : darkMode
            ? "#e4cfb3"
            : "#6b5845",

          fontSize: "13px",

          fontWeight: 800,

          textAlign: "center",
        }}
      >
        {info.emoji}{" "}
        {info.label}
      </div>

      {/* ======================================================
          RIDER INFORMATION
      ====================================================== */}

      <div
        style={{
          marginTop: "12px",

          padding: "12px",

          background:
            colors.sectionBackground,

          borderRadius: "12px",

          border:
            `1px solid ${colors.sectionBorder}`,
        }}
      >
        <div
          style={{
            fontSize: "11px",

            fontWeight: 800,

            color: colors.mutedText,

            marginBottom: "5px",
          }}
        >
          RIDER
        </div>

        <div
          style={{
            fontSize: "14px",

            fontWeight: 800,

            color: colors.primaryText,
          }}
        >
          {action.name ||
            "Another rider"}
        </div>
      </div>

      {/* ======================================================
          LOCATION
      ====================================================== */}

      <div
        style={{
          marginTop: "12px",

          padding: "12px",

          background:
            colors.sectionBackground,

          borderRadius: "12px",

          border:
            `1px solid ${colors.sectionBorder}`,

          fontSize: "12px",

          color: colors.secondaryText,
        }}
      >
        <div
          style={{
            fontWeight: 900,

            marginBottom: "5px",

            color: colors.primaryText,
          }}
        >
          📍 Rider Location
        </div>

        {hasRiderLocation ? (
          <div>
            {latitude.toFixed(6)}
            {" , "}
            {longitude.toFixed(6)}
          </div>
        ) : (
          <div
            style={{
              color: "#dc2626",

              fontWeight: 700,
            }}
          >
            Rider location unavailable
          </div>
        )}
      </div>

      {/* ======================================================
          BUTTONS (Show Route | Call | Got it)
      ====================================================== */}

      <div
        style={{
          display: "flex",

          gap: "8px",

          marginTop: "16px",
        }}
      >
        {/* Show Route Button */}
        <button
          type="button"
          onClick={showRoute}
          disabled={!hasRiderLocation}
          style={{
            flex: 1,

            border: "none",

            borderRadius: "12px",

            padding: "13px 6px",

            background: hasRiderLocation
              ? darkMode
                ? "#8b7355"
                : "#a98b67"
              : "#9ca3af",

            color: "white",

            fontWeight: 900,

            cursor: hasRiderLocation
              ? "pointer"
              : "not-allowed",

            fontSize: "13px",

            touchAction: "manipulation",
          }}
        >
          🗺️ Route
        </button>

        {/* Call Button (Always visible) */}
        <button
          type="button"
          onClick={handleCall}
          style={{
            flex: 1,

            border: "none",

            borderRadius: "12px",

            padding: "13px 6px",

            background: "#2563eb",

            color: "white",

            fontWeight: 900,

            cursor: "pointer",

            fontSize: "13px",

            touchAction: "manipulation",
          }}
        >
          📞 Call
        </button>

        {/* Got It Button */}
        <button
          type="button"
          onClick={handleGotIt}
          style={{
            flex: 1,

            border: "none",

            borderRadius: "12px",

            padding: "13px 6px",

            background: isEmergency
              ? "#dc2626"
              : darkMode
              ? "#5a4a38"
              : "#5f5040",

            color: "white",

            fontWeight: 900,

            cursor: "pointer",

            fontSize: "13px",

            touchAction: "manipulation",
          }}
        >
          Got it
        </button>
      </div>
    </div>
  );
}

export default RiderActionPopup;