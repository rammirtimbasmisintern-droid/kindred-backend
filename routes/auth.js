// routes/auth.js
const express = require('express');
const router = express.Router();
const { OAuth2Client } = require('google-auth-library');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const nodemailer = require('nodemailer');
const User = require('../models/User');
const Invite = require('../models/Invite');
const Otp = require('../models/Otp'); // <-- Import the new OTP model
const { cleanUserObject } = require('../utils/dataCleaner');

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

// --- Nodemailer Transporter Setup ---
const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});


// @route   POST /auth/send-otp
// @desc    Send a registration OTP to the user's email
router.post('/send-otp', async (req, res) => {
    const { email } = req.body;
    if (!email) {
        return res.status(400).json({ error: 'Email is required.' });
    }

    try {
        // Check if a user with this email already exists
        const existingUser = await User.findOne({ email });
        if (existingUser) {
            return res.status(400).json({ error: 'A user with this email already exists.' });
        }

        // Generate a 6-digit OTP
        const otp = Math.floor(100000 + Math.random() * 900000).toString();
        
        // Save OTP to the database, removing any old ones for this email
        await Otp.deleteMany({ email });
        const newOtp = new Otp({ email, otp });
        await newOtp.save();

        // --- Email Content ---
        const mailOptions = {
            from: process.env.EMAIL_USER,
            to: email,
            subject: 'Your Kindred Verification Code',
            html: `
                <div style="font-family: sans-serif; text-align: center; padding: 40px;">
                    <h2 style="color: #333;">Your Kindred Verification Code</h2>
                    <p style="color: #555;">Please use the following code to complete your registration. This code will expire in 10 minutes.</p>
                    <p style="font-size: 24px; font-weight: bold; color: #E96443; letter-spacing: 2px; margin: 20px 0;">${otp}</p>
                </div>
            `
        };

        // Send the email
        await transporter.sendMail(mailOptions);

        res.status(200).json({ message: 'An OTP has been sent to your email.' });

    } catch (err) {
        console.error("Send OTP error:", err);
        res.status(500).send('Server Error');
    }
});


// @route   POST /auth/register
// @desc    Register a new user with email, password, and OTP
router.post('/register', async (req, res) => {
    const { name, email, password, otp } = req.body;

    if (!name || !email || !password || !otp) {
        return res.status(400).json({ error: 'Name, email, password, and OTP are required.' });
    }

    try {
        // 1. Verify the OTP
        const otpRecord = await Otp.findOne({ email, otp });
        if (!otpRecord) {
            return res.status(400).json({ error: 'Invalid or expired OTP.' });
        }
        
        // 2. Check if user already exists (double-check)
        let user = await User.findOne({ email });
        if (user) {
            return res.status(400).json({ error: 'A user with this email already exists.' });
        }

        // 3. Hash the password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // 4. Create and save the new user
        user = new User({
            name,
            email,
            password: hashedPassword,
        });
        await user.save();
        
        // 5. Clean up the used OTP
        await Otp.deleteOne({ _id: otpRecord._id });
        
        // 6. Issue a JWT for the new user
        const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
        
        const pendingInvite = await Invite.findOne({ inviteeEmail: user.email });

        res.status(201).json({
            token,
            user: cleanUserObject(user),
            hasPendingInvite: !!pendingInvite
        });

    } catch (err) {
        console.error("Register error:", err);
        res.status(500).send('Server Error');
    }
});


// (The rest of your /login and /google routes remain unchanged)
// @route   POST /auth/login
// @desc    Login a user with email and password
router.post('/login', async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res.status(400).json({ error: 'Please provide email and password.' });
    }

    try {
        const user = await User.findOne({ email });
        if (!user) {
            return res.status(400).json({ error: 'Invalid credentials.' });
        }
        
        if (!user.password) {
            return res.status(400).json({ error: 'This account was created with Google Sign-In. Please use that method to log in.' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ error: 'Invalid credentials.' });
        }

        const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
        const pendingInvite = await Invite.findOne({ inviteeEmail: user.email });

        res.json({
            token,
            user: cleanUserObject(user),
            hasPendingInvite: !!pendingInvite
        });

    } catch (err) {
        console.error("Login error:", err);
        res.status(500).send('Server Error');
    }
});


// @route   POST /auth/google
// @desc    Authenticate user with Google ID token
router.post('/google', async (req, res) => {
    const { idToken } = req.body;
    try {
        const ticket = await client.verifyIdToken({ idToken, audience: process.env.GOOGLE_CLIENT_ID });
        const payload = ticket.getPayload();

        let user = await User.findOne({ googleId: payload.sub });

        if (!user) {
            user = await User.findOne({ email: payload.email });

            if (user) {
                user.googleId = payload.sub;
                await user.save();
            } else {
                user = await User.create({
                    googleId: payload.sub,
                    email: payload.email,
                    name: payload.name,
                    picture: payload.picture,
                });
            }
        }

        const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
        const pendingInvite = await Invite.findOne({ inviteeEmail: user.email });

        res.json({
            token,
            user: cleanUserObject(user),
            hasPendingInvite: !!pendingInvite
        });

    } catch (err) {
        console.error("Google auth error:", err);
        res.status(401).json({ error: 'Invalid ID token' });
    }
});

// @route   POST /auth/change-password
// @desc    Change a user's password
router.post('/change-password', async (req, res) => {
    const { userId, currentPassword, newPassword } = req.body;

    if (!userId || !currentPassword || !newPassword) {
        return res.status(400).json({ error: 'All fields are required.' });
    }

    if (newPassword.length < 6) {
        return res.status(400).json({ error: 'New password must be at least 6 characters long.' });
    }

    try {
        const user = await User.findById(userId);
        
        // Ensure user exists and has a password to change
        if (!user || !user.password) {
            return res.status(404).json({ error: 'User not found or password cannot be changed for this account.' });
        }

        // Verify the current password
        const isMatch = await bcrypt.compare(currentPassword, user.password);
        if (!isMatch) {
            return res.status(400).json({ error: 'Incorrect current password.' });
        }

        // Hash and save the new password
        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(newPassword, salt);
        await user.save();

        res.status(200).json({ message: 'Password updated successfully.' });

    } catch (err) {
        console.error("Change password error:", err);
        res.status(500).send('Server Error');
    }
});


module.exports = router;