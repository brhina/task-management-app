import type { Response } from "express";
import exceljs from "exceljs";
import Task from "../models/Task.js";
import User from "../models/User.js";
import Project from "../models/Project.js";
import Goal from "../models/Goal.js";
import GoalLink from "../models/GoalLink.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";

function formatAssignees(assignedTo: unknown): string {
  if (!assignedTo) return "Unassigned";
  const items = Array.isArray(assignedTo) ? assignedTo : [assignedTo];
  const labels = items
    .map((u: any) =>
      u?.name ? `${u.name}${u.email ? ` (${u.email})` : ""}` : "",
    )
    .filter(Boolean);
  return labels.length > 0 ? labels.join(", ") : "Unassigned";
}

const exportTasksReport = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const { startDate, endDate, status, priority } = req.query;
    const filter: Record<string, any> = {};

    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(String(startDate));
      if (endDate) filter.createdAt.$lte = new Date(String(endDate));
    }
    if (status) filter.status = status;
    if (priority) filter.priority = priority;

    const tasks = await Task.find(filter).populate("assignedTo", "name email");

    const workbook = new exceljs.Workbook();
    const worksheet = workbook.addWorksheet("Tasks Report");

    worksheet.columns = [
      { header: "Task ID", key: "_id", width: 25 },
      { header: "Title", key: "title", width: 30 },
      { header: "Description", key: "description", width: 50 },
      { header: "Status", key: "status", width: 20 },
      { header: "Priority", key: "priority", width: 20 },
      { header: "Due Date", key: "dueDate", width: 20 },
      { header: "Assigned To", key: "assignedTo", width: 30 },
      { header: "Progress", key: "progress", width: 15 },
      { header: "Created At", key: "createdAt", width: 20 },
      { header: "Updated At", key: "updatedAt", width: 20 },
    ];

    worksheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    worksheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF3B82F6" },
    };

    tasks.forEach((task: any) => {
      worksheet.addRow({
        _id: task._id,
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        dueDate: task.dueDate
          ? new Date(task.dueDate).toLocaleDateString()
          : "N/A",
        assignedTo: formatAssignees(task.assignedTo),
        progress: `${task.progress || 0}%`,
        createdAt: new Date(task.createdAt).toLocaleDateString(),
        updatedAt: new Date(task.updatedAt).toLocaleDateString(),
      });
    });

    const summarySheet = workbook.addWorksheet("Summary");
    summarySheet.columns = [
      { header: "Metric", key: "metric", width: 30 },
      { header: "Value", key: "value", width: 20 },
    ];

    const statusCounts = tasks.reduce(
      (acc: Record<string, number>, task) => {
        acc[task.status] = (acc[task.status] || 0) + 1;
        return acc;
      },
      {},
    );

    summarySheet.getRow(1).font = { bold: true };
    summarySheet.addRow({ metric: "Total Tasks", value: tasks.length });
    summarySheet.addRow({
      metric: "Pending",
      value: statusCounts["Pending"] || 0,
    });
    summarySheet.addRow({
      metric: "In Progress",
      value: statusCounts["In Progress"] || 0,
    });
    summarySheet.addRow({
      metric: "In Review",
      value: statusCounts["In Review"] || 0,
    });
    summarySheet.addRow({
      metric: "Completed",
      value: statusCounts["Completed"] || 0,
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=tasks_report.xlsx",
    );
    await workbook.xlsx.write(res);
    res.end();
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

const exportUsersReport = async (
  _req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const [users, userTasks] = await Promise.all([
      User.find({}).select("name email role _id createdAt"),
      Task.find({}).select("status dueDate assignedTo"),
    ]);

    const userTasksMap: Record<
      string,
      {
        name: string;
        email: string;
        role: string;
        tasksCount: number;
        pendingTasks: number;
        inProgressTasks: number;
        inReviewTasks: number;
        completedTasks: number;
        overdueTasks: number;
        completionRate: number;
      }
    > = {};

    users.forEach((user) => {
      userTasksMap[String(user._id)] = {
        name: user.name,
        email: user.email,
        role: user.role,
        tasksCount: 0,
        pendingTasks: 0,
        inProgressTasks: 0,
        inReviewTasks: 0,
        completedTasks: 0,
        overdueTasks: 0,
        completionRate: 0,
      };
    });

    const now = new Date();
    userTasks.forEach((task: any) => {
      const assignees = Array.isArray(task.assignedTo)
        ? task.assignedTo
        : task.assignedTo
          ? [task.assignedTo]
          : [];
      for (const a of assignees) {
        const uid = String(a?._id || a || "");
        const row = userTasksMap[uid];
        if (!row) continue;
        row.tasksCount++;
        switch (task.status) {
          case "Pending":
            row.pendingTasks++;
            break;
          case "In Progress":
            row.inProgressTasks++;
            break;
          case "In Review":
            row.inReviewTasks++;
            break;
          case "Completed":
            row.completedTasks++;
            break;
        }
        if (
          task.dueDate &&
          new Date(task.dueDate) < now &&
          task.status !== "Completed"
        ) {
          row.overdueTasks++;
        }
      }
    });

    Object.values(userTasksMap).forEach((user) => {
      user.completionRate =
        user.tasksCount > 0
          ? Math.round((user.completedTasks / user.tasksCount) * 100)
          : 0;
    });

    const workbook = new exceljs.Workbook();
    const worksheet = workbook.addWorksheet("User Task Report");

    worksheet.columns = [
      { header: "User Name", key: "name", width: 30 },
      { header: "Email", key: "email", width: 40 },
      { header: "Role", key: "role", width: 15 },
      { header: "Total Tasks", key: "tasksCount", width: 15 },
      { header: "Pending", key: "pendingTasks", width: 15 },
      { header: "In Progress", key: "inProgressTasks", width: 15 },
      { header: "In Review", key: "inReviewTasks", width: 15 },
      { header: "Completed", key: "completedTasks", width: 15 },
      { header: "Overdue", key: "overdueTasks", width: 15 },
      { header: "Completion Rate", key: "completionRate", width: 18 },
    ];

    worksheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    worksheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF10B981" },
    };

    Object.values(userTasksMap).forEach((user) => {
      worksheet.addRow({
        ...user,
        completionRate: `${user.completionRate}%`,
      });
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=user_task_report.xlsx",
    );
    await workbook.xlsx.write(res);
    res.end();
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

const exportProjectsReport = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const projectFilter: Record<string, any> = {};
    if (req.query.status) projectFilter.status = req.query.status;
    if (req.query.startDate || req.query.endDate) {
      projectFilter.createdAt = {};
      if (req.query.startDate) {
        projectFilter.createdAt.$gte = new Date(String(req.query.startDate));
      }
      if (req.query.endDate) {
        projectFilter.createdAt.$lte = new Date(String(req.query.endDate));
      }
    }

    const [projects, tasks] = await Promise.all([
      Project.find(projectFilter),
      Task.find({}).select("projectId status"),
    ]);

    const workbook = new exceljs.Workbook();
    const worksheet = workbook.addWorksheet("Projects Report");

    worksheet.columns = [
      { header: "Project ID", key: "_id", width: 25 },
      { header: "Name", key: "name", width: 30 },
      { header: "Description", key: "description", width: 50 },
      { header: "Status", key: "status", width: 20 },
      { header: "Total Tasks", key: "totalTasks", width: 15 },
      { header: "Completed Tasks", key: "completedTasks", width: 18 },
      { header: "Progress", key: "progress", width: 15 },
      { header: "Created At", key: "createdAt", width: 20 },
    ];

    worksheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    worksheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF8B5CF6" },
    };

    for (const project of projects) {
      const projectId = String(project._id);
      const projectTasks = tasks.filter(
        (t) => t.projectId?.toString() === projectId,
      );
      const completedTasks = projectTasks.filter(
        (t) => t.status === "Completed",
      ).length;
      const progress =
        projectTasks.length > 0
          ? Math.round((completedTasks / projectTasks.length) * 100)
          : 0;

      worksheet.addRow({
        _id: projectId,
        name: project.name,
        description: project.description || "N/A",
        status: project.status || "Active",
        totalTasks: projectTasks.length,
        completedTasks,
        progress: `${progress}%`,
        createdAt: new Date(project.createdAt).toLocaleDateString(),
      });
    }

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=projects_report.xlsx",
    );
    await workbook.xlsx.write(res);
    res.end();
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

