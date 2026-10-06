import { io } from "socket.io-client";

const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  window.location.origin;

console.log("Socket URL:", SOCKET_URL);

const socket = io(SOCKET_URL, {
  autoConnect: false,

  transports: ["polling", "websocket"],

  auth: (callback) => {
    callback({
      token:
        localStorage.getItem("rideToken") || "",
    });
  },

  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,

  timeout: 10000,
});

export default socket;