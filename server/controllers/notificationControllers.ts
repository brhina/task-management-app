import type { Response } from "express";
import Notification from "../models/Notification.js";
import NotificationPreference from "../models/NotificationPreference.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";
import { getTaskViewers } from "../services/socketService.js";

export const listNotifications = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const unreadOnly = req.query.unread === "true";
    const typeFilter = req.query.type as string | undefined;
    const searchQuery = req.query.search as string | undefined;
    const page = parseInt(String(req.query.page || "1"), 10) || 1;
    const limit = parseInt(String(req.query.limit || "20"), 10) || 20;

    const filter: Record<string, unknown> = { userId: req.user._id };
    if (unreadOnly) filter.read = false;

    if (typeFilter && typeFilter !== "all") {
      if (typeFilter === "tasks") {
        filter.type = { $in: ["task_assigned", "task_status_changed"] };
      } else if (typeFilter === "mentions") {
        filter.type = "mention";
      } else if (typeFilter === "comments") {
        filter.type = "comment_added";
      } else if (typeFilter === "reminders") {
        filter.type = "due_date_approaching";
      } else {
        filter.type = typeFilter;
      }
    }

    if (searchQuery && searchQuery.trim() !== "") {
      const regex = new RegExp(searchQuery.trim(), "i");
      filter.$or = [{ title: regex }, { message: regex }];
    }

    const total = await Notification.countDocuments(filter);
    const totalPages = Math.ceil(total / limit) || 1;
    const skip = (page - 1) * limit;

    const [notifications, unreadCount] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Notification.countDocuments({ userId: req.user._id, read: false }),
    ]);

    res.status(200).json({
      message: "Notifications fetched",
      data: {
        notifications,
        unreadCount,
        pagination: { total, page, totalPages, limit },
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const markRead = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const n = await Notification.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!n) {
      res.status(404).json({ message: "Notification not found" });
      return;
    }
    n.read = true;
    await n.save();
    res.status(200).json({ message: "Marked as read", data: n });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const markUnread = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const n = await Notification.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!n) {
      res.status(404).json({ message: "Notification not found" });
      return;
    }
    n.read = false;
    await n.save();
    res.status(200).json({ message: "Marked as unread", data: n });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const markAllRead = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const result = await Notification.updateMany(
      { userId: req.user._id, read: false },
      { read: true },
    );
    res.status(200).json({
      message: "All marked as read",
      data: { modified: result.modifiedCount },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteNotification = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const n = await Notification.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!n) {
      res.status(404).json({ message: "Notification not found" });
      return;
    }
    res
      .status(200)
      .json({ message: "Notification deleted", data: { id: req.params.id } });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const clearNotifications = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const readOnly = req.query.readOnly !== "false";
    const filter: Record<string, unknown> = { userId: req.user._id };
    if (readOnly) filter.read = true;

    const result = await Notification.deleteMany(filter);
    res.status(200).json({
      message: readOnly
        ? "Read notifications cleared"
        : "All notifications cleared",
      data: { deletedCount: result.deletedCount },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const getPreferences = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    let prefs = await NotificationPreference.findOne({ userId: req.user._id });
    if (!prefs) {
      prefs = await NotificationPreference.create({ userId: req.user._id });
    }
    res.status(200).json({ message: "Preferences fetched", data: prefs });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const updatePreferences = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    let prefs = await NotificationPreference.findOne({ userId: req.user._id });
    if (!prefs) {
      prefs = await NotificationPreference.create({ userId: req.user._id });
    }

    const fields = [
      "taskAssigned",
      "mentions",
      "statusChanged",
      "comments",
      "dueDateReminder",
      "digestFrequency",
      "soundEnabled",
      "doNotDisturb",
    ] as const;

    for (const f of fields) {
      if (req.body[f] !== undefined) (prefs as any)[f] = req.body[f];
    }
    await prefs.save();
    res.status(200).json({ message: "Preferences updated", data: prefs });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const getPresence = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const taskId = req.query.taskId as string;
    if (!taskId) {
      res.status(400).json({ message: "taskId is required" });
      return;
    }
    const viewers = getTaskViewers(taskId);
    res.status(200).json({ message: "Presence", data: viewers });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
