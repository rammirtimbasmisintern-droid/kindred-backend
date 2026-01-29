const mongoose = require('mongoose');

// Sub-document schema for individual bucket list items
const bucketListItemSchema = new mongoose.Schema({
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
});

// Main schema for a user's bucket list
const bucketListSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        unique: true, // Ensures each user has only one bucket list document
        index: true
    },
    items: [bucketListItemSchema]
});

module.exports = mongoose.model('BucketList', bucketListSchema);