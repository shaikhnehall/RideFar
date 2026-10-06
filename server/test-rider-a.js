const { io } = require("socket.io-client");

const socket = io(`http://${window.location.hostname}:5000`);

const RIDE_ID =
  "924ad213-7cc4-42d9-b102-e84c51429fbc";

const USER_ID =
  "ec73fa12-494d-4396-b632-0d4b575c3884";

let latitude = 19.0760;
let longitude = 72.8777;

socket.on("connect", () => {
  console.log("=================================");
  console.log("RIDER A CONNECTED");
  console.log("Socket ID:", socket.id);
  console.log("=================================");

  socket.emit("join-ride", {
    rideId: RIDE_ID,
    userId: USER_ID,
  });
});

socket.on("ride-joined", () => {
  console.log("RIDER A JOINED RIDE");
  console.log("Starting continuous location updates...");
  console.log("");

  sendLocation();

  setInterval(() => {
    sendLocation();
  }, 3000);
});

function sendLocation() {
  // Simulate rider movement
  latitude += 0.0005;
  longitude += 0.0005;

  const location = {
    latitude,
    longitude,
    accuracy: 10,
    speed: 20,
    heading: 90,
  };

  console.log("=================================");
  console.log("RIDER A SENDING LOCATION");
  console.log("=================================");

  console.log(location);

  socket.emit("location-update", location);
}

socket.on("location-updated", (data) => {
  console.log("RIDER A LOCATION SAVED:");
  console.log(data);
  console.log("");
});

socket.on("socket-error", (error) => {
  console.log("RIDER A ERROR:");
  console.log(error);
});

socket.on("connect_error", (error) => {
  console.log("CONNECTION ERROR:", error.message);
});