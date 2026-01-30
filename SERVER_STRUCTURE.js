/**
 * ───────────────────────────────────────────────────────────────────────────────
 * KINDRED BACKEND — REFRESHED SERVER STRUCTURE & QUICK REFERENCE
 * ───────────────────────────────────────────────────────────────────────────────
 * Updated: 2026-01-30
 *
 * Summary: concise, accurate, and up-to-date reference for the project files,
 * models, and routes. Keep this file brief — use it to quickly find files,
 * endpoints, and implementation notes.
 *
 * Project root files:
 * - `index.js`           (main server entry, Firebase admin init, route mounting)
 * - `package.json`       (dependencies & scripts)
 * - `.env`               (environment variables - see ENV section)
 * - `uploads/`           (static storage for uploaded files)
 * - `models/`            (Mongoose schemas)
 * - `routes/`            (Express + WebSocket endpoints)
 * - `utils/`             (helper utilities)
 *
 * ───────────────────────────────────────────────────────────────────────────────
 * INDEX (high level)
 * ─ index.js: sets up express, connects to MongoDB, initializes Firebase Admin,
 *   mounts routes and starts a WebSocket server via `routes/chat.js`.
 *   - Note: `setupWebSocket(server, admin)` is called so `admin` is available.
 *
 * ─ models/:
 *   - `User.js`           → user profile, privacy settings, location, fcmToken
 *   - `Message.js`        → conversation messages (status: sent/delivered/read)
 *   - `Otp.js`            → short-lived OTPs for email verification (TTL 10m)
 *   - `Invite.js`         → partner invitations with token/expiry
 *   - `NamedLocation.js`  → named places (unique per user & coords)
 *   - `Album.js`          → shared albums per partnershipId
 *   - `Image.js`          → image metadata for albums
 *   - `KindredMail.js`    → scheduled letters (scheduled/delivered/read)
 *   - `Event.js`          → events/tasks with timestamps and reminders
 *   - `BucketList.js`     → per-user bucket list
 *
 * ─ routes/: key endpoints (examples)
 *   - `routes/auth.js`
 *       • POST `/auth/send-otp`   → send verification OTP
 *       • POST `/auth/register`   → register with name/email/password/otp
 *       • POST `/auth/login`      → password login
 *       • POST `/auth/google`     → Google ID token login/registration
 *       • POST `/auth/change-password`
 *
 *   - `routes/chat.js` (WebSocket)
 *       • Client connects to: `ws://HOST?userId=USER_ID`
 *       • Handles chat messages, typing events, read receipts, streaks,
 *         user online/offline updates and push notifications (FCM)
 *
 *   - `routes/chatApi.js`
 *       • GET `/api/chat/history/:userId1/:userId2` → fetch conversation
 *
 *   - `routes/partners.js`
 *       • GET `/partners/invite/status/:inviterId`
 *       • POST `/partners/invite` (send invite email)
 *       • POST `/partners/invite/cancel`
 *       • POST `/partners/accept` (accept invite with token)
 *       • POST `/partners/block`
 *
 *   - `routes/users.js`
 *       • GET `/users/:id`           → public profile (password excluded)
 *       • PUT `/users/profile`       → profile updates (birthday, mood, etc.)
 *       • POST `/users/delete`       → full account delete (cascade cleanup)
 *       • POST `/users/fcm-token`    → register device token for push
 *
 *   - `routes/uploads.js`
 *       • POST `/uploads/profile`      → update profile image (Firebase URL)
 *       • POST `/uploads/cover`        → update cover photo
 *       • POST `/uploads/chat-wallpaper` → updates both partners
 *       • POST `/uploads/my-day`       → add a temporary 'My Day' story
 *
 *   - `routes/appearance.js`
 *       • PUT `/appearance/settings` → change theme or chat background, creates
 *         a system message synced to partner
 *
 *   - `routes/location.js`
 *       • PUT `/location/update`     → update current coords (respects privacy)
 *       • GET `/location/partner/:userId` → fetch partner location/named places
 *       • POST `/location/name`      → create a named location
 *       • DELETE/PUT `/location/name/:locationId`
 *
 *   - `routes/privacy.js`
 *       • PUT `/privacy/settings`    → update nested privacy settings (auth required)
 *
 *   - `routes/interactions.js`
 *       • POST `/interactions/send`  → send dynamic interaction (Hug/Kiss/etc.),
 *         sends FCM + in-app WebSocket animation
 *
 *   - `routes/albums.js`
 *       • POST `/api/albums`         → create a partnership album
 *       • GET `/api/albums/:userId`  → list partnership albums
 *       • POST `/api/albums/:albumId/images` → add image metadata
 *       • GET `/api/albums/:albumId/images`
 *       • DELETE `/api/albums` and `/api/albums/:albumId/images`
 *
 *   - `routes/kindredMail.js`
 *       • POST `/schedule`           → schedule a letter for partner delivery
 *       • GET `/inbox/:userId`       → fetch inbox (scheduled letters redacted)
 *       • PUT `/mark-as-read/:letterId`
 *
 *   - `routes/events.js`
 *       • GET `/api/events/:userId`  → events/tasks for partnership
 *       • POST `/api/events`         → create event/task (FCM notification)
 *       • PUT `/api/events/:eventId/status` → update status and notify partner
 *       • Background scheduler runs every 30 minutes to send reminders for
 *         events within 24 hours (in-memory dedupe set)
 *
 *   - `routes/bucketlist.js`
 *       • GET `/bucketlist/:userId`
 *       • POST `/bucketlist/:userId/item`
 *       • PUT/DELETE `/bucketlist/:userId/item/:itemId`
 *
 * ───────────────────────────────────────────────────────────────────────────────
 * Important implementation notes & patterns:
 * - Conversation ID: [userA, userB].sort().join('_') (consistent for both users)
 * - Streaks: updated in `routes/chat.js` when partners message across days
 * - Messages support `status` and `messageType` (user/system)
 * - Scheduled letters are auto-updated (pre('find') hook) when delivery time passes
 * - FCM is used for push notifications; `User.fcmToken` is required to receive them
 * - `utils/dataCleaner.js` exports `cleanUserObject` to sanitize responses
 *
 * ENVIRONMENT VARS (required):
 * - PORT, MONGO_URI, JWT_SECRET, SENDGRID_API_KEY, SENDGRID_FROM_EMAIL
 * - GOOGLE_CLIENT_ID, FIREBASE_PROJECT_ID, FIREBASE_PRIVATE_KEY_ID,
 *   FIREBASE_PRIVATE_KEY, FIREBASE_CLIENT_EMAIL, FIREBASE_STORAGE_BUCKET
 *
 * SCRIPTS & DEPENDENCIES (examples from package.json): express, mongoose,
 * firebase-admin, node-cron, ws, multer, @sendgrid/mail, bcryptjs, jsonwebtoken
 *
 * ───────────────────────────────────────────────────────────────────────────────
 * Quick tips:
 * - Add routes by following existing route patterns (validation, error handling,
 *   consistent response formats, use `utils/dataCleaner` for user responses)
 * - Keep long-running/background tasks idempotent (events scheduler uses in-memory set)
 * - Initialize `firebase-admin` in `index.js` and pass `admin` to modules that need it
 *
 * If you'd like, I can:
 *  1) Add a short table of endpoints by HTTP method, or
 *  2) Replace this file with a markdown README.md instead.
 *
 * ───────────────────────────────────────────────────────────────────────────────
 */

