import { useEffect, useState } from "react";
import { useCallContext } from "../context/callContextState";
import { stopAlarmSoundAndVibration } from "../utils/alarm";

function StationaryRiderPopup({ alert, onClose }) {
  const { startCall } = useCallContext();
  const [minutes, setMinutes] = useState(
    Number(alert?.stationaryMinutes) || 5
  );

  useEffect(() => {
    if (!alert) return;

    const startedAt = alert.stationarySince
      ? new Date(alert.stationarySince).getTime()
      : Date.now() -
        (Number(alert.stationaryMinutes) || 5) * 60 * 1000;

    const update = () => {
      const elapsed = Math.max(
        Number(alert.stationaryMinutes) || 5,
        Math.floor((Date.now() - startedAt) / 60000)
      );

      setMinutes(elapsed);
    };

    update();

    const interval = setInterval(update, 10000);

    return () => clearInterval(interval);
  }, [alert]);

  if (!alert) return null;

  const isEscalated =
    String(alert.severity || "").toUpperCase() ===
    "ALL_RIDERS" || Number(alert.alertLevel) >= 10;

  const handleCall = async () => {
    stopAlarmSoundAndVibration();

    // Force stop vibration immediately and twice to clear browser queue
    if ("vibrate" in navigator) {
      navigator.vibrate(0);
      setTimeout(() => navigator.vibrate(0), 50);
    }

    if (!alert.userId) {
      window.alert("Unable to identify this rider.");
      return;
    }

    try {
      await startCall(alert.userId);
    } catch (error) {
      console.error(
        "Unable to start stationary rider call:",
        error
      );
      window.alert(
        "Unable to start the call. Please try again."
      );
    }
  };

  const handleGotIt = () => {
    stopAlarmSoundAndVibration();

    // Force stop vibration immediately and twice to clear browser queue
    if ("vibrate" in navigator) {
      navigator.vibrate(0);
      setTimeout(() => navigator.vibrate(0), 50);
    }

    onClose();
  };

  return (
    <div
      role="alert"
      style={{
        position: "absolute",
        top: "70px",
        left: "12px",
        right: "12px",
        zIndex: 1600,
        background: "rgba(255,255,255,0.98)",
        color: "#111827",
        borderRadius: "16px",
        padding: "12px",
        boxShadow: "0 8px 28px rgba(0,0,0,0.28)",
        border: isEscalated
          ? "2px solid #dc2626"
          : "2px solid #f59e0b",
        backdropFilter: "blur(10px)",
        fontSize: "12px",
      }}
    >
      <div
        style={{
          fontWeight: 900,
          fontSize: "12px",
          marginBottom: "10px",
          color: isEscalated
            ? "#b91c1c"
            : "#92400e",
        }}
      >
        ⚠️ This rider has not moved for {minutes} minutes.
      </div>

      <div
        style={{
          background: "#f9fafb",
          borderRadius: "12px",
          padding: "10px 11px",
          lineHeight: 1.55,
        }}
      >
        <div
          style={{
            fontWeight: 900,
            fontSize: "13px",
          }}
        >
          👤 {alert.name || "Rider"}
        </div>
      </div>

      <div
        style={{
          marginTop: "9px",
          marginBottom: "10px",
          paddingTop: "8px",
          borderTop: "1px solid #e5e7eb",
          color: isEscalated
            ? "#991b1b"
            : "#92400e",
          fontWeight: 800,
          fontSize: "11px",
          textAlign: "center",
        }}
      >
        The notification will disappear automatically
        when the rider moves.
      </div>

      <div
        style={{
          display: "flex",
          gap: "8px",
        }}
      >
        <button
          type="button"
          onClick={handleCall}
          disabled={!alert.userId}
          style={{
            flex: 1,
            height: "40px",
            border: "none",
            borderRadius: "10px",
            background: alert.userId
              ? "#16a34a"
              : "#9ca3af",
            color: "#ffffff",
            fontSize: "13px",
            fontWeight: 900,
            cursor: alert.userId
              ? "pointer"
              : "not-allowed",
            boxShadow:
              "0 3px 8px rgba(0,0,0,0.18)",
            touchAction: "manipulation",
          }}
        >
          📞 CALL
        </button>

        <button
          type="button"
          onClick={handleGotIt}
          style={{
            flex: 1,
            height: "40px",
            border: "none",
            borderRadius: "10px",
            background: isEscalated
              ? "#dc2626"
              : "#f59e0b",
            color: "#ffffff",
            fontSize: "13px",
            fontWeight: 900,
            cursor: "pointer",
            boxShadow:
              "0 3px 8px rgba(0,0,0,0.18)",
            touchAction: "manipulation",
          }}
        >
          Got it
        </button>
      </div>
    </div>
  );
}

export default StationaryRiderPopup;