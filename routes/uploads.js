const express = require("express");
const router = express.Router();

const User = require("../models/User");

router.post("/cover", async (req, res) => {
  const { userId, imageUrl } = req.body;

  if (!userId || !imageUrl) {
    return res
      .status(400)
      .json({ error: "User ID and new image URL are required." });
  }

  try {
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { coverPhoto: imageUrl },
      { new: true },
    );
    if (!updatedUser) {
      return res.status(404).json({ error: "User not found." });
    }
    res.json(updatedUser);
  } catch (err) {
    console.error("Error updating cover photo:", err);
    res.status(500).send("Server Error");
  }
});

router.post("/profile", async (req, res) => {
  const { userId, imageUrl } = req.body;

  if (!userId || !imageUrl) {
    return res
      .status(400)
      .json({ error: "User ID and new image URL are required." });
  }

  try {
    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { picture: imageUrl },
      { new: true },
    );
    if (!updatedUser) {
      return res.status(404).json({ error: "User not found." });
    }
    res.json(updatedUser);
  } catch (err) {
    console.error("Error updating profile picture:", err);
    res.status(500).send("Server Error");
  }
});

router.post("/chat-wallpaper", async (req, res) => {
  const { userId, imageUrl } = req.body;

  if (!userId || !imageUrl) {
    return res
      .status(400)
      .json({ error: "User ID and new image URL are required." });
  }

  try {
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    user.chatBackground = imageUrl;
    if (user.partnerId) {
      await User.findByIdAndUpdate(user.partnerId, {
        chatBackground: imageUrl,
      });
    }

    const updatedUser = await user.save();
    res.json(updatedUser);
  } catch (err) {
    console.error("Error updating chat wallpaper:", err);
    res.status(500).send("Server Error");
  }
});

router.post("/my-day", async (req, res) => {
  const { userId, imageUrl } = req.body;

  if (!userId || !imageUrl) {
    return res
      .status(400)
      .json({ error: "User ID and new image URL are required." });
  }

  try {
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ error: "User not found." });
    }

    const newStory = {
      imageUrl: imageUrl,
      createdAt: new Date(),
    };
    user.myDay.push(newStory);
    const updatedUser = await user.save();

    res.json(updatedUser);
  } catch (err) {
    console.error("Error adding My Day story:", err);
    res.status(500).send("Server Error");
  }
});

module.exports = router;
