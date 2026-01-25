const mongoose = require('mongoose');

const kindredMailSchema = new mongoose.Schema({
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    receiverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true },
    deliveryDateTime: { type: Date, required: true, index: true },
    status: {
        type: String,
        enum: ['scheduled', 'delivered', 'read'],
        default: 'scheduled'
    },
    openedAt: { type: Date } // To track when the letter was first opened
}, { timestamps: true });

// Automatically updates the status of scheduled letters to 'delivered' when fetched
kindredMailSchema.pre('find', async function() {
    const now = new Date();
    await this.model.updateMany(
        { status: 'scheduled', deliveryDateTime: { $lte: now } },
        { $set: { status: 'delivered' } }
    );
});

module.exports = mongoose.model('KindredMail', kindredMailSchema);