// ═══════════════════════════════════════════════════════════════════════════════════
/*

require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const admin = require('firebase-admin'); // Required for albums and kindredMail
const authRoute = require('./routes/auth');
const partnersRoute = require('./routes/partners');
const {setupWebSocket} = require('./routes/chat');
const usersRoute = require('./routes/users');
const chatApiRoute = require('./routes/chatApi');
const uploadsRoute = require('./routes/uploads');
const appearanceRoute = require('./routes/appearance');
const locationRoute = require('./routes/location');
const privacyRoute = require('./routes/privacy');
const interactionsRoute = require('./routes/interactions');
const albumsRoute = require('./routes/albums');
const kindredMailRoute = require('./routes/kindredMail');

const app = express();

// Middleware Setup
app.use(express.json());              // Parse JSON bodies
app.use(cors());                       // Enable CORS
app.use((req, res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    console.log('Body:', req.body);
    next();
});

// Mount all routes
app.use('/auth', authRoute);                      // Authentication endpoints
app.use('/partners', partnersRoute);              // Partner invitation endpoints
app.use('/users', usersRoute);                    // User profile endpoints
app.use('/api/chat', chatApiRoute);               // Chat history endpoints
app.use('/uploads', uploadsRoute);                // File upload endpoints
app.use('/uploads', express.static('uploads'));  // Serve uploaded files statically
app.use('/appearance', appearanceRoute);          // Appearance settings endpoints
app.use('/location', locationRoute);              // Location sharing endpoints
app.use('/privacy', privacyRoute);                // Privacy settings endpoints
app.use('/interactions', interactionsRoute);      // Interaction events endpoints
app.use('/api/albums', albumsRoute);              // Photo album endpoints
app.use('/api/kindredMail', kindredMailRoute);    // Scheduled letter endpoints

// MongoDB Connection
mongoose.connect(process.env.MONGO_URI)
    .then(() => console.log("MongoDB connected"))
    .catch(err => console.error("MongoDB connection error:", err));

// Start Server & WebSocket
const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () => console.log(`Server running on port ${PORT}...`));
setupWebSocket(server);

*/

// ═══════════════════════════════════════════════════════════════════════════════════
// 📁 MODELS FOLDER (Database Schemas)
// ═══════════════════════════════════════════════════════════════════════════════════

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: models/User.js
// DESCRIPTION: User schema for authentication, profile management, and privacy settings
// ───────────────────────────────────────────────────────────────────────────────────
/*

const mongoose = require('mongoose');

const privacySettingsSchema = new mongoose.Schema({
    partnerLocationAccessEnabled: { type: Boolean, default: true },
    locationPrecision: { type: String, enum: ['approximate', 'precise'], default: 'precise' },
    accessDuration: { type: String, enum: ['indefinite', 'timed'], default: 'indefinite' }
}, { _id: false });

const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    googleId: { type: String, unique: true, sparse: true },
    picture: { type: String },
    password: { type: String, required: false },
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    coverPhoto: { type: String },
    status: {
        type: String,
        enum: ['Online', 'Offline'],
        default: 'Offline'
    },
    streakInDays: {
        type: Number,
        default: 0
    },
    birthday: {
        type: Date,
        required: false
    },
    mood: {
        type: String,
        required: false,
        default: ''
    },
    interests: {
        type: [String],
        default: []
    },
    themeName: {
        type: String,
        default: 'Sunset'
    },
    chatBackground: {
        type: String,
        default: '#13131D'
    },
    location: {
        latitude: { type: Number },
        longitude: { type: Number },
        lastUpdated: { type: Date }
    },
    privacySettings: { type: privacySettingsSchema, default: () => ({}) }
});

module.exports = mongoose.model('User', userSchema);

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: models/Message.js
// DESCRIPTION: Message schema for storing chat messages between users
// ───────────────────────────────────────────────────────────────────────────────────
/*

const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
    conversationId: { type: String, required: true, index: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    receiverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    messageType: { type: String, enum: ['user', 'system'], default: 'user' }
});

module.exports = mongoose.model('Message', messageSchema);

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: models/Otp.js
// DESCRIPTION: OTP schema for email verification
// ───────────────────────────────────────────────────────────────────────────────────
/*

const mongoose = require('mongoose');

const otpSchema = new mongoose.Schema({
    email: { type: String, required: true },
    otp: { type: String, required: true },
    createdAt: { type: Date, default: Date.now, expires: '10m' } // OTP expires in 10 minutes
});

module.exports = mongoose.model('Otp', otpSchema);

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: models/Invite.js
// DESCRIPTION: Invite schema for partner invitation management
// ───────────────────────────────────────────────────────────────────────────────────
/*

const mongoose = require('mongoose');

const inviteSchema = new mongoose.Schema({
    inviterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    inviteeEmail: { type: String, required: true },
    token: { type: String, required: true, unique: true },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 7*24*60*60*1000), index: { expires: '1d' } }
});

module.exports = mongoose.model('Invite', inviteSchema);

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: models/NamedLocation.js
// DESCRIPTION: Named location schema for storing partner location names and coordinates
// ───────────────────────────────────────────────────────────────────────────────────
/*

const mongoose = require('mongoose');

const namedLocationSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    icon: { type: String, default: '📍' },
    createdAt: { type: Date, default: Date.now }
});

// Compound index prevents a user from creating duplicate named locations for the same coordinates
namedLocationSchema.index({ userId: 1, latitude: 1, longitude: 1 }, { unique: true });

module.exports = mongoose.model('NamedLocation', namedLocationSchema);

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: models/Album.js
// DESCRIPTION: Album schema for shared photo albums between partner users
// ───────────────────────────────────────────────────────────────────────────────────
/*

const mongoose = require('mongoose');

const albumSchema = new mongoose.Schema({
    name: { type: String, required: true },
    partnershipId: { type: String, required: true, index: true }, // Unique ID for partnership
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    coverPhotoUrl: { type: String, default: null }, // First image added becomes cover
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Album', albumSchema);

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: models/Image.js
// DESCRIPTION: Image schema for storing images within albums
// ───────────────────────────────────────────────────────────────────────────────────
/*

const mongoose = require('mongoose');

const imageSchema = new mongoose.Schema({
    albumId: { type: mongoose.Schema.Types.ObjectId, ref: 'Album', required: true, index: true },
    uploadedBy: {
        _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        name: { type: String, required: true }
    },
    imageUrl: { type: String, required: true },
    location: { type: String, default: null }, // Optional location where photo was taken
    dateTaken: { type: Date, default: null }, // Optional date when photo was taken
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Image', imageSchema);

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: models/KindredMail.js
// DESCRIPTION: Scheduled letter schema for time-delayed message delivery
// ───────────────────────────────────────────────────────────────────────────────────
/*

const mongoose = require('mongoose');

const kindredMailSchema = new mongoose.Schema({
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    receiverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true },
    deliveryDateTime: { type: Date, required: true, index: true }, // When letter will be delivered
    status: {
        type: String,
        enum: ['scheduled', 'delivered', 'read'],
        default: 'scheduled'
    },
    openedAt: { type: Date } // Tracks when letter was first opened
}, { timestamps: true });

// Auto-updates scheduled letters to 'delivered' when fetched after delivery time
kindredMailSchema.pre('find', async function() {
    const now = new Date();
    await this.model.updateMany(
        { status: 'scheduled', deliveryDateTime: { $lte: now } },
        { $set: { status: 'delivered' } }
    );
});

module.exports = mongoose.model('KindredMail', kindredMailSchema);

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: models/Event.js
// DESCRIPTION: Event and task schema with reminders for shared calendar
// ───────────────────────────────────────────────────────────────────────────────────
/*

const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
    partnershipId: { type: String, required: true, index: true }, // Links to partnership
    type: { type: String, enum: ['Event', 'Task'], required: true }, // Event or Task type
    title: { type: String, required: true },
    description: { type: String }, // Optional description
    date: { type: String, required: true }, // Format: "YYYY-MM-DD"
    time: { type: String, required: true }, // Format: "HH:MM"
    status: { 
        type: String, 
        enum: ['To Do', 'Done'], 
        default: 'To Do' // Task completion status
    },
    addedBy: {
        _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        name: { type: String, required: true } // Who added this event/task
    },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Event', eventSchema);

*/

