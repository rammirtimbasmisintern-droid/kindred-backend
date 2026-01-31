const express = require('express');
const router = express.Router();
const admin = require('firebase-admin'); // Import Firebase Admin to send notifications
const User = require('../models/User');
const NamedLocation = require('../models/NamedLocation');
const GeofenceHistory = require('../models/GeofenceHistory');

// PUT /location/update
// Updates the current user's location coordinates.
router.put('/update', async (req, res) => {
    const { userId, latitude, longitude } = req.body;

    if (!userId || latitude === undefined || longitude === undefined) {
        return res.status(400).json({ message: 'Missing required fields: userId, latitude, or longitude.' });
    }

    try {
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ message: 'User not found.' });
        }

        // SERVER-SIDE PRIVACY CHECK
        if (!user.privacySettings.partnerLocationAccessEnabled) {
            return res.status(200).json({
                message: 'Location update received but not stored due to privacy settings.',
                location: user.location
            });
        }

        user.location = {
            latitude,
            longitude,
            lastUpdated: new Date()
        };

        await user.save();

        res.status(200).json({
            message: 'Location updated successfully.',
            location: user.location
        });

    } catch (error) {
        console.error('Error updating location:', error);
        res.status(500).json({ message: 'Server error while updating location.' });
    }
});


// GET /location/partner/:userId
// The single, correct implementation for fetching partner and named locations.
router.get('/partner/:userId', async (req, res) => {
    const { userId } = req.params;

    try {
        const user = await User.findById(userId).select('partnerId');
        if (!user || !user.partnerId) {
            return res.status(404).json({ message: 'User or partner not found.' });
        }

        const partner = await User.findById(user.partnerId)
            .select('name picture location privacySettings');

        if (!partner) {
            return res.status(404).json({ message: 'Partner data could not be found.' });
        }

        // --- All Logic Combined ---
        const canShareLocation = partner.privacySettings.partnerLocationAccessEnabled;

        // Fetch named locations for both users from the database.
        const myNamedLocations = await NamedLocation.find({ userId: user._id, partnerId: partner._id });

        // Only fetch partner's named locations if they are sharing their location
        const partnerNamedLocations = canShareLocation
            ? await NamedLocation.find({ userId: partner._id, partnerId: user._id })
            : [];

        const response = {
            partner: {
                _id: partner._id,
                name: partner.name,
                picture: partner.picture,
                location: canShareLocation ? partner.location : null,
            },
            isLocationSharingEnabled: canShareLocation,
            myNamedLocations: myNamedLocations, // <-- Correctly fetched data
            partnerNamedLocations: partnerNamedLocations // <-- Correctly fetched data
        };

        res.status(200).json(response);

    } catch (error) {
        console.error('Error fetching partner location:', error);
        res.status(500).json({ message: 'Server error fetching partner location.' });
    }
});


// POST /location/name
router.post('/name', async (req, res) => {
    const { userId, partnerId, name, latitude, longitude } = req.body;
    if (!userId || !partnerId || !name || latitude === undefined || longitude === undefined) {
        return res.status(400).json({ message: 'Missing required fields' });
    }

    try {
        const newNamedLocation = new NamedLocation({ userId, partnerId, name, latitude, longitude });
        await newNamedLocation.save();
        res.status(201).json(newNamedLocation);
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ message: 'This location has already been named.' });
        }
        console.error('Error creating named location:', error);
        res.status(500).json({ message: 'Server error creating named location' });
    }
});

// DELETE /location/name/:locationId
router.delete('/name/:locationId', async (req, res) => {
    const { locationId } = req.params;
    try {
        const result = await NamedLocation.findByIdAndDelete(locationId);
        if (!result) {
            return res.status(404).json({ message: 'Named location not found' });
        }
        res.status(200).json({ message: 'Named location deleted successfully' });
    } catch (error) {
        console.error('Error deleting named location:', error);
        res.status(500).json({ message: 'Server error deleting named location' });
    }
});

