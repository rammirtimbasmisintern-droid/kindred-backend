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
    },
    connectionTimeout: 10000,
    socketTimeout: 10000,
    pool: {
        maxConnections: 5,
        maxMessages: 100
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
                <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 0; margin: 0;">
                    <div style="max-width: 600px; margin: 0 auto; background: #ffffff;">
                        <!-- Header -->
                        <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 40px 20px; text-align: center;">
                            <h1 style="color: #ffffff; margin: 0; font-size: 28px; font-weight: 600;">Kindred</h1>
                            <p style="color: rgba(255, 255, 255, 0.9); margin: 8px 0 0 0; font-size: 14px; letter-spacing: 1px;">VERIFICATION CODE</p>
                        </div>
                        
                        <!-- Main Content -->
                        <div style="padding: 40px 30px;">
                            <h2 style="color: #2d3748; margin: 0 0 16px 0; font-size: 24px; font-weight: 600;">Welcome!</h2>
                            <p style="color: #718096; margin: 0 0 24px 0; font-size: 16px; line-height: 1.6;">
                                Thank you for signing up. To complete your registration and verify your email address, please use the code below:
                            </p>
                            
                            <!-- OTP Code Box -->
                            <div style="background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%); border-radius: 8px; padding: 30px; text-align: center; margin: 32px 0;">
                                <p style="color: #718096; margin: 0 0 12px 0; font-size: 14px; font-weight: 500; text-transform: uppercase; letter-spacing: 1px;">Your Verification Code</p>
                                <p style="font-size: 36px; font-weight: 700; color: #667eea; margin: 0; letter-spacing: 4px; font-family: 'Courier New', monospace;">${otp}</p>
                            </div>
                            
                            <!-- Info Box -->
                            <div style="background: #f0f4ff; border-left: 4px solid #667eea; padding: 16px; border-radius: 4px; margin: 24px 0;">
                                <p style="color: #4a5568; margin: 0; font-size: 14px;">
                                    <strong style="color: #667eea;">⏱️ Code Expiration:</strong> This code will expire in <strong>10 minutes</strong>. Please don't share this code with anyone.
                                </p>
                            </div>
                            
                            <p style="color: #718096; margin: 24px 0 0 0; font-size: 14px; line-height: 1.6;">
                                If you didn't request this code, please ignore this email or <a href="mailto:${process.env.EMAIL_USER}" style="color: #667eea; text-decoration: none; font-weight: 600;">contact us</a>.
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