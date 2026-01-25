const express = require('express');
const router = express.Router();
const Message = require('../models/Message');

// @route   GET /api/chat/history/:userId1/:userId2
// @desc    Get the chat history between two users
// in routes/chatapi.js

router.get('/history/:userId1/:userId2', async (req, res) => {
    try {
        const { userId1, userId2 } = req.params;

        // Create a consistent ID to find the conversation
        const conversationId = [userId1, userId2].sort().join('_');

        // ---- START DEBUG LOGGING ----
        console.log(`Searching for conversation with ID: "${conversationId}"`);
        // ---- END DEBUG LOGGING ----

        const messages = await Message.find({ conversationId }).sort({ timestamp: 'asc' });

        // ---- START DEBUG LOGGING ----
        console.log(`Found ${messages.length} messages.`);
        // ---- END DEBUG LOGGING ----

        res.json(messages);
    } catch (err) {
        console.error("Error fetching chat history:", err);
        res.status(500).send('Server Error');
    }
});

module.exports = router;