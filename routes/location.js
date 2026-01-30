const express = require('express');
const router = express.Router();
const admin = require('firebase-admin'); // Import Firebase Admin to send notifications
const User = require('../models/User');
const NamedLocation = require('../models/NamedLocation');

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

// --- NEW ENDPOINT ---
// POST /location/geofence
// Handles geofence transition events from the mobile app and sends notifications.
router.post('/geofence', async (req, res) => {
    // The mobile app sends GeofenceTransitionRequest -> { geofenceId, transition }
    const { geofenceId, transition } = req.body;

    if (!geofenceId || !transition || !['ENTER', 'EXIT'].includes(transition)) {
        return res.status(400).json({ message: 'Invalid request: requires geofenceId and a valid transition (ENTER/EXIT).' });
    }

    try {
        // 1. Find the named location from the geofence ID
        const namedLocation = await NamedLocation.findById(geofenceId);
        if (!namedLocation) {
            return res.status(404).json({ message: 'Named location not found.' });
        }

        // 2. Find the user who triggered the event and their partner
        const user = await User.findById(namedLocation.userId);
        const partner = await User.findById(namedLocation.partnerId);

        if (!user || !partner) {
            console.log(`User or partner not found for geofenceId: ${geofenceId}. Cannot send notification.`);
            // Return 200 OK to prevent the client from retrying a non-recoverable error.
            return res.status(200).json({ message: 'User/partner for this location no longer exist.' });
        }

        // 3. Construct the notification message
        const transitionVerb = transition === 'ENTER' ? 'arrived at' : 'left';
        const notificationTitle = 'Location Update';
        const notificationBody = `${user.name} has ${transitionVerb} ${namedLocation.name}.`;

        // 4. Gather the FCM tokens for both users
        const tokens = [user.fcmToken, partner.fcmToken].filter(Boolean); // .filter(Boolean) removes null/undefined tokens

        if (tokens.length === 0) {
            console.log(`No FCM tokens found for users ${user._id} and ${partner._id}.`);
            return res.status(200).json({ message: 'Geofence event received, but no devices to notify.' });
        }

        // 5. Define the payload for FCM
        // The Android app's MyFirebaseMessagingService expects a "data" payload
        const payload = {
            data: {
                title: notificationTitle,
                body: notificationBody,
                // You can add more custom data if the app needs it
                type: 'location_alert',
                geofenceId: geofenceId,
                transition: transition
            }
        };

        // 6. Send the notifications using the Admin SDK
        // Prefer `sendMulticast`; fallback to `sendAll` when not available in this environment
        let response;
        try {
            if (typeof admin.messaging().sendMulticast === 'function') {
                const message = { tokens: tokens, data: payload.data };
                response = await admin.messaging().sendMulticast(message);
                console.log('Geofence notification results (multicast):', {
                    successCount: response.successCount,
                    failureCount: response.failureCount
                });

                // Log individual failures for debugging
                if (response.failureCount > 0) {
                    response.responses.forEach((resp, idx) => {
                        if (!resp.success) {
                            console.error(`Failed to send to token ${tokens[idx]}:`, resp.error);
                        }
                    });
                }
            } else {
                // Fallback for environments where sendMulticast is unavailable
                const messages = tokens.map(t => ({ token: t, data: payload.data }));
                response = await admin.messaging().sendAll(messages);
                console.log('Geofence notification results (sendAll):', {
                    successCount: response.successCount,
                    failureCount: response.failureCount
                });

                if (response.failureCount > 0) {
                    response.responses.forEach((resp, idx) => {
                        if (!resp.success) {
                            console.error(`Failed to send to token ${messages[idx].token}:`, resp.error);
                        }
                    });
                }
            }
        } catch (fcmErr) {
            console.error('FCM send error (multicast/sendAll):', fcmErr);
            throw fcmErr; // Let the outer catch handle the response
        }

        res.status(200).json({ message: 'Geofence notification processed.', successCount: response.successCount, failureCount: response.failureCount });

    } catch (error) {
        console.error('Error processing geofence event:', error);
        res.status(500).json({ message: 'Server error processing geofence event.' });
    }
});


module.exports = router;