const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");
require("dotenv").config();

const pollRoutes = require("./routes/polls");
const Poll = require("./models/Poll"); // ⚠️ you already use Poll in /share/:shareId

const app = express();
const PORT = process.env.PORT || 5000;

const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: { origin: "*" },
});

// Middleware
app.use(cors({ origin: "*" }));
app.use(express.json());

// Routes (pass io to routes so vote can emit)
app.use("/api/polls", pollRoutes(io));
app.get("/", (req, res) => {
  res.send("Welcome to the Polling App API");
});
// Redirect to frontend poll page
app.get("/share/:shareId", async (req, res) => {
  try {
    const { shareId } = req.params;
    const poll = await Poll.findOne({ shareId });

    if (!poll) {
      return res.status(404).json({ error: "Poll not found" });
    }

    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
    res.redirect(`${frontendUrl}/poll/${shareId}`);
  } catch (error) {
    console.error("Error fetching poll for share:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({ status: "OK", message: "Server is running" });
});

// MongoDB connection
mongoose
  .connect(process.env.MONGODB_URI || "mongodb://localhost:27017/pollapp", {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(() => console.log("Connected to MongoDB"))
  .catch((error) => console.error("MongoDB connection error:", error));

// Start server
httpServer.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});

// Socket.io connection handler
io.on("connection", (socket) => {
  console.log("✅ Client connected:", socket.id);

  socket.on("disconnect", () => {
    console.log("❌ Client disconnected:", socket.id);
  });
});