// PUT /location/name/:locationId
router.put('/name/:locationId', async (req, res) => {
    const { locationId } = req.params;
    const { name } = req.body;

    if (!name) {
        return res.status(400).json({ message: 'Missing required field: name' });
    }

    try {
        const updatedLocation = await NamedLocation.findByIdAndUpdate(
            locationId,
            { $set: { name: name } },
            { new: true }
        );

        if (!updatedLocation) {
            return res.status(404).json({ message: 'Named location not found' });
        }
        res.status(200).json(updatedLocation);
    } catch (error) {
        console.error('Error updating named location:', error);
        res.status(500).json({ message: 'Server error updating named location' });
    }
});

// --- UPDATED ENDPOINT ---
// POST /location/geofence
router.post('/geofence', async (req, res) => {
    const { geofenceId, transition } = req.body;

    if (!geofenceId || !transition || !['ENTER', 'EXIT'].includes(transition)) {
        return res.status(400).json({ message: 'Invalid request: requires geofenceId and a valid transition (ENTER/EXIT).' });
    }

    try {
        const namedLocation = await NamedLocation.findById(geofenceId);
        if (!namedLocation) {
            console.log(`Geofence event for unknown location ID: ${geofenceId}`);
            return res.status(404).json({ message: 'Named location not found.' });
        }

        const user = await User.findById(namedLocation.userId);
        const partner = await User.findById(namedLocation.partnerId);

        if (!user || !partner) {
            console.log(`User or partner not found for geofenceId: ${geofenceId}.`);
            return res.status(200).json({ message: 'User/partner for this location no longer exist.' });
        }

        // --- Save the history event with logging ---
        console.log(`Attempting to save history for user ${user._id} at location ${namedLocation.name}`);
        const historyEvent = new GeofenceHistory({
            userId: user._id,
            partnerId: partner._id,
            namedLocationId: namedLocation._id,
            transition: transition
        });
        const savedEvent = await historyEvent.save();
        console.log('Successfully saved history event:', savedEvent._id);
        // --- End of new code ---

        const transitionVerb = transition === 'ENTER' ? 'arrived at' : 'left';
        const notificationTitle = 'Location Update';
        const notificationBody = `${user.name} has ${transitionVerb} ${namedLocation.name}.`;

        const tokens = [user.fcmToken, partner.fcmToken].filter(Boolean);

        if (tokens.length > 0) {
            const message = {
                data: {
                    title: notificationTitle,
                    body: notificationBody,
                    type: 'location_alert',
                    geofenceId: geofenceId,
                    transition: transition
                },
                tokens: tokens,
            };
            await admin.messaging().sendEachForMulticast(message);
        }

        res.status(200).json({ message: 'Geofence notification processed and history saved.' });

    } catch (error) {
        console.error('Error in /geofence endpoint. The error could be during history save or notification send.', error);
        res.status(500).json({ message: 'Server error processing geofence event.' });
    }
});


// GET /location/history/:userId
router.get('/history/:userId', async (req, res) => {
    const { userId } = req.params;
    const limit = parseInt(req.query.limit) || 20;
    const page = parseInt(req.query.page) || 1;

    try {
        const user = await User.findById(userId).select('partnerId');
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }
        const partnerId = user.partnerId;

        const historyEvents = await GeofenceHistory.find({
            $or: [
                { userId: userId, partnerId: partnerId },
                { userId: partnerId, partnerId: userId }
            ]
        })
        .populate('userId', 'name')
        .populate('namedLocationId', 'name')
        .sort({ timestamp: -1 })
        .skip((page - 1) * limit)
        .limit(limit);

        res.status(200).json(historyEvents);

    } catch (error) {
        console.error('Error fetching geofence history:', error);
        res.status(500).json({ message: 'Server error fetching history' });
    }
});




module.exports = router;