import type { Response } from "express";
import Task from "../models/Task.js";
import Project from "../models/Project.js";
import Milestone from "../models/Milestone.js";
import { isAdmin, type AuthRequest } from "../middleware/authMiddleware.js";
import { runAutomations } from "../services/automationRunner.js";
import { logTaskActivity } from "../services/activityLogger.js";
import { rollupParentProgress } from "../services/subtaskRollup.js";
import { saveUploadedFile, deleteStoredFile } from "../services/fileStorage.js";
import { notifyMany, broadcastTaskUpdate } from "../services/notificationService.js";
import { resolveMentions } from "../utils/mentions.js";
import { canViewAllTasks, extractIdList } from "../utils/accessControl.js";
import {
  RelationError,
  attachNestedSubtasks,
  cleanupDeletedTaskRelations,
  enrichTaskProgress,
  extractRelationId,
  resolveTaskProjectAndSprintRelations,
} from "../services/taskHierarchy.js";

const TASK_RELATIONS_POPULATE = [
  { path: "assignedTo", select: "name email profileImageUrl" },
  { path: "projectId", select: "name status" },
  { path: "sprintId", select: "name status" },
  { path: "teamId", select: "name" },
  { path: "parentTaskId", select: "title status priority" },
];

async function canAccessTask(req: AuthRequest, task: any): Promise<boolean> {
  if (!req.user?._id) return false;
  if (canViewAllTasks(req)) return true;

  const userIdStr = String(req.user._id);
  if (extractIdList(task.assignedTo).includes(userIdStr)) return true;
  if (extractIdList(task.createdBy).includes(userIdStr)) return true;
  if (extractIdList(task.collaborators).includes(userIdStr)) return true;

  if (task.projectId) {
    const project = await Project.findById(task.projectId).select("ownerId");
    if (project?.ownerId && String(project.ownerId) === userIdStr) return true;
  }

  return false;
}