// ═══════════════════════════════════════════════════════════════════════════════════
// 📁 ROUTES FOLDER (API Endpoints & WebSocket)
// ═══════════════════════════════════════════════════════════════════════════════════

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: routes/auth.js
// DESCRIPTION: Authentication routes (register, login, Google OAuth, OTP-based registration)
// ENDPOINTS:
//   - POST /auth/send-otp → Send OTP to email for registration
//   - POST /auth/register → Register new user with email/password/OTP
//   - POST /auth/login → Login with email/password
//   - POST /auth/google → Login with Google ID token
// ───────────────────────────────────────────────────────────────────────────────────
/*

KEY FUNCTIONALITY:
  ✓ OTP-based registration with email verification (OTP expires in 10 minutes)
  ✓ User registration with bcrypt password hashing
  ✓ Email/password login with JWT token generation
  ✓ Google OAuth authentication with automatic user creation
  ✓ Check for pending partner invites during registration/login
  ✓ Password-only users cannot use Google login and vice versa

OTP FLOW:
  1. Client calls POST /auth/send-otp with email
  2. Server generates 6-digit OTP and sends via email
  3. Client calls POST /auth/register with name, email, password, and OTP
  4. Server validates OTP and creates user with hashed password
  5. OTP is deleted after use

RESPONSE FORMAT:
{
  token: "jwt_token_string",
  user: { _id, name, email, picture, partnerId, status, streakInDays },
  hasPendingInvite: boolean
}

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: routes/chat.js
// DESCRIPTION: WebSocket server for real-time chat messaging
// WEBSOCKET CONNECTION: ws://localhost:3000?userId=USER_ID
// ───────────────────────────────────────────────────────────────────────────────────
/*

KEY FUNCTIONALITY:
  ✓ WebSocket connection management with Map<userId, wsConnection>
  ✓ Message persistence to MongoDB with conversationId
  ✓ Real-time message relay to receiver if online
  ✓ Streak calculation logic (daily chat tracking)
  ✓ User online status tracking in database

MESSAGE FLOW:
  1. Client connects: ws://localhost:3000?userId=ABC123
  2. Client sends: { senderId, receiverId, text }
  3. Server creates conversationId: [senderId, receiverId].sort().join('_')
  4. Server saves Message to MongoDB
  5. Server sends back saved message with _id, timestamp
  6. If receiver online, relay message; otherwise stored for retrieval

STREAK LOGIC:
  - Increments daily streak when partners message on consecutive days
  - Resets streak if no message on consecutive day
  - Only calculated between partnered users

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: routes/chatApi.js
// DESCRIPTION: REST API for fetching chat history
// ENDPOINTS:
//   - GET /api/chat/history/:userId1/:userId2 → Get all messages between two users
// ───────────────────────────────────────────────────────────────────────────────────
/*

RESPONSE FORMAT (Array of messages):
[
  {
    _id: "507f1f77bcf86cd799439011",
    conversationId: "507f1f77bcf86cd799439010_507f1f77bcf86cd799439012",
    senderId: "507f1f77bcf86cd799439010",
    receiverId: "507f1f77bcf86cd799439012",
    text: "Hello partner!",
    timestamp: "2026-01-19T10:30:00.000Z",
    __v: 0
  },
  ...
]

FEATURES:
  ✓ Fetches all messages for a conversation
  ✓ Sorts messages by timestamp (ascending)
  ✓ Uses consistent conversationId for lookups

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: routes/partners.js
// DESCRIPTION: Partner invitation, acceptance, and blocking management
// ENDPOINTS:
//   - GET /partners/invite/status/:inviterId → Check pending invite status
//   - POST /partners/invite → Send partner invitation via email
//   - POST /partners/invite/cancel → Cancel a pending invitation
//   - POST /partners/accept → Accept a partner invitation
//   - POST /partners/block → Block/unlink a partner
// ───────────────────────────────────────────────────────────────────────────────────
/*

GET INVITE STATUS ENDPOINT:
  GET /partners/invite/status/:inviterId
  Response: { hasPendingInvite: boolean, inviteeEmail?: string }
  Status: 200 (success), 500 (error)

INVITE ENDPOINT:
  POST /partners/invite
  Body: { inviterId: "USER_ID", inviteeEmail: "partner@email.com" }
  
  Actions:
    1. Checks for existing pending invite (only 1 active invite per user)
    2. Prevents self-invitations
    3. Creates Invite doc with unique token (8-char UUID)
    4. Sends email with invite token
    5. Invite expires in 7 days
  
  Response: { message: "An invitation has been sent to...", inviteeEmail: "..." }
  Status: 200 (success), 400 (already pending invite), 404 (user not found), 500 (error)

CANCEL INVITE ENDPOINT:
  POST /partners/invite/cancel
  Body: { inviterId: "USER_ID" }
  
  Actions:
    1. Finds and deletes the pending invite for this user
  
  Response: { message: "Your invitation has been successfully cancelled." }
  Status: 200 (success), 404 (no pending invite), 500 (error)

ACCEPT ENDPOINT:
  POST /partners/accept
  Body: { acceptingUserId: "USER_ID", token: "INVITE_TOKEN" }
  
  Actions:
    1. Validates token and expiration
    2. Validates invitation was meant for this user's email
    3. Links both users as partners (sets partnerId)
    4. Deletes the Invite document
  
  Response: { message: "Partnership accepted!", user: {...} }
  Status: 200 (success), 400 (invalid token), 403 (invitation not for this user), 500 (error)

BLOCK ENDPOINT:
  POST /partners/block
  Body: { userId: "USER_ID", password?: "password" }
  
  Actions:
    1. If user has password (not Google user), validates password
    2. Unlinks partner relationship for both users
    3. Deletes any lingering invites between the users
  
  Response: { message: "Partner successfully blocked.", user: {...} }
  Status: 200 (success), 400 (no partner to block), 404 (user not found), 500 (error)

EMAIL FORMAT:
  - Sender: Kindred App
  - Subject: "{Inviter Name} has invited you to Kindred!"
  - Body: HTML formatted with invite code display

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: routes/appearance.js
// DESCRIPTION: Appearance settings management (themes, chat backgrounds)
// ENDPOINTS:
//   - PUT /appearance/settings → Update theme and chat background
// ───────────────────────────────────────────────────────────────────────────────────
/*

KEY FUNCTIONALITY:
  ✓ Update user theme and chat background settings
  ✓ Syncs appearance changes to partner
  ✓ Creates system message announcement when settings change
  ✓ Supports theme names and background images/colors

SETTINGS ENDPOINT:
  PUT /appearance/settings
  Body: { userId, themeName?, chatBackground? }
  
  Response: Updated User object with new appearance settings
  Status: 200 (success), 400 (missing userId), 404 (user not found), 500 (error)

BEHAVIOR:
  - Updates current user's theme and/or background
  - If user has a partner, syncs settings to partner
  - Creates system message in conversation about the change
  - System messages are marked with messageType: 'system'

EXAMPLE REQUEST:
  { userId: "123", themeName: "dark", chatBackground: "#FF5733" }

EXAMPLE ANNOUNCEMENT:
  "John updated the theme to dark."
  "Jane changed the chat background to a new photo."

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: routes/interactions.js
// DESCRIPTION: User interaction events (hugs, gestures, etc.) via WebSocket
// ENDPOINTS:
//   - POST /interactions/hug → Send a hug event to partner
// ───────────────────────────────────────────────────────────────────────────────────
/*

KEY FUNCTIONALITY:
  ✓ Send special interaction events to partner via WebSocket
  ✓ Currently supports 'hug' interaction type
  ✓ Uses WebSocket for real-time delivery
  ✓ Integrates with existing chat.js sendMessageToUser function

HUG ENDPOINT:
  POST /interactions/hug
  Body: { senderId: "USER_ID", recipientId: "PARTNER_ID" }
  
  Actions:
    1. Validates senderId and recipientId
    2. Fetches sender user data
    3. Creates HUG payload with sender name and timestamp
    4. Sends via WebSocket to recipient if online
    5. Returns success message
  
  Response: { message: "Hug sent successfully!" }
  Status: 200 (success), 400 (missing fields), 404 (user not found), 500 (error)

WEBSOCKET PAYLOAD FORMAT:
  {
    type: 'HUG',
    from: 'Sender Name',
    timestamp: '2026-01-24T10:30:00.000Z'
  }

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: routes/albums.js
// DESCRIPTION: Photo album management and image storage with Firebase integration
// ENDPOINTS:
//   - POST /api/albums → Create a new shared album
//   - GET /api/albums/:userId → Get all albums for a partnership
//   - POST /api/albums/:albumId/images → Add image to album
//   - GET /api/albums/:albumId/images → Get all images in album
//   - DELETE /api/albums → Delete albums and images from Firebase
//   - DELETE /api/albums/:albumId/images → Delete specific images
// ───────────────────────────────────────────────────────────────────────────────────
/*

KEY FUNCTIONALITY:
  ✓ Create shared albums for partnerships
  ✓ Upload images to Firebase Storage
  ✓ Track image metadata (date taken, location, uploader)
  ✓ Auto-set cover photo as first uploaded image
  ✓ Bulk delete with Firebase file cleanup
  ✓ PartnershipId ensures both partners access same albums
  ✓ Firebase Admin SDK integration for storage management

CREATE ALBUM ENDPOINT:
  POST /api/albums
  Body: { name: "Album Name", userId: "USER_ID" }
  Response: Created Album object with partnershipId
  Status: 201 (success), 404 (user or partner not found), 500 (error)

GET ALBUMS ENDPOINT:
  GET /api/albums/:userId
  Response: Array of Album objects for this partnership, sorted by creation date (newest first)
  Status: 200 (success), 404 (user or partner not found), 500 (error)

ADD IMAGE ENDPOINT:
  POST /api/albums/:albumId/images
  Body: { imageUrl: "firebase_url", userId: "USER_ID", dateTaken?: Date, location?: String }
  Response: Created Image object
  Status: 201 (success), 400 (missing required fields), 404 (user not found), 500 (error)
  Behavior: Auto-sets album cover if first image

GET IMAGES ENDPOINT:
  GET /api/albums/:albumId/images
  Response: Array of Image objects for this album, sorted by creation date (newest first)
  Status: 200 (success), 500 (error)

DELETE ALBUMS ENDPOINT:
  DELETE /api/albums
  Body: { albumIds: ["ALBUM_ID_1", "ALBUM_ID_2"] }
  Response: { message: "Albums and associated images deleted successfully." }
  Status: 200 (success), 400 (invalid albumIds array), 500 (error)
  Behavior: Deletes from Firebase Storage and MongoDB

DELETE IMAGES ENDPOINT:
  DELETE /api/albums/:albumId/images
  Body: { imageIds: ["IMAGE_ID_1", "IMAGE_ID_2"] }
  Response: { message: "Images deleted successfully." }
  Status: 200 (success), 400 (invalid imageIds array), 404 (no matching images), 500 (error)
  Behavior: Updates cover photo if deleted image was cover

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: routes/kindredMail.js
// DESCRIPTION: Scheduled letter delivery system with time-delayed messaging
// ENDPOINTS:
//   - POST /api/kindredMail/schedule → Schedule a letter for future delivery
//   - GET /api/kindredMail/inbox/:userId → Fetch inbox with status-based redaction
//   - PUT /api/kindredMail/mark-as-read/:letterId → Mark letter as read
// ───────────────────────────────────────────────────────────────────────────────────
/*

KEY FUNCTIONALITY:
  ✓ Schedule letters for future delivery between partners
  ✓ Auto-lock scheduled letter content until delivery time
  ✓ Send FCM push notifications when scheduled and when delivered
  ✓ Track letter status: scheduled → delivered → read
  ✓ Record opening timestamp
  ✓ Automatic status updates via pre-find MongoDB hook
  ✓ Requires Firebase Cloud Messaging (FCM) setup

SCHEDULE LETTER ENDPOINT:
  POST /api/kindredMail/schedule
  Body: { senderId: "USER_ID", subject: "...", message: "...", deliveryDateTime: "2026-02-28T10:00:00Z" }
  Response: Created KindredMail object with status='scheduled'
  Status: 201 (success), 400 (missing fields), 404 (sender/partner not found), 500 (error)
  Behavior: Sends FCM notification to recipient with delivery date

GET INBOX ENDPOINT:
  GET /api/kindredMail/inbox/:userId
  Response: Array of KindredMail objects (scheduled letters have redacted content)
  Status: 200 (success), 500 (error)
  Behavior: Auto-updates scheduled letters past delivery time to 'delivered'

MARK AS READ ENDPOINT:
  PUT /api/kindredMail/mark-as-read/:letterId
  Response: Updated KindredMail object with status='read', openedAt timestamp
  Status: 200 (success), 404 (letter not found), 500 (error)

STATUS FLOW:
  scheduled → (auto-update when past deliveryDateTime) → delivered → (user opens) → read

LETTER LOCKING:
  - Scheduled letters show locked content in inbox
  - Content unlock happens automatically:
    a) Status updates to 'delivered' when delivery time passes
    b) Client fetches inbox again and gets unlocked content
    c) User can now read the full letter

FCM TOKEN REQUIREMENT:
  - User model must have fcmToken field
  - Token is used to send push notifications
  - Missing token will skip notification (error logged, not fatal)

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: routes/events.js
// DESCRIPTION: Shared calendar with events and tasks, automatic FCM reminders
// ENDPOINTS:
//   - GET /api/events/:userId → Get all events for partnership
//   - POST /api/events → Create a new event or task
//   - PUT /api/events/:eventId/status → Update task status
// ───────────────────────────────────────────────────────────────────────────────────
/*

KEY FUNCTIONALITY:
  ✓ Create and manage shared events and tasks between partners
  ✓ Background scheduler runs every 30 minutes automatically (no app open needed)
  ✓ Automatic FCM notifications when events are near (within 24 hours)
  ✓ Send notifications when new event/task is added
  ✓ Send notifications when task status is updated
  ✓ Both partners receive all notifications automatically
  ✓ Event type can be 'Event' or 'Task' with status tracking
  ✓ Prevents duplicate reminders (tracks sent reminders)

BACKGROUND SCHEDULER:
  - Uses node-cron to run every 30 minutes automatically
  - Runs independently in the background
  - Checks database for upcoming events (status: 'To Do', within 24 hours)
  - Sends FCM reminders even if app is closed
  - Prevents duplicate reminders using in-memory set
  - Starts automatically when server starts

GET EVENTS ENDPOINT:
  GET /api/events/:userId
  Response: Array of Event objects sorted by date and time
  Status: 200 (success), 404 (user/partner not found), 500 (error)
  
  Behavior:
    1. Fetches all events for the partnership
    2. Returns current events (reminders already sent by background scheduler)

CREATE EVENT ENDPOINT:
  POST /api/events
  Body: { userId: "USER_ID", type: "Event" | "Task", title: "...", description?: "...", date: "YYYY-MM-DD", time: "HH:MM" }
  
  Response: Created Event object
  Status: 201 (success), 404 (user/partner not found), 500 (error)
  
  Behavior:
    1. Creates new event/task in partnership
    2. Sends FCM notification to partner with event details
    3. Notification includes: who added it, title, and scheduled time

EXAMPLE REQUEST:
  {
    userId: "507f1f77bcf86cd799439010",
    type: "Event",
    title: "Anniversary Dinner",
    date: "2026-02-14",
    time: "19:00",
    description: "Reservation at that Italian place"
  }

UPDATE STATUS ENDPOINT:
  PUT /api/events/:eventId/status
  Body: { status: "To Do" | "Done", userId?: "USER_ID" }
  
  Response: Updated Event object
  Status: 200 (success), 404 (event not found), 500 (error)
  
  Behavior:
    1. Updates task status
    2. If userId provided, sends FCM notification to partner
    3. Notification includes who updated it and new status

FCM NOTIFICATIONS:

1. WHEN NEW EVENT/TASK IS CREATED:
   - Title: "New {Event|Task} Added"
   - Body: "{User Name} added a new {event|task}: \"{Title}\" on {Date/Time}"
   - Data includes: eventId, type, title, date, time, addedBy
   - Sent immediately to partner

2. WHEN EVENT IS NEAR (within 24 hours) - AUTOMATIC SCHEDULER:
   - Title: "{Event|Task} Reminder"
   - Body: "{Title} is coming up at {Date/Time}"
   - Data includes: eventId, type, title, date, time
   - Sent to BOTH partners automatically every 30 minutes
   - Sent EVEN IF APP IS CLOSED (background scheduler)
   - Only sent once per event (duplicate prevention)

3. WHEN TASK STATUS CHANGES:
   - Title: "{Event|Task} Status Updated"
   - Body: "{User Name} marked \"{Title}\" as {Status}"
   - Data includes: eventId, type, title, status, updatedBy
   - Sent immediately to partner

SCHEDULER DETAILS:
  - Runs every 30 minutes automatically
  - Checks all events with status "To Do"
  - Sends reminders for events within 24 hours
  - Prevents duplicate notifications using in-memory set
  - Works even when no users are connected
  - Logs all activity to console

PARTNERSHIP ID:
  - Formula: [userId, partnerId].sort().join('_')
  - Ensures both partners see same events
  - Used to extract both partner IDs from event

EVENT TYPES:
  - Event: Calendar event with date and time
  - Task: To-do item with completion status

STATUS VALUES:
  - "To Do": Task not yet completed (eligible for reminders)
  - "Done": Task completed (no reminders sent)

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: routes/location.js
// DESCRIPTION: Real-time location sharing and named location management
// ENDPOINTS:
//   - PUT /location/update → Update user's current location coordinates
//   - GET /location/partner/:userId → Fetch partner's location and named locations
//   - POST /location/name → Create a named location for partner's coordinates
//   - DELETE /location/name/:locationId → Delete a named location
//   - PUT /location/name/:locationId → Update a named location's name
// ───────────────────────────────────────────────────────────────────────────────────
/*

KEY FUNCTIONALITY:
  ✓ Real-time location sharing between partners
  ✓ Named location management (assign names to coordinates)
  ✓ Compound index prevents duplicate locations with same coordinates
  ✓ Track location history with named places (e.g., "Home", "Work", "Favorite Cafe")

UPDATE LOCATION ENDPOINT:
  PUT /location/update
  Body: { userId, latitude, longitude }
  
  Response: { message: "Location updated successfully", location: { latitude, longitude, lastUpdated } }
  Status: 200 (success), 400 (missing fields), 404 (user not found), 500 (error)

GET PARTNER LOCATION ENDPOINT:
  GET /location/partner/:userId
  Response: {
    partner: {
      _id: "...",
      name: "John",
      picture: "https://...",
      location: { latitude, longitude, lastUpdated }
    },
    myNamedLocations: [{ _id, name, latitude, longitude, icon, createdAt }, ...],
    partnerNamedLocations: [{ _id, name, latitude, longitude, icon, createdAt }, ...]
  }
  Status: 200 (success), 404 (user/partner not found), 500 (error)

CREATE NAMED LOCATION ENDPOINT:
  POST /location/name
  Body: { userId, partnerId, name, latitude, longitude }
  
  Response: Created NamedLocation object
  Status: 201 (success), 400 (missing fields), 409 (duplicate location), 500 (error)

DELETE NAMED LOCATION ENDPOINT:
  DELETE /location/name/:locationId
  Response: { message: "Named location deleted successfully" }
  Status: 200 (success), 404 (location not found), 500 (error)

UPDATE NAMED LOCATION ENDPOINT:
  PUT /location/name/:locationId
  Body: { name }
  
  Response: Updated NamedLocation object
  Status: 200 (success), 400 (missing name), 404 (location not found), 500 (error)

USER LOCATION SCHEMA (in User model):
  {
    latitude: Number,
    longitude: Number,
    lastUpdated: Date
  }

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: routes/privacy.js
// DESCRIPTION: Privacy settings management for location access control
// ENDPOINTS:
//   - PUT /privacy/settings → Update user's privacy settings
// ───────────────────────────────────────────────────────────────────────────────────
/*

KEY FUNCTIONALITY:
  ✓ Update privacy settings for location access
  ✓ Requires authentication via Authorization header
  ✓ Validates user ID and MongoDB ObjectId format
  ✓ Selective field updates support partial updates

UPDATE PRIVACY SETTINGS ENDPOINT:
  PUT /privacy/settings
  Headers: { Authorization: "Bearer TOKEN_OR_AUTH_VALUE" }
  Body: { userId, partnerLocationAccessEnabled?, locationPrecision?, accessDuration? }
  
  Fields:
    - partnerLocationAccessEnabled: Boolean (enable/disable partner location access)
    - locationPrecision: String enum ['approximate', 'precise']
    - accessDuration: String enum ['indefinite', 'timed']
  
  Response: Updated User object (without password)
  Status: 200 (success), 400 (invalid userId or format), 401 (unauthorized), 404 (user not found), 500 (error)

BEHAVIOR:
  - Only updates fields that are provided in request body
  - Uses $set operator to update nested privacySettings fields
  - Returns runValidators: true to ensure enum values are valid
  - Excludes password field from response for security

EXAMPLE REQUEST:
  {
    userId: "507f1f77bcf86cd799439010",
    locationPrecision: "approximate",
    accessDuration: "timed"
  }

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: routes/users.js
// DESCRIPTION: User profile management endpoints
// ENDPOINTS:
//   - GET /users/:id → Get user's public profile
//   - PUT /users/profile → Update user's profile details
//   - POST /users/delete → Permanently delete user account and all associated data
// ───────────────────────────────────────────────────────────────────────────────────
/*

GET USER PROFILE:
  GET /users/:id
  Response: User object (without password)
  {
    _id: "507f1f77bcf86cd799439010",
    name: "John Doe",
    email: "john@example.com",
    picture: "https://...",
    partnerId: "507f1f77bcf86cd799439012" or null,
    status: "Online" or "Offline",
    streakInDays: 5,
    birthday: "1990-01-15T00:00:00.000Z",
    mood: "happy",
    interests: ["reading", "gaming"],
    themeName: "Sunset",
    chatBackground: "#13131D"
  }
  Status: 200 (success), 404 (not found), 500 (error)

UPDATE USER PROFILE:
  PUT /users/profile
  Body: { userId: "USER_ID", birthday?: Date, mood?: String, interests?: [String] }
  
  Response: Updated User object with all fields
  Status: 200 (success), 400 (missing userId), 404 (user not found), 500 (error)

DELETE USER ACCOUNT:
  POST /users/delete
  Body: { userId: "USER_ID", password?: "password" }
  
  Cascade Delete Actions:
    1. If user has password (not Google user), validates password
    2. Unlinks partner relationship for both users
    3. Deletes all messages involving this user
    4. Deletes all invites sent by or to this user
    5. Permanently deletes the user account
  
  Response: { message: "Your account has been permanently deleted." }
  Status: 200 (success), 400 (password required), 404 (user not found), 500 (error)

*/

