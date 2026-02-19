// server.js
const express = require("express");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static("public"));

let waitingSocketId = null;

io.on("connection", (socket) => {
  socket.data.partner = null;

  socket.on("find", () => {
    if (socket.data.partner) return;

    if (waitingSocketId && waitingSocketId !== socket.id) {
      const partner = io.sockets.sockets.get(waitingSocketId);
      if (!partner) {
        waitingSocketId = socket.id;
        socket.emit("status", "Waiting for someone...");
        return;
      }

      socket.data.partner = partner.id;
      partner.data.partner = socket.id;

      waitingSocketId = null;

      // partner initiates offer
      partner.emit("paired", { partnerId: socket.id, initiator: true });
      socket.emit("paired", { partnerId: partner.id, initiator: false });
    } else {
      waitingSocketId = socket.id;
      socket.emit("status", "Waiting for someone...");
    }
  });

  socket.on("signal", ({ to, data }) => {
    io.to(to).emit("signal", { from: socket.id, data });
  });

  socket.on("leave", () => endPair(socket, "Partner left."));

  socket.on("disconnect", () => {
    if (waitingSocketId === socket.id) waitingSocketId = null;
    endPair(socket, "Partner disconnected.");
  });

  function endPair(sock, message) {
    const partnerId = sock.data.partner;
    sock.data.partner = null;

    if (partnerId) {
      const partner = io.sockets.sockets.get(partnerId);
      if (partner) {
        partner.data.partner = null;
        partner.emit("ended", { message });
      }
    }
  }
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log("Server running on http://localhost:" + PORT));
