    // routes/events.js
    const express = require('express');
    const router = express.Router();
    const User = require('../models/User');
    const Event = require('../models/Event');

    // GET all events for a partnership
    router.get('/:userId', async (req, res) => {
        try {
            const user = await User.findById(req.params.userId);
            if (!user || !user.partnerId) {
                return res.status(404).json({ message: 'User or partner not found.' });
            }
            const partnershipId = [user._id.toString(), user.partnerId.toString()].sort().join('_');
            const events = await Event.find({ partnershipId }).sort({ date: 1, time: 1 });
            res.status(200).json(events);
        } catch (error) {
            res.status(500).json({ message: 'Error fetching events.', error: error.message });
        }
    });

    // POST a new event
    router.post('/', async (req, res) => {
        const { userId, title, description, date, time } = req.body;
        try {
            const user = await User.findById(userId);
            if (!user || !user.partnerId) {
                return res.status(404).json({ message: 'User or partner not found.' });
            }
            const partnershipId = [user._id.toString(), user.partnerId.toString()].sort().join('_');

            const newEvent = new Event({
                partnershipId,
                title,
                description,
                date,
                time,
                addedBy: {
                    _id: user._id,
                    name: user.name
                }
            });
            await newEvent.save();
            res.status(201).json(newEvent);
        } catch (error) {
            res.status(500).json({ message: 'Error creating event.', error: error.message });
        }
    });

    module.exports = router;
    