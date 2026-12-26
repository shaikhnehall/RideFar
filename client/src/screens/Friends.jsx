import { useCallContext } from "../context/callContextState";
import API_URL from "../services/api";
import {
  useEffect,
  useState,
} from "react";



function Friends({
  userId,
  ride,
  onBack,
  onRideRequestAccepted,
}) {
  const { startCall } = useCallContext();
  const [activeTab, setActiveTab] =
    useState("my-friends");

  const [friends, setFriends] =
    useState([]);

  const [incomingRequests, setIncomingRequests] =
    useState([]);

  const [outgoingRequests, setOutgoingRequests] =
    useState([]);

  const [rideRequests, setRideRequests] =
    useState([]);

  const [outgoingRideRequests, setOutgoingRideRequests] =
    useState([]);

  const [friendUserId, setFriendUserId] =
    useState("");

  const [loading, setLoading] =
    useState(true);

  const [sending, setSending] =
    useState(false);

  const [message, setMessage] =
    useState("");

  const [error, setError] =
    useState("");

  const [processingId, setProcessingId] =
    useState("");

  const [
    clearingSentRequests,
    setClearingSentRequests,
  ] = useState(false);

  const [
    removingFriendId,
    setRemovingFriendId,
  ] = useState("");

  // ==========================================================
  // THEME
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

    window.addEventListener(
      "storage",
      handleThemeChange
    );

    window.addEventListener(
      "rideThemeChanged",
      handleThemeChange
    );

    const observer = new MutationObserver(() => {
      handleThemeChange();
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });

    return () => {
      window.removeEventListener(
        "storage",
        handleThemeChange
      );

      window.removeEventListener(
        "rideThemeChanged",
        handleThemeChange
      );

      observer.disconnect();
    };
  }, []);

  // ==========================================================
  // LOAD
  // ==========================================================

  const loadFriends = async () => {
    try {
      const token =
        localStorage.getItem("rideToken");

      if (!token) {
        throw new Error(
          "Authentication token not found."
        );
      }

      setLoading(true);
      setError("");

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

      setIncomingRequests(
        friendsData.incomingRequests || []
      );

      setOutgoingRequests(
        friendsData.outgoingRequests || []
      );

      setRideRequests(
        rideData.incomingRequests || []
      );

      setOutgoingRideRequests(
        rideData.outgoingRequests || []
      );
    } catch (err) {
      console.error(
        "LOAD FRIENDS ERROR:",
        err
      );

      setError(
        err.message ||
          "Failed to load friends."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const loadTimer =
      setTimeout(
        () => {
          loadFriends();
        },
        0
      );

    return () => {
      clearTimeout(
        loadTimer
      );
    };
  }, []);

  // ==========================================================
  // SEND FRIEND REQUEST
  // ==========================================================

  const sendFriendRequest = async () => {
    const cleanId =
      friendUserId.trim();

    if (!cleanId) {
      setError(
        "Enter a User ID."
      );
      return;
    }

    if (cleanId === userId) {
      setError(
        "You cannot add yourself."
      );
      return;
    }

    try {
      setSending(true);
      setError("");
      setMessage("");

      const token =
        localStorage.getItem(
          "rideToken"
        );

      const response =
        await fetch(
          `${API_URL}/api/friends/request`,
          {
            method: "POST",

            headers: {
              "Content-Type":
                "application/json",

              Authorization:
                `Bearer ${token}`,
            },

            body: JSON.stringify({
              userId: cleanId,
            }),
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Failed to send friend request."
        );
      }

      setMessage(
        `Friend request sent to ${data.user?.name || "user"}.`
      );

      setFriendUserId("");

      await loadFriends();
    } catch (err) {
      setError(
        err.message ||
          "Failed to send friend request."
      );
    } finally {
      setSending(false);
    }
  };

  // ==========================================================
  // FRIEND REQUEST RESPONSE
  // ==========================================================

  const respondToFriend = async (
    requestId,
    action
  ) => {
    try {
      setProcessingId(
        requestId
      );

      setError("");

      const token =
        localStorage.getItem(
          "rideToken"
        );

      const response =
        await fetch(
          `${API_URL}/api/friends/request/${requestId}`,
          {
            method: "PATCH",

            headers: {
              "Content-Type":
                "application/json",

              Authorization:
                `Bearer ${token}`,
            },

            body: JSON.stringify({
              action,
            }),
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Failed to respond."
        );
      }

      setMessage(
        data.message
      );

      await loadFriends();
    } catch (err) {
      setError(
        err.message ||
          "Failed to respond."
      );
    } finally {
      setProcessingId("");
    }
  };

  // ==========================================================
  // REMOVE FRIEND
  // ==========================================================

  const removeFriend = async (
    friend
  ) => {
    const confirmed =
      window.confirm(
        `Remove ${friend.name} from your friends?`
      );

    if (!confirmed) {
      return;
    }

    const friendshipId =
      String(
        friend.friendship_id ||
          ""
      ).trim();

    if (!friendshipId) {
      setError(
        "Friendship information is missing."
      );
      return;
    }

    try {
      setRemovingFriendId(
        friendshipId
      );
      setError("");
      setMessage("");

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
          `${API_URL}/api/friends/request/${friendshipId}`,
          {
            method:
              "DELETE",
            headers: {
              Accept:
                "application/json",
              Authorization:
                `Bearer ${token}`,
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
            "Failed to remove friend."
        );
      }

      setFriends(
        (previous) =>
          previous.filter(
            (item) =>
              String(
                item.friendship_id
              ) !==
              friendshipId
          )
      );

      setMessage(
        data.message ||
          "Friend removed."
      );
    } catch (removeError) {
      console.error(
        "REMOVE FRIEND ERROR:",
        removeError
      );

      setError(
        removeError?.message ||
          "Failed to remove friend."
      );
    } finally {
      setRemovingFriendId(
        ""
      );
    }
  };

  // ==========================================================
  // SEND RIDE REQUEST
  // ==========================================================

  const sendRideRequest = async (
    friendId
  ) => {
    if (!ride?.rideId) {
      setError(
        "You must be inside a ride to send a ride request."
      );
      return;
    }

    try {
      setProcessingId(
        friendId
      );

      setError("");
      setMessage("");

      const token =
        localStorage.getItem(
          "rideToken"
        );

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

      setMessage(
        "Ride request sent."
      );

      await loadFriends();
    } catch (err) {
      setError(
        err.message ||
          "Failed to send ride request."
      );
    } finally {
      setProcessingId("");
    }
  };

  // ==========================================================
  // RIDE REQUEST RESPONSE
  // ==========================================================

  const respondToRide = async (
    requestId,
    action
  ) => {
    try {
      setProcessingId(
        requestId
      );

      setError("");
      setMessage("");

      const token =
        localStorage.getItem(
          "rideToken"
        );

      const response =
        await fetch(
          `${API_URL}/api/friends/ride-request/${requestId}`,
          {
            method: "PATCH",

            headers: {
              "Content-Type":
                "application/json",

              Authorization:
                `Bearer ${token}`,
            },

            body: JSON.stringify({
              action,
            }),
          }
        );

      const data =
        await response.json();

      if (!response.ok) {
        throw new Error(
          data.message ||
            "Failed to respond to ride request."
        );
      }

      if (
        action === "ACCEPT" &&
        (data.ride || data)
      ) {
        if (
          onRideRequestAccepted
        ) {
          const acceptedRide = data.ride || data;
          onRideRequestAccepted({
            ...acceptedRide,
            rideId: acceptedRide.rideId || acceptedRide.ride_id || acceptedRide.id,
            userId: acceptedRide.userId || acceptedRide.user_id || userId,
            role: acceptedRide.role || "RIDER",
            joinCode: acceptedRide.joinCode || acceptedRide.join_code,
          });
        }

        return;
      }

      setMessage(
        data.message
      );

      await loadFriends();
    } catch (err) {
      setError(
        err.message ||
          "Failed to respond to ride request."
      );
    } finally {
      setProcessingId("");
    }
  };

  // ==========================================================
  // CLEAR SENT RIDE REQUESTS
  // ==========================================================

  const clearSentRideRequests =
    async () => {
      const confirmed =
        window.confirm(
          "Clear all pending sent ride requests?"
        );

      if (!confirmed) {
        return;
      }

      try {
        setClearingSentRequests(
          true
        );
        setError("");
        setMessage("");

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
            `${API_URL}/api/friends/ride-requests/outgoing`,
            {
              method:
                "DELETE",
              headers: {
                Accept:
                  "application/json",
                Authorization:
                  `Bearer ${token}`,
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
              "Failed to clear sent ride requests."
          );
        }

        setOutgoingRideRequests(
          []
        );

        setMessage(
          data.message ||
            "Sent ride requests cleared."
        );
      } catch (
        clearError
      ) {
        console.error(
          "CLEAR SENT RIDE REQUESTS ERROR:",
          clearError
        );

        setError(
          clearError?.message ||
            "Failed to clear sent ride requests."
        );
      } finally {
        setClearingSentRequests(
          false
        );
      }
    };

  // ==========================================================
  // THEME COLORS (BEIGE & WHITE LIGHT / DEEP ESPRESSO DARK)
  // ==========================================================

  const colors = darkMode
    ? {
        pageGradient: "#171411",
        card: "#211d18",
        cardSecondary: "#29231d",
        input: "#29231d",
        text: "#f8f1e5",
        secondaryText: "#d6c9b5",
        mutedText: "#a99b87",
        border: "#4a4036",
        back: "#29231d",
        primary: "#5a4a3b",
        tabActiveBg: "#5a4a3b",
        tabActiveText: "#ffffff",
        tabInactiveBg: "#29231d",
        tabInactiveText: "#d6c9b5",
        shadow: "0 20px 60px rgba(0,0,0,0.55)",
        smallShadow: "0 5px 25px rgba(0,0,0,0.45)",
      }
    : {
        pageGradient: "#f5f0e6",
        card: "#ffffff",
        cardSecondary: "#eee5d5",
        input: "#ffffff",
        text: "#4a4036",
        secondaryText: "#756b5d",
        mutedText: "#9a8d7c",
        border: "#d8cdbb",
        back: "#eee5d5",
        primary: "#6b5a48",
        tabActiveBg: "#6b5a48",
        tabActiveText: "#ffffff",
        tabInactiveBg: "#ffffff",
        tabInactiveText: "#4a4036",
        shadow: "0 20px 60px rgba(74,64,54,0.12)",
        smallShadow: "0 5px 20px rgba(74,64,54,0.12)",
      };

  const cardStyle = {
    background:
      colors.card,
    borderRadius: "20px",
    padding: "20px",
    boxShadow:
      colors.smallShadow,
    border: `1px solid ${colors.border}`,
    transition:
      "background 0.25s ease, color 0.25s ease, border-color 0.25s ease",
  };

  const sectionTitleStyle = {
    margin: 0,
    color: colors.text,
    fontSize: "19px",
    fontWeight: 900,
  };

  const secondaryTextStyle = {
    color:
      colors.secondaryText,
  };

  const smallCardStyle = {
    marginTop: "12px",
    padding: "14px",
    background:
      colors.cardSecondary,
    borderRadius: "13px",
    border: `1px solid ${colors.border}`,
    transition: "background 0.25s ease, color 0.25s ease, border-color 0.25s ease",
  };

  // ==========================================================
  // UI
  // ==========================================================

  return (
    <div
      style={{
        minHeight:
          "100dvh",
        width: "100%",
        background:
          colors.pageGradient,
        padding: "20px",
        boxSizing:
          "border-box",
        overflowY: "auto",
        transition:
          "background 0.25s ease",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "650px",
          margin: "0 auto",
        }}
      >
        {/* HEADER */}

        <div
          style={{
            ...cardStyle,
            boxShadow:
              colors.shadow,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <button
              type="button"
              onClick={onBack}
              style={{
                border: `1px solid ${colors.border}`,
                background:
                  colors.back,
                borderRadius: "10px",
                padding: "9px 13px",
                color:
                  colors.text,
                fontWeight: 800,
                cursor: "pointer",
              }}
            >
              ← Back
            </button>

            <div
              style={{
                fontSize: "36px",
              }}
            >
              👥
            </div>
          </div>

          <div style={{ marginTop: "14px" }}>
            <h1
              style={{
                margin: 0,
                color:
                  colors.text,
                fontSize: "26px",
                fontWeight: 900,
              }}
            >
              Friends
            </h1>

            <p
              style={{
                margin:
                  "5px 0 0",
                color:
                  colors.secondaryText,
                fontSize: "13px",
              }}
            >
              Manage friends and ride invitations
            </p>
          </div>

          {/* TAB BUTTONS */}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(2, 1fr)",
              gap: "8px",
              marginTop: "16px",
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab("add-friend")}
              style={{
                padding: "11px 8px",
                border:
                  activeTab === "add-friend"
                    ? "none"
                    : `1px solid ${colors.border}`,
                borderRadius: "11px",
                background:
                  activeTab === "add-friend"
                    ? colors.tabActiveBg
                    : colors.tabInactiveBg,
                color:
                  activeTab === "add-friend"
                    ? colors.tabActiveText
                    : colors.tabInactiveText,
                fontSize: "13px",
                fontWeight: 800,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "5px",
                transition: "all 0.2s ease",
              }}
            >
              <span>➕</span> Add Friend
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("friend-requests")}
              style={{
                padding: "11px 8px",
                border:
                  activeTab === "friend-requests"
                    ? "none"
                    : `1px solid ${colors.border}`,
                borderRadius: "11px",
                background:
                  activeTab === "friend-requests"
                    ? colors.tabActiveBg
                    : colors.tabInactiveBg,
                color:
                  activeTab === "friend-requests"
                    ? colors.tabActiveText
                    : colors.tabInactiveText,
                fontSize: "13px",
                fontWeight: 800,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "5px",
                transition: "all 0.2s ease",
              }}
            >
              <span>📥</span> Requests
              {incomingRequests.length > 0 && (
                <span
                  style={{
                    background: "#dc2626",
                    color: "white",
                    borderRadius: "999px",
                    padding: "2px 7px",
                    fontSize: "10px",
                    fontWeight: 900,
                  }}
                >
                  {incomingRequests.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("my-friends")}
              style={{
                padding: "11px 8px",
                border:
                  activeTab === "my-friends"
                    ? "none"
                    : `1px solid ${colors.border}`,
                borderRadius: "11px",
                background:
                  activeTab === "my-friends"
                    ? colors.tabActiveBg
                    : colors.tabInactiveBg,
                color:
                  activeTab === "my-friends"
                    ? colors.tabActiveText
                    : colors.tabInactiveText,
                fontSize: "13px",
                fontWeight: 800,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "5px",
                transition: "all 0.2s ease",
              }}
            >
              <span>👥</span> My Friends
              {friends.length > 0 && (
                <span
                  style={{
                    background:
                      activeTab === "my-friends"
                        ? "rgba(255,255,255,0.25)"
                        : colors.border,
                    color:
                      activeTab === "my-friends"
                        ? "#ffffff"
                        : colors.text,
                    borderRadius: "999px",
                    padding: "2px 7px",
                    fontSize: "10px",
                    fontWeight: 900,
                  }}
                >
                  {friends.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("ride-requests")}
              style={{
                padding: "11px 8px",
                border:
                  activeTab === "ride-requests"
                    ? "none"
                    : `1px solid ${colors.border}`,
                borderRadius: "11px",
                background:
                  activeTab === "ride-requests"
                    ? colors.tabActiveBg
                    : colors.tabInactiveBg,
                color:
                  activeTab === "ride-requests"
                    ? colors.tabActiveText
                    : colors.tabInactiveText,
                fontSize: "13px",
                fontWeight: 800,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "5px",
                transition: "all 0.2s ease",
              }}
            >
              <span>🏍️</span> Ride Requests
              {rideRequests.length > 0 && (
                <span
                  style={{
                    background: "#16a34a",
                    color: "white",
                    borderRadius: "999px",
                    padding: "2px 7px",
                    fontSize: "10px",
                    fontWeight: 900,
                  }}
                >
                  {rideRequests.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* MESSAGES */}

        {message && (
          <div
            style={{
              marginTop: "12px",
              padding: "12px",
              background:
                darkMode
                  ? "#183522"
                  : "#dcfce7",
              color:
                darkMode
                  ? "#a7f3c0"
                  : "#166534",
              borderRadius: "11px",
              fontWeight: 700,
              fontSize: "13px",
              border: `1px solid ${
                darkMode ? "#22543d" : "#bbf7d0"
              }`,
            }}
          >
            {message}
          </div>
        )}

        {error && (
          <div
            style={{
              marginTop: "12px",
              padding: "12px",
              background:
                darkMode
                  ? "#3b1f1f"
                  : "#fee2e2",
              color:
                darkMode
                  ? "#fca5a5"
                  : "#991b1b",
              borderRadius: "11px",
              fontWeight: 700,
              fontSize: "13px",
              border: `1px solid ${
                darkMode ? "#7f1d1d" : "#fecaca"
              }`,
            }}
          >
            {error}
          </div>
        )}

        {/* ADD FRIEND TAB */}

        {activeTab === "add-friend" && (
          <div
            style={{
              ...cardStyle,
              marginTop: "14px",
            }}
          >
            <h2
              style={{
                ...sectionTitleStyle,
              }}
            >
              ➕ Add Friend
            </h2>

            <p
              style={{
                color:
                  colors.secondaryText,
                fontSize: "13px",
                lineHeight: 1.5,
              }}
            >
              Enter your friend's User ID to send a friend request.
            </p>

            <input
              type="text"
              value={friendUserId}
              onChange={(e) =>
                setFriendUserId(
                  e.target.value
                )
              }
              placeholder="Enter User ID"
              style={{
                width: "100%",
                padding: "13px",
                boxSizing:
                  "border-box",
                border:
                  `1px solid ${colors.border}`,
                borderRadius: "11px",
                fontSize: "14px",
                outline: "none",
                background:
                  colors.input,
                color:
                  colors.text,
              }}
            />

            <button
              type="button"
              onClick={
                sendFriendRequest
              }
              disabled={sending}
              style={{
                width: "100%",
                marginTop: "10px",
                padding: "13px",
                border: "none",
                borderRadius: "11px",
                background:
                  sending
                    ? "#777"
                    : colors.primary,
                color: "white",
                fontWeight: 900,
                fontSize: "14px",
                cursor: sending
                  ? "not-allowed"
                  : "pointer",
              }}
            >
              {sending
                ? "Sending..."
                : "👤 Send Friend Request"}
            </button>

            {/* OUTGOING FRIEND REQUESTS */}

            {outgoingRequests.length > 0 && (
              <div
                style={{
                  marginTop: "18px",
                  borderTop: `1px solid ${colors.border}`,
                  paddingTop: "14px",
                }}
              >
                <h3
                  style={{
                    margin: "0 0 8px",
                    color: colors.text,
                    fontSize: "15px",
                    fontWeight: 800,
                  }}
                >
                  📤 Sent Friend Requests
                </h3>

                {outgoingRequests.map((request) => (
                  <div
                    key={request.id}
                    style={{
                      ...smallCardStyle,
                      fontSize: "13px",
                    }}
                  >
                    <strong
                      style={{
                        color: colors.text,
                      }}
                    >
                      {request.name}
                    </strong>

                    <div
                      style={{
                        color: colors.secondaryText,
                        fontSize: "11px",
                        marginTop: "3px",
                      }}
                    >
                      Pending
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* FRIEND REQUESTS TAB */}

        {activeTab === "friend-requests" && (
          <div
            style={{
              ...cardStyle,
              marginTop: "14px",
            }}
          >
            <h2
              style={{
                ...sectionTitleStyle,
              }}
            >
              📥 Friend Requests
            </h2>

            {loading ? (
              <p
                style={
                  secondaryTextStyle
                }
              >
                Loading...
              </p>
            ) : incomingRequests.length === 0 ? (
              <p
                style={
                  secondaryTextStyle
                }
              >
                No pending friend requests.
              </p>
            ) : (
              incomingRequests.map(
                (request) => (
                  <div
                    key={request.id}
                    style={
                      smallCardStyle
                    }
                  >
                    <strong
                      style={{
                        color:
                          colors.text,
                      }}
                    >
                      {request.name}
                    </strong>

                    <div
                      style={{
                        fontSize: "11px",
                        color:
                          colors.secondaryText,
                        marginTop: "4px",
                        wordBreak:
                          "break-all",
                      }}
                    >
                      {request.sender_id}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        gap: "8px",
                        marginTop: "10px",
                      }}
                    >
                      <button
                        type="button"
                        disabled={
                          processingId ===
                          request.id
                        }
                        onClick={() =>
                          respondToFriend(
                            request.id,
                            "ACCEPT"
                          )
                        }
                        style={{
                          flex: 1,
                          padding: "10px",
                          border: "none",
                          borderRadius: "9px",
                          background:
                            "#16a34a",
                          color: "white",
                          fontWeight: 800,
                          cursor: "pointer",
                        }}
                      >
                        ✓ Accept
                      </button>

                      <button
                        type="button"
                        disabled={
                          processingId ===
                          request.id
                        }
                        onClick={() =>
                          respondToFriend(
                            request.id,
                            "REJECT"
                          )
                        }
                        style={{
                          flex: 1,
                          padding: "10px",
                          border: "none",
                          borderRadius: "9px",
                          background:
                            "#dc2626",
                          color: "white",
                          fontWeight: 800,
                          cursor: "pointer",
                        }}
                      >
                        ✕ Reject
                      </button>
                    </div>
                  </div>
                )
              )
            )}
          </div>
        )}

        {/* MY FRIENDS TAB */}

        {activeTab === "my-friends" && (
          <div
            style={{
              ...cardStyle,
              marginTop: "14px",
            }}
          >
            <h2
              style={{
                ...sectionTitleStyle,
              }}
            >
              👥 My Friends
            </h2>

            {loading ? (
              <p
                style={
                  secondaryTextStyle
                }
              >
                Loading...
              </p>
            ) : friends.length === 0 ? (
              <p
                style={
                  secondaryTextStyle
                }
              >
                You don't have any friends yet.
              </p>
            ) : (
              friends.map(
                (friend) => (
                  <div
                    key={
                      friend.id
                    }
                    style={
                      smallCardStyle
                    }
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent:
                          "space-between",
                        gap: "10px",
                      }}
                    >
                      <div>
                        <strong
                          style={{
                            color:
                              colors.text,
                          }}
                        >
                          {friend.name}
                        </strong>

                        <div
                          style={{
                            marginTop:
                              "4px",
                            fontSize:
                              "12px",
                            color:
                              colors.secondaryText,
                          }}
                        >
                          {friend.phone ||
                            "No phone number"}
                        </div>

                        <div
                          style={{
                            marginTop:
                              "4px",
                            fontSize:
                              "10px",
                            color:
                              colors.mutedText,
                            wordBreak:
                              "break-all",
                          }}
                        >
                          ID: {friend.id}
                        </div>
                      </div>

                      <div
                        style={{
                          display:
                            "flex",
                          flexDirection:
                            "column",
                          gap: "8px",
                        }}
                      >
                        {friend.phone && (
                          <button
                            type="button"
                            onClick={() =>
                              startCall(
                                friend.id
                              )
                            }
                            style={{
                              border:
                                "none",
                              background:
                                "#16a34a",
                              color:
                                "white",
                              borderRadius:
                                "9px",
                              padding:
                                "9px 12px",
                              fontWeight:
                                800,
                              height:
                                "fit-content",
                              cursor:
                                "pointer",
                            }}
                            title={
                              `Call ${friend.name}`
                            }
                          >
                            📞
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={
                            removingFriendId ===
                            friend.friendship_id
                          }
                          onClick={() =>
                            removeFriend(
                              friend
                            )
                          }
                          style={{
                            border:
                              "none",
                            background:
                              "#dc2626",
                            color:
                              "white",
                            borderRadius:
                              "9px",
                            padding:
                              "8px 10px",
                            fontSize:
                              "11px",
                            fontWeight:
                              800,
                            cursor:
                              removingFriendId ===
                              friend.friendship_id
                                ? "not-allowed"
                                : "pointer",
                            opacity:
                              removingFriendId ===
                              friend.friendship_id
                                ? 0.65
                                : 1,
                          }}
                        >
                          {removingFriendId ===
                          friend.friendship_id
                            ? "Removing..."
                            : "🗑 Remove"}
                        </button>
                      </div>
                    </div>

                    {ride && (
                      <button
                        type="button"
                        disabled={
                          processingId ===
                          friend.id
                        }
                        onClick={() =>
                          sendRideRequest(
                            friend.id
                          )
                        }
                        style={{
                          width: "100%",
                          marginTop:
                            "10px",
                          padding:
                            "10px",
                          border: "none",
                          borderRadius:
                            "9px",
                          background:
                            colors.primary,
                          color:
                            "white",
                          fontWeight:
                            800,
                          cursor: "pointer",
                        }}
                      >
                        🏍️ Send Ride Request
                      </button>
                    )}
                  </div>
                )
              )
            )}
          </div>
        )}

        {/* RIDE REQUESTS TAB */}

        {activeTab === "ride-requests" && (
          <div
            style={{
              ...cardStyle,
              marginTop: "14px",
            }}
          >
            <h2
              style={{
                ...sectionTitleStyle,
              }}
            >
              🏍️ Ride Requests
            </h2>

            {rideRequests.length === 0 ? (
              <p
                style={
                  secondaryTextStyle
                }
              >
                No pending ride requests.
              </p>
            ) : (
              rideRequests.map(
                (request) => (
                  <div
                    key={
                      request.id
                    }
                    style={
                      smallCardStyle
                    }
                  >
                    <strong
                      style={{
                        color:
                          colors.text,
                      }}
                    >
                      {request.sender_name}
                    </strong>

                    <div
                      style={{
                        marginTop:
                          "4px",
                        fontSize:
                          "13px",
                        color:
                          colors.secondaryText,
                      }}
                    >
                      invited you to:
                    </div>

                    <div
                      style={{
                        marginTop:
                          "4px",
                        fontWeight:
                          900,
                        color:
                          colors.text,
                      }}
                    >
                      🏍️{" "}
                      {request.ride_name}
                    </div>

                    <div
                      style={{
                        marginTop:
                          "4px",
                        fontSize:
                          "12px",
                        color:
                          colors.secondaryText,
                      }}
                    >
                      Code:{" "}
                      {request.join_code}
                    </div>

                    <div
                      style={{
                        display:
                          "flex",
                        gap: "8px",
                        marginTop:
                          "10px",
                      }}
                    >
                      <button
                        type="button"
                        disabled={
                          processingId ===
                          request.id
                        }
                        onClick={() =>
                          respondToRide(
                            request.id,
                            "ACCEPT"
                          )
                        }
                        style={{
                          flex: 1,
                          padding:
                            "10px",
                          border:
                            "none",
                          borderRadius:
                            "9px",
                          background:
                            "#16a34a",
                          color:
                            "white",
                          fontWeight:
                            800,
                          cursor: "pointer",
                        }}
                      >
                        ✓ Accept & Join
                      </button>

                      <button
                        type="button"
                        disabled={
                          processingId ===
                          request.id
                        }
                        onClick={() =>
                          respondToRide(
                            request.id,
                            "REJECT"
                          )
                        }
                        style={{
                          flex: 1,
                          padding:
                            "10px",
                          border:
                            "none",
                          borderRadius:
                            "9px",
                          background:
                            "#dc2626",
                          color:
                            "white",
                          fontWeight:
                            800,
                          cursor: "pointer",
                        }}
                      >
                        ✕ Reject
                      </button>
                    </div>
                  </div>
                )
              )
            )}

            {/* OUTGOING RIDE REQUESTS */}

            {outgoingRideRequests.length > 0 && (
              <div
                style={{
                  marginTop: "18px",
                  borderTop: `1px solid ${colors.border}`,
                  paddingTop: "14px",
                }}
              >
                <div
                  style={{
                    display:
                      "flex",
                    alignItems:
                      "center",
                    justifyContent:
                      "space-between",
                    gap: "10px",
                    marginBottom:
                      "8px",
                  }}
                >
                  <h3
                    style={{
                      margin: 0,
                      color:
                        colors.text,
                      fontSize:
                        "15px",
                      fontWeight:
                        800,
                    }}
                  >
                    📤 Sent Ride Requests
                  </h3>

                  <button
                    type="button"
                    onClick={
                      clearSentRideRequests
                    }
                    disabled={
                      clearingSentRequests
                    }
                    style={{
                      flexShrink:
                        0,
                      border:
                        "none",
                      borderRadius:
                        "8px",
                      padding:
                        "7px 9px",
                      background:
                        "#dc2626",
                      color:
                        "white",
                      fontSize:
                        "10px",
                      fontWeight:
                        800,
                      cursor:
                        clearingSentRequests
                          ? "not-allowed"
                          : "pointer",
                      opacity:
                        clearingSentRequests
                          ? 0.65
                          : 1,
                    }}
                  >
                    {clearingSentRequests
                      ? "Clearing..."
                      : "Clear Sent"}
                  </button>
                </div>

                {outgoingRideRequests.map((request) => {
                  const status = String(
                    request.status || "PENDING"
                  ).toUpperCase();

                  const isAccepted =
                    status === "ACCEPTED" || status === "ACCEPT";

                  const isRejected =
                    status === "REJECTED" || status === "REJECT";

                  return (
                    <div
                      key={request.id}
                      style={{
                        ...smallCardStyle,
                        fontSize: "13px",
                      }}
                    >
                      <strong
                        style={{
                          color: colors.text,
                        }}
                      >
                        {request.receiver_name}
                      </strong>

                      <div
                        style={{
                          color: colors.secondaryText,
                          fontSize: "11px",
                          marginTop: "3px",
                        }}
                      >
                        Ride: {request.ride_name}
                      </div>

                      <div
                        style={{
                          marginTop: "8px",
                          display: "inline-block",
                          padding: "6px 10px",
                          borderRadius: "8px",
                          background: isAccepted
                            ? "#dcfce7"
                            : isRejected
                            ? "#fee2e2"
                            : colors.cardSecondary,
                          color: isAccepted
                            ? "#166534"
                            : isRejected
                            ? "#991b1b"
                            : colors.text,
                          border: `1px solid ${colors.border}`,
                          fontSize: "11px",
                          fontWeight: 900,
                        }}
                      >
                        {isAccepted
                          ? "✓ Accepted"
                          : isRejected
                          ? "✕ Rejected"
                          : "✓ Pending"}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={onBack}
          style={{
            width: "100%",
            marginTop: "16px",
            marginBottom: "20px",
            padding: "14px",
            border: "none",
            borderRadius: "13px",
            background:
              colors.primary,
            color: "white",
            fontSize: "15px",
            fontWeight: 900,
            cursor: "pointer",
            boxShadow: colors.shadow,
          }}
        >
          ← Back to Home
        </button>
      </div>
    </div>
  );
}

export default Friends;