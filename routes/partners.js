const express = require("express");
const router = express.Router();
const { v4: uuidv4 } = require("uuid");
const nodemailer = require("nodemailer");
const User = require("../models/User");
const Invite = require("../models/Invite");
const bcrypt = require('bcryptjs');

// --- Nodemailer Transporter Setup ---
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
  connectionTimeout: 10000,
  socketTimeout: 10000,
  pool: {
    maxConnections: 5,
    maxMessages: 100
  }
});

// @route   GET /partners/invite/status/:inviterId
// @desc    Check if a user has a pending invite and get details
router.get("/invite/status/:inviterId", async (req, res) => {
  try {
    const invite = await Invite.findOne({ inviterId: req.params.inviterId });
    if (!invite) {
      return res.status(200).json({ hasPendingInvite: false });
    }
    res.status(200).json({
      hasPendingInvite: true,
      inviteeEmail: invite.inviteeEmail,
    });
  } catch (err) {
    console.error("Get invite status error:", err);
    res.status(500).send("Server Error");
  }
});

// @route   POST /partners/invite
// @desc    Send a partner invitation
router.post("/invite", async (req, res) => {
  const { inviterId, inviteeEmail } = req.body;
  try {
    const existingInvite = await Invite.findOne({ inviterId });
    if (existingInvite) {
      return res.status(400).json({
        error: "You already have a pending invite. Please cancel it before sending a new one.",
      });
    }
    const inviter = await User.findById(inviterId);
    if (!inviter) return res.status(404).json({ error: "Inviter not found." });

    // Add check to prevent inviting oneself
    if (inviter.email === inviteeEmail) {
        return res.status(400).json({ error: "You cannot send an invitation to yourself." });
    }

    const token = uuidv4().slice(0, 8).toUpperCase();
    const newInvite = new Invite({ inviterId, inviteeEmail, token });
    await newInvite.save();

    const mailOptions = {
      from: `"Kindred App" <${process.env.EMAIL_USER}>`,
      to: inviteeEmail,
      subject: `${inviter.name} has invited you to Kindred!`,
      html: `
                <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 0; margin: 0;">
                    <div style="max-width: 600px; margin: 0 auto; background: #ffffff;">
                        <!-- Header -->
                        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 40px 20px; text-align: center;">
                            <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 600;">Kindred</h1>
                            <p style="color: rgba(255, 255, 255, 0.9); margin: 8px 0 0 0; font-size: 14px; letter-spacing: 1px;">YOU'VE BEEN INVITED</p>
                        </div>
                        
                        <!-- Main Content -->
                        <div style="padding: 40px 30px;">
                            <h2 style="color: #2d3748; margin: 0 0 16px 0; font-size: 24px; font-weight: 600;">Join Kindred!</h2>
                            <p style="color: #718096; margin: 0 0 8px 0; font-size: 16px; line-height: 1.6;">
                                <strong style="color: #667eea;">${inviter.name}</strong> has invited you to connect on Kindred.
                            </p>
                            <p style="color: #718096; margin: 0 0 32px 0; font-size: 16px; line-height: 1.6;">
                                Use the code below to accept the invitation and start connecting.
                            </p>
                            
                            <!-- Invitation Token Box -->
                            <div style="background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%); border-radius: 8px; padding: 30px; text-align: center; margin: 32px 0;">
                                <p style="color: #718096; margin: 0 0 12px 0; font-size: 14px; font-weight: 500; text-transform: uppercase; letter-spacing: 1px;">Invitation Code</p>
                                <p style="font-size: 40px; font-weight: 700; color: #667eea; margin: 0; letter-spacing: 6px; font-family: 'Courier New', monospace;">${token}</p>
                            </div>
                            
                            <!-- Steps Box -->
                            <div style="background: #f0f4ff; border-left: 4px solid #667eea; padding: 16px; border-radius: 4px; margin: 24px 0;">
                                <p style="color: #4a5568; margin: 0; font-size: 14px; line-height: 1.6;">
                                    <strong style="color: #667eea;">How to connect:</strong><br/>
                                    1. Sign up or log into Kindred<br/>
                                    2. Enter the invitation code above<br/>
                                    3. Start sharing memories together!
                                </p>
                            </div>
                            
                            <p style="color: #718096; margin: 24px 0 0 0; font-size: 14px; line-height: 1.6;">
                                If you have any questions, please <a href="mailto:${process.env.EMAIL_USER}" style="color: #667eea; text-decoration: none; font-weight: 600;">contact us</a>.
                            </p>
                        </div>
                        
                        <!-- Footer -->
                        <div style="background: #f7fafc; padding: 24px 30px; border-top: 1px solid #e2e8f0; text-align: center;">
                            <p style="color: #a0aec0; margin: 0; font-size: 12px; line-height: 1.6;">
                                © 2026 Kindred. All rights reserved.<br/>
                                <a href="#" style="color: #667eea; text-decoration: none;">Privacy Policy</a> • <a href="#" style="color: #667eea; text-decoration: none;">Terms of Service</a>
                            </p>
                        </div>
                    </div>
                </div>
            `
    };
    await transporter.sendMail(mailOptions);

    res.status(200).json({
      message: `An invitation has been sent to ${inviteeEmail}.`,
      inviteeEmail: inviteeEmail,
    });
  } catch (err) {
    console.error("Invite error:", err);
    res.status(500).send("Server Error");
  }
});

