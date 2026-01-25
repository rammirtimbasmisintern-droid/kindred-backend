const express = require('express');
const router = express.Router();
const User = require('../models/User');
const mongoose = require('mongoose');

// Middleware to protect the route
const requireAuth = (req, res, next) => {
    // This is a placeholder for your actual authentication middleware
    // You should replace this with your JWT verification logic
    if (!req.headers.authorization) {
        return res.status(401).send('Unauthorized');
    }
    next();
};

// PUT /privacy/settings
// Update privacy settings for a user
router.put('/settings', requireAuth, async (req, res) => {
    const { userId, partnerLocationAccessEnabled, locationPrecision, accessDuration } = req.body;

    if (!userId) {
        return res.status(400).json({ message: 'User ID is required.' });
    }

    if (!mongoose.Types.ObjectId.isValid(userId)) {
        return res.status(400).json({ message: 'Invalid User ID.' });
    }

    try {
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ message: 'User not found.' });
        }

        const updates = {};
        if (partnerLocationAccessEnabled !== undefined) {
            updates['privacySettings.partnerLocationAccessEnabled'] = partnerLocationAccessEnabled;
        }
        if (locationPrecision) {
            updates['privacySettings.locationPrecision'] = locationPrecision;
        }
        if (accessDuration) {
            updates['privacySettings.accessDuration'] = accessDuration;
        }

        const updatedUser = await User.findByIdAndUpdate(
            userId,
            { $set: updates },
            { new: true, runValidators: true }
        ).select('-password');

        res.status(200).json(updatedUser);
    } catch (error) {
        console.error('Error updating privacy settings:', error);
        res.status(500).json({ message: 'An error occurred while updating privacy settings.' });
    }
});

module.exports = router;