    // routes/events.js
const express = require('express');
const router = express.Router();
const cron = require('node-cron');
const admin = require('firebase-admin');
const User = require('../models/User');
const Event = require('../models/Event');

// Track which events have already sent reminders (in-memory cache)
const sentReminders = new Set();

// Helper function to send FCM notification
const sendFCMNotification = async (userId, title, body, data = {}) => {
    try {
        const user = await User.findById(userId);
        if (!user || !user.fcmToken) {
            console.log(`No FCM token for user ${userId}`);
            return;
        }

        const message = {
            notification: {
                title,
                body
            },
            data,
            token: user.fcmToken,
            android: {
                priority: 'high',
                notification: {
                    sound: 'default',
                    channelId: 'default',
                }
            },
            apns: {
                headers: {
                    'apns-priority': '10',
                },
                payload: {
                    aps: {
                        sound: 'default',
                        'content-available': 1,
                    }
                }
            }
        };

        const response = await admin.messaging().send(message);
        console.log('FCM notification sent:', response);
    } catch (error) {
        console.error('Error sending FCM notification:', error);
    }
};

// Helper function to check if event is near (within 24 hours)
const isEventNear = (eventDate, eventTime) => {
    const eventDateTime = new Date(`${eventDate}T${eventTime}:00`);
    const now = new Date();
    const diffMs = eventDateTime - now;
    const diffHours = diffMs / (1000 * 60 * 60);
    
    return diffHours > 0 && diffHours <= 24; // Event is within 24 hours and hasn't passed
};

// Helper function to format time for display
const formatEventTime = (date, time) => {
    const dateObj = new Date(`${date}T${time}:00`);
    return dateObj.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

// Background scheduler - checks every 30 minutes for upcoming events
const startEventReminderScheduler = () => {
    // Run every 30 minutes: "*/30 * * * *"
    cron.schedule('*/30 * * * *', async () => {
        console.log('[Event Scheduler] Checking for upcoming events...');
        
        try {
            const events = await Event.find({ status: 'To Do' });
            
            for (const event of events) {
                // Check if event is near and reminder hasn't been sent yet
                if (isEventNear(event.date, event.time) && !sentReminders.has(event._id.toString())) {
                    const formattedTime = formatEventTime(event.date, event.time);
                    const notificationBody = `${event.title} is coming up at ${formattedTime}`;
                    
                    // Get both partners from the partnership
                    const partnershipId = event.partnershipId;
                    const userIds = partnershipId.split('_');
                    
                    // Send notification to both partners
                    for (const userId of userIds) {
                        await sendFCMNotification(
                            userId,
                            `${event.type} Reminder`,
                            notificationBody,
                            {
                                eventId: event._id.toString(),
                                type: event.type,
                                title: event.title,
                                date: event.date,
                                time: event.time
                            }
                        );
                    }
                    
                    // Mark reminder as sent
                    sentReminders.add(event._id.toString());
                    console.log(`[Event Scheduler] Reminder sent for event: ${event.title}`);
                }
            }
        } catch (error) {
            console.error('[Event Scheduler] Error checking events:', error);
        }
    });
    
    console.log('[Event Scheduler] Started - will check for events every 30 minutes');
};

// Initialize scheduler when module loads
startEventReminderScheduler();

// GET all events for a partnership
router.get('/:userId', async (req, res) => {
    try {
        const user = await User.findById(req.params.userId);
        if (!user || !user.partnerId) return res.status(404).json({ message: 'User or partner not found.' });
        
        const partnershipId = [user._id.toString(), user.partnerId.toString()].sort().join('_');
        const events = await Event.find({ partnershipId }).sort({ date: 1, time: 1 });
        
        // Check for upcoming events and send notifications
        for (const event of events) {
            if (event.status === 'To Do' && isEventNear(event.date, event.time)) {
                const formattedTime = formatEventTime(event.date, event.time);
                const notificationBody = `${event.title} is coming up at ${formattedTime}`;
                
                // Send notification to both partners
                await sendFCMNotification(
                    user._id,
                    `${event.type} Reminder`,
                    notificationBody,
                    {
                        eventId: event._id.toString(),
                        type: event.type,
                        title: event.title,
                        date: event.date,
                        time: event.time
                    }
                );
                
                await sendFCMNotification(
                    user.partnerId,
                    `${event.type} Reminder`,
                    notificationBody,
                    {
                        eventId: event._id.toString(),
                        type: event.type,
                        title: event.title,
                        date: event.date,
                        time: event.time
                    }
                );
            }
        }
        
        res.status(200).json(events);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching events.', error: error.message });
    }
});

// POST a new event or task
router.post('/', async (req, res) => {
    const { userId, type, title, description, date, time } = req.body;
    try {
        const user = await User.findById(userId);
        if (!user || !user.partnerId) return res.status(404).json({ message: 'User or partner not found.' });

        const partnershipId = [user._id.toString(), user.partnerId.toString()].sort().join('_');
        const newEvent = new Event({
            partnershipId,
            type,
            title,
            description,
            date,
            time,
            addedBy: { _id: user._id, name: user.name }
        });
        await newEvent.save();
        
        // Send notification to partner about new event
        const formattedTime = formatEventTime(date, time);
        const notificationBody = `${user.name} added a new ${type.toLowerCase()}: "${title}" on ${formattedTime}`;
        
        await sendFCMNotification(
            user.partnerId,
            `New ${type} Added`,
            notificationBody,
            {
                eventId: newEvent._id.toString(),
                type: newEvent.type,
                title: newEvent.title,
                date: newEvent.date,
                time: newEvent.time,
                addedBy: user.name
            }
        );
        
        res.status(201).json(newEvent);
    } catch (error) {
        res.status(500).json({ message: 'Error creating item.', error: error.message });
    }
});

// PUT to update a task's status
router.put('/:eventId/status', async (req, res) => {
    try {
        const { status, userId } = req.body;
        const updatedEvent = await Event.findByIdAndUpdate(
            req.params.eventId,
            { $set: { status: status } },
            { new: true }
        );
        if (!updatedEvent) return res.status(404).json({ message: 'Event not found.' });
        
        // Send notification to partner about status update
        if (userId) {
            const user = await User.findById(userId);
            if (user && user.partnerId) {
                const notificationBody = `${user.name} marked "${updatedEvent.title}" as ${status}`;
                
                await sendFCMNotification(
                    user.partnerId,
                    `${updatedEvent.type} Status Updated`,
                    notificationBody,
                    {
                        eventId: updatedEvent._id.toString(),
                        type: updatedEvent.type,
                        title: updatedEvent.title,
                        status: status,
                        updatedBy: user.name
                    }
                );
            }
        }
        
        res.status(200).json(updatedEvent);
    } catch (error) {
        res.status(500).json({ message: 'Error updating status.', error: error.message });
    }
});

module.exports = router;
    