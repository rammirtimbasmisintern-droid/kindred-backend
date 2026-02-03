const express = require('express');
const router = express.Router();
const Message = require('../models/Message');

// @route   GET /api/chat/history/:userId1/:userId2
// @desc    get the chat history between two users
router.get('/history/:userId1/:userId2', async (req, res) => {
    try {
        const { userId1, userId2 } = req.params;
        const conversationId = [userId1, userId2].sort().join('_');

        const messages = await Message.find({ conversationId }).sort({ timestamp: 'asc' });

        res.json(messages);
    } catch (err) {
        console.error("Error fetching chat history:", err);
        res.status(500).send('Server Error');
    }
});

module.exports = router;