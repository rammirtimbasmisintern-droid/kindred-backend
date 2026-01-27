const express = require("express");
const router = express.Router();
const User = require("../models/User");
const Message = require("../models/Message");
const Invite = require("../models/Invite");
const bcrypt = require("bcryptjs");
const { sendSystemUpdate } = require("../routes/chat");
const { cleanUserObject } = require('../utils/dataCleaner');


// @route   GET /users/:id// @desc    Get a user's public profile by their ID
// @access  Private (or public, depending on your security model)
router.get("/:id", async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("-password"); // Exclude the password hash

    if (!user) {
      return res.status(404).json({ msg: "User not found" });
    }

    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    if (user.myDay && user.myDay.length > 0) {
      user.myDay = user.myDay.filter(
        (story) => story.createdAt > twentyFourHoursAgo,
      );
    }

    // FIX 2: Defend against bad data in coverPhoto.
    // If coverPhoto is an array (from old buggy code), take the last item as the
    // intended string value. This makes the API resilient.
    if (Array.isArray(user.coverPhoto)) {
      user.coverPhoto =
        user.coverPhoto.length > 0
          ? user.coverPhoto[user.coverPhoto.length - 1]
          : null;
    }

    res.json(cleanUserObject(user));
  } catch (err) {
    console.error(err.message);
    // If the ID format is invalid
    if (err.kind === "ObjectId") {
      return res.status(404).json({ msg: "User not found" });
    }
    res.status(500).send("Server Error");
  }
});

// @route   PUT /users/profile
// @desc    Update a user's own profile details
router.put("/profile", async (req, res) => {
  // Destructure all the fields from the request body
  const {
    userId,
    birthday,
    mood,
    interests,
    anniversary,
    picture, // <-- Add this
    coverPhoto, // <-- Add this
  } = req.body;

  if (!userId) {
    return res
      .status(400)
      .json({ error: "User ID is required to update a profile." });
  }

  try {
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    // Conditionally update fields only if they are provided in the request
    if (birthday !== undefined) user.birthday = birthday;
    if (mood !== undefined) user.mood = mood;
    if (interests !== undefined) user.interests = interests;
    
    // Add these checks for picture and coverPhoto
    if (picture !== undefined) user.picture = picture;
    if (coverPhoto !== undefined) user.coverPhoto = coverPhoto;

    if (anniversary !== undefined) {
      user.anniversary = anniversary;
      
      if (user.partnerId) {
        await User.updateOne(
          { _id: user.partnerId },
          { $set: { anniversary: anniversary } }
        );
      }
    }

    const updatedUser = await user.save();

    res.json(cleanUserObject(updatedUser));
  } catch (err) {
    console.error("Update profile error:", err);
    res.status(500).send("Server Error");
  }
});

// @route   POST /users/delete
// @desc    Permanently delete a user account and all associated data
router.post("/delete", async (req, res) => {
  const { userId, password } = req.body;

  if (!userId) {
    return res.status(400).json({ error: "User ID is required." });
  }

  try {
    const user = await User.findById(userId);
    if (!user) {
      return res
        .status(404)
        .json({ error: "Your user account was not found." });
    }

    // --- PASSWORD VALIDATION ---
    // Only verify password if the user actually has one (i.e., not a Google user)
    if (user.password) {
      if (!password) {
        return res
          .status(400)
          .json({ error: "Your password is required to continue." });
      }
      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) {
        return res.status(400).json({ error: "Incorrect password." });
      }
    }

    // --- CASCADE DELETE LOGIC ---

    // 1. Unlink partner
    if (user.partnerId) {
      await User.updateOne(
        { _id: user.partnerId },
        { $set: { partnerId: null } },
      );
    }

    // 2. Delete all chat messages involving the user
    const conversationIdPart = user._id.toString();
    await Message.deleteMany({
      conversationId: { $regex: conversationIdPart },
    });

    // 3. Delete all invites sent by or to the user
    await Invite.deleteMany({
      $or: [{ inviterId: user._id }, { inviteeEmail: user.email }],
    });

    // 4. Delete the user themselves
    await User.deleteOne({ _id: user._id });

    res
      .status(200)
      .json({ message: "Your account has been permanently deleted." });
  } catch (err) {
    console.error("Delete account error:", err);
    res.status(500).send("Server Error");
  }
});

// PUT /users/privacy
router.put("/privacy", async (req, res) => {
  const { userId, settings } = req.body;

  if (!userId || !settings) {
    return res
      .status(400)
      .json({ message: "Missing userId or settings payload." });
  }

  try {
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const { partnerLocationAccessEnabled, locationPrecision, accessDuration } =
      settings;

    if (typeof partnerLocationAccessEnabled === "boolean") {
      user.privacySettings.partnerLocationAccessEnabled =
        partnerLocationAccessEnabled;
    }
    if (["approximate", "precise"].includes(locationPrecision)) {
      user.privacySettings.locationPrecision = locationPrecision;
    }
    if (["indefinite", "timed"].includes(accessDuration)) {
      user.privacySettings.accessDuration = accessDuration;
    }

    const updatedUser = await user.save();

    // --- REAL-TIME UPDATE LOGIC ---
    // If the user has a partner, send them a WebSocket message.
    if (user.partnerId) {
      sendSystemUpdate(user.partnerId.toString(), {
        type: "LOCATION_PRIVACY_UPDATED",
        payload: {
          partnerId: user._id, // Let them know who made the change
          enabled: user.privacySettings.partnerLocationAccessEnabled,
        },
      });
    }
    // --- END REAL-TIME UPDATE ---

    res.status(200).json({
      message: "Privacy settings updated successfully.",
      user: updatedUser,
    });
  } catch (error) {
    console.error("Error updating privacy settings:", error);
    res
      .status(500)
      .json({ message: "Server error while updating privacy settings." });
  }
});


// @route   POST /users/fcm-token
// @desc    Update or register the FCM device token for a user
// @access  Private (should be protected by authentication in a real app)
router.post("/fcm-token", async (req, res) => {
  const { userId, token } = req.body;

  // Basic validation
  if (!userId || !token) {
    return res.status(400).json({ error: "User ID and FCM token are required." });
  }

  try {
    // Find the user by their ID and update their fcmToken field
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { $set: { fcmToken: token } }, // Use $set to update the specific field
      { new: true } // This option returns the modified document
    );

    if (!updatedUser) {
      return res.status(404).json({ error: "User not found." });
    }

    res.status(200).json({ message: "FCM token registered successfully." });

  } catch (err) {
    console.error("Error updating FCM token:", err);
    res.status(500).send("Server Error: Could not update FCM token.");
  }
});


module.exports = router;
