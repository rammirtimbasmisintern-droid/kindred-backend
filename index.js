// index.js
require("dotenv").config();
const express = require("express");
const admin = require("firebase-admin");
const mongoose = require("mongoose");
const cors = require("cors");
const authRoute = require("./routes/auth");
const partnersRoute = require("./routes/partners"); // Import the new route
const { setupWebSocket } = require("./routes/chat");
const usersRoute = require("./routes/users");
const chatApiRoute = require("./routes/chatApi");
const uploadsRoute = require("./routes/uploads");
const appearanceRoute = require("./routes/appearance");
const locationRoute = require("./routes/location");
const privacyRoute = require("./routes/privacy");
const interactionsRoute = require("./routes/interactions");
const kindredMailRoute = require("./routes/kindredMail");
const albumRoute = require("./routes/albums");

const serviceAccount = JSON.parse(
  Buffer.from(process.env.FIREBASE_SERVICE_ACCOUNT, 'base64').toString()
);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
});

const app = express();

// 1️⃣ Apply JSON parsing middleware
app.use(express.json());

// 2️⃣ Enable CORS
app.use(cors());

// 3️⃣ Request logger middleware (logs method, URL, and body)
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  console.log("Body:", req.body);
  next();
});

// 4️⃣ Mount auth and partners routes
app.use("/auth", authRoute);
app.use("/partners", partnersRoute); // Mount the partners route
app.use("/users", usersRoute);
app.use("/api/chat", chatApiRoute);
app.use("/uploads", uploadsRoute);
app.use("/uploads", express.static("uploads"));
app.use("/appearance", appearanceRoute);
app.use("/location", locationRoute);
app.use("/privacy", privacyRoute);
app.use("/interactions", interactionsRoute);
app.use("/kindred-mail", kindredMailRoute);
app.use("/api/albums", albumRoute);

// 5️⃣ Connect to MongoDB
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.error("MongoDB connection error:", err));

// 6️⃣ Start server
const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `Server running on port ${PORT} and listening on all interfaces...`,
  );
});

setupWebSocket(server);
