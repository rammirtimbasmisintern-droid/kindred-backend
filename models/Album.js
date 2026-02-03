const mongoose = require('mongoose');

const albumSchema = new mongoose.Schema({
    name: { type: String, required: true },
    partnershipId: { type: String, required: true, index: true }, 
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    coverPhotoUrl: { type: String, default: null }, // first photo added will be the cover photo
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Album', albumSchema);