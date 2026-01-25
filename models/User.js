//models/User.js

const mongoose = require("mongoose");

const privacySettingsSchema = new mongoose.Schema(
  {
    partnerLocationAccessEnabled: { type: Boolean, default: true },
    locationPrecision: {
      type: String,
      enum: ["approximate", "precise"],
      default: "precise",
    },
    accessDuration: {
      type: String,
      enum: ["indefinite", "timed"],
      default: "indefinite",
    },
  },
  { _id: false },
);

const myDaySchema = new mongoose.Schema(
  {
    imageUrl: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  googleId: { type: String, unique: true, sparse: true }, // Added this line
  // This field is based on your Android model
  picture: { type: String },
  password: { type: String, required: false },
  partnerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },
  coverPhoto: { type: String },
  myDay: { type: [myDaySchema], default: [] },
  // --- NEW FIELDS ---
  // Tracks the user's online status
  status: {
    type: String,
    enum: ["Online", "Offline"],
    default: "Offline",
  },
  // Tracks the continuous daily chat streak
  streakInDays: {
    type: Number,
    default: 0,
  },
  birthday: {
    type: Date,
    required: false,
  },
  anniversary: {
    // <-- ADD THIS
    type: Date,
    required: false,
  },
  mood: {
    type: String,
    required: false,
    default: "",
  },
  interests: {
    type: [String],
    default: [],
  },
  themeName: {
    type: String,
    default: "Sunset", // Matches the default theme in the app
  },
  chatBackground: {
    type: String,
    default: "#13131D", // Can be a hex color or later, an image URL
  },
  location: {
    latitude: { type: Number },
    longitude: { type: Number },
    lastUpdated: { type: Date },
  },
  fcmToken: { type: String, default: null },
  privacySettings: { type: privacySettingsSchema, default: () => ({}) },
});

module.exports = mongoose.model("User", userSchema);
