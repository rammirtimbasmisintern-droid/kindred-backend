const mongoose = require('mongoose');

// sub schema for individual bucket list items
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