const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const admin = require('firebase-admin');
const User = require('../models/User');
const KindredMail = require('../models/KindredMail');

// Schedule a new letter
router.post('/schedule', async (req, res) => {
    const { senderId, subject, message, deliveryDateTime } = req.body;

    if (!senderId || !subject || !message || !deliveryDateTime) {
        return res.status(400).json({ message: 'All fields are required.' });
    }

    try {
        const sender = await User.findById(senderId);
        if (!sender || !sender.partnerId) {
            return res.status(404).json({ message: 'Sender not found or has no partner.' });
        }

        const newMail = new KindredMail({
            senderId,
            receiverId: sender.partnerId,
            subject,
            message,
            deliveryDateTime
        });

        const savedMail = await newMail.save();
        
        // Send FCM notification to recipient
        const recipient = await User.findById(sender.partnerId);
        if (recipient && recipient.fcmToken) {
            const scheduledDate = new Date(deliveryDateTime).toLocaleDateString();
            const fcmMessage = {
                notification: {
                    title: 'Kindred Letter Scheduled',
                    body: `${sender.name} scheduled a letter for ${scheduledDate}`,
                },
                token: recipient.fcmToken,
                data: {
                    letterId: savedMail._id.toString(),
                    senderId: senderId,
                    subject: subject,
                },
                android: {
                    priority: 'high',
                    notification: {
                        sound: 'default',
                        channelId: 'default',
                    },
                },
                apns: {
                    headers: {
                        'apns-priority': '10',
                    },
                    payload: {
                        aps: {
                            sound: 'default',
                            'content-available': 1,
                        },
                    },
                },
            };
            admin
                .messaging()
                .send(fcmMessage)
                .then((response) => {
                    console.log('Successfully sent letter scheduled notification:', response);
                })
                .catch((error) => {
                    console.error('Error sending letter scheduled notification:', error);
                });
        }
        
        res.status(201).json(savedMail);

    } catch (error) {
        res.status(500).json({ message: 'Server error while scheduling letter.', error: error.message });
    }
});

// Get all letters for a user (inbox)
router.get('/inbox/:userId', async (req, res) => {
    try {
        const letters = await KindredMail.find({ receiverId: req.params.userId }).sort({ deliveryDateTime: -1 });
        
        // Redact content of scheduled letters
        const processedLetters = letters.map(letter => {
            if (letter.status === 'scheduled') {
                return { ...letter.toObject(), subject: 'Locked', message: 'This letter has not arrived yet.' };
            }
            return letter;
        });

        res.status(200).json(processedLetters);
    } catch (error) {
        res.status(500).json({ message: 'Server error while fetching inbox.', error: error.message });
    }
});

// Mark a letter as read
router.put('/mark-as-read/:letterId', async (req, res) => {
    try {
        const letter = await KindredMail.findById(req.params.letterId);
        if (!letter) {
            return res.status(404).json({ message: 'Letter not found.' });
        }

        if (letter.status === 'read') {
            return res.status(200).json(letter); // Already read, no change needed
        }

        letter.status = 'read';
        letter.openedAt = new Date();
        const updatedLetter = await letter.save();
        
        res.status(200).json(updatedLetter);
    } catch (error) {
        res.status(500).json({ message: 'Server error while marking letter as read.', error: error.message });
    }
});

module.exports = router;