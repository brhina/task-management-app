import type { Response } from "express";
import Comment from "../models/Comment.js";
import Task from "../models/Task.js";
import TaskActivity from "../models/TaskActivity.js";
import { isAdmin, type AuthRequest } from "../middleware/authMiddleware.js";
import { logTaskActivity } from "../services/activityLogger.js";
import { resolveMentions } from "../utils/mentions.js";
import { notifyMany } from "../services/notificationService.js";
import { canUserAccessTask, extractIdList } from "../utils/accessControl.js";

export const listComments = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404).json({ message: "Task not found" });
      return;
    }
    if (!canUserAccessTask(task, req)) {
      res.status(403).json({ message: "Access denied" });
      return;
    }

    const comments = await Comment.find({ taskId: req.params.id })
      .sort({ createdAt: 1 })
      .populate("userId", "name email profileImageUrl")
      .populate("mentions", "name email");

    res.status(200).json({ message: "Comments fetched", data: comments });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const createComment = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const { content, parentCommentId } = req.body;
    if (!content?.trim()) {
      res.status(400).json({ message: "Content is required" });
      return;
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404).json({ message: "Task not found" });
      return;
    }
    if (!canUserAccessTask(task, req)) {
      res.status(403).json({ message: "Access denied" });
      return;
    }

    const mentions = await resolveMentions(content);
    const taskId = String(req.params.id);

    const comment = await Comment.create({
      taskId,
      userId: req.user._id,
      content: content.trim(),
      mentions,
      parentCommentId,
    });

    await logTaskActivity({
      taskId,
      actorId: req.user._id,
      action: "comment_added",
      meta: { commentId: String(comment._id) },
    });

    const link = `/tasks/${taskId}`;
    const actorName = req.user.name || "Someone";

    const assigneeIds = extractIdList(task.assignedTo).filter(
      (id) => id !== String(req.user?._id),
    );
    if (assigneeIds.length > 0) {
      await notifyMany(assigneeIds, {
        type: "comment_added",
        title: "New comment on your task",
        message: `${actorName} commented on "${task.title}"`,
        link,
        actorId: String(req.user._id),
        meta: { taskId, commentId: String(comment._id) },
      });
    }

    if (mentions.length > 0) {
      await notifyMany(mentions, {
        type: "mention",
        title: "You were mentioned",
        message: `${actorName} mentioned you on "${task.title}"`,
        link,
        actorId: String(req.user._id),
        meta: { taskId, commentId: String(comment._id) },
      });
    }

    const populated = await Comment.findById(comment._id)
      .populate("userId", "name email profileImageUrl")
      .populate("mentions", "name email");

    res.status(201).json({ message: "Comment created", data: populated });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteComment = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const comment = await Comment.findById(req.params.commentId);
    if (!comment) {
      res.status(404).json({ message: "Comment not found" });
      return;
    }

    const isOwner = String(comment.userId) === String(req.user._id);
    if (!isOwner && !isAdmin(req)) {
      res.status(403).json({ message: "Not authorized" });
      return;
    }

    await comment.deleteOne();
    await logTaskActivity({
      taskId: comment.taskId,
      actorId: req.user._id,
      action: "comment_deleted",
    });

    res.status(200).json({ message: "Comment deleted" });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const listActivity = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404).json({ message: "Task not found" });
      return;
    }
    if (!canUserAccessTask(task, req)) {
      res.status(403).json({ message: "Access denied" });
      return;
    }

    const activity = await TaskActivity.find({ taskId: req.params.id })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate("actorId", "name email profileImageUrl");

    res.status(200).json({ message: "Activity fetched", data: activity });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
