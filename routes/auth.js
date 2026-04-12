const express = require("express");
const router = express.Router();
const { OAuth2Client } = require("google-auth-library");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const Invite = require("../models/Invite");
const Otp = require("../models/Otp");
const { cleanUserObject } = require("../utils/dataCleaner");
const transporter = require("../utils/mailer");
const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const sendMailAsync = (mailOptions) => {
  setImmediate(async () => {
    try {
      await transporter.sendMail(mailOptions);
    } catch (err) {
      console.error("Email send failed:", err);
    }
  });
};

// @route   POST /auth/send-otp
// @desc    send registration OTP to user's email
router.post("/send-otp", async (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ error: "Email is required." });
  }

  try {
    // check if email already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res
        .status(400)
        .json({ error: "A user with this email already exists." });
    }
    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    await Otp.deleteMany({ email });
    const newOtp = new Otp({ email, otp });
    await newOtp.save();

    sendMailAsync({
      from: `Kindred <${process.env.EMAIL_USER}>`,
      to: email,
      subject: "Your Kindred Verification Code",
      html: `
    <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 0; margin: 0;">
        <div style="max-width: 600px; margin: 0 auto; background: #ffffff;">

            <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 40px 20px; text-align: center;">
                <h1 style="color: #ffffff; margin: 0; font-size: 28px;">Kindred</h1>
                <p style="color: rgba(255,255,255,0.9); margin: 8px 0 0 0;">VERIFICATION CODE</p>
            </div>

            <div style="padding: 40px 30px;">
                <h2 style="color:#2d3748;">Welcome!</h2>

                <p style="color:#718096;">
                    Use this code to verify your account.
                </p>

                <div style="background: linear-gradient(135deg,#f5f7fa,#c3cfe2);
                            padding: 30px; text-align:center; border-radius:8px;">
                    <p style="font-size:14px;">Your Code</p>
                    <p style="font-size:36px; font-weight:700; color:#667eea;">
                        ${otp}
                    </p>
                </div>

                <p style="font-size:13px; color:#718096;">
                    Expires in 10 minutes.
                </p>
            </div>

            <div style="background:#f7fafc; padding:20px; text-align:center;">
                <p style="font-size:12px; color:#a0aec0;">© 2026 Kindred</p>
            </div>

        </div>
    </div>
  `,
    });

    res.status(200).json({ message: "An OTP has been sent to your email." });
  } catch (err) {
    console.error("Send OTP error:", err);
    res.status(500).send("Server Error");
  }
});

// @route   POST /auth/register
// @desc    register a new user with email, password, and OTP
router.post("/register", async (req, res) => {
  const { name, email, password, otp } = req.body;

  if (!name || !email || !password || !otp) {
    return res
      .status(400)
      .json({ error: "Name, email, password, and OTP are required." });
  }

  try {
    const otpRecord = await Otp.findOne({ email, otp });
    if (!otpRecord) {
      return res.status(400).json({ error: "Invalid or expired OTP." });
    }
    let user = await User.findOne({ email });
    if (user) {
      return res
        .status(400)
        .json({ error: "A user with this email already exists." });
    }
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    user = new User({
      name,
      email,
      password: hashedPassword,
    });
    await user.save();

    await Otp.deleteOne({ _id: otpRecord._id });

    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, {
      expiresIn: "7d",
    });

    const pendingInvite = await Invite.findOne({ inviteeEmail: user.email });

    res.status(201).json({
      token,
      user: cleanUserObject(user),
      hasPendingInvite: !!pendingInvite,
    });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).send("Server Error");
  }
});

// @route   POST /auth/login
// @desc    login a user with email and password
router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res
      .status(400)
      .json({ error: "Please provide email and password." });
  }

  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ error: "Invalid credentials." });
    }

    if (!user.password) {
      return res.status(400).json({
        error:
          "This account was created with Google Sign-In. Please use that method to log in.",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: "Invalid credentials." });
    }

    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, {
      expiresIn: "7d",
    });
    const pendingInvite = await Invite.findOne({ inviteeEmail: user.email });

    res.json({
      token,
      user: cleanUserObject(user),
      hasPendingInvite: !!pendingInvite,
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).send("Server Error");
  }
});

// @route   POST /auth/google
// @desc    authenticate user with Google ID token
router.post("/google", async (req, res) => {
  const { idToken } = req.body;
  try {
    const ticket = await client.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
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

    const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, {
      expiresIn: "7d",
    });
    const pendingInvite = await Invite.findOne({ inviteeEmail: user.email });

    res.json({
      token,
      user: cleanUserObject(user),
      hasPendingInvite: !!pendingInvite,
    });
  } catch (err) {
    console.error("Google auth error:", err);
    res.status(401).json({ error: "Invalid ID token" });
  }
});

// @route   POST /auth/change-password
// @desc    change a user's password
router.post("/change-password", async (req, res) => {
  const { userId, currentPassword, newPassword } = req.body;

  if (!userId || !currentPassword || !newPassword) {
    return res.status(400).json({ error: "All fields are required." });
  }

  if (newPassword.length < 6) {
    return res
      .status(400)
      .json({ error: "New password must be at least 6 characters long." });
  }

  try {
    const user = await User.findById(userId);

    if (!user || !user.password) {
      return res.status(404).json({
        error: "User not found or password cannot be changed for this account.",
      });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ error: "Incorrect current password." });
    }
    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    res.status(200).json({ message: "Password updated successfully." });
  } catch (err) {
    console.error("Change password error:", err);
    res.status(500).send("Server Error");
  }
});

module.exports = router;