const exportGoalsReport = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const goalFilter: Record<string, any> = {};
    if (req.query.status) goalFilter.status = req.query.status;
    if (req.query.startDate || req.query.endDate) {
      goalFilter.createdAt = {};
      if (req.query.startDate) {
        goalFilter.createdAt.$gte = new Date(String(req.query.startDate));
      }
      if (req.query.endDate) {
        goalFilter.createdAt.$lte = new Date(String(req.query.endDate));
      }
    }

    const [goals, goalLinks] = await Promise.all([
      Goal.find(goalFilter),
      GoalLink.find({ linkType: "GoalToProject" }).populate("projectId", "name"),
    ]);

    const workbook = new exceljs.Workbook();
    const worksheet = workbook.addWorksheet("Goals Report");

    worksheet.columns = [
      { header: "Goal ID", key: "_id", width: 25 },
      { header: "Title", key: "title", width: 30 },
      { header: "Objective", key: "objective", width: 50 },
      { header: "Metric", key: "metric", width: 25 },
      { header: "Target Value", key: "targetValue", width: 15 },
      { header: "Current Value", key: "currentValue", width: 15 },
      { header: "Timeframe", key: "timeframe", width: 15 },
      { header: "Start Date", key: "startDate", width: 20 },
      { header: "End Date", key: "endDate", width: 20 },
      { header: "Linked Projects", key: "linkedProjects", width: 30 },
      { header: "Progress", key: "progress", width: 15 },
      { header: "Created At", key: "createdAt", width: 20 },
    ];

    worksheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    worksheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFF59E0B" },
    };

    goals.forEach((goal: any) => {
      const goalId = String(goal._id);
      const linkedProjects = goalLinks
        .filter((link) => link.goalId.toString() === goalId)
        .map((link) => (link.projectId as any)?.name || "Unknown");
      const progress =
        goal.targetValue && goal.targetValue > 0
          ? Math.round(((goal.currentValue || 0) / goal.targetValue) * 100)
          : 0;

      worksheet.addRow({
        _id: goalId,
        title: goal.title,
        objective: goal.objective || "N/A",
        metric: goal.metric || "N/A",
        targetValue: goal.targetValue ?? "N/A",
        currentValue: goal.currentValue ?? 0,
        timeframe: goal.timeframe || "Quarterly",
        startDate: goal.startDate
          ? new Date(goal.startDate).toLocaleDateString()
          : "N/A",
        endDate: goal.endDate
          ? new Date(goal.endDate).toLocaleDateString()
          : "N/A",
        linkedProjects:
          linkedProjects.length > 0 ? linkedProjects.join(", ") : "None",
        progress: `${progress}%`,
        createdAt: new Date(goal.createdAt).toLocaleDateString(),
      });
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=goals_report.xlsx",
    );
    await workbook.xlsx.write(res);
    res.end();
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

const getReportSummary = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const goalFilter: Record<string, any> = {};
    if (req.query.status) goalFilter.status = req.query.status;
    if (req.query.startDate || req.query.endDate) {
      goalFilter.createdAt = {};
      if (req.query.startDate) {
        goalFilter.createdAt.$gte = new Date(String(req.query.startDate));
      }
      if (req.query.endDate) {
        goalFilter.createdAt.$lte = new Date(String(req.query.endDate));
      }
    }

    const [tasks, totalProjects, totalGoals, totalMembers] = await Promise.all([
      Task.find({}).select("status dueDate").lean(),
      Project.countDocuments({}),
      Goal.countDocuments(goalFilter),
      User.countDocuments({}),
    ]);

    const now = new Date();
    const tasksByStatus = {
      pending: tasks.filter((t) => t.status === "Pending").length,
      inProgress: tasks.filter((t) => t.status === "In Progress").length,
      inReview: tasks.filter((t) => t.status === "In Review").length,
      completed: tasks.filter((t) => t.status === "Completed").length,
    };

    const overdueTasks = tasks.filter(
      (t) => t.dueDate && new Date(t.dueDate) < now && t.status !== "Completed",
    ).length;

    const completionRate =
      tasks.length > 0
        ? Math.round((tasksByStatus.completed / tasks.length) * 100)
        : 0;

    res.status(200).json({
      totalTasks: tasks.length,
      totalProjects,
      totalGoals,
      totalMembers,
      tasksByStatus,
      overdueTasks,
      completionRate,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export {
  exportTasksReport,
  exportUsersReport,
  exportProjectsReport,
  exportGoalsReport,
  getReportSummary,
};
