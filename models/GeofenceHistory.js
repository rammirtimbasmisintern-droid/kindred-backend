const mongoose = require('mongoose');

const geofenceHistorySchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    namedLocationId: { type: mongoose.Schema.Types.ObjectId, ref: 'NamedLocation', required: true },
    transition: { type: String, enum: ['ENTER', 'EXIT'], required: true },
    timestamp: { type: Date, default: Date.now, index: true }
});

module.exports = mongoose.model('GeofenceHistory', geofenceHistorySchema);