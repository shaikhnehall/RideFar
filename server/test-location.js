const { io } = require("socket.io-client");

const socket = io(`http://${window.location.hostname}:5000`);

const rideId =
  "924ad213-7cc4-42d9-b102-e84c51429fbc";

const userId =
  "ec73fa12-494d-4396-b632-0d4b575c3884";

socket.on("connect", () => {
  console.log("Connected:", socket.id);

  console.log("Joining ride...");

  socket.emit("join-ride", {
    rideId,
    userId,
  });
});

socket.on("ride-joined", (data) => {
  console.log("Ride joined:");
  console.log(data);

  console.log("Sending location...");

  socket.emit("location-update", {
    rideId,
    userId,

    latitude: 19.0760,
    longitude: 72.8777,

    speed: 45,
    heading: 90,
    accuracy: 5,
  });
});

socket.on(
  "rider-location-updated",
  (data) => {
    console.log("LOCATION RECEIVED:");
    console.log(data);
  }
);

socket.on("socket-error", (error) => {
  console.log("Socket error:");
  console.log(error);
});