// ───────────────────────────────────────────────────────────────────────────────────
// FILE: routes/uploads.js
// DESCRIPTION: File upload management for user profile, cover, and chat wallpaper images
// ENDPOINTS:
//   - POST /uploads/cover → Upload user cover photo
//   - POST /uploads/profile → Upload user profile photo
//   - POST /uploads/chat-wallpaper → Upload chat background wallpaper
// ───────────────────────────────────────────────────────────────────────────────────
/*

KEY FUNCTIONALITY:
  ✓ Upload cover, profile, and wallpaper images using multer
  ✓ File size limit: 10MB
  ✓ Supported formats: JPEG, JPG, PNG, GIF
  ✓ File stored in ./uploads/ directory
  ✓ Updates user's coverPhoto, picture, or chatBackground field in MongoDB
  ✓ Chat wallpaper syncs between partners automatically
  ✓ Multer configured once, then .single() called in route handlers

UPLOAD ENDPOINTS:

1. POST /uploads/cover
  Body: FormData with:
    - coverImage: File (image only)
    - userId: String (user's MongoDB ID)
  
  Response: Updated User object with coverPhoto path
  Status: 200 (success), 400 (no file), 500 (error)

2. POST /uploads/profile
  Body: FormData with:
    - profileImage: File (image only)
    - userId: String (user's MongoDB ID)
  
  Response: Updated User object with picture path
  Status: 200 (success), 400 (no file), 500 (error)

3. POST /uploads/chat-wallpaper
  Body: FormData with:
    - chatWallpaper: File (image only)
    - userId: String (user's MongoDB ID)
  
  Response: Updated User object with chatBackground path
  Behavior: Updates both user and their partner (if exists) with same wallpaper
  Status: 200 (success), 400 (no file), 404 (user not found), 500 (error)

FILE STORAGE:
  - Destination: ./uploads/ (created in project root)
  - Filename: fieldname-timestamp.extension
  - Max size: 10,485,760 bytes (10MB)

MULTER CONFIGURATION:
  - Multer instance created without .single() chain
  - Each route handler calls .single(fieldName) to specify the field
  - This allows multiple upload endpoints with different field names

*/

