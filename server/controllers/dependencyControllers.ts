import type { Response } from "express";
import Dependency from "../models/Dependency.js";
import Task from "../models/Task.js";
import {
  analyzeDependencies,
  buildAdjacency,
  findCycles,
} from "../services/dependencyEngine.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";

export const listDependencies = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const { taskId } = req.query;
    const filter: any = {};
    if (taskId) {
      filter.$or = [{ fromTaskId: taskId }, { toTaskId: taskId }];
    }

    const deps = await Dependency.find(filter)
      .sort({ createdAt: -1 })
      .populate("fromTaskId", "title status priority dueDate")
      .populate("toTaskId", "title status priority dueDate");

    res
      .status(200)
      .json({ message: "Dependencies fetched successfully", data: deps });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const createDependency = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const { fromTaskId, toTaskId, type, lagHours } = req.body;
    if (!fromTaskId || !toTaskId) {
      res.status(400).json({ message: "fromTaskId and toTaskId are required" });
      return;
    }
    if (String(fromTaskId) === String(toTaskId)) {
      res.status(400).json({ message: "A task cannot depend on itself" });
      return;
    }

    const [fromTask, toTask] = await Promise.all([
      Task.findById(fromTaskId).select("_id"),
      Task.findById(toTaskId).select("_id"),
    ]);
    if (!fromTask || !toTask) {
      res.status(404).json({ message: "Both tasks must exist" });
      return;
    }

    const existingDup = await Dependency.findOne({
      fromTaskId,
      toTaskId,
      status: "Active",
    }).select("_id");
    if (existingDup) {
      res.status(400).json({ message: "Dependency already exists" });
      return;
    }

    const existingDeps = await Dependency.find({ status: "Active" })
      .select("fromTaskId toTaskId")
      .lean();
    const edges = [
      ...existingDeps.map((d) => ({
        from: String(d.fromTaskId),
        to: String(d.toTaskId),
      })),
      { from: String(fromTaskId), to: String(toTaskId) },
    ];
    const cycles = findCycles(buildAdjacency(edges));
    if (cycles.length > 0) {
      res.status(400).json({
        message: "Circular dependency detected. This link would create a cycle.",
      });
      return;
    }

    const dep = await Dependency.create({
      fromTaskId,
      toTaskId,
      type: type || "FS",
      lagHours: lagHours || 0,
      status: "Active",
    });

    res
      .status(201)
      .json({ message: "Dependency created successfully", data: dep });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteDependency = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const dep = await Dependency.findById(req.params.id);
    if (!dep) {
      res.status(404).json({ message: "Dependency not found" });
      return;
    }

    await dep.deleteOne();
    res.status(200).json({ message: "Dependency deleted successfully" });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const getDependencyAnalysis = async (
  _req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const analysis = await analyzeDependencies();
    const bottleneckIds = analysis.bottlenecks.map((b) => b.taskId);
    const taskDocs =
      bottleneckIds.length > 0
        ? await Task.find({ _id: { $in: bottleneckIds } })
            .select("_id title status priority dueDate")
            .lean()
        : [];
    const taskMap = new Map(taskDocs.map((t: any) => [String(t._id), t]));
    const enrichedBottlenecks = analysis.bottlenecks.map((b) => {
      const info = taskMap.get(String(b.taskId));
      return {
        ...b,
        title: info?.title || b.title || `Task #${String(b.taskId).slice(-6)}`,
        status: info?.status,
        priority: info?.priority,
        dueDate: info?.dueDate,
      };
    });

    res.status(200).json({
      message: "Dependency analysis computed",
      data: { ...analysis, bottlenecks: enrichedBottlenecks },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
