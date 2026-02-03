const express = require('express');
const router = express.Router();
const cron = require('node-cron');
const admin = require('firebase-admin');
const User = require('../models/User');
const Event = require('../models/Event');

const sentReminders = new Set();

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

const isEventNear = (eventDate, eventTime) => {
    const eventDateTime = new Date(`${eventDate}T${eventTime}:00`);
    const now = new Date();
    const diffMs = eventDateTime - now;
    const diffHours = diffMs / (1000 * 60 * 60);
    
    return diffHours > 0 && diffHours <= 24; 
};

const formatEventTime = (date, time) => {
    const dateObj = new Date(`${date}T${time}:00`);
    return dateObj.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const startEventReminderScheduler = () => {
    cron.schedule('*/30 * * * *', async () => {
        console.log('[Event Scheduler] Checking for upcoming events...');
        
        try {
            const events = await Event.find({ status: 'To Do' });
            
            for (const event of events) {
                if (isEventNear(event.date, event.time) && !sentReminders.has(event._id.toString())) {
                    const formattedTime = formatEventTime(event.date, event.time);
                    const notificationBody = `${event.title} is coming up at ${formattedTime}`;
                    
                    const partnershipId = event.partnershipId;
                    const userIds = partnershipId.split('_');
                    
                    for (const userId of userIds) {
                        await sendFCMNotification(
                            userId,
                            `${event.type} Reminder`,
                            notificationBody,
                            {
                                eventId: event._id.toString(),
                                type: String(event.type),
                                title: String(event.title),
                                date: String(event.date),
                                time: String(event.time)
                            }
                        );
                    }
                    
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

startEventReminderScheduler();

router.get('/:userId', async (req, res) => {
    try {
        const user = await User.findById(req.params.userId);
        if (!user || !user.partnerId) return res.status(404).json({ message: 'User or partner not found.' });
        
        const partnershipId = [user._id.toString(), user.partnerId.toString()].sort().join('_');
        const events = await Event.find({ partnershipId }).sort({ date: 1, time: 1 });        
        res.status(200).json(events);
    } catch (error) {
        res.status(500).json({ message: 'Error fetching events.', error: error.message });
    }
});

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
        
        const formattedTime = formatEventTime(date, time);
        const notificationBody = `${user.name} added a new ${type.toLowerCase()}: "${title}" on ${formattedTime}`;
        
        await sendFCMNotification(
            user.partnerId,
            `New ${type} Added`,
            notificationBody,
            {
                eventId: newEvent._id.toString(),
                type: String(newEvent.type),
                title: String(newEvent.title),
                date: String(newEvent.date),
                time: String(newEvent.time),
                addedBy: String(user.name)
            }
        );
        
        res.status(201).json(newEvent);
    } catch (error) {
        res.status(500).json({ message: 'Error creating item.', error: error.message });
    }
});

router.put('/:eventId/status', async (req, res) => {
    try {
        const { status, userId } = req.body;
        const updatedEvent = await Event.findByIdAndUpdate(
            req.params.eventId,
            { $set: { status: status } },
            { new: true }
        );
        if (!updatedEvent) return res.status(404).json({ message: 'Event not found.' });
        
        // send notification to partner about status update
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
                        type: String(updatedEvent.type),
                        title: String(updatedEvent.title),
                        status: String(status),
                        updatedBy: String(user.name)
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
    