    // models/Event.js
    const mongoose = require('mongoose');

    const eventSchema = new mongoose.Schema({
        partnershipId: { type: String, required: true, index: true },
        title: { type: String, required: true },
        description: { type: String },
        date: { type: String, required: true }, // Format: "YYYY-MM-DD"
        time: { type: String, required: true }, // Format: "HH:MM"
        addedBy: {
            _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
            name: { type: String, required: true }
        },
    }, { timestamps: true });

    module.exports = mongoose.model('Event', eventSchema);
    