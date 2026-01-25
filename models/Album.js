const mongoose = require('mongoose');

const albumSchema = new mongoose.Schema({
    name: { type: String, required: true },
    // A unique ID representing the partnership, so we can easily fetch all shared content.
    partnershipId: { type: String, required: true, index: true }, 
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    coverPhotoUrl: { type: String, default: null }, // The first image added can become the cover.
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Album', albumSchema);