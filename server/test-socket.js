const { io } = require("socket.io-client");

const socket = io(`http://${window.location.hostname}:5000`);

const RIDE_ID = "924ad213-7cc4-42d9-b102-e84c51429fbc";

const USER_ID =
  "ec73fa12-494d-4396-b632-0d4b575c3884";

socket.on("connect", () => {
  console.log("Connected to Socket.IO:", socket.id);

  console.log("Joining ride...");

  console.log("TEST RIDE ID:", JSON.stringify(RIDE_ID));
  console.log("TEST USER ID:", JSON.stringify(USER_ID));

  socket.emit("join-ride", {
    rideId: RIDE_ID,
    userId: USER_ID,
  });
});


// ============================================================
// RIDE JOINED
// ============================================================

socket.on("ride-joined", (data) => {
  console.log("=================================");
  console.log("RIDE JOINED SUCCESSFULLY");
  console.log("=================================");

  console.log(data);

  console.log("");
  console.log("Sending location...");
  console.log("");

  socket.emit("location-update", {
    latitude: 19.0760,
    longitude: 72.8777,
    accuracy: 10,
    speed: 15,
    heading: 90,
  });
});


// ============================================================
// LOCATION UPDATED
// ============================================================

socket.on("location-updated", (data) => {
  console.log("=================================");
  console.log("LOCATION UPDATED SUCCESSFULLY");
  console.log("=================================");

  console.log(data);

  console.log("");
  console.log("Location was successfully saved to PostgreSQL.");
  console.log("");
});


// ============================================================
// OTHER RIDER LOCATION
// ============================================================

socket.on("rider-location-updated", (data) => {
  console.log("=================================");
  console.log("OTHER RIDER LOCATION");
  console.log("=================================");

  console.log(data);
});


// ============================================================
// RIDER CONNECTED
// ============================================================

socket.on("rider-connected", (data) => {
  console.log("=================================");
  console.log("RIDER CONNECTED");
  console.log("=================================");

  console.log(data);
});


// ============================================================
// RIDER DISCONNECTED
// ============================================================

socket.on("rider-disconnected", (data) => {
  console.log("=================================");
  console.log("RIDER DISCONNECTED");
  console.log("=================================");

  console.log(data);
});


// ============================================================
// SOCKET ERROR
// ============================================================

socket.on("socket-error", (error) => {
  console.log("=================================");
  console.log("SOCKET ERROR");
  console.log("=================================");

  console.log(error);
});


// ============================================================
// CONNECTION ERROR
// ============================================================

socket.on("connect_error", (error) => {
  console.error("Connection error:", error.message);
});