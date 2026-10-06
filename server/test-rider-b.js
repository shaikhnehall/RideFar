const { io } = require("socket.io-client");

const socket = io(`http://${window.location.hostname}:5000`);

const RIDE_ID =
  "924ad213-7cc4-42d9-b102-e84c51429fbc";

const USER_ID =
  "8f2e8e2f-a36a-48aa-be32-ccfe059d11bc";

socket.on("connect", () => {
  console.log("RIDER B CONNECTED:", socket.id);

  socket.emit("join-ride", {
    rideId: RIDE_ID,
    userId: USER_ID,
  });
});

socket.on("ride-joined", (data) => {
  console.log("RIDER B JOINED RIDE");

  console.log("Existing locations:");

  console.log(data.existingLocations);
});

socket.on("rider-location-updated", (data) => {
  console.log("=================================");
  console.log("RIDER B RECEIVED LOCATION");
  console.log("=================================");

  console.log(data);
});

socket.on("rider-connected", (data) => {
  console.log("RIDER B SAW RIDER CONNECT:");
  console.log(data);
});

socket.on("socket-error", (error) => {
  console.log("RIDER B ERROR:", error);
});