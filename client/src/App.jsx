import API_URL from "./services/api";
import { useCallback, useEffect, useState } from "react";

import Login from "./screens/Login";
import ResetPassword from "./screens/ResetPassword";
import JoinRide from "./screens/JoinRide";
import CreateRide from "./screens/CreateRide";
import RideTracking from "./screens/RideTracking";
import RideHistory from "./screens/RideHistory";
import Friends from "./screens/Friends";
import socket from "./services/socket";

import "./App.css";


function App() {
  const [user, setUser] = useState(() => {
    try {
      const token =
        localStorage.getItem(
          "rideToken"
        );

      if (!token) {
        return null;
      }

      const savedUser =
        localStorage.getItem(
          "rideUser"
        );

      return savedUser
        ? JSON.parse(savedUser)
        : null;
    } catch {
      return null;
    }
  });

  const [
    sessionLoading,
    setSessionLoading,
  ] = useState(() =>
    Boolean(
      localStorage.getItem(
        "rideToken"
      )
    )
  );
  const [screen, setScreen] = useState("home");
  const [ride, setRide] = useState(null);
  const [rideStarted, setRideStarted] = useState(false);
  const [ridePaused, setRidePaused] = useState(false);
  const [rideStateLoading, setRideStateLoading] = useState(false);

  const [darkMode, setDarkMode] = useState(() => {
    const savedTheme =
      localStorage.getItem("rideAppTheme");

    return savedTheme === "dark";
  });

  useEffect(() => {
    let cancelled =
      false;

    const validateSession =
      async () => {
        const token =
          localStorage.getItem(
            "rideToken"
          );

        if (!token) {
          if (!cancelled) {
            setSessionLoading(
              false
            );
          }
          return;
        }

        try {
          const response =
            await fetch(
              `${API_URL}/api/auth/me`,
              {
                headers: {
                  Authorization:
                    `Bearer ${token}`,
                  Accept:
                    "application/json",
                },
              }
            );

          const data =
            await response.json();

          if (
            !response.ok ||
            !data?.success
          ) {
            throw new Error(
              data?.message ||
                "Session expired."
            );
          }

          if (!cancelled) {
            setUser(
              data.user
            );

            localStorage.setItem(
              "rideUser",
              JSON.stringify(
                data.user
              )
            );
          }
        } catch (error) {
          console.error(
            "SESSION VALIDATION ERROR:",
            error
          );

          localStorage.removeItem(
            "rideToken"
          );

          localStorage.removeItem(
            "rideUser"
          );

          if (!cancelled) {
            setUser(null);
          }
        } finally {
          if (!cancelled) {
            setSessionLoading(
              false
            );
          }
        }
      };

    validateSession();

    return () => {
      cancelled =
        true;
    };
  }, []);

  // ==========================================================
  // EDIT PROFILE STATE
  // ==========================================================

  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [profileUpdateLoading, setProfileUpdateLoading] = useState(false);
  const [profileUpdateError, setProfileUpdateError] = useState("");
  const [profileUpdateSuccess, setProfileUpdateSuccess] = useState("");

  const handleStartEditingProfile =
    () => {
      setEditName(
        user?.name || ""
      );
      setEditPhone(
        user?.phone || ""
      );
      setEditEmail(
        user?.email || ""
      );
      setIsEditingProfile(
        true
      );
    };

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    setProfileUpdateLoading(true);
    setProfileUpdateError("");
    setProfileUpdateSuccess("");

    try {
      const token = localStorage.getItem("rideToken");
      if (!token) {
        throw new Error("Authentication token not found.");
      }

      const response = await fetch(`${API_URL}/api/auth/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: editName,
          phone: editPhone,
          email: editEmail,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to update profile.");
      }

      const updatedUser = data.user || {
        ...user,
        name: editName,
        phone: editPhone,
        email: editEmail,
      };

      setUser(updatedUser);
      localStorage.setItem("rideUser", JSON.stringify(updatedUser));
      setProfileUpdateSuccess("Profile updated successfully!");
      setIsEditingProfile(false);
    } catch (error) {
      console.error("UPDATE PROFILE ERROR:", error);
      setProfileUpdateError(error.message || "Failed to update profile.");
    } finally {
      setProfileUpdateLoading(false);
    }
  };

  // ==========================================================
  // CHECK RESET PASSWORD URL PATH
  // ==========================================================

  const isResetPasswordPath = window.location.pathname.includes("/reset-password");

  // ==========================================================
  // ADD FRIENDS TO RIDE
  // ==========================================================

  const [showAddFriends, setShowAddFriends] =
    useState(false);

  const [friends, setFriends] = useState([]);

  const [friendsLoading, setFriendsLoading] =
    useState(false);

  const [friendRequestLoading, setFriendRequestLoading] =
    useState("");

  const [friendRequestStatus, setFriendRequestStatus] =
    useState({});

  const [friendPanelError, setFriendPanelError] =
    useState("");

  const handleRideStateChange = useCallback(
    ({ started, paused }) => {
      setRideStarted(Boolean(started));
      setRidePaused(Boolean(paused));
    },
    []
  );

  const toggleRidePause = useCallback(() => {
    if (rideStateLoading || !ride?.rideId) {
      return;
    }

    const paused = !ridePaused;

    const sendPauseRequest = () => {
      setRideStateLoading(true);

      socket.emit(
        "set-ride-paused",
        { paused },
        (response) => {
          setRideStateLoading(false);

          if (!response?.success) {
            window.alert(
              response?.message ||
                "Unable to update the ride."
            );
            return;
          }

          setRidePaused(paused);
        }
      );
    };

    if (!socket.connected) {
      window.alert(
        "Connection lost. Reconnect before updating the ride."
      );
      return;
    }

    sendPauseRequest();
  }, [ride?.rideId, ridePaused, rideStateLoading]);

  // ==========================================================
  // THEME
  // ==========================================================

  useEffect(() => {
    if (darkMode) {
      document.documentElement.setAttribute(
        "data-theme",
        "dark"
      );

      localStorage.setItem(
        "rideAppTheme",
        "dark"
      );
    } else {
      document.documentElement.setAttribute(
        "data-theme",
        "light"
      );

      localStorage.setItem(
        "rideAppTheme",
        "light"
      );
    }

    window.dispatchEvent(
      new Event("rideThemeChanged")
    );
  }, [darkMode]);

  const toggleTheme = () => {
    setDarkMode((previous) => !previous);
  };

  // ==========================================================
  // LOAD FRIENDS FOR ACTIVE RIDE
  // ==========================================================
const loadFriendsForRide =
  useCallback(
    async (
      showLoader = true
    ) => {
    try {
      const token =
        localStorage.getItem("rideToken");

      if (!token) {
        throw new Error(
          "Authentication token not found."
        );
      }

      if (showLoader) {
  setFriendsLoading(true);
}

setFriendPanelError("");

      const [
        friendsResponse,
        rideRequestsResponse,
      ] = await Promise.all([
        fetch(
          `${API_URL}/api/friends`,
          {
            headers: {
              Authorization:
                `Bearer ${token}`,
              Accept:
                "application/json",
            },
          }
        ),

        fetch(
          `${API_URL}/api/friends/ride-requests`,
          {
            headers: {
              Authorization:
                `Bearer ${token}`,
              Accept:
                "application/json",
            },
          }
        ),
      ]);

      const friendsData =
        await friendsResponse.json();

      const rideData =
        await rideRequestsResponse.json();

      if (!friendsResponse.ok) {
        throw new Error(
          friendsData.message ||
            "Failed to load friends."
        );
      }

      if (!rideRequestsResponse.ok) {
        throw new Error(
          rideData.message ||
            "Failed to load ride requests."
        );
      }

      setFriends(
        friendsData.friends || []
      );

      // --------------------------------------------------------
      // GET STATUS OF RIDE REQUESTS SENT FROM THIS RIDE
      // --------------------------------------------------------

      const outgoing =
        rideData.outgoingRequests || [];

      const currentRideRequests =
        outgoing.filter(
          (request) =>
            String(
              request.ride_id ||
              request.rideId
            ) ===
            String(ride?.rideId)
        );

      const statusMap = {};

      currentRideRequests.forEach(
        (request) => {
          const friendId =
            request.receiver_id ||
            request.receiverId ||
            request.friend_id ||
            request.friendId;

          if (!friendId) return;

          const status =
            String(
              request.status ||
              "PENDING"
            ).toUpperCase();

          if (
            status === "ACCEPTED" ||
            status === "ACCEPT"
          ) {
            statusMap[friendId] =
              "Accepted";
          } else if (
            status === "REJECTED" ||
            status === "REJECT"
          ) {
            statusMap[friendId] =
              "Rejected";
          } else {
            statusMap[friendId] =
              "Pending";
          }
        }
      );

      setFriendRequestStatus(
        statusMap
      );
    } catch (error) {
      console.error(
        "LOAD RIDE FRIENDS ERROR:",
        error
      );

      setFriendPanelError(
        error.message ||
          "Failed to load friends."
      );
    } finally {
  if (showLoader) {
    setFriendsLoading(false);
  }
}
    },
    [ride?.rideId]
  );

  // ==========================================================
  // CHECK RIDE REQUEST STATUS
  // ==========================================================

  
useEffect(() => {
  if (!showAddFriends || !ride?.rideId) {
    return;
  }

  const initialLoadTimer =
    setTimeout(
      () => {
        loadFriendsForRide(
          true
        );
      },
      0
    );

  // Refresh silently every 3 seconds
  const interval = setInterval(() => {
    loadFriendsForRide(false);
  }, 3000);

  return () => {
    clearTimeout(
      initialLoadTimer
    );
    clearInterval(interval);
  };
}, [
  showAddFriends,
  ride?.rideId,
  loadFriendsForRide,
]);


  // ==========================================================
  // OPEN ADD FRIENDS PANEL
  // ==========================================================

  const openAddFriends = () => {
  setFriendPanelError("");
  setShowAddFriends(true);
};

  // ==========================================================
  // SEND RIDE REQUEST TO FRIEND
  // ==========================================================

  const sendRideRequestToFriend = async (
    friendId
  ) => {
    if (!ride?.rideId) {
      setFriendPanelError(
        "You must be inside a ride to send a ride request."
      );
      return;
    }

    try {
      setFriendRequestLoading(
        friendId
      );

      setFriendPanelError("");

      const token =
        localStorage.getItem(
          "rideToken"
        );

      if (!token) {
        throw new Error(
          "Authentication token not found."
        );
      }

      const response =
        await fetch(
          `${API_URL}/api/friends/ride-request`,
          {
            method: "POST",

            headers: {
              "Content-Type":
                "application/json",

              Authorization:
                `Bearer ${token}`,
            },

            body: JSON.stringify({
              rideId:
                ride.rideId,

              friendId:
                friendId,
            }),
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Failed to send ride request."
        );
      }

      setFriendRequestStatus(
        (previous) => ({
          ...previous,
          [friendId]:
            "Pending",
        })
      );
    } catch (error) {
      console.error(
        "SEND RIDE REQUEST ERROR:",
        error
      );

      setFriendPanelError(
        error.message ||
          "Failed to send ride request."
      );
    } finally {
      setFriendRequestLoading("");
    }
  };

  // ==========================================================
  // RESET PASSWORD ROUTE INTERCEPT
  // ==========================================================

  if (isResetPasswordPath) {
    return (
      <div
        className={
          darkMode
            ? "app-theme dark-theme"
            : "app-theme light-theme"
        }
      >
        <ResetPassword />
      </div>
    );
  }

  if (sessionLoading) {
    return (
      <div
        className={
          darkMode
            ? "app-theme dark-theme"
            : "app-theme light-theme"
        }
        style={{
          minHeight:
            "100dvh",
          display:
            "flex",
          alignItems:
            "center",
          justifyContent:
            "center",
          fontWeight:
            800,
        }}
      >
        Loading...
      </div>
    );
  }

  // ==========================================================
  // LOGIN
  // ==========================================================

  if (!user) {
    return (
      <div
        className={
          darkMode
            ? "app-theme dark-theme"
            : "app-theme light-theme"
        }
      >
        <Login
          onAuthenticated={(authenticatedUser) => {
            console.log(
              "Authenticated user:",
              authenticatedUser
            );

            setUser(
              authenticatedUser
            );

            setScreen("home");
          }}
        />
      </div>
    );
  }

  // ==========================================================
  // HOME
  // ==========================================================

  if (screen === "home") {
    return (
      <div
        className={
          darkMode
            ? "app-theme dark-theme"
            : "app-theme light-theme"
        }
        style={{
          minHeight: "100dvh",
          width: "100%",
          background: darkMode
            ? "linear-gradient(135deg, #171411, #29231d)"
            : "linear-gradient(135deg, #f5f0e6, #fffdf8)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "20px",
          boxSizing: "border-box",
          transition:
            "background 0.3s ease",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "400px",
            background: darkMode
              ? "#211d18"
              : "white",
            borderRadius: "22px",
            padding: "28px",
            boxSizing: "border-box",
            boxShadow: darkMode
              ? "0 20px 60px rgba(0,0,0,0.6)"
              : "0 20px 60px rgba(74,64,54,0.18)",
            transition:
              "background 0.3s ease, box-shadow 0.3s ease",
          }}
        >
          <div
            style={{
              textAlign: "center",
            }}
          >
            <div
              style={{
                fontSize: "48px",
              }}
            >
              🏍️
            </div>

            <h1
              style={{
                margin: 0,
                color: darkMode
                  ? "#f8f1e5"
                  : "#4a4036",
                fontSize: "28px",
                fontWeight: 900,
              }}
            >
              RideFar
            </h1>

            <p
              style={{
                color: darkMode
                  ? "#d6c9b5"
                  : "#756b5d",
                fontSize: "14px",
                marginTop: "7px",
              }}
            >
              Welcome{" "}
              <strong>
                {user.name || "Rider"}
              </strong>
            </p>
          </div>

          {/* THEME TOGGLE */}

          <div
            className="theme-toggle-container"
          >
            <span className="theme-toggle-label">
              {darkMode
                ? "🌙 Dark Mode"
                : "☀️ Light Mode"}
            </span>

            <button
              type="button"
              className={
                darkMode
                  ? "theme-toggle active"
                  : "theme-toggle"
              }
              onClick={toggleTheme}
              aria-label="Toggle dark and light mode"
            >
              <span className="theme-toggle-slider">
                {darkMode ? "🌙" : "☀️"}
              </span>
            </button>
          </div>

          <div
            style={{
              marginTop: "18px",
              padding: "12px",
              background: darkMode
                ? "#29231d"
                : "#f1e8d9",
              borderRadius: "11px",
              fontSize: "12px",
              color: darkMode
                ? "#d6c9b5"
                : "#4a4036",
              wordBreak: "break-all",
            }}
          >
            <strong>User ID</strong>
            <br />
            {user.id}
          </div>

          {/* CREATE RIDE */}

          <button
            type="button"
            onClick={() =>
              setScreen("create")
            }
            style={{
              width: "100%",
              marginTop: "18px",
              padding: "15px",
              border: "none",
              borderRadius: "13px",
              background: "#6b5a48",
              color: "white",
              fontSize: "15px",
              fontWeight: 900,
              cursor: "pointer",
            }}
          >
            🚗 Create Ride
          </button>

          {/* JOIN RIDE */}

          <button
            type="button"
            onClick={() =>
              setScreen("join")
            }
            style={{
              width: "100%",
              marginTop: "10px",
              padding: "15px",
              border: darkMode
                ? "1px solid #4a4036"
                : "1px solid #d8cdbb",
              borderRadius: "13px",
              background: darkMode
                ? "#29231d"
                : "white",
              color: darkMode
                ? "#f8f1e5"
                : "#4a4036",
              fontSize: "15px",
              fontWeight: 900,
              cursor: "pointer",
            }}
          >
            🔗 Join Ride
          </button>

          {/* RIDE HISTORY */}

          <button
            type="button"
            onClick={() =>
              setScreen("history")
            }
            style={{
              width: "100%",
              marginTop: "10px",
              padding: "15px",
              border: darkMode
                ? "1px solid #4a4036"
                : "1px solid #d8cdbb",
              borderRadius: "13px",
              background: darkMode
                ? "#29231d"
                : "#faf7f0",
              color: darkMode
                ? "#f8f1e5"
                : "#4a4036",
              fontSize: "15px",
              fontWeight: 900,
              cursor: "pointer",
            }}
          >
            📜 Ride History
          </button>

          {/* FRIENDS */}

          <button
            type="button"
            onClick={() =>
              setScreen("friends")
            }
            style={{
              width: "100%",
              marginTop: "10px",
              padding: "15px",
              border: darkMode
                ? "1px solid #4a4036"
                : "1px solid #d8cdbb",
              borderRadius: "13px",
              background: darkMode
                ? "#29231d"
                : "#faf7f0",
              color: darkMode
                ? "#f8f1e5"
                : "#4a4036",
              fontSize: "15px",
              fontWeight: 900,
              cursor: "pointer",
            }}
          >
            👥 Friends
          </button>

          {/* PROFILE */}

          <button
            type="button"
            onClick={() =>
              setScreen("profile")
            }
            style={{
              width: "100%",
              marginTop: "10px",
              padding: "15px",
              border: darkMode
                ? "1px solid #4a4036"
                : "1px solid #d8cdbb",
              borderRadius: "13px",
              background: darkMode
                ? "#29231d"
                : "#faf7f0",
              color: darkMode
                ? "#f8f1e5"
                : "#4a4036",
              fontSize: "15px",
              fontWeight: 900,
              cursor: "pointer",
            }}
          >
            👤 Profile
          </button>

          {/* ABOUT */}

          <button
            type="button"
            onClick={() =>
              setScreen("about")
            }
            style={{
              width: "100%",
              marginTop: "10px",
              padding: "15px",
              border: darkMode
                ? "1px solid #4a4036"
                : "1px solid #d8cdbb",
              borderRadius: "13px",
              background: darkMode
                ? "#29231d"
                : "#faf7f0",
              color: darkMode
                ? "#f8f1e5"
                : "#4a4036",
              fontSize: "15px",
              fontWeight: 900,
              cursor: "pointer",
            }}
          >
            ℹ️ About RideFar
          </button>

          {/* LOGOUT */}

          <button
            type="button"
            onClick={() => {
              localStorage.removeItem(
                "rideToken"
              );

              localStorage.removeItem(
                "rideUser"
              );

              setUser(null);
              setRide(null);
              setRideStarted(false);
              setRidePaused(false);
              setRideStateLoading(false);
              setScreen("home");
            }}
            style={{
              width: "100%",
              marginTop: "18px",
              padding: "10px",
              border: "none",
              background: "transparent",
              color: darkMode
                ? "#fca5a5"
                : "#b42318",
              fontSize: "13px",
              fontWeight: 800,
              cursor: "pointer",
            }}
          >
            Logout
          </button>
        </div>
      </div>
    );
  }

  // ==========================================================
  // ABOUT
  // ==========================================================

  if (screen === "about") {
    return (
      <div
        className={
          darkMode
            ? "app-theme dark-theme"
            : "app-theme light-theme"
        }
        style={{
          minHeight: "100dvh",
          width: "100%",
          background: darkMode
            ? "linear-gradient(135deg, #171411, #29231d)"
            : "linear-gradient(135deg, #f5f0e6, #fffdf8)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "20px",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "430px",
            background: darkMode
              ? "#211d18"
              : "white",
            borderRadius: "22px",
            padding: "28px",
            boxSizing: "border-box",
            boxShadow: darkMode
              ? "0 20px 60px rgba(0,0,0,0.6)"
              : "0 20px 60px rgba(74,64,54,0.18)",
            textAlign: "center",
          }}
        >
          {/* RIDEFAR */}

          <div
            style={{
              fontSize: "52px",
              marginBottom: "8px",
            }}
          >
            🏍️
          </div>

          <h1
            style={{
              margin: 0,
              color: darkMode
                ? "#f8f1e5"
                : "#4a4036",
              fontSize: "28px",
              fontWeight: 900,
            }}
          >
            RideFar
          </h1>

          <p
            style={{
              marginTop: "10px",
              color: darkMode
                ? "#d6c9b5"
                : "#756b5d",
              fontSize: "14px",
              lineHeight: 1.65,
            }}
          >
            RideFar is a ride-tracking application
            designed to help riders stay connected
            during group rides. It provides live
            location sharing, ride management,
            rider alerts, and other features to make
            group riding safer, easier, and more
            enjoyable.
          </p>

          {/* DIVIDER */}

          <div
            style={{
              height: "1px",
              background: darkMode
                ? "#4a4036"
                : "#e4dacb",
              margin: "22px 0",
            }}
          />

          {/* CREATED BY */}

          <div
            style={{
              padding: "18px",
              background: darkMode
                ? "#29231d"
                : "#f1e8d9",
              borderRadius: "13px",
            }}
          >
            <div
              style={{
                fontSize: "13px",
                color: darkMode
                  ? "#a99b87"
                  : "#756b5d",
                marginBottom: "6px",
                fontWeight: 700,
              }}
            >
              👨‍💻 Created By
            </div>

            <div
              style={{
                fontSize: "20px",
                fontWeight: 900,
                color: darkMode
                  ? "#f8f1e5"
                  : "#4a4036",
              }}
            >
              Shaikh Nehal
            </div>
          </div>

          {/* CREATOR LINKS */}

          <div
            style={{
              marginTop: "18px",
            }}
          >
            <div
              style={{
                fontSize: "13px",
                fontWeight: 800,
                color: darkMode
                  ? "#a99b87"
                  : "#756b5d",
                marginBottom: "10px",
              }}
            >
              🔗 Creator Links
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "9px",
              }}
            >
              {/* LINKEDIN */}

              <a
                href="https://www.linkedin.com/in/shaikhnehall"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  textDecoration: "none",
                  display: "block",
                  width: "100%",
                  padding: "11px",
                  boxSizing: "border-box",
                  borderRadius: "10px",
                  background: darkMode
                    ? "#29231d"
                    : "#faf7f0",
                  border: darkMode
                    ? "1px solid #4a4036"
                    : "1px solid #d8cdbb",
                  color: darkMode
                    ? "#f8f1e5"
                    : "#4a4036",
                  fontSize: "13px",
                  fontWeight: 800,
                }}
              >
                🔗 LinkedIn
              </a>

              {/* GITHUB */}

              <a
                href="https://github.com/shaikhnehall"
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  textDecoration: "none",
                  display: "block",
                  width: "100%",
                  padding: "11px",
                  boxSizing: "border-box",
                  borderRadius: "10px",
                  background: darkMode
                    ? "#29231d"
                    : "#faf7f0",
                  border: darkMode
                    ? "1px solid #4a4036"
                    : "1px solid #d8cdbb",
                  color: darkMode
                    ? "#f8f1e5"
                    : "#4a4036",
                  fontSize: "13px",
                  fontWeight: 800,
                }}
              >
                💻 GitHub
              </a>
            </div>
          </div>

          {/* DIVIDER */}

          <div
            style={{
              height: "1px",
              background: darkMode
                ? "#4a4036"
                : "#e4dacb",
              margin: "22px 0",
            }}
          />

          {/* FEEDBACK & CONTACT */}

          <div>
            <div
              style={{
                fontSize: "16px",
                fontWeight: 900,
                color: darkMode
                  ? "#f8f1e5"
                  : "#4a4036",
                marginBottom: "7px",
              }}
            >
              📧 Feedback & Contact
            </div>

            <p
              style={{
                margin: "0 0 12px",
                color: darkMode
                  ? "#c5b9a8"
                  : "#756b5d",
                fontSize: "12px",
                lineHeight: 1.5,
              }}
            >
              Have a suggestion, found a bug,
              or want to share your feedback?
            </p>

            <a
              href="mailto:shaikhnehal538@gmail.com"
              style={{
                display: "block",
                textDecoration: "none",
                padding: "12px",
                borderRadius: "10px",
                background: darkMode
                  ? "#29231d"
                  : "#f1e8d9",
                border: darkMode
                  ? "1px solid #4a4036"
                  : "1px solid #d8cdbb",
                color: darkMode
                  ? "#f8f1e5"
                  : "#4a4036",
                fontSize: "13px",
                fontWeight: 800,
                wordBreak: "break-word",
              }}
            >
              ✉️ shaikhnehal538@gmail.com
            </a>
          </div>

          {/* CLOSING MESSAGE */}

          <div
            style={{
              marginTop: "22px",
              color: darkMode
                ? "#a99b87"
                : "#756b5d",
              fontSize: "12px",
              lineHeight: 1.6,
            }}
          >
            BUILT WITH ❤️ FOR RIDERS WHO
            LOVE EXPLORING TOGETHER.
          </div>

          {/* BACK TO HOME */}

          <button
            type="button"
            onClick={() =>
              setScreen("home")
            }
            style={{
              width: "100%",
              marginTop: "24px",
              padding: "14px",
              border: "none",
              borderRadius: "13px",
              background: "#6b5a48",
              color: "white",
              fontSize: "15px",
              fontWeight: 900,
              cursor: "pointer",
            }}
          >
            ← Back to Home
          </button>
        </div>
      </div>
    );
  }

  // ==========================================================
  // PROFILE
  // ==========================================================

  if (screen === "profile") {
    return (
      <div
        className={
          darkMode
            ? "app-theme dark-theme"
            : "app-theme light-theme"
        }
        style={{
          minHeight: "100dvh",
          width: "100%",
          background: darkMode
            ? "linear-gradient(135deg, #171411, #29231d)"
            : "linear-gradient(135deg, #f5f0e6, #fffdf8)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "20px",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "430px",
            background: darkMode
              ? "#211d18"
              : "white",
            borderRadius: "22px",
            padding: "28px",
            boxSizing: "border-box",
            boxShadow: darkMode
              ? "0 20px 60px rgba(0,0,0,0.6)"
              : "0 20px 60px rgba(74,64,54,0.18)",
          }}
        >
          {/* PROFILE HEADER */}
          <div
            style={{
              textAlign: "center",
            }}
          >
            <div
              style={{
                width: "82px",
                height: "82px",
                margin: "0 auto 12px",
                borderRadius: "50%",
                background: darkMode
                  ? "#29231d"
                  : "#f1e8d9",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "40px",
                border: darkMode
                  ? "2px solid #4a4036"
                  : "2px solid #d8cdbb",
              }}
            >
              👤
            </div>

            <h1
              style={{
                margin: 0,
                color: darkMode
                  ? "#f8f1e5"
                  : "#4a4036",
                fontSize: "25px",
                fontWeight: 900,
              }}
            >
              {user.name || "Rider"}
            </h1>
          </div>

          {profileUpdateError && (
            <div
              style={{
                marginTop: "15px",
                padding: "10px",
                background: darkMode ? "#3b1f1f" : "#fee2e2",
                color: darkMode ? "#fca5a5" : "#991b1b",
                borderRadius: "10px",
                fontSize: "12px",
                fontWeight: 700,
                textAlign: "center",
              }}
            >
              {profileUpdateError}
            </div>
          )}

          {profileUpdateSuccess && (
            <div
              style={{
                marginTop: "15px",
                padding: "10px",
                background: darkMode ? "#1f3b24" : "#dcfce7",
                color: darkMode ? "#86efac" : "#166534",
                borderRadius: "10px",
                fontSize: "12px",
                fontWeight: 700,
                textAlign: "center",
              }}
            >
              {profileUpdateSuccess}
            </div>
          )}

          {/* PROFILE INFORMATION OR EDIT FORM */}
          {isEditingProfile ? (
            <form
              onSubmit={handleUpdateProfile}
              style={{
                marginTop: "25px",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
              }}
            >
              {/* EDIT FULL NAME */}
              <div
                style={{
                  padding: "12px",
                  background: darkMode ? "#29231d" : "#f9f7f2",
                  borderRadius: "12px",
                }}
              >
                <div
                  style={{
                    color: darkMode ? "#a99b87" : "#756b5d",
                    fontSize: "11px",
                    fontWeight: 800,
                    marginBottom: "4px",
                  }}
                >
                  FULL NAME
                </div>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  style={{
                    width: "100%",
                    background: "transparent",
                    border: "none",
                    outline: "none",
                    color: darkMode ? "#f8f1e5" : "#4a4036",
                    fontSize: "14px",
                    fontWeight: 800,
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* USER ID (NON-EDITABLE) */}
              <div
                style={{
                  padding: "14px",
                  background: darkMode ? "#29231d" : "#f9f7f2",
                  borderRadius: "12px",
                  opacity: 0.7,
                }}
              >
                <div
                  style={{
                    color: darkMode ? "#a99b87" : "#756b5d",
                    fontSize: "11px",
                    fontWeight: 800,
                    marginBottom: "4px",
                  }}
                >
                  USER ID (Cannot be changed)
                </div>
                <div
                  style={{
                    color: darkMode ? "#f8f1e5" : "#4a4036",
                    fontSize: "14px",
                    fontWeight: 800,
                    wordBreak: "break-all",
                  }}
                >
                  {user.id || "Not available"}
                </div>
              </div>

              {/* EDIT PHONE NUMBER */}
              <div
                style={{
                  padding: "12px",
                  background: darkMode ? "#29231d" : "#f9f7f2",
                  borderRadius: "12px",
                }}
              >
                <div
                  style={{
                    color: darkMode ? "#a99b87" : "#756b5d",
                    fontSize: "11px",
                    fontWeight: 800,
                    marginBottom: "4px",
                  }}
                >
                  PHONE NUMBER
                </div>
                <input
                  type="text"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  style={{
                    width: "100%",
                    background: "transparent",
                    border: "none",
                    outline: "none",
                    color: darkMode ? "#f8f1e5" : "#4a4036",
                    fontSize: "14px",
                    fontWeight: 800,
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* EDIT EMAIL */}
              <div
                style={{
                  padding: "12px",
                  background: darkMode ? "#29231d" : "#f9f7f2",
                  borderRadius: "12px",
                }}
              >
                <div
                  style={{
                    color: darkMode ? "#a99b87" : "#756b5d",
                    fontSize: "11px",
                    fontWeight: 800,
                    marginBottom: "4px",
                  }}
                >
                  EMAIL
                </div>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  required
                  style={{
                    width: "100%",
                    background: "transparent",
                    border: "none",
                    outline: "none",
                    color: darkMode ? "#f8f1e5" : "#4a4036",
                    fontSize: "14px",
                    fontWeight: 800,
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* SAVE / CANCEL BUTTONS */}
              <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
                <button
                  type="submit"
                  disabled={profileUpdateLoading}
                  style={{
                    flex: 1,
                    padding: "14px",
                    border: "none",
                    borderRadius: "13px",
                    background: "#6b5a48",
                    color: "white",
                    fontSize: "15px",
                    fontWeight: 900,
                    cursor: profileUpdateLoading ? "not-allowed" : "pointer",
                  }}
                >
                  {profileUpdateLoading ? "Saving..." : "Save Changes"}
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingProfile(false)}
                  style={{
                    flex: 1,
                    padding: "14px",
                    border: darkMode ? "1px solid #4a4036" : "1px solid #d8cdbb",
                    borderRadius: "13px",
                    background: darkMode ? "#29231d" : "#faf7f0",
                    color: darkMode ? "#f8f1e5" : "#4a4036",
                    fontSize: "15px",
                    fontWeight: 900,
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div
              style={{
                marginTop: "25px",
                display: "flex",
                flexDirection: "column",
                gap: "10px",
              }}
            >
              {/* FULL NAME */}
              <div
                style={{
                  padding: "14px",
                  background: darkMode ? "#29231d" : "#f9f7f2",
                  borderRadius: "12px",
                }}
              >
                <div
                  style={{
                    color: darkMode ? "#a99b87" : "#756b5d",
                    fontSize: "11px",
                    fontWeight: 800,
                    marginBottom: "4px",
                  }}
                >
                  FULL NAME
                </div>
                <div
                  style={{
                    color: darkMode ? "#f8f1e5" : "#4a4036",
                    fontSize: "14px",
                    fontWeight: 800,
                  }}
                >
                  {user.name || "Not provided"}
                </div>
              </div>

              {/* USER ID */}
              <div
                style={{
                  padding: "14px",
                  background: darkMode ? "#29231d" : "#f9f7f2",
                  borderRadius: "12px",
                }}
              >
                <div
                  style={{
                    color: darkMode ? "#a99b87" : "#756b5d",
                    fontSize: "11px",
                    fontWeight: 800,
                    marginBottom: "4px",
                  }}
                >
                  USER ID
                </div>
                <div
                  style={{
                    color: darkMode ? "#f8f1e5" : "#4a4036",
                    fontSize: "14px",
                    fontWeight: 800,
                    wordBreak: "break-all",
                  }}
                >
                  {user.id || "Not available"}
                </div>
              </div>

              {/* PHONE */}
              <div
                style={{
                  padding: "14px",
                  background: darkMode ? "#29231d" : "#f9f7f2",
                  borderRadius: "12px",
                }}
              >
                <div
                  style={{
                    color: darkMode ? "#a99b87" : "#756b5d",
                    fontSize: "11px",
                    fontWeight: 800,
                    marginBottom: "4px",
                  }}
                >
                  PHONE NUMBER
                </div>
                <div
                  style={{
                    color: darkMode ? "#f8f1e5" : "#4a4036",
                    fontSize: "14px",
                    fontWeight: 800,
                  }}
                >
                  {user.phone || "Not provided"}
                </div>
              </div>

              {/* EMAIL */}
              <div
                style={{
                  padding: "14px",
                  background: darkMode ? "#29231d" : "#f9f7f2",
                  borderRadius: "12px",
                }}
              >
                <div
                  style={{
                    color: darkMode ? "#a99b87" : "#756b5d",
                    fontSize: "11px",
                    fontWeight: 800,
                    marginBottom: "4px",
                  }}
                >
                  EMAIL
                </div>
                <div
                  style={{
                    color: darkMode ? "#f8f1e5" : "#4a4036",
                    fontSize: "14px",
                    fontWeight: 800,
                    wordBreak: "break-word",
                  }}
                >
                  {user.email || "Not provided"}
                </div>
              </div>

              {/* EDIT PROFILE BUTTON */}
              <button
                type="button"
                onClick={
                  handleStartEditingProfile
                }
                style={{
                  width: "100%",
                  marginTop: "6px",
                  padding: "14px",
                  border: darkMode ? "1px solid #4a4036" : "1px solid #d8cdbb",
                  borderRadius: "13px",
                  background: darkMode ? "#29231d" : "#faf7f0",
                  color: darkMode ? "#f8f1e5" : "#4a4036",
                  fontSize: "15px",
                  fontWeight: 900,
                  cursor: "pointer",
                }}
              >
                ✏️ Edit Profile
              </button>
            </div>
          )}

          {/* BACK TO HOME */}

          <button
            type="button"
            onClick={() =>
              setScreen("home")
            }
            style={{
              width: "100%",
              marginTop: "14px",
              padding: "14px",
              border: "none",
              borderRadius: "13px",
              background: "#6b5a48",
              color: "white",
              fontSize: "15px",
              fontWeight: 900,
              cursor: "pointer",
            }}
          >
            ← Back to Home
          </button>
        </div>
      </div>
    );
  }

  // ==========================================================
  // RIDE HISTORY
  // ==========================================================

  if (screen === "history") {
    return (
      <div
        className={
          darkMode
            ? "app-theme dark-theme"
            : "app-theme light-theme"
        }
      >
        <RideHistory
          userId={user.id}
          onBack={() =>
            setScreen("home")
          }
        />
      </div>
    );
  }

  // ==========================================================
  // FRIENDS
  // ==========================================================

  if (screen === "friends") {
    return (
      <div
        className={
          darkMode
            ? "app-theme dark-theme"
            : "app-theme light-theme"
        }
      >
        <Friends
          userId={user.id}
          ride={ride}
          onBack={() =>
            setScreen("home")
          }
          onRideRequestAccepted={(data) => {
            console.log(
              "Ride request accepted:",
              data
            );

            const rideObj = data?.ride || data;
            const realRideId =
              rideObj?.rideId ||
              rideObj?.ride_id ||
              rideObj?.id ||
              data?.rideId;
            const realUserId =
              rideObj?.userId ||
              rideObj?.user_id ||
              user.id;
            const joinCode =
              rideObj?.joinCode ||
              rideObj?.join_code ||
              data?.joinCode;
            const role =
              rideObj?.role ||
              data?.role ||
              "RIDER";

            setRide({
              ...rideObj,
              ...data,
              rideId: realRideId,
              userId: realUserId,
              joinCode: joinCode,
              role: role,
            });

            setRideStarted(false);
            setRidePaused(false);
            setRideStateLoading(false);
            setScreen("tracking");
          }}
        />
      </div>
    );
  }

  // ==========================================================
  // CREATE RIDE
  // ==========================================================

  if (screen === "create") {
    return (
      <div
        className={
          darkMode
            ? "app-theme dark-theme"
            : "app-theme light-theme"
        }
      >
        <CreateRide
          userId={user.id}
          onBack={() =>
            setScreen("home")
          }
          onCreated={(data) => {
            console.log(
              "Ride created:",
              data
            );

            setRide(data);
            setRideStarted(false);
            setRidePaused(false);
            setRideStateLoading(false);
            setScreen("tracking");
          }}
        />
      </div>
    );
  }

  // ==========================================================
  // JOIN RIDE
  // ==========================================================

  if (screen === "join") {
    return (
      <div
        className={
          darkMode
            ? "app-theme dark-theme"
            : "app-theme light-theme"
        }
      >
        <JoinRide
          userId={user.id}
          onBack={() =>
            setScreen("home")
          }
          onJoined={(data) => {
            console.log(
              "App received joined ride:",
              data
            );

            setRide(data);
            setRideStarted(false);
            setRidePaused(false);
            setRideStateLoading(false);
            setScreen("tracking");
          }}
        />
      </div>
    );
  }

  // ==========================================================
  // TRACKING
  // ==========================================================

  if (
    screen === "tracking" &&
    ride
  ) {
    const rideCode =
      ride.joinCode ||
      ride.join_code;

    return (
      <div
        className={
          darkMode
            ? "app-theme dark-theme"
            : "app-theme light-theme"
        }
        style={{
          minHeight: "100dvh",
          position: "relative",
        }}
      >
        {/* ====================================================
            TOP HEADER
        ==================================================== */}

        <div
          className="tracking-header"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            zIndex: 9999,
            background: darkMode
              ? "#211d18"
              : "white",
            boxShadow:
              "0 4px 15px rgba(0,0,0,0.15)",
            padding: "10px 14px",
          }}
        >
          <div
            className="tracking-header-row"
            style={{
              maxWidth: "700px",
              margin: "0 auto",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            {/* RIDE INFORMATION */}

            <div
              className="tracking-header-info"
              style={{
                flex: 1,
                minWidth: 0,
              }}
            >
              <div
                style={{
                  fontSize: "11px",
                  fontWeight: 700,
                  color: darkMode
                    ? "#a99b87"
                    : "#756b5d",
                }}
              >
                {ride.role ===
                "LEADER"
                  ? "YOUR RIDE • LEADER"
                  : "RIDE"}
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems:
                    "center",
                  gap: "6px",
                }}
              >
                <strong
                  style={{
                    fontSize: "15px",
                    color: darkMode
                      ? "#f8f1e5"
                      : "#4a4036",
                  }}
                >
                  Ride Code:
                </strong>

                <span
                  style={{
                    fontSize: "14px",
                    fontWeight: 900,
                    color: "#6b5a48",
                    overflow: "hidden",
                    textOverflow:
                      "ellipsis",
                    whiteSpace:
                      "nowrap",
                  }}
                >
                  {rideCode}
                </span>
              </div>
            </div>

            {/* SEND RIDE REQUESTS */}

            {ride.role === "LEADER" &&
              rideStarted && (
                <button
                  className="tracking-header-action"
                  type="button"
                  onClick={toggleRidePause}
                  disabled={rideStateLoading}
                  style={{
                    height: "36px",
                    flexShrink: 0,
                    border: darkMode
                      ? "1px solid #4a4036"
                      : "1px solid #d8cdbb",
                    background: ridePaused
                      ? "#16a34a"
                      : "#d97706",
                    color: "white",
                    borderRadius: "9px",
                    padding:
                      "0 8px",
                    fontWeight: 800,
                    cursor:
                      rideStateLoading
                        ? "not-allowed"
                        : "pointer",
                    whiteSpace:
                      "nowrap",
                      fontSize:
                        "11px",
                    opacity:
                      rideStateLoading
                        ? 0.65
                        : 1,
                  }}
                >
                  {rideStateLoading
                    ? "Updating..."
                    : ridePaused
                      ? "▶ Resume Ride"
                      : "⏸ Pause Ride"}
                </button>
              )}

            <button
              className="tracking-header-action"
              type="button"
              onClick={
                openAddFriends
              }
              style={{
                height: "36px",
                flexShrink: 0,
                border: darkMode
                  ? "1px solid #4a4036"
                  : "1px solid #d8cdbb",
                background: darkMode
                  ? "#29231d"
                  : "#faf7f0",
                color: darkMode
                  ? "#f8f1e5"
                  : "#4a4036",
                borderRadius: "9px",
                padding:
                  "0 8px",
                fontWeight: 800,
                cursor: "pointer",
                whiteSpace:
                  "nowrap",
                  fontSize:
                    "11px",
              }}
            >
              👥 Send Requests
            </button>
          </div>
        </div>

        {/* ====================================================
            SEND RIDE REQUEST MODAL
        ==================================================== */}

        {showAddFriends && (
          <div
            className="tracking-screen-wrapper"
            onClick={() =>
              setShowAddFriends(
                false
              )
            }
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 10000,
              background:
                "rgba(0,0,0,0.45)",
              display: "flex",
              alignItems:
                "flex-start",
              justifyContent:
                "center",
              padding:
                "75px 15px 20px",
              boxSizing:
                "border-box",
              overflowY: "auto",
            }}
          >
            <div
              onClick={(event) =>
                event.stopPropagation()
              }
              style={{
                width: "100%",
                maxWidth: "430px",
                background: darkMode
                  ? "#211d18"
                  : "#ffffff",
                borderRadius:
                  "20px",
                padding: "20px",
                boxSizing:
                  "border-box",
                boxShadow:
                  "0 20px 60px rgba(0,0,0,0.35)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems:
                    "center",
                  justifyContent:
                    "space-between",
                  gap: "10px",
                }}
              >
                <div>
                  <h2
                    style={{
                      margin: 0,
                      color: darkMode
                        ? "#f8f1e5"
                        : "#4a4036",
                      fontSize:
                        "21px",
                      fontWeight:
                        900,
                    }}
                  >
                    👥 Send Ride Requests
                  </h2>

                  <p
                    style={{
                      margin:
                        "5px 0 0",
                      color: darkMode
                        ? "#c5b9a8"
                        : "#756b5d",
                      fontSize:
                        "12px",
                    }}
                  >
                    Invite your friends to this ride
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setShowAddFriends(
                      false
                    )
                  }
                  style={{
                    width: "34px",
                    height: "34px",
                    border: "none",
                    borderRadius:
                      "9px",
                    background:
                      darkMode
                        ? "#302a23"
                        : "#f1e8d9",
                    color:
                      darkMode
                        ? "#f8f1e5"
                        : "#4a4036",
                    fontSize:
                      "18px",
                    fontWeight:
                      900,
                    cursor:
                      "pointer",
                  }}
                >
                  ✕
                </button>
              </div>

              {friendPanelError && (
                <div
                  style={{
                    marginTop:
                      "12px",
                    padding:
                      "10px",
                    background:
                      darkMode
                        ? "#3b1f1f"
                        : "#fee2e2",
                    color:
                      darkMode
                        ? "#fca5a5"
                        : "#991b1b",
                    borderRadius:
                      "10px",
                    fontSize:
                      "12px",
                    fontWeight:
                      700,
                  }}
                >
                  {friendPanelError}
                </div>
              )}

              {friendsLoading ? (
                <div
                  style={{
                    padding:
                      "25px 10px",
                    textAlign:
                      "center",
                    color:
                      darkMode
                        ? "#c5b9a8"
                        : "#756b5d",
                    fontSize:
                      "13px",
                  }}
                >
                  Loading friends...
                </div>
              ) : friends.length ===
                0 ? (
                <div
                  style={{
                    marginTop:
                      "15px",
                    padding:
                      "18px",
                    background:
                      darkMode
                        ? "#302a23"
                        : "#f9f7f2",
                    borderRadius:
                      "12px",
                    textAlign:
                      "center",
                    color:
                      darkMode
                        ? "#c5b9a8"
                        : "#756b5d",
                    fontSize:
                      "13px",
                  }}
                >
                  You don't have any friends yet.
                </div>
              ) : (
                <div
                  style={{
                    marginTop:
                      "15px",
                    display:
                      "flex",
                    flexDirection:
                      "column",
                    gap: "9px",
                  }}
                >
                  {friends.map(
                    (friend) => {
                      const status =
                        friendRequestStatus[
                          friend.id
                        ];

                      const isPending =
                        status ===
                        "Pending";

                      const isAccepted =
                        status ===
                        "Accepted";

                      const isRejected =
                        status ===
                        "Rejected";

                      const isSending =
                        friendRequestLoading ===
                        friend.id;

                      return (
                        <div
                          key={
                            friend.id
                          }
                          style={{
                            padding:
                              "12px",
                            background:
                              darkMode
                                ? "#302a23"
                                : "#f9f7f2",
                            borderRadius:
                              "12px",
                            display:
                              "flex",
                            alignItems:
                              "center",
                            justifyContent:
                              "space-between",
                            gap: "10px",
                          }}
                        >
                          <div
                            style={{
                              minWidth:
                                0,
                              flex: 1,
                            }}
                          >
                            <strong
                              style={{
                                color:
                                  darkMode
                                    ? "#f8f1e5"
                                    : "#4a4036",
                                fontSize:
                                  "14px",
                              }}
                            >
                              {friend.name}
                            </strong>

                            {friend.phone && (
                              <div
                                style={{
                                  marginTop:
                                    "3px",
                                  color:
                                    darkMode
                                      ? "#a99b87"
                                      : "#756b5d",
                                  fontSize:
                                    "11px",
                                }}
                              >
                                {friend.phone}
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={
                              isPending ||
                              isAccepted ||
                              isSending
                            }
                            onClick={() =>
                              sendRideRequestToFriend(
                                friend.id
                              )
                            }
                            style={{
                              flexShrink:
                                0,
                              border:
                                "none",
                              borderRadius:
                                "9px",
                              padding:
                                "9px 11px",
                              background:
                                isAccepted
                                  ? "#16a34a"
                                  : isPending
                                  ? "#6b8e72"
                                  : isRejected
                                  ? "#dc2626"
                                  : isSending
                                  ? "#777"
                                  : "#6b5a48",
                              color:
                                "white",
                              fontSize:
                                "11px",
                              fontWeight:
                                900,
                              cursor:
                                isPending ||
                                isAccepted ||
                                isSending
                                  ? "not-allowed"
                                  : "pointer",
                            }}
                          >
                            {isSending
                              ? "Sending..."
                              : isAccepted
                              ? "✓ Accepted"
                              : isPending
                              ? "✓ Pending"
                              : isRejected
                              ? "✕ Rejected"
                              : "🏍️ Invite"}
                          </button>
                        </div>
                      );
                    }
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  setShowAddFriends(
                    false
                  )
                }
                style={{
                  width: "100%",
                  marginTop:
                    "15px",
                  padding:
                    "12px",
                  border: darkMode
                    ? "1px solid #4a4036"
                    : "1px solid #d8cdbb",
                  borderRadius:
                    "11px",
                  background:
                    darkMode
                      ? "#29231d"
                      : "#f1e8d9",
                  color:
                    darkMode
                      ? "#f8f1e5"
                      : "#4a4036",
                  fontWeight:
                    900,
                  cursor:
                    "pointer",
                }}
              >
                Close
              </button>
            </div>
          </div>
        )}

        {/* ====================================================
            RIDE TRACKING
        ==================================================== */}

        <div
          style={{
            position: "fixed",
            top: "60px",
            left: 0,
            right: 0,
            bottom: 0,
            overflow: "hidden",
            touchAction: "none",
          }}
        >
          <RideTracking
            rideId={ride.rideId}
            userId={ride.userId}
            role={ride.role}
            joinedData={ride}
            onRideStateChange={
              handleRideStateChange
            }
            onRideEnded={() => {
              setRide(null);
              setRideStarted(false);
              setRidePaused(false);
              setRideStateLoading(false);
              setScreen("home");
              setShowAddFriends(false);
            }}
          />
        </div>
      </div>
    );
  }

  return null;
}

export default App;