import type { Response } from "express";
import mongoose from "mongoose";
import InsightSnapshot from "../models/InsightSnapshot.js";
import Project from "../models/Project.js";
import Task from "../models/Task.js";
import User from "../models/User.js";
import Dependency from "../models/Dependency.js";
import {
  buildWorkosSummary,
  type WorkosScopeType,
} from "../services/workosSummary.js";
import { isAdmin, type AuthRequest } from "../middleware/authMiddleware.js";
import { extractIdList } from "../utils/accessControl.js";

async function getOrComputeSnapshot(params: {
  scopeType: WorkosScopeType;
  scopeId: mongoose.Types.ObjectId | null;
  refresh: boolean;
  maxAgeMinutes: number;
  compute: () => Promise<Record<string, unknown>>;
}) {
  if (!params.refresh) {
    const latest = await InsightSnapshot.findOne({
      scopeType: params.scopeType,
      scopeId: params.scopeId,
    }).sort({ computedAt: -1 });

    if (latest) {
      const ageMs = Date.now() - new Date(latest.computedAt).getTime();
      if (ageMs <= params.maxAgeMinutes * 60 * 1000) {
        return latest.payload;
      }
    }
  }

  const payload = await params.compute();
  await InsightSnapshot.create({
    scopeType: params.scopeType,
    scopeId: params.scopeId,
    computedAt: new Date(),
    payload,
  });
  return payload;
}

/**
 * GET /api/workos/summary?scope=all|project|user&targetId=...&refresh=true
 * Unified WorkOS intelligence endpoint replacing duplicate org/project/user handlers.
 */
export const getWorkosSummary = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const refresh = req.query.refresh === "true";
    const maxAgeMinutes = Number(req.query.maxAgeMinutes || 5);
    const scopeParam = String(req.query.scope || "all").toLowerCase();
    const targetId = req.query.targetId ? String(req.query.targetId) : "";
    const admin = isAdmin(req);

    if (scopeParam === "project") {
      if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) {
        res.status(400).json({ message: "Valid targetId is required for project scope" });
        return;
      }

      if (!admin) {
        const proj = await Project.findById(targetId).select("ownerId");
        const isOwner = proj && String(proj.ownerId) === String(req.user._id);
        const hasTask = await Task.exists({
          projectId: targetId,
          $or: [
            { assignedTo: req.user._id },
            { createdBy: req.user._id },
            { collaborators: req.user._id },
          ],
        });
        if (!isOwner && !hasTask) {
          res.status(403).json({ message: "Access denied for this project scope" });
          return;
        }
      }

      const projectObjId = new mongoose.Types.ObjectId(targetId);
      const payload = await getOrComputeSnapshot({
        scopeType: "Project",
        scopeId: projectObjId,
        refresh,
        maxAgeMinutes,
        compute: () =>
          buildWorkosSummary({ scopeType: "Project", projectId: projectObjId }),
      });
      res.status(200).json({ message: "WorkOS project summary", data: payload });
      return;
    }

    if (scopeParam === "user" || (!admin && scopeParam === "all")) {
      const effectiveUserId =
        targetId && admin ? targetId : String(req.user._id);
      if (!admin && targetId && targetId !== String(req.user._id)) {
        res
          .status(403)
          .json({ message: "Members can only inspect their own WorkOS scope" });
        return;
      }
      if (!mongoose.Types.ObjectId.isValid(effectiveUserId)) {
        res.status(400).json({ message: "Valid user targetId is required" });
        return;
      }

      const userObjId = new mongoose.Types.ObjectId(effectiveUserId);
      const payload = await getOrComputeSnapshot({
        scopeType: "User",
        scopeId: userObjId,
        refresh,
        maxAgeMinutes,
        compute: () =>
          buildWorkosSummary({ scopeType: "User", userId: userObjId }),
      });
      res.status(200).json({ message: "WorkOS user summary", data: payload });
      return;
    }

    const payload = await getOrComputeSnapshot({
      scopeType: "All",
      scopeId: null,
      refresh,
      maxAgeMinutes,
      compute: () => buildWorkosSummary({ scopeType: "All" }),
    });
    res.status(200).json({ message: "WorkOS summary", data: payload });
  } catch (error: any) {
    const status = error.message === "Project not found" || error.message === "User not found" ? 404 : 500;
    res.status(status).json({ message: error.message });
  }
};