// ═══════════════════════════════════════════════════════════════════════════════════
// 📊 DATA FLOW DIAGRAMS
// ═══════════════════════════════════════════════════════════════════════════════════

/*

FLOW 1: USER REGISTRATION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Android App → POST /auth/register (name, email, password)
                ↓
            Hash password with bcrypt
                ↓
            Create User doc in MongoDB
                ↓
            Generate JWT token (7-day expiration)
                ↓
            Check for pending Invite
                ↓
Android App ← { token, user, hasPendingInvite }


FLOW 2: REAL-TIME CHAT WITH PERSISTENCE
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Sender (Android) → WebSocket Message { senderId, receiverId, text }
                        ↓
                Verify connection (userId from URL param)
                        ↓
                Create conversationId = [senderId, receiverId].sort().join('_')
                        ↓
                Save Message to MongoDB
                        ↓
                Calculate & update streak (if partners)
                        ↓
                Is receiver online? → YES → Send via WebSocket
                                  → NO → Message stored for history fetch
                        ↓
                Send back to sender (confirmation)
                        ↓
Receiver (Android) ← Message with _id, timestamp


FLOW 3: FETCH CHAT HISTORY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Android App → GET /api/chat/history/userId1/userId2
                ↓
            Create conversationId = [userId1, userId2].sort().join('_')
                ↓
            Query MongoDB: Message.find({ conversationId })
                ↓
            Sort by timestamp (ascending)
                ↓
Android App ← Array of Message objects


FLOW 4: PARTNER INVITATION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
User A (Android) → POST /partners/invite { inviterId, inviteeEmail }
                        ↓
                Create Invite doc with token (expires in 7 days)
                        ↓
                Send email to inviteeEmail with token
                        ↓
                Gmail Server → User B (email notification)
                        ↓
User B → Opens Kindred App → POST /partners/accept { token, acceptingUserId }
                ↓
            Validate token & expiration
                ↓
            Update both User A & User B: partnerId = other user's _id
                ↓
            Delete Invite doc
                ↓
Android App ← { msg: "Partnership accepted!", user: {...} }


FLOW 5: USER STATUS TRACKING (Online/Offline)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Android App → WebSocket Connect with userId
                ↓
            Update MongoDB: User.status = 'Online'
                ↓
                ... (user active on chat)
                ↓
Android App → WebSocket Close
                ↓
            Update MongoDB: User.status = 'Offline'

*/

