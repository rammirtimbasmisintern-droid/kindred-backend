const mongoose = require('mongoose');

const namedLocationSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true },
    latitude: { type: Number, required: true },
    longitude: { type: Number, required: true },
    icon: { type: String, default: '📍' },
    createdAt: { type: Date, default: Date.now },
    // --- ADD THESE NEW FIELDS ---
    isGeofenceEnabled: { type: Boolean, default: false },
    geofenceRadius: { type: Number, default: 500 } // Default radius in meters
});

// Create a compound index to prevent a user from creating duplicate named locations for the same coordinates.
namedLocationSchema.index({ userId: 1, latitude: 1, longitude: 1 }, { unique: true });

module.exports = mongoose.model('NamedLocation', namedLocationSchema);