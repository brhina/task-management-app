import crypto from "crypto";
import type { Response } from "express";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import Task from "../models/Task.js";
import User from "../models/User.js";
import Team from "../models/Team.js";
import Invite from "../models/Invite.js";
import NotificationPreference from "../models/NotificationPreference.js";
import { isAdmin, type AuthRequest } from "../middleware/authMiddleware.js";
import { cleanupMemberReferences } from "../services/memberService.js";
import { emailTemplate, sendEmail } from "../services/emailService.js";

export const getAllUsers = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const { search, page: pageStr, limit: limitStr } = req.query;
    const page = Math.max(1, parseInt(String(pageStr || "1"), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(limitStr || "50"), 10) || 50));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    const isSearch = Boolean(search);
    if (isSearch) {
      filter.$text = { $search: String(search) };
    }

    const total = await User.countDocuments(filter);
    const projection = isSearch ? { score: { $meta: "textScore" } } : {};
    const sortOptions = isSearch
      ? ({ score: { $meta: "textScore" } } as any)
      : ({ createdAt: 1 } as any);

    const users = await User.find(filter, projection)
      .sort(sortOptions)
      .skip(skip)
      .limit(limit)
      .select("-password");

    const userIds = users.map((u) => u._id);
    const admin = isAdmin(req);

    // Aggregate open & completed task counts once rather than issuing N*3 queries
    const countMap = new Map<
      string,
      { pending: number; inProgress: number; completed: number }
    >();

    if (userIds.length > 0) {
      const targetIds = admin ? userIds : [req.user._id];
      const agg = await Task.aggregate([
        { $match: { assignedTo: { $in: targetIds } } },
        { $unwind: "$assignedTo" },
        { $match: { assignedTo: { $in: targetIds } } },
        {
          $group: {
            _id: { userId: "$assignedTo", status: "$status" },
            count: { $sum: 1 },
          },
        },
      ]);

      for (const row of agg) {
        const uid = String(row._id.userId);
        const entry = countMap.get(uid) || {
          pending: 0,
          inProgress: 0,
          completed: 0,
        };
        if (row._id.status === "Pending") entry.pending = row.count;
        else if (row._id.status === "In Progress") entry.inProgress = row.count;
        else if (row._id.status === "Completed") entry.completed = row.count;
        countMap.set(uid, entry);
      }
    }

    const usersWithTaskCounts = users.map((user) => {
      const userId = String(user._id);
      const isSelf = userId === String(req.user?._id);
      const counts =
        admin || isSelf
          ? countMap.get(userId) || { pending: 0, inProgress: 0, completed: 0 }
          : { pending: 0, inProgress: 0, completed: 0 };

      return {
        ...user.toObject(),
        weeklyCapacityHours: user.weeklyCapacityHours ?? 40,
        pendingTasks: counts.pending,
        inProgressTasks: counts.inProgress,
        completedTasks: counts.completed,
      };
    });

    res.status(200).json({
      users: usersWithTaskCounts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error: any) {
    console.error("Error fetching users:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

export const getUserById = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const user = await User.findById(req.params.id).select("-password");
    if (!user) {
      res.status(404).json({ message: "User not found" });
      return;
    }
    res.status(200).json(user);
  } catch (error: any) {
    console.error("Error fetching user:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

export const createUser = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const { name, email, password, role, weeklyCapacityHours } = req.body;
    const normalizedEmail = String(email || "").trim().toLowerCase();

    const existing = await User.findOne({ email: normalizedEmail }).select("_id");
    if (existing) {
      res.status(400).json({ message: "A user with this email already exists" });
      return;
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(String(password), salt);

    const created = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      password: hashedPassword,
      role: role === "Admin" ? "Admin" : "Member",
      weeklyCapacityHours: weeklyCapacityHours ?? 40,
    });

    res.status(201).json({
      message: "User created successfully",
      user: {
        _id: created._id,
        name: created.name,
        email: created.email,
        role: created.role,
        profileImageUrl: created.profileImageUrl || "",
        weeklyCapacityHours: created.weeklyCapacityHours ?? 40,
      },
    });
  } catch (error: any) {
    console.error("Error creating user:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

export const updateUserRole = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const id = String(req.params.id);
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ message: "Invalid user ID" });
      return;
    }

    const targetRole: "Admin" | "Member" =
      req.body.role === "Admin" ? "Admin" : "Member";

    const user = await User.findById(id).select("-password");
    if (!user) {
      res.status(404).json({ message: "User not found" });
      return;
    }

    if (user.role === "Admin" && targetRole === "Member") {
      const adminCount = await User.countDocuments({ role: "Admin" });
      if (adminCount <= 1) {
        res.status(400).json({ message: "Cannot demote the last Admin" });
        return;
      }
    }

    user.role = targetRole;
    await user.save();

    res.status(200).json({
      message: "User role updated successfully",
      user,
    });
  } catch (error: any) {
    console.error("Error updating user role:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

export const inviteUser = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const email = req.body.email
      ? String(req.body.email).trim().toLowerCase()
      : undefined;
    const role: "Admin" | "Member" =
      req.body.role === "Admin" ? "Admin" : "Member";

    if (email) {
      const existing = await User.findOne({ email }).select("_id");
      if (existing) {
        res
          .status(400)
          .json({ message: "A user with this email already exists" });
        return;
      }
    }

    const token = crypto.randomBytes(24).toString("hex");
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invite = await Invite.create({
      email,
      token,
      role,
      expiresAt,
      createdBy: req.user._id,
    });

    const clientUrl = process.env.CLIENT_URL || "http://localhost:5173";
    const inviteUrl = `${clientUrl}/signUp?inviteToken=${token}`;

    if (email) {
      void sendEmail({
        to: email,
        subject: "You are invited to Cadence",
        html: emailTemplate({
          title: `Join Cadence as ${role}`,
          body: `<p>${req.user.name} invited you to join Cadence as a <strong>${role}</strong>.</p>`,
          ctaLabel: "Accept Invite",
          ctaUrl: inviteUrl,
        }),
      }).catch(() => {});
    }

    res.status(201).json({
      message: "Invite created successfully",
      invite,
      inviteUrl,
    });
  } catch (error: any) {
    console.error("Error creating invite:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

export const getPendingInvites = async (
  _req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const invites = await Invite.find({ expiresAt: { $gt: new Date() } })
      .sort({ createdAt: -1 })
      .populate("createdBy", "name email");
    res.status(200).json({ invites });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const revokeInvite = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const invite = await Invite.findByIdAndDelete(req.params.id);
    if (!invite) {
      res.status(404).json({ message: "Invite not found" });
      return;
    }
    res.status(200).json({ message: "Invite revoked" });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteUser = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json({ message: "Invalid user ID" });
      return;
    }
    if (String(id) === String(req.user?._id)) {
      res.status(400).json({ message: "Cannot delete your own account here" });
      return;
    }

    const user = await User.findById(id);
    if (!user) {
      res.status(404).json({ message: "User not found" });
      return;
    }

    if (user.role === "Admin") {
      const adminCount = await User.countDocuments({ role: "Admin" });
      if (adminCount <= 1) {
        res.status(400).json({ message: "Cannot delete the last Admin" });
        return;
      }
    }

    await cleanupMemberReferences(id);
    await Promise.all([
      NotificationPreference.deleteMany({ userId: id }),
      User.findByIdAndDelete(id),
    ]);

    res.status(200).json({ message: "User deleted successfully" });
  } catch (error: any) {
    console.error("Error deleting user:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};

export const getUserPerformance = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }
    const userId = Array.isArray(req.params.id)
      ? req.params.id[0]
      : req.params.id;

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      res.status(400).json({ message: "Invalid user ID" });
      return;
    }

    if (!isAdmin(req) && String(userId) !== String(req.user._id)) {
      res.status(403).json({
        message: "Access denied. You can only view your own performance dashboard.",
      });
      return;
    }

    const user = await User.findById(userId).select("-password");
    if (!user) {
      res.status(404).json({ message: "User not found" });
      return;
    }

    const userTeams = await Team.find({ memberIds: user._id }).select(
      "name description",
    );
    const userObjId = new mongoose.Types.ObjectId(userId);
    const now = new Date();
    const topLevelMatch = {
      $or: [{ parentTaskId: null }, { parentTaskId: { $exists: false } }],
    };

    const [
      byStatus,
      byPriority,
      byProject,
      overdue,
      recentTasks,
      completedLast30,
    ] = await Promise.all([
      Task.aggregate([
        { $match: { assignedTo: userObjId, ...topLevelMatch } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $match: { assignedTo: userObjId, ...topLevelMatch } },
        { $group: { _id: "$priority", count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $match: { assignedTo: userObjId, ...topLevelMatch } },
        {
          $group: {
            _id: "$projectId",
            total: { $sum: 1 },
            completed: {
              $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] },
            },
          },
        },
        {
          $lookup: {
            from: "projects",
            localField: "_id",
            foreignField: "_id",
            as: "project",
          },
        },
        { $unwind: { path: "$project", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            projectName: { $ifNull: ["$project.name", "Unassigned Project"] },
            total: 1,
            completed: 1,
          },
        },
      ]),
      Task.countDocuments({
        assignedTo: user._id,
        status: { $ne: "Completed" },
        dueDate: { $lt: now },
        ...topLevelMatch,
      }),
      Task.find({ assignedTo: user._id })
        .sort({ updatedAt: -1 })
        .limit(15)
        .select(
          "title status priority dueDate projectId updatedAt parentTaskId assignedTo",
        )
        .populate("projectId", "name")
        .populate({
          path: "parentTaskId",
          select: "title status priority projectId assignedTo",
          populate: { path: "projectId", select: "name" },
        }),
      Task.countDocuments({
        assignedTo: user._id,
        status: "Completed",
        updatedAt: { $gte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) },
        ...topLevelMatch,
      }),
    ]);

    const statusMap: Record<string, number> = {};
    byStatus.forEach((r) => {
      statusMap[r._id] = r.count;
    });
    const priorityMap: Record<string, number> = {};
    byPriority.forEach((r) => {
      priorityMap[r._id] = r.count;
    });

    const totalTasks = Object.values(statusMap).reduce((a, b) => a + b, 0);
    const completedTasks = statusMap["Completed"] || 0;
    const inProgressTasks = statusMap["In Progress"] || 0;
    const pendingTasks = statusMap["Pending"] || 0;
    const completionRate =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const activeWorkload = pendingTasks + inProgressTasks;
    let workloadStatus = "Idle";
    if (activeWorkload > 8) workloadStatus = "Heavy";
    else if (activeWorkload > 3) workloadStatus = "Balanced";
    else if (activeWorkload > 0) workloadStatus = "Light";

    res.status(200).json({
      message: "User performance data",
      data: {
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          profileImageUrl: user.profileImageUrl,
          role: user.role,
          weeklyCapacityHours: user.weeklyCapacityHours ?? 40,
          teams: userTeams,
        },
        statistics: {
          totalTasks,
          completedTasks,
          inProgressTasks,
          pendingTasks,
          overdueTasks: overdue,
          completedLast30Days: completedLast30,
          completionRate,
          workloadStatus,
          byStatus: statusMap,
          byPriority: priorityMap,
          byProject,
        },
        recentTasks,
      },
    });
  } catch (error: any) {
    console.error("Error fetching user performance:", error.message);
    res.status(500).json({ message: "Server error" });
  }
};
