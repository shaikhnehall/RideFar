import API_URL from "../services/api";
import {
  useEffect,
  useState,
} from "react";

// ============================================================
// RIDE HISTORY
// ============================================================

function RideHistory({ onBack }) {
  const [rides, setRides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [clearing, setClearing] =
    useState(false);

  // ==========================================================
  // THEME
  // ==========================================================

  const [darkMode, setDarkMode] = useState(
    () =>
      document.documentElement.getAttribute(
        "data-theme"
      ) === "dark"
  );

  useEffect(() => {
    const root =
      document.documentElement;

    const updateTheme = () => {
      setDarkMode(
        root.getAttribute(
          "data-theme"
        ) === "dark"
      );
    };

    updateTheme();

    const observer =
      new MutationObserver(
        updateTheme
      );

    observer.observe(root, {
      attributes: true,
      attributeFilter: [
        "data-theme",
      ],
    });

    return () => {
      observer.disconnect();
    };
  }, []);

  // ==========================================================
  // THEME COLORS
  // ==========================================================

  const theme = darkMode
    ? {
        pageBackground:
          "linear-gradient(135deg, #171411, #29231d)",
        card: "#211d18",
        cardSecondary: "#29231d",
        routeBackground: "#29231d",
        detailBackground: "#302a23",
        text: "#f8f1e5",
        secondaryText: "#d6c9b5",
        mutedText: "#a99b87",
        border: "#4a4036",
        accent: "#b89b72",
        accentText: "#f8f1e5",
        backBackground: "#29231d",
        shadow:
          "0 20px 60px rgba(0,0,0,0.55)",
        cardShadow:
          "0 10px 30px rgba(0,0,0,0.45)",
      }
    : {
        pageBackground:
          "linear-gradient(135deg, #f5f0e6, #fffdf8)",
        card: "#ffffff",
        cardSecondary: "#faf7f0",
        routeBackground: "#f9f6ef",
        detailBackground: "#f1e8d9",
        text: "#4a4036",
        secondaryText: "#756b5d",
        mutedText: "#8a7d6d",
        border: "#d8cdbb",
        accent: "#6b5a48",
        accentText: "#ffffff",
        backBackground: "#eee5d5",
        shadow:
          "0 20px 60px rgba(74,64,54,0.18)",
        cardShadow:
          "0 10px 30px rgba(74,64,54,0.14)",
      };

  // ==========================================================
  // LOAD RIDE HISTORY
  // ==========================================================

  useEffect(() => {
    let cancelled = false;

    const loadHistory = async () => {
      try {
        setLoading(true);
        setError("");

        // ======================================================
        // GET JWT
        // ======================================================

        const token =
          localStorage.getItem("rideToken");

        console.log(
          "Ride History JWT:",
          token
            ? "TOKEN FOUND"
            : "TOKEN NOT FOUND"
        );

        if (!token) {
          throw new Error(
            "Authentication token not found. Please login again."
          );
        }

        // ======================================================
        // REQUEST
        // ======================================================

        const response = await fetch(
           `${API_URL}/api/rides/my`,
          {
            method: "GET",

            headers: {
              Accept: "application/json",
              Authorization: `Bearer ${token}`,
            },
          }
        );

        // ======================================================
        // READ RESPONSE
        // ======================================================

        const contentType =
          response.headers.get(
            "content-type"
          ) || "";

        let data = null;

        if (
          contentType.includes(
            "application/json"
          )
        ) {
          data = await response.json();
        } else {
          const text =
            await response.text();

          console.error(
            "Ride history returned non-JSON response:",
            text
          );

          throw new Error(
            `Server returned HTTP ${response.status}`
          );
        }

        console.log(
          "Ride history response:",
          data
        );

        // ======================================================
        // AUTH ERROR
        // ======================================================

        if (response.status === 401) {
          localStorage.removeItem(
            "rideToken"
          );

          localStorage.removeItem(
            "rideUser"
          );

          throw new Error(
            data?.message ||
              "Invalid or expired token. Please login again."
          );
        }

        // ======================================================
        // OTHER SERVER ERROR
        // ======================================================

        if (!response.ok) {
          throw new Error(
            data?.message ||
              "Failed to load ride history"
          );
        }

        // ======================================================
        // SUCCESS
        // ======================================================

        const history =
          Array.isArray(data?.rides)
            ? data.rides
            : [];

        if (!cancelled) {
          setRides(history);
        }
      } catch (err) {
        console.error(
          "Ride history error:",
          err
        );

        if (!cancelled) {
          setError(
            err?.message ||
              "Failed to load ride history"
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadHistory();

    return () => {
      cancelled = true;
    };
  }, []);

  // ==========================================================
  // FORMAT DATE
  // ==========================================================

  const formatDate = (value) => {
    if (!value) {
      return "--";
    }

    const date =
      new Date(value);

    if (
      Number.isNaN(
        date.getTime()
      )
    ) {
      return "--";
    }

    return date.toLocaleString(
      undefined,
      {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }
    );
  };

  // ==========================================================
  // CLEAR RIDE HISTORY
  // ==========================================================

  const clearRideHistory = async () => {
    const confirmed =
      window.confirm(
        "Clear all of your ride history? This cannot be undone."
      );

    if (!confirmed) {
      return;
    }

    try {
      setClearing(true);
      setError("");

      const token =
        localStorage.getItem(
          "rideToken"
        );

      if (!token) {
        throw new Error(
          "Authentication token not found. Please login again."
        );
      }

      const response =
        await fetch(
          `${API_URL}/api/rides/my`,
          {
            method: "DELETE",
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
        response.status ===
        401
      ) {
        localStorage.removeItem(
          "rideToken"
        );

        localStorage.removeItem(
          "rideUser"
        );
      }

      if (
        !response.ok ||
        !data?.success
      ) {
        throw new Error(
          data?.message ||
            "Unable to clear ride history."
        );
      }

      setRides(
        (previous) =>
          previous.filter(
            (ride) => {
              const status =
                String(
                  ride.status ||
                    ""
                ).toUpperCase();

              const membershipStatus =
                String(
                  ride.membership_status ||
                    ""
                ).toUpperCase();

              return (
                ![
                  "COMPLETED",
                  "CANCELLED",
                ].includes(
                  status
                ) &&
                ![
                  "LEFT",
                  "FINISHED",
                ].includes(
                  membershipStatus
                )
              );
            }
          )
      );
    } catch (clearError) {
      console.error(
        "Clear ride history error:",
        clearError
      );

      setError(
        clearError?.message ||
          "Unable to clear ride history."
      );
    } finally {
      setClearing(false);
    }
  };

  // ==========================================================
  // STATUS STYLE
  // ==========================================================

  const getStatusStyle = (status) => {
    const value =
      String(
        status || ""
      ).toUpperCase();

    if (value === "COMPLETED") {
      return darkMode
        ? {
            background: "#203526",
            color: "#9fe0ad",
          }
        : {
            background: "#dcfce7",
            color: "#166534",
          };
    }

    if (value === "ENDED") {
      return darkMode
        ? {
            background: "#203526",
            color: "#9fe0ad",
          }
        : {
            background: "#dcfce7",
            color: "#166534",
          };
    }

    if (value === "CANCELLED") {
      return darkMode
        ? {
            background: "#3a2421",
            color: "#f3a6a0",
          }
        : {
            background: "#fee2e2",
            color: "#991b1b",
          };
    }

    if (value === "STARTED") {
      return darkMode
        ? {
            background: "#252f3d",
            color: "#a8c7f0",
          }
        : {
            background: "#dbeafe",
            color: "#1d4ed8",
          };
    }

    if (value === "CREATED") {
      return darkMode
        ? {
            background: "#3a3020",
            color: "#e6c98f",
          }
        : {
            background: "#fef3c7",
            color: "#92400e",
          };
    }

    return darkMode
      ? {
          background: "#302a23",
          color: "#d6c9b5",
        }
      : {
          background: "#f3f4f6",
          color: "#374151",
        };
  };

  // ==========================================================
  // ROLE LABEL
  // ==========================================================

  const getRoleLabel = (role) => {
    if (
      String(role)
        .toUpperCase() ===
      "LEADER"
    ) {
      return "Created by you";
    }

    return "Joined by you";
  };

  // ==========================================================
  // COMMON PAGE STYLE
  // ==========================================================

  const pageStyle = {
    minHeight: "100dvh",
    width: "100%",
    background:
      theme.pageBackground,
    padding: "20px",
    boxSizing: "border-box",
    overflowY: "auto",
    color: theme.text,
    transition:
      "background 0.3s ease, color 0.3s ease",
  };

  // ==========================================================
  // LOADING
  // ==========================================================

  if (loading) {
    return (
      <div
        style={{
          ...pageStyle,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "500px",
            background: theme.card,
            borderRadius: "22px",
            padding: "30px",
            boxSizing: "border-box",
            textAlign: "center",
            boxShadow: theme.shadow,
            transition:
              "background 0.3s ease, box-shadow 0.3s ease",
          }}
        >
          <div
            style={{
              fontSize: "42px",
              marginBottom: "12px",
            }}
          >
            🕐
          </div>

          <h2
            style={{
              margin: 0,
              color: theme.text,
            }}
          >
            Loading Ride History
          </h2>

          <p
            style={{
              color: theme.secondaryText,
              fontSize: "14px",
              marginTop: "8px",
            }}
          >
            Please wait...
          </p>
        </div>
      </div>
    );
  }

  // ==========================================================
  // ERROR
  // ==========================================================

  if (error) {
    return (
      <div
        style={{
          ...pageStyle,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "500px",
            background: theme.card,
            borderRadius: "22px",
            padding: "30px",
            boxSizing: "border-box",
            textAlign: "center",
            boxShadow: theme.shadow,
          }}
        >
          <div
            style={{
              fontSize: "44px",
              marginBottom: "10px",
            }}
          >
            ⚠️
          </div>

          <h2
            style={{
              margin: 0,
              color: theme.text,
            }}
          >
            Unable to Load History
          </h2>

          <p
            style={{
              marginTop: "10px",
              color: darkMode
                ? "#f3a6a0"
                : "#b42318",
              fontSize: "14px",
              fontWeight: 700,
            }}
          >
            {error}
          </p>

          <button
            type="button"
            onClick={onBack}
            style={{
              width: "100%",
              marginTop: "20px",
              padding: "14px",
              border: "none",
              borderRadius: "13px",
              background: theme.accent,
              color: theme.accentText,
              fontSize: "15px",
              fontWeight: 900,
              cursor: "pointer",
            }}
          >
            ← Back
          </button>
        </div>
      </div>
    );
  }

  // ==========================================================
  // EMPTY HISTORY
  // ==========================================================

  if (rides.length === 0) {
    return (
      <div
        style={{
          ...pageStyle,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "500px",
            background: theme.card,
            borderRadius: "22px",
            padding: "30px",
            boxSizing: "border-box",
            textAlign: "center",
            boxShadow: theme.shadow,
          }}
        >
          <div
            style={{
              fontSize: "52px",
            }}
          >
            🏍️
          </div>

          <h2
            style={{
              margin: "8px 0 0",
              color: theme.text,
            }}
          >
            No Ride History
          </h2>

          <p
            style={{
              color: theme.secondaryText,
              fontSize: "14px",
              marginTop: "8px",
            }}
          >
            You have not created or joined
            any rides yet.
          </p>

          <button
            type="button"
            onClick={onBack}
            style={{
              width: "100%",
              marginTop: "20px",
              padding: "14px",
              border: "none",
              borderRadius: "13px",
              background: theme.accent,
              color: theme.accentText,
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
  // HISTORY UI
  // ==========================================================

  return (
    <div style={pageStyle}>
      <div
        style={{
          width: "100%",
          maxWidth: "700px",
          margin: "0 auto",
        }}
      >
        {/* HEADER */}

        <div
          style={{
            background: theme.card,
            borderRadius: "22px",
            padding: "22px",
            boxShadow: theme.shadow,
            marginBottom: "16px",
            transition:
              "background 0.3s ease, box-shadow 0.3s ease",
          }}
        >
          <button
            type="button"
            onClick={onBack}
            style={{
              border: darkMode
                ? "1px solid #4a4036"
                : "1px solid #d8cdbb",
              background:
                theme.backBackground,
              borderRadius: "10px",
              padding: "9px 13px",
              color: theme.text,
              fontWeight: 800,
              cursor: "pointer",
              marginBottom: "16px",
            }}
          >
            ← Back
          </button>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <div
              style={{
                fontSize: "40px",
              }}
            >
              📜
            </div>

            <div>
              <h1
                style={{
                  margin: 0,
                  fontSize: "26px",
                  fontWeight: 900,
                  color: theme.text,
                }}
              >
                Ride History
              </h1>

              <p
                style={{
                  margin: "5px 0 0",
                  color: theme.secondaryText,
                  fontSize: "13px",
                }}
              >
                Your created and joined rides
              </p>
            </div>
          </div>

          <div
            style={{
              marginTop: "16px",
              padding: "10px 12px",
              background: darkMode
                ? "#302a23"
                : "#f1e8d9",
              borderRadius: "10px",
              color: darkMode
                ? "#e6c98f"
                : "#6b5a48",
              fontSize: "13px",
              fontWeight: 800,
              display: "flex",
              alignItems: "center",
              justifyContent:
                "space-between",
              gap: "10px",
            }}
          >
            <span>
              {rides.length}{" "}
              {rides.length === 1
                ? "ride"
                : "rides"}{" "}
              in your history
            </span>

            <button
              type="button"
              onClick={
                clearRideHistory
              }
              disabled={
                clearing
              }
              style={{
                flexShrink: 0,
                border:
                  "none",
                borderRadius:
                  "8px",
                padding:
                  "8px 10px",
                background:
                  darkMode
                    ? "#4a2421"
                    : "#fee2e2",
                color:
                  darkMode
                    ? "#f3a6a0"
                    : "#991b1b",
                fontSize:
                  "11px",
                fontWeight:
                  900,
                cursor:
                  clearing
                    ? "not-allowed"
                    : "pointer",
                opacity:
                  clearing
                    ? 0.65
                    : 1,
              }}
            >
              {clearing
                ? "Clearing..."
                : "Clear History"}
            </button>
          </div>
        </div>

        {/* RIDE CARDS */}

        {rides.map((ride, index) => {
          const role =
            String(
              ride.role || ""
            ).toUpperCase();

          const statusStyle =
            getStatusStyle(
              ride.status
            );

          return (
            <div
              key={
                ride.id ||
                `${ride.join_code}-${index}`
              }
              style={{
                background: theme.card,
                borderRadius: "20px",
                padding: "20px",
                marginBottom: "14px",
                boxShadow:
                  theme.cardShadow,
                transition:
                  "background 0.3s ease, box-shadow 0.3s ease",
              }}
            >
              {/* TOP */}

              <div
                style={{
                  display: "flex",
                  justifyContent:
                    "space-between",
                  alignItems:
                    "flex-start",
                  gap: "10px",
                }}
              >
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
                      color:
                        theme.mutedText,
                      textTransform:
                        "uppercase",
                    }}
                  >
                    {getRoleLabel(
                      role
                    )}
                  </div>

                  <h2
                    style={{
                      margin:
                        "5px 0 0",
                      fontSize: "19px",
                      fontWeight: 900,
                      color: theme.text,
                      wordBreak:
                        "break-word",
                    }}
                  >
                    {ride.name ||
                      "Unnamed Ride"}
                  </h2>
                </div>

                <div
                  style={{
                    padding: "6px 9px",
                    borderRadius: "8px",
                    fontSize: "10px",
                    fontWeight: 900,
                    whiteSpace:
                      "nowrap",
                    ...statusStyle,
                  }}
                >
                  {ride.status ||
                    "UNKNOWN"}
                </div>
              </div>

              {/* ROUTE */}

              <div
                style={{
                  marginTop: "18px",
                  padding: "14px",
                  background:
                    theme.routeBackground,
                  borderRadius: "14px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    gap: "10px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection:
                        "column",
                      alignItems:
                        "center",
                      paddingTop: "2px",
                    }}
                  >
                    <span
                      style={{
                        width: "11px",
                        height: "11px",
                        borderRadius:
                          "50%",
                        background:
                          "#16a34a",
                        display: "block",
                      }}
                    />

                    <div
                      style={{
                        width: "2px",
                        height: "32px",
                        background:
                          darkMode
                            ? "#5a5044"
                            : "#d1d5db",
                      }}
                    />

                    <span
                      style={{
                        width: "11px",
                        height: "11px",
                        borderRadius:
                          "3px",
                        background:
                          "#dc2626",
                        display: "block",
                      }}
                    />
                  </div>

                  <div
                    style={{
                      flex: 1,
                      minWidth: 0,
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: "10px",
                          fontWeight: 800,
                          color:
                            theme.mutedText,
                          textTransform:
                            "uppercase",
                        }}
                      >
                        From
                      </div>

                      <div
                        style={{
                          marginTop: "2px",
                          fontSize: "14px",
                          fontWeight: 800,
                          color: theme.text,
                          wordBreak:
                            "break-word",
                        }}
                      >
                        {ride.start_address ||
                          "Unknown"}
                      </div>
                    </div>

                    <div
                      style={{
                        marginTop: "17px",
                      }}
                    >
                      <div
                        style={{
                          fontSize: "10px",
                          fontWeight: 800,
                          color:
                            theme.mutedText,
                          textTransform:
                            "uppercase",
                        }}
                      >
                        Destination
                      </div>

                      <div
                        style={{
                          marginTop: "2px",
                          fontSize: "14px",
                          fontWeight: 800,
                          color: theme.text,
                          wordBreak:
                            "break-word",
                        }}
                      >
                        {ride.destination_address ||
                          "Unknown"}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* DETAILS */}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "1fr 1fr",
                  gap: "8px",
                  marginTop: "12px",
                }}
              >
                <div
                  style={{
                    padding: "10px",
                    background:
                      theme.detailBackground,
                    borderRadius: "10px",
                  }}
                >
                  <div
                    style={{
                      fontSize: "10px",
                      color:
                        theme.mutedText,
                      fontWeight: 800,
                    }}
                  >
                    JOIN CODE
                  </div>

                  <div
                    style={{
                      marginTop: "3px",
                      fontSize: "14px",
                      color: darkMode
                        ? "#d9b879"
                        : "#6b5a48",
                      fontWeight: 900,
                      letterSpacing:
                        "1px",
                    }}
                  >
                    {ride.join_code ||
                      "--"}
                  </div>
                </div>

                <div
                  style={{
                    padding: "10px",
                    background:
                      theme.detailBackground,
                    borderRadius: "10px",
                  }}
                >
                  <div
                    style={{
                      fontSize: "10px",
                      color:
                        theme.mutedText,
                      fontWeight: 800,
                    }}
                  >
                    ROLE
                  </div>

                  <div
                    style={{
                      marginTop: "3px",
                      fontSize: "14px",
                      color: theme.text,
                      fontWeight: 900,
                    }}
                  >
                    {role ||
                      "RIDER"}
                  </div>
                </div>
              </div>

              {/* CREATED */}

              <div
                style={{
                  marginTop: "12px",
                  paddingTop: "12px",
                  borderTop: `1px solid ${theme.border}`,
                  display: "flex",
                  justifyContent:
                    "space-between",
                  gap: "10px",
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: "10px",
                      color:
                        theme.mutedText,
                      fontWeight: 800,
                    }}
                  >
                    CREATED
                  </div>

                  <div
                    style={{
                      marginTop: "3px",
                      fontSize: "12px",
                      color:
                        theme.secondaryText,
                      fontWeight: 700,
                    }}
                  >
                    {formatDate(
                      ride.created_at
                    )}
                  </div>
                </div>

                {ride.joined_at && (
                  <div>
                    <div
                      style={{
                        fontSize: "10px",
                        color:
                          theme.mutedText,
                        fontWeight: 800,
                        textAlign:
                          "right",
                      }}
                    >
                      JOINED
                    </div>

                    <div
                      style={{
                        marginTop: "3px",
                        fontSize: "12px",
                        color:
                          theme.secondaryText,
                        fontWeight: 700,
                      }}
                    >
                      {formatDate(
                        ride.joined_at
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {/* BACK BUTTON */}

        <button
          type="button"
          onClick={onBack}
          style={{
            width: "100%",
            marginTop: "4px",
            marginBottom: "20px",
            padding: "14px",
            border: darkMode
              ? "1px solid #4a4036"
              : "1px solid #d8cdbb",
            borderRadius: "13px",
            background: theme.card,
            color: theme.text,
            fontSize: "15px",
            fontWeight: 900,
            cursor: "pointer",
            boxShadow:
              darkMode
                ? "0 8px 20px rgba(0,0,0,0.35)"
                : "0 8px 20px rgba(74,64,54,0.12)",
          }}
        >
          ← Back to Home
        </button>
      </div>
    </div>
  );
}

export default RideHistory;