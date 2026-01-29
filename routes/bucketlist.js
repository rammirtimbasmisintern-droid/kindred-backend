const express = require('express');
const router = express.Router();
const User = require('../models/User');
const BucketList = require('../models/BucketList');
const mongoose = require('mongoose');

// Helper function to get a user's bucket list, creating it if it doesn't exist.
const getOrCreateBucketList = async (userId) => {
    let bucketList = await BucketList.findOne({ userId });
    if (!bucketList) {
        bucketList = new BucketList({ userId, items: [] });
        await bucketList.save();
    }
    return bucketList;
};

// GET Endpoint: Fetch both the user's and their partner's bucket lists
router.get('/:userId', async (req, res) => {
    try {
        const user = await User.findById(req.params.userId);
        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        // Get the current user's bucket list
        const myBucketList = await getOrCreateBucketList(user._id);

        let partnerBucketList = null;
        if (user.partnerId) {
            // If a partner exists, get their bucket list
            partnerBucketList = await getOrCreateBucketList(user.partnerId);
        }

        res.json({
            myBucketList,
            partnerBucketList
        });

    } catch (error) {
        console.error('Error fetching bucket lists:', error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
});

// POST Endpoint: Add a new item to a user's bucket list
router.post('/item/:userId', async (req, res) => {
    const { description } = req.body;
    if (!description) {
        return res.status(400).json({ message: 'Description is required' });
    }

    try {
        const bucketList = await getOrCreateBucketList(req.params.userId);

        const newItem = {
            _id: new mongoose.Types.ObjectId(),
            description,
            isCompleted: false,
            createdAt: new Date()
        };

        bucketList.items.push(newItem);
        await bucketList.save();

        res.status(201).json(newItem);

    } catch (error) {
        console.error('Error adding bucket list item:', error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
});

// PUT Endpoint: Update an item's completion status
router.put('/item/:userId/:itemId', async (req, res) => {
    const { isCompleted } = req.body;

    try {
        const bucketList = await BucketList.findOne({ userId: req.params.userId });
        if (!bucketList) {
            return res.status(404).json({ message: 'Bucket list not found' });
        }

        const item = bucketList.items.id(req.params.itemId);
        if (!item) {
            return res.status(404).json({ message: 'Item not found' });
        }

        item.isCompleted = isCompleted;
        item.completedAt = isCompleted ? new Date() : undefined; // Set completion date or remove it

        await bucketList.save();
        res.json(item);

    } catch (error) {
        console.error('Error updating bucket list item:', error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
});

// DELETE Endpoint: Delete an item from a bucket list
router.delete('/item/:userId/:itemId', async (req, res) => {
    try {
        const bucketList = await BucketList.findOneAndUpdate(
            { userId: req.params.userId },
            { $pull: { items: { _id: req.params.itemId } } }
        );

        if (!bucketList) {
            return res.status(404).json({ message: 'Bucket list or item not found' });
        }
        
        res.status(200).json({ message: 'Item deleted successfully' });

    } catch (error) {
        console.error('Error deleting bucket list item:', error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
});

module.exports = router;