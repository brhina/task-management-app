import type { Response } from "express";
import KeyResult from "../models/KeyResult.js";
import Goal from "../models/Goal.js";
import Task from "../models/Task.js";
import Project from "../models/Project.js";
import GoalLink from "../models/GoalLink.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";

async function computeProgress(kr: any): Promise<number> {
  if (kr.unit === "boolean") {
    return kr.currentValue && kr.currentValue >= 1 ? 100 : 0;
  }

  if (kr.targetValue && kr.targetValue > 0 && kr.currentValue != null) {
    const start = kr.startValue || 0;
    const range = kr.targetValue - start;
    if (range <= 0) {
      return Math.min(100, Math.round((kr.currentValue / kr.targetValue) * 100));
    }
    const achieved = kr.currentValue - start;
    return Math.min(100, Math.max(0, Math.round((achieved / range) * 100)));
  }

  const taskIds = [...(kr.linkedTaskIds || [])];
  if ((kr.linkedProjectIds || []).length > 0) {
    const projectTasks = await Task.find({
      projectId: { $in: kr.linkedProjectIds },
    }).select("_id status");
    taskIds.push(...projectTasks.map((t) => t._id));
  }

  if (taskIds.length === 0) return 0;
  const tasks = await Task.find({ _id: { $in: taskIds } }).select("status");
  if (tasks.length === 0) return 0;
  const completed = tasks.filter((t) => t.status === "Completed").length;
  return Math.round((completed / tasks.length) * 100);
}

export const listKeyResults = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.objectiveId) filter.objectiveId = req.query.objectiveId;

    const krs = await KeyResult.find(filter)
      .populate("ownerId", "name email profileImageUrl")
      .sort({ createdAt: 1 });
    const data = await Promise.all(
      krs.map(async (kr) => ({
        ...kr.toObject(),
        progressPercent: await computeProgress(kr),
      })),
    );
    res.status(200).json({ message: "Key results fetched", data });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const createKeyResult = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const goal = await Goal.findById(req.body.objectiveId);
    if (!goal) {
      res.status(404).json({ message: "Goal not found" });
      return;
    }

    const kr = await KeyResult.create({
      objectiveId: req.body.objectiveId,
      title: req.body.title,
      metric: req.body.metric,
      unit: req.body.unit || "percentage",
      status: req.body.status || "In Progress",
      startValue: req.body.startValue ?? 0,
      targetValue: req.body.targetValue,
      currentValue: req.body.currentValue ?? 0,
      ownerId: req.body.ownerId,
      linkedProjectIds: req.body.linkedProjectIds || [],
      linkedTaskIds: req.body.linkedTaskIds || [],
    });

    const populated = await kr.populate("ownerId", "name email profileImageUrl");

    res.status(201).json({
      message: "Key result created",
      data: {
        ...populated.toObject(),
        progressPercent: await computeProgress(populated),
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const updateKeyResult = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const kr = await KeyResult.findById(req.params.id);
    if (!kr) {
      res.status(404).json({ message: "Key result not found" });
      return;
    }

    const fields = [
      "title",
      "metric",
      "unit",
      "status",
      "startValue",
      "targetValue",
      "currentValue",
      "ownerId",
      "linkedProjectIds",
      "linkedTaskIds",
    ] as const;
    for (const f of fields) {
      if (req.body[f] !== undefined) (kr as any)[f] = req.body[f];
    }

    const pct = await computeProgress(kr);
    if (pct >= 100) {
      kr.status = "Completed";
    }

    if (req.body.autoProgress && kr.targetValue) {
      const start = kr.startValue || 0;
      kr.currentValue = Math.round(
        start + (pct / 100) * (kr.targetValue - start),
      );
    }

    await kr.save();
    const populated = await kr.populate("ownerId", "name email profileImageUrl");
    res.status(200).json({
      message: "Key result updated",
      data: {
        ...populated.toObject(),
        progressPercent: await computeProgress(populated),
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteKeyResult = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const kr = await KeyResult.findById(req.params.id);
    if (!kr) {
      res.status(404).json({ message: "Key result not found" });
      return;
    }
    await kr.deleteOne();
    res.status(200).json({ message: "Key result deleted" });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const getOkrTree = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const goal = await Goal.findById(req.params.id);
    if (!goal) {
      res.status(404).json({ message: "Goal not found" });
      return;
    }

    const [keyResults, links] = await Promise.all([
      KeyResult.find({ objectiveId: goal._id }),
      GoalLink.find({ goalId: goal._id }),
    ]);

    const projectIds = [
      ...new Set([
        ...links
          .filter((l) => l.linkType === "GoalToProject" && l.projectId)
          .map((l) => String(l.projectId)),
        ...keyResults.flatMap((kr) => (kr.linkedProjectIds || []).map(String)),
      ]),
    ];

    const linkedTaskIds = links
      .filter((l) => l.linkType === "GoalToTask" && l.taskId)
      .map((l) => l.taskId);

    const [projects, tasks] = await Promise.all([
      Project.find({ _id: { $in: projectIds } }),
      Task.find({
        $or: [
          { projectId: { $in: projectIds } },
          { _id: { $in: linkedTaskIds } },
          { _id: { $in: keyResults.flatMap((kr) => kr.linkedTaskIds || []) } },
        ],
      }).select("title status projectId progress dueDate"),
    ]);

    const krsWithProgress = await Promise.all(
      keyResults.map(async (kr) => ({
        ...kr.toObject(),
        progressPercent: await computeProgress(kr),
        projects: projects.filter((p) =>
          (kr.linkedProjectIds || []).some(
            (id) => String(id) === String(p._id),
          ),
        ),
        tasks: tasks.filter((t) =>
          (kr.linkedTaskIds || []).some((id) => String(id) === String(t._id)),
        ),
      })),
    );

    res.status(200).json({
      message: "OKR tree",
      data: {
        goal,
        keyResults: krsWithProgress,
        projects,
        tasks,
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
