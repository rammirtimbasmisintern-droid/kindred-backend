const express = require('express');
const router = express.Router();
const admin = require('firebase-admin');
const User = require('../models/User');
const { sendMessageToUser } = require('../routes/chat'); // For the in-app animation

// A map to hold the details for each interaction type
const interactionDetails = {
    'Hug': { message: 'sent you a hug! 🤗', type: 'HUG' },
    'Kiss': { message: 'sent you a kiss! 😘', type: 'KISS' },
    'Poke': { message: 'poked you! 👉', type: 'POKE' },
    'Notice Me!': { message: 'wants your attention! 👀', type: 'NOTICE_ME' }
    // Add other interactions here in the future
};

// @route   POST /interactions/send
// @desc    Send a dynamic interaction event and push notification
router.post('/send', async (req, res) => {
    const { senderId, recipientId, type } = req.body;

    if (!senderId || !recipientId || !type) {
        return res.status(400).json({ error: 'Sender ID, recipient ID, and interaction type are required.' });
    }

    const details = interactionDetails[type];
    if (!details) {
        return res.status(400).json({ error: 'Invalid interaction type.' });
    }

    try {
        const sender = await User.findById(senderId);
        const recipient = await User.findById(recipientId);

        if (!sender || !recipient) {
            return res.status(404).json({ error: 'User not found.' });
        }

        // --- DYNAMIC PUSH NOTIFICATION LOGIC ---
        if (recipient.fcmToken) {
            const message = {
                notification: {
                    title: 'Kindred',
                    body: `${sender.name} ${details.message}` // Use the dynamic message
                },
                token: recipient.fcmToken,
                // You can also send the type in the data payload if the app needs it
                data: {
                    interactionType: details.type
                }
            };

            admin.messaging().send(message)
                .then(response => {
                    console.log('Successfully sent notification:', response);
                })
                .catch(error => {
                    console.error('Error sending notification:', error);
                });
        }

        // --- DYNAMIC REAL-TIME IN-APP ANIMATION ---
        sendMessageToUser(recipientId, {
            type: details.type, // Use the dynamic type
            from: sender.name,
            timestamp: new Date().toISOString()
        });
        
        res.status(200).json({ message: 'Interaction sent successfully!' });

    } catch (err) {
        console.error('Interaction error:', err);
        res.status(500).send('Server Error');
    }
});

module.exports = router;