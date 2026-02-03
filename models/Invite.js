const mongoose = require('mongoose');

const inviteSchema = new mongoose.Schema({
    inviterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    inviteeEmail: { type: String, required: true },
    token: { type: String, required: true, unique: true },
    // 7day expiry
    expiresAt: { type: Date, default: () => new Date(Date.now() + 7*24*60*60*1000), index: { expires: '1d' } }
});

module.exports = mongoose.model('Invite', inviteSchema);