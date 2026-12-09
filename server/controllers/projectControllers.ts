import type { Response } from "express";
import Project from "../models/Project.js";
import Task from "../models/Task.js";
import Sprint from "../models/Sprint.js";
import Milestone from "../models/Milestone.js";
import GoalLink from "../models/GoalLink.js";
import KeyResult from "../models/KeyResult.js";
import { isAdmin, type AuthRequest } from "../middleware/authMiddleware.js";
import { canViewAllTasks } from "../utils/accessControl.js";
import {
  attachNestedSubtasks,
  enrichTaskProgress,
  extractRelationId,
} from "../services/taskHierarchy.js";

/**
 * Group a project's fetched tasks into top-level tasks with nested subtasks,
 * keeping any member-visible subtasks whose parent wasn't included.
 */
function buildProjectNestedTasks(allTasks: unknown[]) {
  const topLevelDocs: unknown[] = [];
  const childDocs: unknown[] = [];

  for (const t of allTasks) {
    const parentId = extractRelationId((t as { parentTaskId?: unknown }).parentTaskId);
    if (parentId) childDocs.push(t);
    else topLevelDocs.push(t);
  }

  const topIds = new Set(
    topLevelDocs.map((t) => String((t as { _id?: unknown })._id)),
  );
  const attachedChildren: unknown[] = [];
  const standaloneSubtasks: unknown[] = [];

  for (const child of childDocs) {
    const parentId = extractRelationId(
      (child as { parentTaskId?: unknown }).parentTaskId,
    );
    if (topIds.has(parentId)) attachedChildren.push(child);
    else standaloneSubtasks.push(child);
  }

  const nestedTopLevel = attachNestedSubtasks(topLevelDocs, attachedChildren);
  const nestedStandalone = standaloneSubtasks.map((s) => ({
    ...enrichTaskProgress(s),
    subtasks: [],
    subtaskCount: 0,
    completedSubtaskCount: 0,
  }));

  return {
    nestedTasks: [...nestedTopLevel, ...nestedStandalone],
    topLevelCount: topLevelDocs.length,
    subtaskCount: childDocs.length,
  };
}

async function userCanAccessProject(
  req: AuthRequest,
  projectId: any,
  ownerId: any,
): Promise<boolean> {
  if (!req.user) return false;
  if (isAdmin(req)) return true;
  const userIdStr = String(req.user._id);
  if (ownerId && String(ownerId) === userIdStr) return true;

  const hasTask = await Task.exists({
    projectId,
    $or: [
      { assignedTo: req.user._id },
      { createdBy: req.user._id },
      { collaborators: req.user._id },
    ],
  });
  return Boolean(hasTask);
}

