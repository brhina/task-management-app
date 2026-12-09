import type { Response } from "express";
import User from "../models/User.js";
import Invite from "../models/Invite.js";
import bcrypt from "bcryptjs";
import { generateToken } from "../utils/jwtUtils.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";
import { emailTemplate, sendEmail } from "../services/emailService.js";

function sanitizeUserResponse(user: any) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    profileImageUrl: user.profileImageUrl || "",
    weeklyCapacityHours: user.weeklyCapacityHours ?? 40,
  };
}

export const registerUser = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const {
      name,
      email,
      password,
      profileImageUrl,
      inviteToken,
      adminInviteToken,
    } = req.body;

    const normalizedEmail = String(email || "").trim().toLowerCase();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      res.status(400).json({ message: "User already exists" });
      return;
    }

    const tokenValue = String(inviteToken || adminInviteToken || "").trim();
    const existingCount = await User.countDocuments();
    const isFirstUser = existingCount === 0;

    let validInvite: any = null;
    let role: "Admin" | "Member" = "Member";

    if (isFirstUser) {
      role = "Admin";
    } else if (
      process.env.ADMIN_INVITE_TOKEN &&
      tokenValue === process.env.ADMIN_INVITE_TOKEN
    ) {
      role = "Admin";
    } else if (tokenValue) {
      validInvite = await Invite.findOne({
        token: tokenValue,
        expiresAt: { $gt: new Date() },
      });
      if (!validInvite) {
        res.status(400).json({ message: "Invalid or expired invite token" });
        return;
      }
      if (
        validInvite.email &&
        validInvite.email.toLowerCase() !== normalizedEmail
      ) {
        res.status(403).json({
          message: "Invite token is bound to a different email address",
        });
        return;
      }
      role = validInvite.role === "Admin" ? "Admin" : "Member";
    } else if (process.env.ALLOW_PUBLIC_SIGNUP === "true") {
      role = "Member";
    } else {
      res.status(403).json({
        message:
          "Self-service registration is restricted. Use an invite link from an Admin.",
      });
      return;
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      password: hashedPassword,
      profileImageUrl: profileImageUrl || "",
      role,
    });

    if (validInvite) {
      await Invite.deleteOne({ _id: validInvite._id });
    }

    void sendEmail({
      to: newUser.email,
      subject: "Welcome to Cadence",
      html: emailTemplate({
        title: `Welcome to Cadence, ${newUser.name}`,
        body: "<p>Your workspace account is ready.</p>",
        ctaLabel: "Open Dashboard",
        ctaUrl: `${process.env.CLIENT_URL || "http://localhost:5173"}/dashboard`,
      }),
    }).catch(() => {});

    res.status(201).json({
      message: "User created successfully",
      token: generateToken(String(newUser._id)),
      user: sanitizeUserResponse(newUser),
    });
  } catch (error: any) {
    console.error("Registration error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

export const loginUser = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const { password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      res.status(400).json({ message: "Invalid credentials" });
      return;
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      res.status(400).json({ message: "Invalid credentials" });
      return;
    }

    res.status(200).json({
      message: "Logged in successfully",
      token: generateToken(String(user._id)),
      user: sanitizeUserResponse(user),
    });
  } catch (error: any) {
    console.error("Login error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

export const getUserProfile = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }
    const user = await User.findById(req.user._id).select("-password");
    if (!user) {
      res.status(404).json({ message: "User not found" });
      return;
    }

    res.status(200).json(sanitizeUserResponse(user));
  } catch (error: any) {
    console.error("Get profile error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

export const updateUserProfile = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }
    const user = await User.findById(req.user._id).select("-password");
    if (!user) {
      res.status(404).json({ message: "User not found" });
      return;
    }

    if (req.body.name !== undefined) user.name = req.body.name || user.name;
    if (req.body.email !== undefined) {
      user.email = String(req.body.email || user.email).trim().toLowerCase();
    }
    if (req.body.profileImageUrl !== undefined) {
      user.profileImageUrl = req.body.profileImageUrl;
    }

    if (req.body.password) {
      const salt = await bcrypt.genSalt(10);
      user.password = await bcrypt.hash(req.body.password, salt);
    }

    const updatedUser = await user.save();
    res.status(200).json({
      message: "Profile updated successfully",
      user: {
        ...sanitizeUserResponse(updatedUser),
        token: generateToken(String(updatedUser._id)),
      },
    });
  } catch (error: any) {
    console.error("Update profile error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};
