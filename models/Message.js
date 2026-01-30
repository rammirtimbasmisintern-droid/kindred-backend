const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
    // A consistent ID for a conversation between two users
    conversationId: { type: String, required: true, index: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    receiverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    text: { type: String, required: true },
    timestamp: { type: Date, default: Date.now },
    messageType: { type: String, enum: ['user', 'system'], default: 'user' },
    // Add the status field below
    status: { type: String, enum: ['sent', 'delivered', 'read'], default: 'sent' }
});

module.exports = mongoose.model('Message', messageSchema);