// ═══════════════════════════════════════════════════════════════════════════════════
// 🔌 API ENDPOINTS QUICK REFERENCE
// ═══════════════════════════════════════════════════════════════════════════════════

/*

AUTHENTICATION (routes/auth.js)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
POST /auth/send-otp
  Body: { email }
  Response: { message: "An OTP has been sent to your email." }
  Status: 200 (success), 400 (email required or already exists), 500 (error)

POST /auth/register
  Body: { name, email, password, otp }
  Response: { token, user, hasPendingInvite }
  Status: 201 (success), 400 (invalid OTP or user exists), 500 (error)

POST /auth/login
  Body: { email, password }
  Response: { token, user, hasPendingInvite }
  Status: 200 (success), 400 (invalid credentials), 500 (error)

POST /auth/google
  Body: { idToken }
  Response: { token, user, hasPendingInvite }
  Status: 200 (success), 400 (invalid token), 500 (error)


CHAT MESSAGING (routes/chat.js - WebSocket)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
WebSocket: ws://localhost:3000?userId=USER_ID
  Send: { senderId, receiverId, text }
  Receive: { _id, conversationId, senderId, receiverId, text, timestamp }


CHAT HISTORY (routes/chatApi.js)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
GET /api/chat/history/:userId1/:userId2
  Response: Array of Message objects
  Status: 200 (success), 500 (error)


PARTNER MANAGEMENT (routes/partners.js)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
GET /partners/invite/status/:inviterId
  Response: { hasPendingInvite: boolean, inviteeEmail?: string }
  Status: 200 (success), 500 (error)

POST /partners/invite
  Body: { inviterId, inviteeEmail }
  Response: { message: "An invitation has been sent to...", inviteeEmail }
  Status: 200 (success), 400 (already has pending invite), 404 (user not found), 500 (error)

POST /partners/invite/cancel
  Body: { inviterId }
  Response: { message: "Your invitation has been successfully cancelled." }
  Status: 200 (success), 404 (no pending invite), 500 (error)

POST /partners/accept
  Body: { acceptingUserId, token }
  Response: { message: "Partnership accepted!", user }
  Status: 200 (success), 400 (invalid token), 403 (invitation not for you), 500 (error)

POST /partners/block
  Body: { userId, password? }
  Response: { message: "Partner successfully blocked.", user }
  Status: 200 (success), 400 (password required or no partner), 404 (user not found), 500 (error)


USER PROFILE (routes/users.js)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
GET /users/:id
  Response: User object (without password)
  Status: 200 (success), 404 (not found), 500 (error)

PUT /users/profile
  Body: { userId, birthday?, mood?, interests? }
  Response: Updated User object
  Status: 200 (success), 400 (missing userId), 404 (user not found), 500 (error)

POST /users/delete
  Body: { userId, password? }
  Response: { message: "Your account has been permanently deleted." }
  Status: 200 (success), 400 (password required), 404 (user not found), 500 (error)
  Special: Cascade deletes all messages, invites, and unlinks partner


FILE UPLOADS (routes/uploads.js)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
POST /uploads/cover
  Body: FormData with file (coverImage) and userId
  Response: Updated User object with coverPhoto path
  Status: 200 (success), 400 (invalid file), 500 (error)

POST /uploads/profile
  Body: FormData with file (profileImage) and userId
  Response: Updated User object with picture path
  Status: 200 (success), 400 (invalid file), 500 (error)

POST /uploads/chat-wallpaper
  Body: FormData with file (chatWallpaper) and userId
  Response: Updated User object with chatBackground path
  Status: 200 (success), 400 (no file), 404 (user not found), 500 (error)
  Special: Also updates partner with same wallpaper


APPEARANCE SETTINGS (routes/appearance.js)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
PUT /appearance/settings
  Body: { userId, themeName?, chatBackground? }
  Response: Updated User object with appearance settings
  Status: 200 (success), 400 (missing userId), 404 (user not found), 500 (error)
  Behavior: Syncs settings to partner and creates system message


INTERACTION EVENTS (routes/interactions.js)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
POST /interactions/hug
  Body: { senderId, recipientId }
  Response: { message: "Hug sent successfully!" }
  Status: 200 (success), 400 (missing fields), 404 (sender not found), 500 (error)
  Behavior: Sends HUG event via WebSocket to recipient


LOCATION SHARING (routes/location.js)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
PUT /location/update
  Body: { userId, latitude, longitude }
  Response: { message: "Location updated successfully", location: {...} }
  Status: 200 (success), 400 (missing fields), 404 (user not found), 500 (error)

GET /location/partner/:userId
  Response: { partner: {...}, myNamedLocations: [...], partnerNamedLocations: [...] }
  Status: 200 (success), 404 (user/partner not found), 500 (error)

POST /location/name
  Body: { userId, partnerId, name, latitude, longitude }
  Response: Created NamedLocation object
  Status: 201 (success), 400 (missing fields), 409 (duplicate location), 500 (error)

DELETE /location/name/:locationId
  Response: { message: "Named location deleted successfully" }
  Status: 200 (success), 404 (location not found), 500 (error)

PUT /location/name/:locationId
  Body: { name }
  Response: Updated NamedLocation object
  Status: 200 (success), 400 (missing name), 404 (location not found), 500 (error)

*/

