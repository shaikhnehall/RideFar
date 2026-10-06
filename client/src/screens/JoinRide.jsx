import API_URL from "../services/api";
import {
  useEffect,
  useState,
} from "react";

import socket from "../services/socket";

function JoinRide({
  userId,
  onJoined,
  onBack,
}) {
  const [rideInput, setRideInput] =
    useState("");

  const [status, setStatus] =
    useState("");

  const [loading, setLoading] =
    useState(false);

  // ==========================================================
  // THEME DETECTION
  // ==========================================================

  const [darkMode, setDarkMode] =
    useState(() => {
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

  // ==========================================================
  // SOCKET CONNECTION STATUS
  // ==========================================================

  useEffect(() => {
    const handleConnect = () => {
      console.log(
        "Socket connected:",
        socket.id
      );
    };

    const handleDisconnect = (
      reason
    ) => {
      console.log(
        "Socket disconnected:",
        reason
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

    return () => {
      socket.off(
        "connect",
        handleConnect
      );

      socket.off(
        "disconnect",
        handleDisconnect
      );
    };
  }, []);

  // ==========================================================
  // JOIN RIDE
  // ==========================================================

  const handleJoinRide =
    async (e) => {
      if (e) e.preventDefault();

      const input =
        rideInput.trim();

      const cleanUserId =
        String(
          userId || ""
        ).trim();

      if (!input) {
        setStatus(
          "Please enter a Join Code."
        );
        return;
      }

      if (!cleanUserId) {
        setStatus(
          "You must be logged in first."
        );
        return;
      }

      if (loading) {
        return;
      }

      setLoading(true);
      setStatus("Finding ride...");

      try {
        const token =
          localStorage.getItem(
            "rideToken"
          );

        if (!token) {
          throw new Error(
            "Authentication token not found. Please login again."
          );
        }

        console.log(
          "Joining using:",
          input
        );

        const response =
          await fetch(
            `${API_URL}/api/rides/join`,
            {
              method: "POST",
              headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({
                rideId: input,
                joinCode: input,
              }),
            }
          );

        const contentType =
          response.headers.get("content-type") || "";

        let data = null;

        if (contentType.includes("application/json")) {
          data = await response.json();
        } else {
          const text = await response.text();
          console.error(
            "Join ride non-JSON response:",
            text
          );
          throw new Error(
            `Server returned HTTP ${response.status}`
          );
        }

        console.log(
          "Join ride response:",
          data
        );

        if (response.status === 401) {
          localStorage.removeItem("rideToken");
          localStorage.removeItem("rideUser");
          throw new Error(
            data?.message ||
              "Invalid or expired token. Please login again."
          );
        }

        if (!response.ok) {
          throw new Error(
            data?.message || "Failed to join ride"
          );
        }

        const ride = data?.ride;

        if (!ride) {
          throw new Error(
            "Server joined the ride but did not return ride information."
          );
        }

        const realRideId =
          ride.rideId || ride.id;

        if (!realRideId) {
          throw new Error(
            "Ride ID was not returned by server."
          );
        }

        const realUserId =
          ride.userId || cleanUserId;

        const role =
          ride.role || "RIDER";

        console.log("Real Ride ID:", realRideId);
        console.log("Real User ID:", realUserId);
        console.log("Role:", role);

        setStatus("Joining live ride tracking...");

        const sendSocketJoin = () => {
          console.log("Sending Socket.IO join-ride:");
          console.log("rideId:", realRideId);

          socket.emit("join-ride", {
            rideId: realRideId,
          });
        };

        const handleSocketJoined = (socketData) => {
          console.log(
            "Socket ride joined:",
            socketData
          );

          setLoading(false);
          setStatus("Joined ride successfully");

          if (onJoined) {
            onJoined({
              ...ride,
              ...socketData,
              rideId: realRideId,
              userId: realUserId,
              role: socketData?.role || role,
              joinCode: ride.joinCode || ride.join_code,
            });
          }
        };

        const handleSocketError = (error) => {
          console.error(
            "Socket join error:",
            error
          );

          setLoading(false);
          setStatus(
            error?.message ||
              "Ride joined in database, but live tracking connection failed."
          );
        };

        socket.once(
          "ride-joined",
          handleSocketJoined
        );

        socket.once(
          "socket-error",
          handleSocketError
        );

        if (socket.connected) {
          sendSocketJoin();
        } else {
          setStatus("Connecting to live tracking...");
          socket.once("connect", sendSocketJoin);
          socket.connect();
        }
      } catch (error) {
        console.error(
          "Join ride error:",
          error
        );

        setLoading(false);
        setStatus(
          error?.message || "Failed to join ride"
        );
      }
    };

  // ==========================================================
  // THEME COLORS
  // ==========================================================

  const colors = darkMode
    ? {
        background: "#171411",
        card: "#211d18",
        border: "#4a4036",
        text: "#f8f1e5",
        subText: "#d6c9b5",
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
        border: "#d8cdbb",
        text: "#4a4036",
        subText: "#756b5d",
        inputBg: "#ffffff",
        primaryButton: "#6b5a48",
        secondaryButton: "#ffffff",
        secondaryButtonText: "#4a4036",
        statusBg: "#eee5d5",
        shadow: "0 20px 60px rgba(74,64,54,0.12)",
      };

  // ==========================================================
  // UI
  // ==========================================================

  return (
    <div
      style={{
        minHeight: "100dvh",
        width: "100%",
        background: colors.background,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "20px 16px",
        boxSizing: "border-box",
        transition: "background-color 0.25s ease",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "400px",
          background: colors.card,
          borderRadius: "22px",
          padding: "28px",
          boxSizing: "border-box",
          boxShadow: colors.shadow,
          border: `1px solid ${colors.border}`,
          transition: "all 0.25s ease",
        }}
      >
        {/* HEADER */}
        <div
          style={{
            textAlign: "center",
            marginBottom: "24px",
          }}
        >
          <div
            style={{
              fontSize: "44px",
              marginBottom: "8px",
            }}
          >
            🔗
          </div>

          <h1
            style={{
              margin: 0,
              color: colors.text,
              fontSize: "26px",
              fontWeight: 900,
            }}
          >
            Join Ride
          </h1>

          <p
            style={{
              margin: "6px 0 0",
              color: colors.subText,
              fontSize: "14px",
            }}
          >
            Enter the Join Code to connect with the group.
          </p>
        </div>

        {/* FORM */}
        <form onSubmit={handleJoinRide}>
          <div style={{ marginBottom: "18px" }}>
            <label
              style={{
                display: "block",
                marginBottom: "8px",
                fontSize: "13px",
                fontWeight: 800,
                color: colors.text,
              }}
            >
              Join Code
            </label>

            <input
              type="text"
              value={rideInput}
              onChange={(e) => setRideInput(e.target.value)}
              placeholder="e.g. S3IXXW"
              disabled={loading}
              autoComplete="off"
              style={{
                width: "100%",
                boxSizing: "border-box",
                padding: "14px",
                border: `1px solid ${colors.border}`,
                borderRadius: "12px",
                fontSize: "16px",
                fontWeight: 700,
                letterSpacing: "1px",
                textAlign: "center",
                background: colors.inputBg,
                color: colors.text,
                outline: "none",
                transition: "all 0.2s ease",
              }}
            />
          </div>

          {/* JOIN BUTTON */}
          <button
            type="submit"
            disabled={loading}
            style={{
              width: "100%",
              padding: "14px",
              border: "none",
              borderRadius: "12px",
              background: loading ? "#9a8d7c" : colors.primaryButton,
              color: "#ffffff",
              fontSize: "15px",
              fontWeight: 900,
              cursor: loading ? "not-allowed" : "pointer",
              transition: "transform 0.15s ease",
            }}
          >
            {loading ? "Joining..." : "🔗 Join Ride"}
          </button>

          {/* BACK BUTTON */}
          <button
            type="button"
            onClick={onBack}
            disabled={loading}
            style={{
              width: "100%",
              marginTop: "10px",
              padding: "13px",
              border: `1px solid ${colors.border}`,
              borderRadius: "12px",
              background: colors.secondaryButton,
              color: colors.secondaryButtonText,
              fontSize: "14px",
              fontWeight: 800,
              cursor: loading ? "not-allowed" : "pointer",
              transition: "all 0.2s ease",
            }}
          >
            ← Back
          </button>
        </form>

        {/* STATUS BOX */}
        {status && (
          <div
            style={{
              marginTop: "16px",
              padding: "10px 12px",
              borderRadius: "11px",
              background: colors.statusBg,
              color: colors.text,
              fontSize: "13px",
              fontWeight: 700,
              textAlign: "center",
              border: `1px solid ${colors.border}`,
            }}
          >
            {status}
          </div>
        )}
      </div>
    </div>
  );
}

export default JoinRide;