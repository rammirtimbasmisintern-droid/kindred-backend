require("dotenv").config();
const express = require("express");
const admin = require("firebase-admin");
const mongoose = require("mongoose");
const cors = require("cors");
const cron = require("node-cron");
const authRoute = require("./routes/auth");
const partnersRoute = require("./routes/partners"); 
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
const eventRoute = require("./routes/events");
const bucketListRoute = require("./routes/bucketlist");

const serviceAccount = {
  type: "service_account",
  project_id: process.env.FIREBASE_PROJECT_ID,
  private_key_id: process.env.FIREBASE_PRIVATE_KEY_ID,
  private_key: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
  client_email: process.env.FIREBASE_CLIENT_EMAIL,
  client_id: process.env.FIREBASE_CLIENT_ID,
  auth_uri: process.env.FIREBASE_AUTH_URI,
  token_uri: process.env.FIREBASE_TOKEN_URI,
  auth_provider_x509_cert_url: process.env.FIREBASE_AUTH_PROVIDER_X509_CERT_URL,
  client_x509_cert_url: process.env.FIREBASE_CLIENT_X509_CERT_URL,
  universe_domain: process.env.FIREBASE_UNIVERSE_DOMAIN,
};

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
});

const app = express();

app.use(express.json());

app.use(cors());

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  console.log("Body:", req.body);
  next();
});

app.use("/auth", authRoute);
app.use("/partners", partnersRoute); 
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
app.use("/api/events", eventRoute);
app.use("/bucketlist", bucketListRoute);

app.get("/health", (req, res) => {
  res.status(200).json({ status: "OK", timestamp: new Date().toISOString() });
});

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.error("MongoDB connection error:", err));

const PORT = process.env.PORT || 3000;

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `Server running on port ${PORT} and listening on all interfaces...`,
  );
});

setupWebSocket(server, admin);

const SELF_URL = process.env.SELF_URL || `http://localhost:${PORT}`;
cron.schedule("*/14 * * * *", async () => {
  try {
    const response = await fetch(`${SELF_URL}/health`);
    const data = await response.json();
    console.log(`[CRON] Keep-alive ping successful at ${data.timestamp}`);
  } catch (error) {
    console.error("[CRON] Keep-alive ping failed:", error.message);
  }
});