export const listProjects = async (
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

    const filter: any = {};

    if (!isAdmin(req)) {
      const userTasks = await Task.find({
        $or: [
          { assignedTo: req.user._id },
          { createdBy: req.user._id },
          { collaborators: req.user._id },
        ],
      }).select("projectId");
      const projectIdsFromTasks = userTasks
        .map((t) => t.projectId)
        .filter((id) => id != null);

      filter.$or = [
        { ownerId: req.user._id },
        ...(projectIdsFromTasks.length > 0
          ? [{ _id: { $in: projectIdsFromTasks } }]
          : []),
      ];
    }

    const isSearch = Boolean(search);
    if (isSearch) filter.$text = { $search: String(search) };

    const projection = isSearch ? { score: { $meta: "textScore" } } : {};
    const sortOptions: any = isSearch
      ? { score: { $meta: "textScore" }, createdAt: -1 }
      : { createdAt: -1 };

    const total = await Project.countDocuments(filter);

    const rawProjects = await Project.find(filter, projection)
      .populate("ownerId", "name email profileImageUrl")
      .populate("teamId", "name")
      .sort(sortOptions)
      .skip(skip)
      .limit(limit);

    const projectsWithMetrics = await Promise.all(
      rawProjects.map(async (p) => {
        const taskQuery: any = { projectId: p._id };
        if (!canViewAllTasks(req)) {
          taskQuery.$or = [
            { assignedTo: req.user?._id },
            { createdBy: req.user?._id },
            { collaborators: req.user?._id },
          ];
        }

        const [tasks, activeSprints, milestones] = await Promise.all([
          Task.find(taskQuery)
            .sort({ sortOrder: 1, createdAt: -1 })
            .select(
              "title description status priority dueDate startDate progress assignedTo sprintId teamId projectId parentTaskId todoCheckList effortHours category tags createdAt",
            )
            .populate("assignedTo", "name email profileImageUrl")
            .populate("sprintId", "name status")
            .populate("parentTaskId", "title status priority"),
          Sprint.countDocuments({ projectId: p._id, status: "Active" }),
          Milestone.find({ projectId: p._id }).select("status targetDate"),
        ]);

        const { nestedTasks, subtaskCount } = buildProjectNestedTasks(tasks);
        const totalTasks = nestedTasks.length;
        const completedTasks = nestedTasks.filter((t) => t.status === "Completed").length;
        const inProgressTasks = nestedTasks.filter(
          (t) => t.status === "In Progress" || t.status === "In Review",
        ).length;
        const overdueTasks = nestedTasks.filter(
          (t) =>
            t.status !== "Completed" &&
            Boolean(t.dueDate) &&
            new Date(String(t.dueDate)).getTime() < Date.now(),
        ).length;

        const progressPercent =
          totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

        return {
          ...p.toObject(),
          tasks: nestedTasks,
          metrics: {
            totalTasks,
            completedTasks,
            inProgressTasks,
            overdueTasks,
            progressPercent,
            subtaskCount,
            activeSprints,
            totalMilestones: milestones.length,
            completedMilestones: milestones.filter((m) => m.status === "Completed")
              .length,
          },
        };
      }),
    );

    res.status(200).json({
      message: "Projects fetched successfully",
      data: {
        projects: projectsWithMetrics,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit) || 1,
        },
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const getProjectById = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const project = await Project.findById(req.params.id)
      .populate("ownerId", "name email profileImageUrl")
      .populate("teamId", "name");
    if (!project) {
      res.status(404).json({ message: "Project not found" });
      return;
    }

    if (!(await userCanAccessProject(req, project._id, project.ownerId))) {
      res.status(403).json({ message: "Access denied to this project" });
      return;
    }

    const taskQuery: any = { projectId: project._id };
    if (!isAdmin(req)) {
      taskQuery.$or = [
        { assignedTo: req.user._id },
        { createdBy: req.user._id },
        { collaborators: req.user._id },
      ];
    }

    const [tasks, goalLinks] = await Promise.all([
      Task.find(taskQuery)
        .sort({ sortOrder: 1, createdAt: -1 })
        .populate("assignedTo", "name email profileImageUrl")
        .populate("projectId", "name status")
        .populate("sprintId", "name status")
        .populate("teamId", "name")
        .populate("parentTaskId", "title status priority"),
      GoalLink.find({ projectId: project._id }).populate(
        "goalId",
        "title status priority progressPercent",
      ),
    ]);

    const { nestedTasks } = buildProjectNestedTasks(tasks);
    const linkedGoals = goalLinks
      .map((l) => l.goalId)
      .filter((g) => Boolean(g));

    res.status(200).json({
      message: "Project fetched successfully",
      data: { project, tasks: nestedTasks, linkedGoals },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const createProject = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const { name, description, status, startDate, targetDate, ownerId, teamId } =
      req.body;
    if (!name || !String(name).trim()) {
      res.status(400).json({ message: "Project name is required" });
      return;
    }

    const project = await Project.create({
      name: String(name).trim(),
      description: description ? String(description).trim() : undefined,
      status,
      startDate,
      targetDate,
      ownerId: ownerId || req.user._id,
      ...(teamId ? { teamId } : {}),
    });

    res
      .status(201)
      .json({ message: "Project created successfully", data: project });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const updateProject = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404).json({ message: "Project not found" });
      return;
    }

    if (!isAdmin(req) && String(project.ownerId) !== String(req.user._id)) {
      res.status(403).json({
        message: "Access denied. Only project owner or admins can update this project.",
      });
      return;
    }

    project.name = req.body.name ?? project.name;
    project.description = req.body.description ?? project.description;
    project.status = req.body.status ?? project.status;
    project.startDate = req.body.startDate ?? project.startDate;
    project.targetDate = req.body.targetDate ?? project.targetDate;
    project.ownerId = req.body.ownerId ?? project.ownerId;
    if (req.body.teamId !== undefined) {
      project.teamId = req.body.teamId || undefined;
    }

    const updated = await project.save();
    res
      .status(200)
      .json({ message: "Project updated successfully", data: updated });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteProject = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const project = await Project.findById(req.params.id);
    if (!project) {
      res.status(404).json({ message: "Project not found" });
      return;
    }

    if (!isAdmin(req) && String(project.ownerId) !== String(req.user._id)) {
      res.status(403).json({
        message: "Access denied. Only project owner or admins can delete this project.",
      });
      return;
    }

    await Promise.all([
      Task.updateMany(
        { projectId: project._id },
        { $unset: { projectId: "", sprintId: "" } },
      ),
      Sprint.deleteMany({ projectId: project._id }),
      Milestone.deleteMany({ projectId: project._id }),
      GoalLink.deleteMany({ projectId: project._id }),
      KeyResult.updateMany(
        { linkedProjectIds: project._id },
        { $pull: { linkedProjectIds: project._id } },
      ),
    ]);
    await project.deleteOne();
    res.status(200).json({ message: "Project deleted successfully" });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
