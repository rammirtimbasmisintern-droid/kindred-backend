// models/Invite.js
const mongoose = require('mongoose');

const inviteSchema = new mongoose.Schema({
    // The user who sent the invite
    inviterId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    
    // The email address of the person being invited
    inviteeEmail: { type: String, required: true },

    // The unique token for this invite
    token: { type: String, required: true, unique: true },

    // Set an expiration for the invite, e.g., 7 days
    expiresAt: { type: Date, default: () => new Date(Date.now() + 7*24*60*60*1000), index: { expires: '1d' } }
});

module.exports = mongoose.model('Invite', inviteSchema);