export const getWorkosScopes = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const admin = isAdmin(req);
    let projectFilter: Record<string, unknown> = {};
    let userFilter: Record<string, unknown> = {};

    if (!admin) {
      userFilter = { _id: req.user._id };
      const userTasks = await Task.find({
        $or: [
          { assignedTo: req.user._id },
          { createdBy: req.user._id },
          { collaborators: req.user._id },
        ],
      }).select("projectId");
      const projectIdsFromTasks = userTasks.map((t) => t.projectId).filter(Boolean);

      projectFilter = {
        $or: [
          { ownerId: req.user._id },
          ...(projectIdsFromTasks.length > 0
            ? [{ _id: { $in: projectIdsFromTasks } }]
            : []),
        ],
      };
    }

    const [projects, users] = await Promise.all([
      Project.find(projectFilter).select("_id name key status").sort({ name: 1 }),
      User.find(userFilter)
        .select("_id name email weeklyCapacityHours")
        .sort({ name: 1 }),
    ]);

    res.status(200).json({
      message: "WorkOS scopes fetched",
      data: {
        projects: projects.map((p) => ({
          _id: String(p._id),
          name: p.name,
          key: (p as any).key,
          status: p.status,
        })),
        members: users.map((u) => ({
          _id: String(u._id),
          name: u.name || "Team Member",
          email: u.email || "",
          weeklyCapacityHours: u.weeklyCapacityHours ?? 40,
        })),
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const executeWorkosAction = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const { actionType } = req.body;

    // Invalidate all cached snapshots after action mutates underlying tasks
    await InsightSnapshot.deleteMany({});

    if (actionType === "triage_overdue") {
      const now = new Date();
      const overdueTasks = await Task.find({
        status: { $ne: "Completed" },
        dueDate: { $lt: now },
      });

      let updatedCount = 0;
      for (const t of overdueTasks) {
        t.dueDate = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
        await t.save();
        updatedCount++;
      }

      res.status(200).json({
        success: true,
        message: `Successfully triaged ${updatedCount} overdue task(s). Extended due dates by 3 days.`,
        updatedCount,
      });
      return;
    }

    if (
      actionType === "unblock_dependencies" ||
      actionType === "elevate_blockers"
    ) {
      const deps = await Dependency.find({ status: "Active" }).lean();
      const prereqIds = [...new Set(deps.map((d) => String(d.fromTaskId)))];
      const candidates =
        prereqIds.length > 0
          ? await Task.find({
              _id: { $in: prereqIds },
              status: { $ne: "Completed" },
              priority: { $in: ["Low", "Medium"] },
            }).limit(10)
          : await Task.find({
              status: { $ne: "Completed" },
              dueDate: { $lt: new Date() },
              priority: { $in: ["Low", "Medium"] },
            }).limit(5);

      let updatedCount = 0;
      const now = new Date();
      for (const t of candidates) {
        t.priority =
          t.dueDate && new Date(t.dueDate) < now ? "Critical" : "High";
        await t.save();
        updatedCount++;
      }

      res.status(200).json({
        success: true,
        message:
          prereqIds.length > 0
            ? `Elevated priority for ${updatedCount} prerequisite task(s) blocking dependent work.`
            : `Elevated priority for ${updatedCount} overdue bottleneck task(s).`,
        updatedCount,
      });
      return;
    }

    if (actionType === "rebalance_workload") {
      const [users, openTasks] = await Promise.all([
        User.find({}).select("_id name email weeklyCapacityHours").lean(),
        Task.find({
          status: { $ne: "Completed" },
          parentTaskId: { $exists: false },
        }).sort({ priority: 1, dueDate: -1 }),
      ]);

      const loadByUser = new Map<
        string,
        { name: string; cap: number; hours: number; movable: any[] }
      >();
      for (const u of users) {
        loadByUser.set(String(u._id), {
          name: u.name || "Member",
          cap: u.weeklyCapacityHours || 40,
          hours: 0,
          movable: [],
        });
      }

      for (const t of openTasks) {
        const assigneeIds = extractIdList(t.assignedTo);
        if (assigneeIds.length === 0) continue;
        const perHours = (t.effortHours || 4) / assigneeIds.length;
        for (const uid of assigneeIds) {
          const entry = loadByUser.get(uid);
          if (!entry) continue;
          entry.hours += perHours;
          if (
            assigneeIds.length === 1 &&
            t.status === "Pending" &&
            t.priority !== "Critical"
          ) {
            entry.movable.push(t);
          }
        }
      }

      const sorted = [...loadByUser.entries()].sort(
        (a, b) => a[1].hours / a[1].cap - b[1].hours / b[1].cap,
      );

      let updatedCount = 0;
      const movedTitles: string[] = [];
      if (sorted.length >= 2) {
        const [leastId, leastInfo] = sorted[0];
        const [, mostInfo] = sorted[sorted.length - 1];
        const leastUtil = leastInfo.hours / leastInfo.cap;
        const mostUtil = mostInfo.hours / mostInfo.cap;

        if (
          mostUtil > 0.85 &&
          leastUtil < mostUtil - 0.15 &&
          mostInfo.movable.length > 0
        ) {
          for (const task of mostInfo.movable.slice(0, 3)) {
            const taskHours = task.effortHours || 4;
            if (mostInfo.hours - taskHours < leastInfo.hours) break;
            task.assignedTo = Array.isArray(task.assignedTo)
              ? ([new mongoose.Types.ObjectId(leastId)] as any)
              : (leastId as any);
            await task.save();
            mostInfo.hours -= taskHours;
            leastInfo.hours += taskHours;
            updatedCount++;
            movedTitles.push(task.title);
          }
        }
      }

      res.status(200).json({
        success: true,
        message:
          updatedCount > 0
            ? `Rebalanced ${updatedCount} task(s) to balance team capacity (${movedTitles.join(", ")}).`
            : "Workload distribution evaluated. Capacity is already balanced across members.",
        updatedCount,
      });
      return;
    }

    res.status(400).json({ message: `Unknown action type: ${actionType}` });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