// @route   POST /partners/invite/cancel
// @desc    Cancel a pending invitation
router.post("/invite/cancel", async (req, res) => {
  const { inviterId } = req.body;
  try {
    const result = await Invite.deleteOne({ inviterId });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: "No pending invitation found to cancel." });
    }
    res.status(200).json({ message: "Your invitation has been successfully cancelled." });
  } catch (err) {
    console.error("Cancel invite error:", err);
    res.status(500).send("Server Error");
  }
});

// @route   POST /partners/accept
// @desc    Accept a partner invitation
router.post("/accept", async (req, res) => {
  const { acceptingUserId, token } = req.body;
  try {
    const invite = await Invite.findOne({ token: token.toUpperCase() });
    if (!invite) {
      return res.status(400).json({ error: "Invalid or expired invitation code." });
    }

    const inviter = await User.findById(invite.inviterId);
    const invitee = await User.findById(acceptingUserId);

    if (!inviter || !invitee) {
      return res.status(404).json({ error: "User not found." });
    }

    // --- START: NEW VALIDATION ---
    if (invite.inviterId.toString() === acceptingUserId) {
      return res.status(400).json({ error: "You cannot accept your own invitation." });
    }

    if (invitee.email !== invite.inviteeEmail) {
      return res.status(403).json({ error: "This invitation was not meant for you." });
    }
    // --- END: NEW VALIDATION ---

    inviter.partnerId = invitee._id;
    invitee.partnerId = inviter._id;

    await inviter.save();
    await invitee.save();

    await Invite.deleteOne({ _id: invite._id });

    res.status(200).json({ message: "Partnership accepted!", user: invitee });
  } catch (err) {
    console.error("Accept invite error:", err);
    res.status(500).send("Server Error");
  }
});

// @route   POST /partners/block
// @desc    Block a partner, with password check for password-based accounts
router.post('/block', async (req, res) => {
    const { userId, password } = req.body; // Password is now optional in the request

    if (!userId) {
        return res.status(400).json({ error: 'User ID is required.' });
    }

    try {
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ error: 'Your user account was not found.' });
        }

        // --- NEW CONDITIONAL PASSWORD VALIDATION ---
        // Only verify password if the user actually has one (i.e., not a Google user)
        if (user.password) {
            if (!password) {
                return res.status(400).json({ error: 'Your password is required to continue.' });
            }
            const isMatch = await bcrypt.compare(password, user.password);
            if (!isMatch) {
                return res.status(400).json({ error: 'Incorrect password.' });
            }
        }
        // If it's a Google user, we proceed without a password check.
        // The client-side confirmation (typing "BLOCK") is the safeguard.
        // --- END OF NEW VALIDATION ---

        const partnerId = user.partnerId;
        if (!partnerId) {
            return res.status(400).json({ error: 'You do not have a partner to block.' });
        }
        
        const partner = await User.findById(partnerId);

        // Break the link for both users
        user.partnerId = null;
        if (partner) {
            partner.partnerId = null;
            await partner.save();
        }
        await user.save();

        // Clean up any lingering invites
        if (partner) {
            await Invite.deleteMany({ 
                $or: [
                    { inviterId: user._id, inviteeEmail: partner.email },
                    { inviterId: partner._id, inviteeEmail: user.email }
                ]
            });
        }

        res.status(200).json({ message: 'Partner successfully blocked.', user });

    } catch (err) {
        console.error("Block partner error:", err);
        res.status(500).send('Server Error');
    }
});

module.exports = router;


module.exports = router;