/*

PHOTO ALBUMS (routes/albums.js)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
POST /api/albums
  Body: { name: "Album Name", userId: "USER_ID" }
  Response: Created Album object with partnershipId
  Status: 201 (success), 404 (user/partner not found), 500 (error)

GET /api/albums/:userId
  Response: Array of Album objects for partnership, sorted by creation date (newest first)
  Status: 200 (success), 404 (user/partner not found), 500 (error)

POST /api/albums/:albumId/images
  Body: { imageUrl: "firebase_url", userId: "USER_ID", dateTaken?: Date, location?: String }
  Response: Created Image object
  Status: 201 (success), 400 (missing required fields), 404 (user not found), 500 (error)
  Behavior: Auto-sets album cover if first image

GET /api/albums/:albumId/images
  Response: Array of Image objects for album, sorted by creation date (newest first)
  Status: 200 (success), 500 (error)

DELETE /api/albums
  Body: { albumIds: ["ALBUM_ID_1", "ALBUM_ID_2"] }
  Response: { message: "Albums and associated images deleted successfully." }
  Status: 200 (success), 400 (invalid albumIds array), 500 (error)
  Behavior: Deletes from Firebase Storage and MongoDB

DELETE /api/albums/:albumId/images
  Body: { imageIds: ["IMAGE_ID_1", "IMAGE_ID_2"] }
  Response: { message: "Images deleted successfully." }
  Status: 200 (success), 400 (invalid imageIds array), 404 (no matching images), 500 (error)
  Behavior: Updates cover photo if deleted image was cover

*/

/*

SCHEDULED LETTERS (routes/kindredMail.js)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
POST /api/kindredMail/schedule
  Body: { senderId: "USER_ID", subject: "...", message: "...", deliveryDateTime: "2026-02-28T10:00:00Z" }
  Response: Created KindredMail object with status='scheduled'
  Status: 201 (success), 400 (missing fields), 404 (sender/partner not found), 500 (error)
  Behavior: Sends FCM notification to recipient with delivery date

GET /api/kindredMail/inbox/:userId
  Response: Array of KindredMail objects (scheduled letters have redacted content)
  Status: 200 (success), 500 (error)
  Behavior: Auto-updates scheduled letters past delivery time to 'delivered'

PUT /api/kindredMail/mark-as-read/:letterId
  Response: Updated KindredMail object with status='read', openedAt timestamp
  Status: 200 (success), 404 (letter not found), 500 (error)

*/

/*

PRIVACY SETTINGS (routes/privacy.js)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
PUT /privacy/settings
  Headers: { Authorization: "Bearer TOKEN" }
  Body: { userId, partnerLocationAccessEnabled?, locationPrecision?, accessDuration? }
  Response: Updated User object (without password)
  Status: 200 (success), 400 (invalid userId), 401 (unauthorized), 404 (user not found), 500 (error)
  Note: Requires authentication via Authorization header

*/

/*

EVENTS & TASKS (routes/events.js)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
GET /api/events/:userId
  Response: Array of Event objects sorted by date/time
  Status: 200 (success), 404 (user/partner not found), 500 (error)
  Behavior: Checks for events within 24 hours and sends FCM reminders to both partners

POST /api/events
  Body: { userId, type: "Event"|"Task", title, description?, date: "YYYY-MM-DD", time: "HH:MM" }
  Response: Created Event object
  Status: 201 (success), 404 (user/partner not found), 500 (error)
  Behavior: Sends FCM notification to partner about new event/task

PUT /api/events/:eventId/status
  Body: { status: "To Do"|"Done", userId? }
  Response: Updated Event object
  Status: 200 (success), 404 (event not found), 500 (error)
  Behavior: Updates status and sends FCM notification to partner if userId provided

*/

// ═══════════════════════════════════════════════════════════════════════════════════
// 📋 MONGODB COLLECTIONS SCHEMA
// ═══════════════════════════════════════════════════════════════════════════════════

/*

COLLECTION: users
┌─────────────────────────────────────────────────────────────────────┐
│ {                                                                   │
│   _id: ObjectId,                                                    │
│   name: String (required),                                          │
│   email: String (required, unique),                                 │
│   googleId: String (unique, nullable),                              │
│   picture: String (nullable, path to profile image),                │
│   password: String (nullable, hashed with bcrypt),                  │
│   partnerId: ObjectId (ref: 'User', nullable),                      │
│   coverPhoto: String (nullable, path to cover photo),               │
│   status: String enum ['Online', 'Offline'] (default: 'Offline'),   │
│   location: {                                                       │
│     latitude: Number (nullable),                                    │
│     longitude: Number (nullable),                                   │
│     lastUpdated: Date (nullable)                                    │
│   },                                                                │
│   streakInDays: Number (default: 0),                                │
│   birthday: Date (nullable),                                        │
│   mood: String (nullable, default: ''),                             │
│   interests: [String] (default: []),                                │
│   themeName: String (default: 'Sunset'),                            │
│   chatBackground: String (default: '#13131D', hex color or path),   │
│   privacySettings: {                                                │
│     partnerLocationAccessEnabled: Boolean (default: true),          │
│     locationPrecision: String enum ['approximate', 'precise']       │
│                        (default: 'precise'),                        │
│     accessDuration: String enum ['indefinite', 'timed']             │
│                     (default: 'indefinite')                         │
│   },                                                                │
│   __v: Number (version control)                                     │
│ }                                                                   │
└─────────────────────────────────────────────────────────────────────┘

COLLECTION: messages
┌─────────────────────────────────────────────────────────────────────┐
│ {                                                                   │
│   _id: ObjectId,                                                    │
│   conversationId: String (required, indexed),                       │
│   senderId: ObjectId (ref: 'User', required),                       │
│   receiverId: ObjectId (ref: 'User', required),                     │
│   text: String (required),                                          │
│   timestamp: Date (default: now),                                   │
│   messageType: String enum ['user', 'system'] (default: 'user'),    │
│   __v: Number (version control)                                     │
│ }                                                                   │
└─────────────────────────────────────────────────────────────────────┘

COLLECTION: otps
┌─────────────────────────────────────────────────────────────────────┐
│ {                                                                   │
│   _id: ObjectId,                                                    │
│   email: String (required),                                         │
│   otp: String (required),                                           │
│   createdAt: Date (default: now, expires in 10 minutes - TTL),      │
│   __v: Number (version control)                                     │
│ }                                                                   │
└─────────────────────────────────────────────────────────────────────┘

COLLECTION: invites
┌─────────────────────────────────────────────────────────────────────┐
│ {                                                                   │
│   _id: ObjectId,                                                    │
│   inviterId: ObjectId (ref: 'User', required),                      │
│   inviteeEmail: String (required),                                  │
│   token: String (required, unique),                                 │
│   expiresAt: Date (expires after 7 days, indexed for TTL),          │
│   __v: Number (version control)                                     │
│ }                                                                   │
└─────────────────────────────────────────────────────────────────────┘

COLLECTION: namedlocations
┌─────────────────────────────────────────────────────────────────────┐
│ {                                                                   │
│   _id: ObjectId,                                                    │
│   userId: ObjectId (ref: 'User', required, indexed),                │
│   partnerId: ObjectId (ref: 'User', required, indexed),             │
│   name: String (required),                                          │
│   latitude: Number (required),                                      │
│   longitude: Number (required),                                     │
│   icon: String (default: '📍'),                                     │
│   createdAt: Date (default: now),                                   │
│   __v: Number (version control)                                     │
│   [Compound unique index on userId, latitude, longitude]            │
│ }                                                                   │
└─────────────────────────────────────────────────────────────────────┘

COLLECTION: albums
┌─────────────────────────────────────────────────────────────────────┐
│ {                                                                   │
│   _id: ObjectId,                                                    │
│   name: String (required),                                          │
│   partnershipId: String (required, indexed),                        │
│   createdBy: ObjectId (ref: 'User', required),                      │
│   coverPhotoUrl: String (nullable, Firebase URL),                   │
│   createdAt: Date (default: now),                                   │
│   __v: Number (version control)                                     │
│ }                                                                   │
└─────────────────────────────────────────────────────────────────────┘

COLLECTION: images
┌─────────────────────────────────────────────────────────────────────┐
│ {                                                                   │
│   _id: ObjectId,                                                    │
│   albumId: ObjectId (ref: 'Album', required, indexed),              │
│   uploadedBy: {                                                     │
│     _id: ObjectId (ref: 'User', required),                          │
│     name: String (required)                                         │
│   },                                                                │
│   imageUrl: String (required, Firebase URL),                        │
│   location: String (nullable, where photo was taken),               │
│   dateTaken: Date (nullable, when photo was taken),                 │
│   createdAt: Date (default: now),                                   │
│   __v: Number (version control)                                     │
│ }                                                                   │
└─────────────────────────────────────────────────────────────────────┘

COLLECTION: kindredmails
┌─────────────────────────────────────────────────────────────────────┐
│ {                                                                   │
│   _id: ObjectId,                                                    │
│   senderId: ObjectId (ref: 'User', required),                       │
│   receiverId: ObjectId (ref: 'User', required),                     │
│   subject: String (required, trimmed),                              │
│   message: String (required),                                       │
│   deliveryDateTime: Date (required, indexed),                       │
│   status: String enum ['scheduled', 'delivered', 'read']            │
│            (default: 'scheduled'),                                  │
│   openedAt: Date (nullable, when letter was first read),            │
│   createdAt: Date (auto-set on creation),                           │
│   updatedAt: Date (auto-set on update),                             │
│   __v: Number (version control)                                     │
│ }                                                                   │
└─────────────────────────────────────────────────────────────────────┘

COLLECTION: events
┌─────────────────────────────────────────────────────────────────────┐
│ {                                                                   │
│   _id: ObjectId,                                                    │
│   partnershipId: String (required, indexed),                        │
│   type: String enum ['Event', 'Task'] (required),                   │
│   title: String (required),                                         │
│   description: String (nullable),                                   │
│   date: String (required, format: "YYYY-MM-DD"),                    │
│   time: String (required, format: "HH:MM"),                         │
│   status: String enum ['To Do', 'Done'] (default: 'To Do'),         │
│   addedBy: {                                                        │
│     _id: ObjectId (ref: 'User', required),                          │
│     name: String (required)                                         │
│   },                                                                │
│   createdAt: Date (auto-set on creation),                           │
│   updatedAt: Date (auto-set on update),                             │
│   __v: Number (version control)                                     │
│ }                                                                   │
└─────────────────────────────────────────────────────────────────────┘

*/

