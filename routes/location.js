const express = require('express');
const router = express.Router();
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
// --- REVISED AND MORE FLEXIBLE IMPLEMENTATION ---
router.put('/name/:locationId', async (req, res) => {
    const { locationId } = req.params;
    const { name, isGeofenceEnabled, geofenceRadius } = req.body;

    // Build the update object dynamically based on the provided fields
    const updateFields = {};
    if (name) {
        updateFields.name = name;
    }
    if (isGeofenceEnabled !== undefined) { // Check for undefined to allow setting it to `false`
        updateFields.isGeofenceEnabled = isGeofenceEnabled;
    }
    if (geofenceRadius) {
        updateFields.geofenceRadius = geofenceRadius;
    }

    // Check if there's anything to update
    if (Object.keys(updateFields).length === 0) {
        return res.status(400).json({ message: 'No valid fields provided for update.' });
    }

    try {
        const updatedLocation = await NamedLocation.findByIdAndUpdate(
            locationId,
            { $set: updateFields },
            { new: true } // Return the updated document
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



module.exports = router;