const express = require('express');
const router = express.Router();
const User = require('../models/User');
const BucketList = require('../models/BucketList');
const mongoose = require('mongoose');

// Helper function to get a user's bucket list, creating it if it doesn't exist.
const getOrCreateBucketList = async (userId) => {
    // Ensure userId is a valid ObjectId to prevent errors
    if (!mongoose.Types.ObjectId.isValid(userId)) {
        throw new Error('Invalid user ID format');
    }
    let bucketList = await BucketList.findOne({ userId });
    if (!bucketList) {
        bucketList = new BucketList({ userId, items: [] });
        await bucketList.save();
    }
    return bucketList;
};

// GET Endpoint: Fetch a specific user's bucket list
router.get('/:userId', async (req, res) => {
    try {
        const bucketList = await getOrCreateBucketList(req.params.userId);
        res.json(bucketList);
    } catch (error) {
        console.error('Error fetching bucket list:', error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
});

// POST Endpoint: Add a new item to a user's bucket list
// CORRECTED URL: /:userId/item
router.post('/:userId/item', async (req, res) => {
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
        bucketList.markModified('items'); // Let Mongoose know the array has changed
        await bucketList.save();

        res.status(201).json(newItem);

    } catch (error) {
        console.error('Error adding bucket list item:', error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
});

// PUT Endpoint: Update an item's completion status
// CORRECTED URL: /:userId/item/:itemId
router.put('/:userId/item/:itemId', async (req, res) => {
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
        item.completedAt = isCompleted ? new Date() : undefined;
        bucketList.markModified('items'); // Let Mongoose know the array has changed
        await bucketList.save();
        
        res.json(item);

    } catch (error) {
        console.error('Error updating bucket list item:', error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
});

// DELETE Endpoint: Delete an item from a bucket list
// CORRECTED URL: /:userId/item/:itemId
router.delete('/:userId/item/:itemId', async (req, res) => {
    try {
        const bucketList = await BucketList.findOneAndUpdate(
            { userId: req.params.userId },
            { $pull: { items: { _id: req.params.itemId } } },
            { new: true } // This option is not strictly needed for the response but is good practice
        );

        if (!bucketList) {
            return res.status(404).json({ message: 'Bucket list not found' });
        }
        
        res.status(200).json({ message: 'Item deleted successfully' });

    } catch (error) {
        console.error('Error deleting bucket list item:', error);
        res.status(500).json({ message: 'Server error: ' + error.message });
    }
});

module.exports = router;