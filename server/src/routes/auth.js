
const express = require("express");
const { register, login, getMe } = require("../controllers/authController");
const pool = require("../config/db");
const nodemailer = require("nodemailer");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const authenticate =
  require("../middleware/authMiddleware");

const router = express.Router();

router.post("/register", register);
router.post("/login", login);

router.get(
  "/me",
  authenticate,
  getMe
);

// Escape user-provided text before inserting it into HTML.
const escapeHtml = (value = "") =>
  String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[char]);

// Configure Gmail SMTP.
const sendResetEmail = async (to, name, resetLink) => {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    throw new Error("EMAIL_USER or EMAIL_PASS is not configured");
  }

  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS.replace(/\s/g, ""),
    },
  });

  const mailOptions = {
    from: {
      name: "RideFar",
      address: process.env.EMAIL_USER,
    },
    to,
    subject: "RideFar Password Reset",
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px; background: #f5f0e6; border-radius: 10px;">
        <h2 style="color: #4a4036;">Password Reset Request</h2>

        <p>Hello ${escapeHtml(name || "Rider")},</p>

        <p>
          We received a request to reset your password
          for your RideFar account.
        </p>

        <p>
          Click the button below to reset your password.
          This link expires in 1 hour.
        </p>

        <a
          href="${escapeHtml(resetLink)}"
          style="display: inline-block; padding: 12px 20px;
          background: #6b5a48; color: #ffffff;
          text-decoration: none; border-radius: 8px;
          font-weight: bold; margin-top: 10px;"
        >
          Reset Password
        </a>

        <p style="margin-top: 20px; font-size: 12px; color: #756b5d;">
          If you did not request this, please ignore this email.
        </p>
      </div>
    `,
  };

  return await transporter.sendMail(mailOptions);
};

// FORGOT PASSWORD
router.post("/forgot-password", async (req, res) => {
  let userId;

  try {
    const { email } = req.body;

    if (!email || typeof email !== "string") {
      return res.status(400).json({
        success: false,
        message: "Email address is required.",
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    const userResult = await pool.query(
      "SELECT id, email, name FROM users WHERE email = $1 LIMIT 1",
      [cleanEmail]
    );

    if (userResult.rows.length === 0) {
      return res.json({
        success: true,
        message:
          "If an account exists for this email, a reset link has been sent.",
      });
    }

    const user = userResult.rows[0];
    userId = user.id;

    // Generate a secure reset token.
    const resetToken = crypto.randomBytes(32).toString("hex");

    // Token expires after one hour.
    const tokenExpiry = new Date(Date.now() + 60 * 60 * 1000);

    // Save reset token in PostgreSQL.
    await pool.query(
      "UPDATE users SET reset_token = $1, reset_expires = $2 WHERE id = $3",
      [resetToken, tokenExpiry, user.id]
    );

    // Get frontend URL.
    const frontendUrl = process.env.FRONTEND_URL;

    if (!frontendUrl) {
      throw new Error("FRONTEND_URL is not configured");
    }

    const resetLink =
      `${frontendUrl.replace(/\/+$/, "")}/reset-password` +
      `?token=${encodeURIComponent(resetToken)}` +
      `&email=${encodeURIComponent(cleanEmail)}`;

    // Send password-reset email through Gmail SMTP.
    await sendResetEmail(cleanEmail, user.name, resetLink);

    console.log("Password reset email sent successfully:", cleanEmail);

    return res.json({
      success: true,
      message: "Password reset link sent to your email.",
    });

  } catch (error) {
    console.error("Forgot password error:", error);

    // Clear token if email delivery failed.
    if (userId) {
      try {
        await pool.query(
          "UPDATE users SET reset_token = NULL, reset_expires = NULL WHERE id = $1",
          [userId]
        );
      } catch (dbError) {
        console.error("Failed to clear reset token:", dbError);
      }
    }

    return res.status(500).json({
      success: false,
      message: "Failed to send reset email. Please try again later.",
    });
  }
});

// RESET PASSWORD
router.post("/reset-password", async (req, res) => {
  try {
    const { email, token, newPassword } = req.body;

    if (!email || !token || !newPassword) {
      return res.status(400).json({
        success: false,
        message: "All fields are required.",
      });
    }

    if (
      typeof email !== "string" ||
      typeof token !== "string" ||
      typeof newPassword !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid input.",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters.",
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    const userResult = await pool.query(
      "SELECT id, reset_token, reset_expires FROM users WHERE email = $1 LIMIT 1",
      [cleanEmail]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const user = userResult.rows[0];

    if (!user.reset_token || user.reset_token !== token) {
      return res.status(400).json({
        success: false,
        message: "Invalid or expired reset token.",
      });
    }

    if (
      !user.reset_expires ||
      new Date() > new Date(user.reset_expires)
    ) {
      return res.status(400).json({
        success: false,
        message: "Reset token has expired. Please request a new one.",
      });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);

    await pool.query(
      `UPDATE users
       SET password_hash = $1,
           reset_token = NULL,
           reset_expires = NULL
       WHERE id = $2`,
      [passwordHash, user.id]
    );

    return res.json({
      success: true,
      message: "Password successfully reset. You can now login.",
    });

  } catch (error) {
    console.error("Reset password error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
    });
  }
});

// UPDATE PROFILE
router.put("/profile", authenticate, async (req, res) => {
  try {
    const userId = req.user.userId;

    const { name, phone, email } = req.body;

    if (!name || !email) {
      return res.status(400).json({
        success: false,
        message: "Name and email are required.",
      });
    }

    const cleanEmail = email.trim().toLowerCase();

    const result = await pool.query(
      `UPDATE users
       SET name = $1, phone = $2, email = $3
       WHERE id = $4
       RETURNING id, name, email, phone, created_at`,
      [name.trim(), phone ? phone.trim() : null, cleanEmail, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    return res.json({
      success: true,
      message: "Profile updated successfully.",
      user: result.rows[0],
    });

  } catch (error) {
    console.error("Update profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error updating profile.",
    });
  }
});

module.exports = router;
