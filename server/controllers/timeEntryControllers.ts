import type { Response } from "express";
import mongoose from "mongoose";
import TimeEntry from "../models/TimeEntry.js";
import Task from "../models/Task.js";
import { isAdmin, type AuthRequest } from "../middleware/authMiddleware.js";
import { logTaskActivity } from "../services/activityLogger.js";

export const listTimeEntries = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const filter: Record<string, unknown> = {};
    if (req.query.taskId) filter.taskId = req.query.taskId;
    if (req.query.userId && isAdmin(req)) {
      filter.userId = req.query.userId;
    } else if (!isAdmin(req)) {
      filter.userId = req.user._id;
    }

    const entries = await TimeEntry.find(filter)
      .sort({ startTime: -1 })
      .populate("userId", "name email")
      .populate("taskId", "title");

    res.status(200).json({ message: "Time entries fetched", data: entries });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const createTimeEntry = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const { taskId, startTime, endTime, description, billable } = req.body;
    const task = await Task.findById(taskId);
    if (!task) {
      res.status(404).json({ message: "Task not found" });
      return;
    }

    const entry = await TimeEntry.create({
      taskId,
      userId: req.user._id,
      startTime: startTime || new Date(),
      endTime,
      description,
      billable: billable !== false,
      running: false,
    });

    await logTaskActivity({
      taskId,
      actorId: req.user._id,
      action: "time_logged",
      meta: { entryId: String(entry._id) },
    });

    res.status(201).json({ message: "Time entry created", data: entry });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const updateTimeEntry = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const entry = await TimeEntry.findById(req.params.id);
    if (!entry) {
      res.status(404).json({ message: "Time entry not found" });
      return;
    }

    if (
      String(entry.userId) !== String(req.user._id) &&
      !isAdmin(req)
    ) {
      res.status(403).json({ message: "Not authorized" });
      return;
    }

    if (req.body.startTime !== undefined) entry.startTime = req.body.startTime;
    if (req.body.endTime !== undefined) entry.endTime = req.body.endTime;
    if (req.body.description !== undefined) {
      entry.description = req.body.description;
    }
    if (req.body.billable !== undefined) entry.billable = req.body.billable;
    if (req.body.running !== undefined) entry.running = req.body.running;

    await entry.save();
    res.status(200).json({ message: "Time entry updated", data: entry });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteTimeEntry = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const entry = await TimeEntry.findById(req.params.id);
    if (!entry) {
      res.status(404).json({ message: "Time entry not found" });
      return;
    }

    if (
      String(entry.userId) !== String(req.user._id) &&
      !isAdmin(req)
    ) {
      res.status(403).json({ message: "Not authorized" });
      return;
    }

    await entry.deleteOne();
    res.status(200).json({ message: "Time entry deleted" });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const startTimer = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404).json({ message: "Task not found" });
      return;
    }

    const existing = await TimeEntry.findOne({
      userId: req.user._id,
      running: true,
    });
    if (existing) {
      res.status(400).json({
        message: "You already have a running timer",
        data: existing,
      });
      return;
    }

    const taskId = String(req.params.id);
    const entry = await TimeEntry.create({
      taskId,
      userId: req.user._id,
      startTime: new Date(),
      billable: req.body.billable !== false,
      description: req.body.description,
      running: true,
    });

    await logTaskActivity({
      taskId,
      actorId: req.user._id,
      action: "timer_started",
    });

    res.status(201).json({ message: "Timer started", data: entry });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const stopTimer = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const entry = await TimeEntry.findOne({
      userId: req.user._id,
      taskId: req.params.id,
      running: true,
    });

    if (!entry) {
      res.status(404).json({ message: "No running timer for this task" });
      return;
    }

    entry.endTime = new Date();
    entry.running = false;
    await entry.save();

    await logTaskActivity({
      taskId: String(req.params.id),
      actorId: req.user._id,
      action: "timer_stopped",
    });

    res.status(200).json({ message: "Timer stopped", data: entry });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const timeReport = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const match: Record<string, unknown> = {
      running: false,
      endTime: { $exists: true },
    };

    if (req.query.taskId) {
      match.taskId = new mongoose.Types.ObjectId(String(req.query.taskId));
    }
    if (req.query.userId && isAdmin(req)) {
      match.userId = new mongoose.Types.ObjectId(String(req.query.userId));
    } else if (!isAdmin(req)) {
      match.userId = new mongoose.Types.ObjectId(String(req.user._id));
    }
    if (req.query.from || req.query.to) {
      match.startTime = {};
      if (req.query.from) {
        (match.startTime as any).$gte = new Date(String(req.query.from));
      }
      if (req.query.to) {
        (match.startTime as any).$lte = new Date(String(req.query.to));
      }
    }

    if (req.query.projectId) {
      const taskIds = await Task.find({
        projectId: req.query.projectId,
      }).distinct("_id");
      match.taskId = { $in: taskIds };
    }

    const entries = await TimeEntry.find(match);
    let totalMs = 0;
    let billableMs = 0;
    let nonBillableMs = 0;

    for (const e of entries) {
      if (!e.endTime) continue;
      const ms = e.endTime.getTime() - e.startTime.getTime();
      totalMs += ms;
      if (e.billable) billableMs += ms;
      else nonBillableMs += ms;
    }

    const byUser: Record<string, number> = {};
    const byTask: Record<string, number> = {};
    for (const e of entries) {
      if (!e.endTime) continue;
      const hours =
        (e.endTime.getTime() - e.startTime.getTime()) / (1000 * 60 * 60);
      const uid = String(e.userId);
      const tid = String(e.taskId);
      byUser[uid] = (byUser[uid] || 0) + hours;
      byTask[tid] = (byTask[tid] || 0) + hours;
    }

    res.status(200).json({
      message: "Time report",
      data: {
        totalHours: totalMs / (1000 * 60 * 60),
        billableHours: billableMs / (1000 * 60 * 60),
        nonBillableHours: nonBillableMs / (1000 * 60 * 60),
        entryCount: entries.length,
        byUser,
        byTask,
        entries,
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
