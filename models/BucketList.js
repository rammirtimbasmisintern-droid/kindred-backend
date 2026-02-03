const mongoose = require('mongoose');

// sub schema for individual bucket list items
const bucketListItemSchema = new mongoose.Schema({
    // FIX 1: Explicitly define _id as a String, making it required.
    _id: {
        type: String,
        required: true
    },
    description: {
        type: String,
        required: true,
        trim: true
    },
    isCompleted: {
        type: Boolean,
        default: false
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    completedAt: {
        type: Date
    }
}, {
    // FIX 2: Prevent Mongoose from creating a second, automatic _id.
    _id: false
});

// main schema for bucket list
const bucketListSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true,
        index: true
    },
    items: [bucketListItemSchema]
});

module.exports = mongoose.model('BucketList', bucketListSchema);