const getTasks = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const {
      status,
      priority,
      assignedTo,
      projectId,
      teamId,
      tag,
      overdue,
      search,
      page: pageStr,
      limit: limitStr,
      parentTaskId,
      sprintId,
      topLevel,
    } = req.query;

    const page = Math.max(1, parseInt(String(pageStr || "1"), 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(String(limitStr || "50"), 10) || 50));
    const skip = (page - 1) * limit;

    const filter: any = {};

    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (assignedTo) {
      filter.assignedTo = assignedTo === "me" ? req.user._id : assignedTo;
    }
    if (projectId) filter.projectId = projectId;
    if (teamId) filter.teamId = teamId;
    if (tag) filter.tags = tag;

    if (overdue === "true") {
      filter.status =
        status && status !== "Completed" ? status : { $ne: "Completed" };
      filter.dueDate = { $lt: new Date() };
    }

    if (parentTaskId) {
      filter.parentTaskId = parentTaskId;
    } else if (topLevel === "true") {
      filter.parentTaskId = { $exists: false };
    }

    if (sprintId) filter.sprintId = sprintId;

    const isSearch = Boolean(search);
    if (isSearch) filter.$text = { $search: String(search) };

    let userFilter: any = {};
    if (!canViewAllTasks(req)) {
      const userProjects = await Project.find({ ownerId: req.user._id }).select(
        "_id",
      );
      const userProjectIds = userProjects.map((p) => p._id);

      userFilter = {
        $or: [
          { assignedTo: req.user._id },
          { createdBy: req.user._id },
          { collaborators: req.user._id },
          ...(userProjectIds.length > 0
            ? [{ projectId: { $in: userProjectIds } }]
            : []),
        ],
      };
    }

    const baseFilter = { ...filter, ...userFilter };

    const projection = isSearch ? { score: { $meta: "textScore" } } : {};
    const sortOptions: any = isSearch
      ? { score: { $meta: "textScore" }, createdAt: -1 }
      : { createdAt: -1 };

    const [total, tasks] = await Promise.all([
      Task.countDocuments(baseFilter),
      Task.find(baseFilter, projection)
        .sort(sortOptions)
        .skip(skip)
        .limit(limit)
        .populate(TASK_RELATIONS_POPULATE),
    ]);

    const taskIds = tasks.map((t) => t._id);
    const childSubtasks =
      !parentTaskId && taskIds.length > 0
        ? await Task.find({ parentTaskId: { $in: taskIds } })
            .sort({ sortOrder: 1, createdAt: 1 })
            .populate("assignedTo", "name email profileImageUrl")
            .populate("sprintId", "name status")
        : [];

    const enrichedTasks = attachNestedSubtasks(tasks, childSubtasks);

    const summaryFilter: any = { ...filter };
    delete summaryFilter.status;
    delete summaryFilter.$text;
    if (!canViewAllTasks(req)) {
      Object.assign(summaryFilter, userFilter);
    }

    const [
      allTasks,
      pendingTasks,
      inProgressTasks,
      inReviewTasks,
      completedTasks,
    ] = await Promise.all([
      Task.countDocuments(summaryFilter),
      Task.countDocuments({ ...summaryFilter, status: "Pending" }),
      Task.countDocuments({ ...summaryFilter, status: "In Progress" }),
      Task.countDocuments({ ...summaryFilter, status: "In Review" }),
      Task.countDocuments({ ...summaryFilter, status: "Completed" }),
    ]);

    res.status(200).json({
      message: "Tasks fetched successfully",
      data: {
        tasks: enrichedTasks,
        statusSummary: {
          all: allTasks,
          pending: pendingTasks,
          inProgress: inProgressTasks,
          inReview: inReviewTasks,
          completed: completedTasks,
        },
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

const getTaskById = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const task = await Task.findById(req.params.id)
      .populate("assignedTo", "name email profileImageUrl")
      .populate("projectId", "name status targetDate")
      .populate("sprintId", "name status startDate endDate")
      .populate("teamId", "name")
      .populate("parentTaskId", "title status priority projectId")
      .populate("goalIds", "title status");

    if (!task) {
      res.status(404).json({ message: "Task not found" });
      return;
    }

    if (!(await canAccessTask(req, task))) {
      res.status(403).json({ message: "Access denied to this task" });
      return;
    }

    const subtasks = !task.parentTaskId
      ? await Task.find({ parentTaskId: task._id })
          .sort({ sortOrder: 1, createdAt: 1 })
          .populate("assignedTo", "name email profileImageUrl")
          .populate("sprintId", "name status")
      : [];

    const [enriched] = attachNestedSubtasks([task], subtasks);

    res.status(200).json({
      message: "Task fetched successfully",
      data: enriched,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

const createTask = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const {
      title,
      description,
      priority,
      dueDate,
      startDate,
      assignedTo,
      todoCheckList,
      projectId,
      teamId,
      goalIds,
      tags,
      category,
      impactScore,
      effortHours,
      collaborators,
      blockersText,
      parentTaskId,
      sortOrder,
      sprintId,
      recurrence,
    } = req.body;

    const assigneeList = extractIdList(assignedTo).filter(
      (id) => id.trim() !== "",
    );

    const resolvedRelations = await resolveTaskProjectAndSprintRelations({
      parentTaskId,
      projectId,
      sprintId,
      teamId,
    });

    const task = await Task.create({
      title,
      description,
      priority,
      dueDate,
      startDate,
      projectId: resolvedRelations.projectId,
      teamId: resolvedRelations.teamId,
      goalIds,
      tags,
      category,
      impactScore,
      effortHours,
      collaborators,
      blockersText,
      assignedTo: assigneeList,
      createdBy: req.user._id,
      attachments: [],
      todoCheckList,
      parentTaskId: resolvedRelations.parentTaskId,
      sortOrder: sortOrder ?? 0,
      sprintId: resolvedRelations.sprintId,
      recurrence: recurrence || null,
    });

    await logTaskActivity({
      taskId: task._id,
      actorId: req.user._id,
      action: "created",
    });

    if (resolvedRelations.parentTaskId) {
      await rollupParentProgress(resolvedRelations.parentTaskId);
    }

    if (assigneeList.length > 0) {
      await notifyMany(assigneeList, {
        type: "task_assigned",
        title: "New task assigned",
        message: `You were assigned "${title}"`,
        link: `/tasks/${task._id}`,
        actorId: String(req.user._id),
        meta: { taskId: String(task._id) },
      });
    }

    const mentioned = await resolveMentions(`${title} ${description || ""}`);
    if (mentioned.length > 0) {
      await notifyMany(mentioned, {
        type: "mention",
        title: "You were mentioned in a task",
        message: `${req.user.name || "Someone"} mentioned you in "${title}"`,
        link: `/tasks/${task._id}`,
        actorId: String(req.user._id),
        meta: { taskId: String(task._id) },
      });
    }

    const populatedTask = await Task.findById(task._id).populate(TASK_RELATIONS_POPULATE);
    const enrichedCreated = enrichTaskProgress(populatedTask || task);

    broadcastTaskUpdate({
      taskId: String(task._id),
      action: "created",
      task: enrichedCreated,
    });

    await runAutomations({ trigger: "task_created", task: populatedTask || task });

    res.status(201).json({ message: "Task created successfully", task: enrichedCreated });
  } catch (error: any) {
    if (error instanceof RelationError) {
      res.status(error.statusCode).json({ message: error.message });
      return;
    }
    res.status(500).json({ message: error.message });
  }
};

const updateTask = async (req: AuthRequest, res: Response): Promise<void> => {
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

    if (!(await canAccessTask(req, task))) {
      res.status(403).json({ message: "Access denied to update this task" });
      return;
    }

    const prevStatus = task.status;
    const prevAssigneeKey = extractIdList(task.assignedTo).sort().join(",");
    const tracked: Array<{ field: string; from: unknown; to: unknown }> = [];

    const setIf = (field: string, value: unknown) => {
      if (value === undefined) return;
      const prev = (task as any)[field];
      if (String(prev) !== String(value)) {
        tracked.push({ field, from: prev, to: value });
        (task as any)[field] = value;
      }
    };

    if (req.body.title !== undefined) setIf("title", req.body.title);
    if (req.body.description !== undefined)
      setIf("description", req.body.description);
    if (req.body.priority !== undefined) setIf("priority", req.body.priority);
    if (req.body.status !== undefined) setIf("status", req.body.status);
    if (req.body.dueDate !== undefined) setIf("dueDate", req.body.dueDate);
    if (req.body.startDate !== undefined) setIf("startDate", req.body.startDate);

    if (req.body.assignedTo !== undefined) {
      const nextList = extractIdList(req.body.assignedTo).filter(
        (id) => id.trim() !== "",
      );
      const nextKey = [...nextList].sort().join(",");
      if (nextKey !== prevAssigneeKey && !isAdmin(req)) {
        res
          .status(403)
          .json({ message: "Only Admins can reassign tasks" });
        return;
      }
      if (nextKey !== prevAssigneeKey) {
        tracked.push({
          field: "assignedTo",
          from: prevAssigneeKey || null,
          to: nextKey || null,
        });
        (task as any).assignedTo = nextList;
      }
    }

    const prevProjectId = extractRelationId(task.projectId);
    const prevSprintId = extractRelationId(task.sprintId);
    const prevTeamId = extractRelationId(task.teamId);

    if (req.body.todoCheckList !== undefined)
      task.todoCheckList = req.body.todoCheckList;

    const projectSent = req.body.projectId !== undefined;
    const sprintSent = req.body.sprintId !== undefined;
    if (projectSent || sprintSent || req.body.teamId !== undefined) {
      const nextProjectArg = projectSent
        ? req.body.projectId || ""
        : prevProjectId;
      const projectChanged = projectSent && nextProjectArg !== prevProjectId;
      const nextSprintArg = sprintSent
        ? req.body.sprintId || ""
        : projectChanged
          ? ""
          : prevSprintId;
      const nextTeamArg =
        req.body.teamId !== undefined ? req.body.teamId || "" : prevTeamId;

      if (task.parentTaskId && projectChanged) {
        res.status(400).json({
          message:
            "Subtask project cannot be changed independently of its parent task",
        });
        return;
      }

      const resolved = await resolveTaskProjectAndSprintRelations({
        parentTaskId: task.parentTaskId ? String(task.parentTaskId) : undefined,
        projectId: nextProjectArg || null,
        sprintId: nextSprintArg || null,
        teamId: nextTeamArg || null,
      });

      if (projectSent || (sprintSent && resolved.projectId)) {
        (task as any).projectId = resolved.projectId || undefined;
      }
      if (sprintSent || projectChanged) {
        (task as any).sprintId = resolved.sprintId || undefined;
      }
      if (req.body.teamId !== undefined) {
        (task as any).teamId = resolved.teamId || undefined;
      }
    }

    if (req.body.goalIds !== undefined) task.goalIds = req.body.goalIds;
    if (req.body.tags !== undefined) task.tags = req.body.tags;
    if (req.body.category !== undefined) setIf("category", req.body.category);
    if (req.body.impactScore !== undefined)
      setIf("impactScore", req.body.impactScore);
    if (req.body.effortHours !== undefined)
      setIf("effortHours", req.body.effortHours);
    if (req.body.collaborators !== undefined)
      task.collaborators = req.body.collaborators;
    if (req.body.blockersText !== undefined)
      task.blockersText = req.body.blockersText;
    if (req.body.progress !== undefined) setIf("progress", req.body.progress);
    if (req.body.sortOrder !== undefined) task.sortOrder = req.body.sortOrder;
    if (req.body.recurrence !== undefined) {
      task.recurrence = req.body.recurrence;
      tracked.push({ field: "recurrence", from: "...", to: "..." });
    }

    const updatedTask = await task.save();

    const newProjectId = extractRelationId(updatedTask.projectId);
    const newSprintId = extractRelationId(updatedTask.sprintId);
    const newTeamId = extractRelationId(updatedTask.teamId);

    // Cascade Project/Sprint/Team changes from a parent task down to its subtasks
    if (!updatedTask.parentTaskId) {
      const childSet: Record<string, unknown> = {};
      const childUnset: Record<string, string> = {};
      if (newProjectId !== prevProjectId) {
        if (newProjectId) childSet.projectId = newProjectId;
        else childUnset.projectId = "";
      }
      if (newSprintId !== prevSprintId) {
        if (newSprintId) childSet.sprintId = newSprintId;
        else childUnset.sprintId = "";
      }
      if (newTeamId !== prevTeamId) {
        if (newTeamId) childSet.teamId = newTeamId;
        else childUnset.teamId = "";
      }
      if (Object.keys(childSet).length > 0 || Object.keys(childUnset).length > 0) {
        const childOp: Record<string, unknown> = {};
        if (Object.keys(childSet).length > 0) childOp.$set = childSet;
        if (Object.keys(childUnset).length > 0) childOp.$unset = childUnset;
        await Task.updateMany({ parentTaskId: updatedTask._id }, childOp);
      }
      if (prevProjectId && newProjectId !== prevProjectId) {
        const childTasks = await Task.find({ parentTaskId: updatedTask._id }).select("_id");
        const movedIds = [updatedTask._id, ...childTasks.map((c) => c._id)];
        await Milestone.updateMany(
          { projectId: prevProjectId, taskIds: { $in: movedIds } },
          { $pull: { taskIds: { $in: movedIds } } },
        );
      }
    }

    for (const t of tracked) {
      if (t.field === "assignedTo") continue;
      await logTaskActivity({
        taskId: task._id,
        actorId: req.user._id,
        action: "updated",
        field: t.field,
        from: t.from,
        to: t.to,
      });
    }

    const nextAssignees = extractIdList(updatedTask.assignedTo);
    const nextAssigneeKey = [...nextAssignees].sort().join(",");
    if (nextAssigneeKey !== prevAssigneeKey) {
      await logTaskActivity({
        taskId: task._id,
        actorId: req.user._id,
        action: nextAssignees.length > 0 ? "assignee_changed" : "unassigned",
        from: prevAssigneeKey || null,
        to: nextAssigneeKey || null,
      });
      if (nextAssignees.length > 0) {
        await notifyMany(nextAssignees, {
          type: "task_assigned",
          title: "Task assigned to you",
          message: `You were assigned "${updatedTask.title}"`,
          link: `/tasks/${updatedTask._id}`,
          actorId: String(req.user._id),
          meta: { taskId: String(updatedTask._id) },
        });
      }
    }

    if (
      req.body.status &&
      req.body.status !== prevStatus &&
      nextAssignees.length > 0
    ) {
      await notifyMany(nextAssignees, {
        type: "task_status_changed",
        title: "Task status updated",
        message: `"${updatedTask.title}" is now ${updatedTask.status}`,
        link: `/tasks/${updatedTask._id}`,
        actorId: String(req.user._id),
        meta: { taskId: String(updatedTask._id) },
      });
    }

    if (req.body.description !== undefined || req.body.title !== undefined) {
      const mentioned = await resolveMentions(
        `${updatedTask.title} ${updatedTask.description || ""}`,
      );
      if (mentioned.length > 0) {
        await notifyMany(mentioned, {
          type: "mention",
          title: "You were mentioned in a task",
          message: `${req.user.name || "Someone"} mentioned you in "${updatedTask.title}"`,
          link: `/tasks/${updatedTask._id}`,
          actorId: String(req.user._id),
          meta: { taskId: String(updatedTask._id) },
        });
      }
    }

    const populatedUpdated = await Task.findById(updatedTask._id).populate(
      TASK_RELATIONS_POPULATE,
    );
    const enrichedUpdated = enrichTaskProgress(populatedUpdated || updatedTask);

    broadcastTaskUpdate({
      taskId: String(updatedTask._id),
      action: "updated",
      task: enrichedUpdated,
    });

    if (updatedTask.parentTaskId) {
      await rollupParentProgress(String(updatedTask.parentTaskId));
    }

    if (req.body.status && req.body.status !== prevStatus) {
      await runAutomations({
        trigger: "task_status_changed",
        task: populatedUpdated || updatedTask,
      });
    }
    if (updatedTask.status === "Completed" && prevStatus !== "Completed") {
      await runAutomations({
        trigger: "task_completed",
        task: populatedUpdated || updatedTask,
      });
    }

    res
      .status(200)
      .json({ message: "Task updated successfully", data: enrichedUpdated });
  } catch (error: any) {
    if (error instanceof RelationError) {
      res.status(error.statusCode).json({ message: error.message });
      return;
    }
    res.status(500).json({ message: error.message });
  }
};

const updateTaskStatus = async (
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

    const userIdStr = String(req.user._id);
    const isParticipant =
      extractIdList(task.assignedTo).includes(userIdStr) ||
      extractIdList(task.collaborators).includes(userIdStr) ||
      extractIdList(task.createdBy).includes(userIdStr);

    if (!isParticipant && !isAdmin(req)) {
      res
        .status(403)
        .json({ message: "You are not authorized to update this task" });
      return;
    }

    const prevStatus = task.status;
    task.status = req.body.status || task.status;
    if (task.status === "Completed") {
      task.todoCheckList.forEach((todo) => (todo.isCompleted = true));
      task.progress = 100;
    } else if (task.status === "Pending") {
      task.todoCheckList.forEach((todo) => (todo.isCompleted = false));
      task.progress = 0;
    }

    const updatedTask = await task.save();

    await logTaskActivity({
      taskId: task._id,
      actorId: req.user._id,
      action: "status_changed",
      field: "status",
      from: prevStatus,
      to: updatedTask.status,
    });

    const assigneeIds = extractIdList(updatedTask.assignedTo);
    const populatedStatusTask = await Task.findById(updatedTask._id).populate(
      TASK_RELATIONS_POPULATE,
    );
    const enrichedStatusTask = enrichTaskProgress(populatedStatusTask || updatedTask);

    if (prevStatus !== updatedTask.status) {
      if (assigneeIds.length > 0) {
        await notifyMany(assigneeIds, {
          type: "task_status_changed",
          title: "Task status updated",
          message: `"${updatedTask.title}" is now ${updatedTask.status}`,
          link: `/tasks/${updatedTask._id}`,
          actorId: String(req.user._id),
          meta: { taskId: String(updatedTask._id) },
        });
      }
      broadcastTaskUpdate({
        taskId: String(updatedTask._id),
        action: "status_changed",
        task: enrichedStatusTask,
      });
    }

    if (updatedTask.parentTaskId) {
      await rollupParentProgress(String(updatedTask.parentTaskId));
    }

    await runAutomations({
      trigger: "task_status_changed",
      task: populatedStatusTask || updatedTask,
    });
    if (updatedTask.status === "Completed") {
      await runAutomations({
        trigger: "task_completed",
        task: populatedStatusTask || updatedTask,
      });
    }

    res
      .status(200)
      .json({ message: "Task status updated successfully", data: enrichedStatusTask });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

const updateTaskAssignee = async (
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

    if (!isAdmin(req)) {
      res.status(403).json({ message: "Only Admins can reassign tasks" });
      return;
    }

    const nextAssignees = extractIdList(req.body.assignedTo).filter(
      (id) => id.trim() !== "",
    );
    const prev = extractIdList(task.assignedTo).join(",") || null;
    (task as any).assignedTo = nextAssignees;
    const updatedTask = await task.save();

    await logTaskActivity({
      taskId: task._id,
      actorId: req.user._id,
      action: nextAssignees.length > 0 ? "assignee_changed" : "unassigned",
      from: prev,
      to: nextAssignees.join(",") || null,
    });

    if (nextAssignees.length > 0) {
      await notifyMany(nextAssignees, {
        type: "task_assigned",
        title: "Task assigned to you",
        message: `You were assigned "${task.title}"`,
        link: `/tasks/${task._id}`,
        actorId: String(req.user._id),
        meta: { taskId: String(task._id) },
      });
    }

    broadcastTaskUpdate({
      taskId: String(task._id),
      action: "assignee_changed",
      task: updatedTask,
    });

    res
      .status(200)
      .json({ message: "Task reassigned successfully", data: updatedTask });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

const updateTaskCheckList = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const { todoCheckList } = req.body;
    const task = await Task.findById(req.params.id);
    if (!task) {
      res.status(404).json({ message: "Task not found" });
      return;
    }

    const userIdStr = String(req.user._id);
    const isParticipant =
      extractIdList(task.assignedTo).includes(userIdStr) ||
      extractIdList(task.collaborators).includes(userIdStr) ||
      extractIdList(task.createdBy).includes(userIdStr);

    if (!isParticipant && !isAdmin(req)) {
      res
        .status(403)
        .json({ message: "You are not authorized to update this task" });
      return;
    }

    if (todoCheckList && Array.isArray(todoCheckList)) {
      task.todoCheckList = todoCheckList.map((todo: any) => ({
        text: todo.text || "",
        isCompleted: Boolean(todo.isCompleted || todo.completed || false),
      }));
    }

    const completedCount = task.todoCheckList.filter(
      (todo) => todo.isCompleted === true,
    ).length;
    const totalCount = task.todoCheckList.length;
    task.progress =
      totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

    if (task.progress === 100 && totalCount > 0) {
      task.status = "Completed";
    } else if (task.progress > 0) {
      task.status = "In Progress";
    } else {
      task.status = "Pending";
    }

    await task.save();
    const updatedTask = await Task.findById(req.params.id).populate(
      "assignedTo",
      "name email profileImageUrl",
    );

    await logTaskActivity({
      taskId: task._id,
      actorId: req.user._id,
      action: "checklist_updated",
    });

    if (task.parentTaskId) {
      await rollupParentProgress(String(task.parentTaskId));
    }

    await runAutomations({
      trigger: "task_status_changed",
      task: updatedTask || task,
    });
    if (task.progress === 100 && totalCount > 0) {
      await runAutomations({
        trigger: "task_completed",
        task: updatedTask || task,
      });
    }

    res.status(200).json({
      message: "Task check list updated successfully",
      data: updatedTask,
      progress: task.progress,
      completedCount,
      totalCount,
    });
  } catch (error: any) {
    console.error("UpdateTaskCheckList error:", error);
    res.status(500).json({ message: error.message });
  }
};

const deleteTask = async (req: AuthRequest, res: Response): Promise<void> => {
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

    if (!(await canAccessTask(req, task))) {
      res.status(403).json({ message: "Access denied to delete this task" });
      return;
    }

    const parentId = task.parentTaskId ? String(task.parentTaskId) : null;

    await logTaskActivity({
      taskId: task._id,
      actorId: req.user._id,
      action: "deleted",
    });

    await cleanupDeletedTaskRelations([task._id]);
    await task.deleteOne();

    if (parentId) {
      await rollupParentProgress(parentId);
    }

    res.status(200).json({ message: "Task deleted successfully" });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

const uploadTaskAttachment = async (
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
    if (!(await canAccessTask(req, task))) {
      res.status(403).json({ message: "Access denied to modify attachments" });
      return;
    }

    if (!req.file) {
      res.status(400).json({ message: "No file uploaded" });
      return;
    }

    const saved = await saveUploadedFile(req.file);
    task.attachments.push({
      url: saved.url,
      name: saved.name,
      mimeType: saved.mimeType,
      size: saved.size,
      uploadedBy: req.user._id,
      uploadedAt: new Date(),
    } as any);
    await task.save();

    await logTaskActivity({
      taskId: task._id,
      actorId: req.user._id,
      action: "attachment_added",
      to: saved.name,
    });

    res.status(201).json({
      message: "Attachment uploaded",
      data: task.attachments[task.attachments.length - 1],
      task,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

const deleteTaskAttachment = async (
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
    if (!(await canAccessTask(req, task))) {
      res.status(403).json({ message: "Access denied to modify attachments" });
      return;
    }

    const attachment = task.attachments.find(
      (a: any) => String(a._id) === req.params.attachmentId,
    );
    if (!attachment) {
      res.status(404).json({ message: "Attachment not found" });
      return;
    }

    await deleteStoredFile(attachment.url);
    task.attachments = task.attachments.filter(
      (a: any) => String(a._id) !== req.params.attachmentId,
    ) as any;
    await task.save();

    await logTaskActivity({
      taskId: task._id,
      actorId: req.user._id,
      action: "attachment_removed",
      from: attachment.name,
    });

    res.status(200).json({ message: "Attachment deleted", data: task });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

const listSubtasks = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const parent = await Task.findById(req.params.id);
    if (!parent) {
      res.status(404).json({ message: "Task not found" });
      return;
    }

    const subtasks = await Task.find({ parentTaskId: req.params.id })
      .sort({ sortOrder: 1, createdAt: 1 })
      .populate("assignedTo", "name email profileImageUrl");

    res.status(200).json({ message: "Subtasks fetched", data: subtasks });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

const reorderSubtasks = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds)) {
      res.status(400).json({ message: "orderedIds array is required" });
      return;
    }

    await Promise.all(
      orderedIds.map((id: string, index: number) =>
        Task.updateOne(
          { _id: id, parentTaskId: req.params.id },
          { sortOrder: index },
        ),
      ),
    );

    const subtasks = await Task.find({ parentTaskId: req.params.id }).sort({
      sortOrder: 1,
    });

    res.status(200).json({ message: "Subtasks reordered", data: subtasks });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

async function buildDashboardSummary(userIdFilter?: any) {
  const baseScope: Record<string, any> = {};
  if (userIdFilter) baseScope.assignedTo = userIdFilter;

  const topLevelFilter: Record<string, any> = {
    ...baseScope,
    parentTaskId: { $exists: false },
  };

  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  const [
    allTasks,
    pendingTasks,
    completedTasks,
    overdueTasks,
    dueTodayTasks,
    taskDistributionRaw,
    taskPriorityRaw,
    recentTasks,
    recentCompletedTasks,
  ] = await Promise.all([
    Task.countDocuments(topLevelFilter),
    Task.countDocuments({ ...topLevelFilter, status: "Pending" }),
    Task.countDocuments({ ...topLevelFilter, status: "Completed" }),
    Task.countDocuments({
      ...topLevelFilter,
      status: { $ne: "Completed" },
      dueDate: { $lt: now },
    }),
    Task.countDocuments({
      ...topLevelFilter,
      status: { $ne: "Completed" },
      dueDate: { $gte: startOfToday, $lte: endOfToday },
    }),
    Task.aggregate([
      { $match: topLevelFilter },
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Task.aggregate([
      { $match: topLevelFilter },
      { $group: { _id: "$priority", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    Task.find(baseScope)
      .sort({ createdAt: -1 })
      .limit(10)
      .select("title status priority dueDate createdAt parentTaskId")
      .populate("parentTaskId", "title status priority"),
    Task.find({ ...baseScope, status: "Completed" })
      .sort({ createdAt: -1 })
      .limit(10)
      .select("title status priority dueDate assignedTo createdAt parentTaskId")
      .populate("parentTaskId", "title status priority"),
  ]);

  const tasksStatus = ["Pending", "In Progress", "In Review", "Completed"];
  const taskDistribution: Record<string, number> = tasksStatus.reduce(
    (acc: Record<string, number>, status) => {
      const formattedKey = status.toLowerCase().replace(/\s+/g, "_");
      acc[formattedKey] =
        taskDistributionRaw.find((item: any) => item._id === status)?.count || 0;
      return acc;
    },
    {},
  );
  taskDistribution["all"] = allTasks;

  const taskPriority = ["Low", "Medium", "High", "Critical"];
  const taskPriorityLevels: Record<string, number> = taskPriority.reduce(
    (acc: Record<string, number>, priority) => {
      acc[priority.toLowerCase().replace(/\s+/g, "_")] =
        taskPriorityRaw.find((item: any) => item._id === priority)?.count || 0;
      return acc;
    },
    {},
  );

  return {
    statistics: {
      allTasks,
      pendingTasks,
      completedTasks,
      overdueTasks,
      dueTodayTasks,
    },
    charts: {
      taskDistribution,
      taskPriorityLevels,
    },
    recentTasks,
    recentCompletedTasks,
  };
}

const getDashboardTasks = async (
  _req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const payload = await buildDashboardSummary();
    res.status(200).json(payload);
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

const getUserDashboardTasks = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }

    const payload = await buildDashboardSummary(req.user._id);
    res.status(200).json(payload);
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

const bulkUpdateTasks = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const { taskIds, action, updates } = req.body as {
      taskIds?: string[];
      action?: "update" | "delete";
      updates?: {
        status?: string;
        priority?: string;
        assignedTo?: string | null;
        sprintId?: string | null;
        teamId?: string | null;
      };
    };

    if (!Array.isArray(taskIds) || taskIds.length === 0) {
      res.status(400).json({ message: "taskIds must be a non-empty array" });
      return;
    }

    if (action === "delete") {
      if (!isAdmin(req)) {
        res.status(403).json({ message: "Admin privileges required for bulk delete" });
        return;
      }
      await cleanupDeletedTaskRelations(taskIds);
      const result = await Task.deleteMany({ _id: { $in: taskIds } });
      res.status(200).json({
        message: `Deleted ${result.deletedCount} task(s)`,
        affectedCount: result.deletedCount,
      });
      return;
    }

    if (!isAdmin(req)) {
      res.status(403).json({ message: "Admin privileges required for bulk update" });
      return;
    }

    const setFields: Record<string, unknown> = {};
    const unsetFields: Record<string, string> = {};

    if (updates?.status) {
      setFields.status = updates.status;
      if (updates.status === "Completed") setFields.progress = 100;
      else if (updates.status === "Pending") setFields.progress = 0;
    }
    if (updates?.priority) setFields.priority = updates.priority;
    if (updates?.assignedTo !== undefined) {
      setFields.assignedTo = updates.assignedTo ? [updates.assignedTo] : [];
    }
    if (updates?.sprintId !== undefined) {
      if (updates.sprintId) setFields.sprintId = updates.sprintId;
      else unsetFields.sprintId = "";
    }
    if (updates?.teamId !== undefined) {
      if (updates.teamId) setFields.teamId = updates.teamId;
      else unsetFields.teamId = "";
    }

    if (
      Object.keys(setFields).length === 0 &&
      Object.keys(unsetFields).length === 0
    ) {
      res.status(400).json({ message: "No updates specified" });
      return;
    }

    const updateDoc: Record<string, unknown> = {};
    if (Object.keys(setFields).length > 0) updateDoc.$set = setFields;
    if (Object.keys(unsetFields).length > 0) updateDoc.$unset = unsetFields;

    const result = await Task.updateMany({ _id: { $in: taskIds } }, updateDoc);

    res.status(200).json({
      message: `Updated ${result.modifiedCount} task(s)`,
      affectedCount: result.modifiedCount,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export {
  getDashboardTasks,
  getUserDashboardTasks,
  getTasks,
  getTaskById,
  createTask,
  updateTask,
  updateTaskStatus,
  updateTaskAssignee,
  updateTaskCheckList,
  deleteTask,
  uploadTaskAttachment,
  deleteTaskAttachment,
  listSubtasks,
  reorderSubtasks,
  bulkUpdateTasks,
};