// ═══════════════════════════════════════════════════════════════════════════════════
// 🔄 ENVIRONMENT VARIABLES REQUIRED (.env file)
// ═══════════════════════════════════════════════════════════════════════════════════

/*

PORT=3000
MONGO_URI=mongodb+srv://username:password@cluster.mongodb.net/kindred
JWT_SECRET=your_jwt_secret_key_here
GOOGLE_CLIENT_ID=your_google_client_id.apps.googleusercontent.com
EMAIL_USER=your_gmail@gmail.com
EMAIL_PASS=your_gmail_app_password
FIREBASE_PROJECT_ID=your_firebase_project_id
FIREBASE_PRIVATE_KEY=your_firebase_private_key
FIREBASE_CLIENT_EMAIL=your_firebase_client_email

*/

module.exports = { /* Server Structure Documentation */ };

// ═══════════════════════════════════════════════════════════════════════════════════
// 📚 QUICK NAVIGATION & INDEX
// ═══════════════════════════════════════════════════════════════════════════════════

/*

🎯 FIND WHAT YOU NEED:

1️⃣ STARTING OUT?
   → See ROOT FILE: index.js for the main entry point and route setup

2️⃣ ADDING NEW ENDPOINTS?
   → Check API ENDPOINTS QUICK REFERENCE section for existing patterns
   → Look at routes/ folder for similar implementations

3️⃣ MODIFYING DATABASE?
   → See MONGODB COLLECTIONS SCHEMA section
   → Check models/ folder for schema definitions

4️⃣ UNDERSTANDING DATA FLOW?
   → Read DATA FLOW DIAGRAMS section for step-by-step processes
   → User Registration, Chat, Partner Invitations, etc.

5️⃣ REAL-TIME CHAT FEATURES?
   → See routes/chat.js documentation for WebSocket implementation
   → See routes/chatApi.js for REST API history endpoints

6️⃣ USER AUTHENTICATION?
   → Check routes/auth.js documentation
   → Includes OTP, Email/Password, and Google OAuth

7️⃣ LOCATION SHARING?
   → See routes/location.js for real-time location & named locations
   → Check privacy.js for access control settings

8️⃣ FILE UPLOADS?
   → See routes/uploads.js for profile, cover, and wallpaper uploads
   → Handles FormData multipart uploads with multer

9️⃣ ENVIRONMENT SETUP?
   → Check ENVIRONMENT VARIABLES REQUIRED section
   → Create .env file with required variables

🔟 PHOTO ALBUMS?
   → See routes/albums.js for album and image management
   → Uses Firebase Storage for image files

1️⃣1️⃣ SCHEDULED LETTERS?
   → See routes/kindredMail.js for time-delayed message delivery
   → Integrates Firebase Cloud Messaging (FCM) for notifications

🔢 SHARED CALENDAR & EVENTS?
   → See routes/events.js for event/task management
   → Automatic FCM reminders when events are near (24-hour window)

🔢 DEPLOYMENT?
   → Ensure MongoDB URI is correct
   → Set NODE_ENV=production if deployed
   → Configure email service for OTP and invitations
   → Initialize Firebase Admin SDK for albums and letters

═════════════════════════════════════════════════════════════════════════════════════

FILE PURPOSES AT A GLANCE:

models/
  ├── User.js            → User profiles, auth data, preferences, location
  ├── Message.js         → Chat messages, conversation threading
  ├── Otp.js            → Temporary OTP storage for email verification
  ├── Invite.js         → Partner invitation tokens and expiration
  ├── NamedLocation.js  → Saved location names (Home, Work, etc.)
  ├── Album.js          → Shared photo albums for partnerships
  ├── Image.js          → Images within albums with metadata
  └── KindredMail.js    → Scheduled letters with delayed delivery

routes/
  ├── auth.js           → Registration, login, Google OAuth, OTP flow
  ├── chat.js           → WebSocket server, real-time messaging, streaks
  ├── chatApi.js        → REST endpoints for chat history
  ├── partners.js       → Invitations, acceptance, blocking
  ├── users.js          → Profile get/update, account deletion
  ├── uploads.js        → Profile picture, cover photo, wallpaper uploads
  ├── appearance.js     → Theme and background settings
  ├── location.js       → Location updates, partner tracking, named locations
  ├── privacy.js        → Privacy settings for location access control
  ├── interactions.js   → User interactions (hugs, gestures) via WebSocket
  ├── albums.js         → Photo album management with Firebase storage
  └── kindredMail.js    → Scheduled letter delivery and inbox management

utils/
  └── dataCleaner.js    → Data cleaning and validation utilities

═════════════════════════════════════════════════════════════════════════════════════

KEY CONCEPTS:

CONVERSATION ID:
  - Formula: [senderId, receiverId].sort().join('_')
  - Same for both participants (ensures unique conversation)
  - Used to fetch message history

STREAKS:
  - Incremented when partners message on consecutive days
  - Reset if no message on a day
  - Visible in user profile

PRIVACY SETTINGS:
  - Control whether partner can see location
  - Choose between approximate or precise location
  - Set access duration (indefinite or timed)

NAMED LOCATIONS:
  - User-defined location names (Home, Work, Cafe, etc.)
  - Tied to partner and specific coordinates
  - Prevents duplicate locations with same coordinates

PARTNERSHIP:
  - Two users linked via partnerId field
  - One-to-one relationship only
  - Required for most features to work

PARTNERSHIP ID (Albums):
  - Formula: [userId, partnerId].sort().join('_')
  - Ensures both partners access same albums
  - Consistent regardless of creation order

SCHEDULED LETTERS (KindredMail):
  - Status flow: scheduled → delivered → read
  - Letters locked until delivery time
  - Auto-updates status via MongoDB pre-find hook
  - Uses Firebase Cloud Messaging for notifications

SHARED CALENDAR (Events):
  - Events and Tasks visible to both partners
  - Automatic FCM reminders 24 hours before event
  - Task status tracking (To Do / Done)
  - Notifications sent when event is created or status changes
  - Sorted by date and time for easy viewing

═════════════════════════════════════════════════════════════════════════════════════
*/
