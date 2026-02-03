const express = require("express");
const router = express.Router();
const User = require("../models/User");
const Message = require("../models/Message");
const Invite = require("../models/Invite");
const bcrypt = require("bcryptjs");
const { sendSystemUpdate } = require("../routes/chat");
const { cleanUserObject } = require('../utils/dataCleaner');


router.get("/:id", async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("-password"); 

    if (!user) {
      return res.status(404).json({ msg: "User not found" });
    }

    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    if (user.myDay && user.myDay.length > 0) {
      user.myDay = user.myDay.filter(
        (story) => story.createdAt > twentyFourHoursAgo,
      );
    }

    if (Array.isArray(user.coverPhoto)) {
      user.coverPhoto =
        user.coverPhoto.length > 0
          ? user.coverPhoto[user.coverPhoto.length - 1]
          : null;
    }

    res.json(cleanUserObject(user));
  } catch (err) {
    console.error(err.message);
    if (err.kind === "ObjectId") {
      return res.status(404).json({ msg: "User not found" });
    }
    res.status(500).send("Server Error");
  }
});

router.put("/profile", async (req, res) => {
  const {
    userId,
    birthday,
    mood,
    interests,
    anniversary,
    picture, 
    coverPhoto, 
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

    if (birthday !== undefined) user.birthday = birthday;
    if (mood !== undefined) user.mood = mood;
    if (interests !== undefined) user.interests = interests;
    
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

    if (user.partnerId) {
      await User.updateOne(
        { _id: user.partnerId },
        { $set: { partnerId: null } },
      );
    }

    const conversationIdPart = user._id.toString();
    await Message.deleteMany({
      conversationId: { $regex: conversationIdPart },
    });

    await Invite.deleteMany({
      $or: [{ inviterId: user._id }, { inviteeEmail: user.email }],
    });
    await User.deleteOne({ _id: user._id });

    res
      .status(200)
      .json({ message: "Your account has been permanently deleted." });
  } catch (err) {
    console.error("Delete account error:", err);
    res.status(500).send("Server Error");
  }
});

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

    if (user.partnerId) {
      sendSystemUpdate(user.partnerId.toString(), {
        type: "LOCATION_PRIVACY_UPDATED",
        payload: {
          partnerId: user._id,
          enabled: user.privacySettings.partnerLocationAccessEnabled,
        },
      });
    }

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


router.post("/fcm-token", async (req, res) => {
  const { userId, token } = req.body;

  if (!userId || !token) {
    return res.status(400).json({ error: "User ID and FCM token are required." });
  }

  try {
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { $set: { fcmToken: token } }, 
      { new: true }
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
