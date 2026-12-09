import type { Response } from "express";
import Goal from "../models/Goal.js";
import GoalLink from "../models/GoalLink.js";
import Task from "../models/Task.js";
import Project from "../models/Project.js";
import { isAdmin, type AuthRequest } from "../middleware/authMiddleware.js";

export const listGoals = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const {
      search,
      timeframe,
      status,
      category,
      ownerId,
      page: pageStr,
      limit: limitStr,
    } = req.query;
    const page = Math.max(1, parseInt(String(pageStr || "1"), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(limitStr || "50"), 10) || 50));
    const skip = (page - 1) * limit;

    const filter: any = {};

    if (!isAdmin(req)) {
      const [links, userTasks] = await Promise.all([
        GoalLink.find({}).select("goalId projectId taskId"),
        Task.find({
          $or: [
            { assignedTo: req.user._id },
            { createdBy: req.user._id },
            { collaborators: req.user._id },
          ],
        }).select("_id projectId"),
      ]);
      const userTaskIds = userTasks.map((t) => String(t._id));
      const userProjectIdsFromTasks = userTasks
        .map((t) => (t.projectId ? String(t.projectId) : ""))
        .filter(Boolean);

      const accessibleGoalIds = links
        .filter(
          (l) =>
            (l.taskId && userTaskIds.includes(String(l.taskId))) ||
            (l.projectId && userProjectIdsFromTasks.includes(String(l.projectId))),
        )
        .map((l) => l.goalId);

      filter.$or = [
        { ownerId: req.user._id },
        ...(accessibleGoalIds.length > 0
          ? [{ _id: { $in: accessibleGoalIds } }]
          : []),
      ];
    }

    const isSearch = Boolean(search);
    if (isSearch) filter.$text = { $search: String(search) };
    if (timeframe) filter.timeframe = timeframe;
    if (status) filter.status = status;
    if (category) filter.category = category;
    if (ownerId) filter.ownerId = ownerId;

    const projection = isSearch ? { score: { $meta: "textScore" } } : {};
    const sortOptions: any = isSearch
      ? { score: { $meta: "textScore" }, createdAt: -1 }
      : { createdAt: -1 };

    const total = await Goal.countDocuments(filter);

    const goals = await Goal.find(filter, projection)
      .populate("ownerId", "name email profileImageUrl")
      .sort(sortOptions)
      .skip(skip)
      .limit(limit);

    res.status(200).json({
      message: "Goals fetched successfully",
      data: {
        goals,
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

export const getGoalById = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const goal = await Goal.findById(req.params.id).populate(
      "ownerId",
      "name email profileImageUrl",
    );
    if (!goal) {
      res.status(404).json({ message: "Goal not found" });
      return;
    }

    const links = await GoalLink.find({ goalId: goal._id });
    const projectIds = links.filter((l) => l.projectId).map((l) => l.projectId);
    const taskIds = links.filter((l) => l.taskId).map((l) => l.taskId);

    const [linkedProjects, linkedTasks] = await Promise.all([
      projectIds.length
        ? Project.find({ _id: { $in: projectIds } }).select("name status")
        : Promise.resolve([]),
      taskIds.length
        ? Task.find({ _id: { $in: taskIds } }).select(
            "title status priority dueDate",
          )
        : Promise.resolve([]),
    ]);

    res.status(200).json({
      message: "Goal fetched successfully",
      data: { goal, linkedProjects, linkedTasks },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const createGoal = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const {
      title,
      objective,
      metric,
      targetValue,
      currentValue,
      ownerId,
      timeframe,
      status,
      category,
      priority,
      startDate,
      endDate,
    } = req.body;
    if (!title || !String(title).trim()) {
      res.status(400).json({ message: "Goal title is required" });
      return;
    }

    const goal = await Goal.create({
      title: String(title).trim(),
      objective: objective ? String(objective).trim() : undefined,
      metric: metric ? String(metric).trim() : undefined,
      targetValue,
      currentValue,
      ownerId: ownerId || req.user._id,
      timeframe,
      status,
      category,
      priority,
      startDate,
      endDate,
    });

    const populatedGoal = await goal.populate(
      "ownerId",
      "name email profileImageUrl",
    );

    res
      .status(201)
      .json({ message: "Goal created successfully", data: populatedGoal });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const updateGoal = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const goal = await Goal.findById(req.params.id);
    if (!goal) {
      res.status(404).json({ message: "Goal not found" });
      return;
    }

    goal.title = req.body.title ?? goal.title;
    goal.objective = req.body.objective ?? goal.objective;
    goal.metric = req.body.metric ?? goal.metric;
    goal.targetValue = req.body.targetValue ?? goal.targetValue;
    goal.currentValue = req.body.currentValue ?? goal.currentValue;
    goal.ownerId = req.body.ownerId ?? goal.ownerId;
    goal.timeframe = req.body.timeframe ?? goal.timeframe;
    goal.status = req.body.status ?? goal.status;
    goal.category = req.body.category ?? goal.category;
    goal.priority = req.body.priority ?? goal.priority;
    goal.startDate = req.body.startDate ?? goal.startDate;
    goal.endDate = req.body.endDate ?? goal.endDate;

    const updated = await goal.save();
    const populated = await updated.populate(
      "ownerId",
      "name email profileImageUrl",
    );
    res
      .status(200)
      .json({ message: "Goal updated successfully", data: populated });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const deleteGoal = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const goal = await Goal.findById(req.params.id);
    if (!goal) {
      res.status(404).json({ message: "Goal not found" });
      return;
    }

    await Promise.all([
      GoalLink.deleteMany({ goalId: goal._id }),
      Task.updateMany({}, { $pull: { goalIds: goal._id } }),
    ]);
    await goal.deleteOne();

    res.status(200).json({ message: "Goal deleted successfully" });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const linkGoalToProject = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const { projectId } = req.body;
    const [goal, project] = await Promise.all([
      Goal.findById(req.params.id),
      Project.findById(projectId),
    ]);
    if (!goal) {
      res.status(404).json({ message: "Goal not found" });
      return;
    }
    if (!project) {
      res.status(404).json({ message: "Project not found" });
      return;
    }

    const link = await GoalLink.findOneAndUpdate(
      {
        goalId: goal._id,
        projectId: project._id,
        linkType: "GoalToProject",
      },
      {
        $setOnInsert: {
          goalId: goal._id,
          projectId: project._id,
          linkType: "GoalToProject",
        },
      },
      { upsert: true, new: true },
    );

    res.status(200).json({ message: "Goal linked to project", data: link });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const unlinkGoalFromProject = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const { projectId } = req.body;
    await GoalLink.deleteOne({
      goalId: req.params.id,
      projectId,
      linkType: "GoalToProject",
    });
    res.status(200).json({ message: "Goal unlinked from project" });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
