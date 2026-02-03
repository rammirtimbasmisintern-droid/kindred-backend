const mongoose = require('mongoose');

const imageSchema = new mongoose.Schema({
    albumId: { type: mongoose.Schema.Types.ObjectId, ref: 'Album', required: true, index: true },
    uploadedBy: {
        _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        name: { type: String, required: true }
    },
    imageUrl: { type: String, required: true },
    location: { type: String, default: null },
    dateTaken: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Image', imageSchema);
