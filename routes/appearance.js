// routes/appearance.js
const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Message = require('../models/Message'); // <--1. IMPORT THE MESSAGE MODEL

// @route   PUT /appearance/settings
// @desc    Update appearance settings and create announcement
router.put('/settings', async (req, res) => {
    const { userId, themeName, chatBackground } = req.body;

    if (!userId) {
        return res.status(400).json({ error: 'User ID is required.' });
    }

    try {
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ error: 'User not found.' });
        }

        const updateData = {};
        if (themeName) updateData.themeName = themeName;
        if (chatBackground !== undefined) updateData.chatBackground = chatBackground;

        await User.updateOne({ _id: userId }, { $set: updateData });

        let announcementText = `${user.name} updated the theme to ${themeName || 'the default'}.`;
        if (chatBackground) {
            const bgType = chatBackground.startsWith('#') ? 'a new color' : 'a new photo';
            announcementText = `${user.name} changed the chat background to ${bgType}.`;
        }

        if (user.partnerId) {
            await User.updateOne({ _id: user.partnerId }, { $set: updateData });

            // --- 2. CREATE THE SYSTEM MESSAGE ---
            const conversationId = [userId, user.partnerId].sort().join('_');
            const systemMessage = new Message({
                conversationId: conversationId,
                senderId: userId, // The user who made the change
                receiverId: user.partnerId, // The other user
                text: announcementText,
                messageType: 'system' // Mark as a system message
            });
            await systemMessage.save();
            // ------------------------------------
        }
        
        const updatedUser = await User.findById(userId);
        res.status(200).json(updatedUser);

    } catch (err) {
        console.error("Update appearance error:", err);
        res.status(500).send('Server Error');
    }
});

module.exports = router;