import { useEffect, useState } from "react";
import socket from "../services/socket";

function RideScreen({ rideId, userId, role }) {
  const [connectionStatus, setConnectionStatus] =
    useState("Connected");

  const [location, setLocation] = useState(null);

  const [otherRiders, setOtherRiders] = useState({});

  useEffect(() => {
    // ----------------------------------------------------------
    // Rider connected
    // ----------------------------------------------------------

    const handleRiderConnected = (data) => {
      console.log("Rider connected:", data);
    };

    // ----------------------------------------------------------
    // Receive rider location
    // ----------------------------------------------------------

    const handleRiderLocation = (data) => {
      console.log("Rider location received:", data);

      setOtherRiders((previous) => ({
        ...previous,
        [data.userId]: data,
      }));
    };

    // ----------------------------------------------------------
    // Rider disconnected
    // ----------------------------------------------------------

    const handleRiderDisconnected = (data) => {
      console.log("Rider disconnected:", data);

      setOtherRiders((previous) => {
        const updated = { ...previous };

        delete updated[data.userId];

        return updated;
      });
    };

    // ----------------------------------------------------------
    // Socket errors
    // ----------------------------------------------------------

    const handleSocketError = (error) => {
      console.error("Socket error:", error);
      setConnectionStatus(error.message);
    };

    socket.on(
      "rider-connected",
      handleRiderConnected
    );

    socket.on(
      "rider-location-updated",
      handleRiderLocation
    );

    socket.on(
      "rider-disconnected",
      handleRiderDisconnected
    );

    socket.on(
      "socket-error",
      handleSocketError
    );

    // ----------------------------------------------------------
    // Cleanup
    // ----------------------------------------------------------

    return () => {
      socket.off(
        "rider-connected",
        handleRiderConnected
      );

      socket.off(
        "rider-location-updated",
        handleRiderLocation
      );

      socket.off(
        "rider-disconnected",
        handleRiderDisconnected
      );

      socket.off(
        "socket-error",
        handleSocketError
      );
    };
  }, []);

  // ------------------------------------------------------------
  // Send location
  // ------------------------------------------------------------

  const sendTestLocation = () => {
    const testLocation = {
      latitude: 19.0765,
      longitude: 72.8782,
      speed: 20,
      heading: 90,
      accuracy: 10,
    };

    socket.emit(
      "location-update",
      testLocation
    );

    setLocation(testLocation);
  };

  return (
    <div className="ride-screen">

      <h1>RideFar</h1>

      <div>
        <strong>Ride:</strong> {rideId}
      </div>

      <div>
        <strong>User:</strong> {userId}
      </div>

      <div>
        <strong>Role:</strong> {role}
      </div>

      <div>
        <strong>Status:</strong>{" "}
        {connectionStatus}
      </div>

      <hr />

      <h2>Your Location</h2>

      {location ? (
        <div>
          <p>
            Latitude: {location.latitude}
          </p>

          <p>
            Longitude: {location.longitude}
          </p>

          <p>
            Speed: {location.speed}
          </p>

          <p>
            Heading: {location.heading}
          </p>
        </div>
      ) : (
        <p>No location sent yet.</p>
      )}

      <button onClick={sendTestLocation}>
        Send Test Location
      </button>

      <hr />

      <h2>Other Riders</h2>

      {Object.keys(otherRiders).length === 0 ? (
        <p>No other riders connected.</p>
      ) : (
        Object.values(otherRiders).map(
          (rider) => (
            <div key={rider.userId}>
              <p>
                <strong>User:</strong>{" "}
                {rider.userId}
              </p>

              <p>
                Latitude: {rider.latitude}
              </p>

              <p>
                Longitude: {rider.longitude}
              </p>

              <hr />
            </div>
          )
        )
      )}
    </div>
  );
}

export default RideScreen;