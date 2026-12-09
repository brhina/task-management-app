import type { Response } from "express";
import Task from "../models/Task.js";
import Project from "../models/Project.js";
import Sprint from "../models/Sprint.js";
import TaskActivity from "../models/TaskActivity.js";
import TimeEntry from "../models/TimeEntry.js";
import User from "../models/User.js";
import Dependency from "../models/Dependency.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";

function daysAgo(n: number): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - n);
  return d;
}

function toDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** GET /api/reports/trends?days=30 */
export const getTrends = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const days = Math.min(
      90,
      Math.max(7, parseInt(String(req.query.days || "30"), 10) || 30),
    );
    const since = daysAgo(days - 1);

    const [created, completedActivities, openByStatus] = await Promise.all([
      Task.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      TaskActivity.aggregate([
        {
          $match: {
            createdAt: { $gte: since },
            $or: [
              { action: "status_changed", to: "Completed" },
              { action: "completed" },
              { field: "status", to: "Completed" },
            ],
          },
        },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Task.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    ]);

    const createdMap = Object.fromEntries(created.map((r) => [r._id, r.count]));
    const completedMap = Object.fromEntries(
      completedActivities.map((r) => [r._id, r.count]),
    );

    const series: Array<{
      date: string;
      created: number;
      completed: number;
      net: number;
    }> = [];
    for (let i = 0; i < days; i++) {
      const d = daysAgo(days - 1 - i);
      const key = toDayKey(d);
      const c = createdMap[key] || 0;
      const done = completedMap[key] || 0;
      series.push({ date: key, created: c, completed: done, net: done - c });
    }

    const statusDist = Object.fromEntries(
      openByStatus.map((r) => [r._id, r.count]),
    );

    const recentCompletions = series
      .slice(-7)
      .reduce((s, r) => s + r.completed, 0);
    const avgPerDay = recentCompletions / 7;
    const openTasks =
      (statusDist["Pending"] || 0) +
      (statusDist["In Progress"] || 0) +
      (statusDist["In Review"] || 0);
    const estimatedDaysToClear =
      avgPerDay > 0 ? Math.ceil(openTasks / avgPerDay) : null;

    res.status(200).json({
      message: "Trends",
      data: {
        days,
        series,
        statusDistribution: statusDist,
        productivity: {
          avgCompletionsLast7Days: Math.round(avgPerDay * 100) / 100,
          openTasks,
          estimatedDaysToClear,
        },
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

/** GET /api/reports/team-performance */
export const getTeamPerformance = async (
  _req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const now = new Date();
    const weekAgo = daysAgo(7);

    const [users, taskAgg, timeAgg] = await Promise.all([
      User.find({})
        .select("name email profileImageUrl role weeklyCapacityHours")
        .lean(),
      Task.aggregate([
        { $unwind: "$assignedTo" },
        {
          $group: {
            _id: "$assignedTo",
            assigned: { $sum: 1 },
            completed: {
              $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] },
            },
            overdue: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $ne: ["$status", "Completed"] },
                      { $lt: ["$dueDate", now] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            completedThisWeek: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $eq: ["$status", "Completed"] },
                      { $gte: ["$updatedAt", weekAgo] },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      TimeEntry.aggregate([
        {
          $match: {
            endTime: { $ne: null },
            startTime: { $gte: weekAgo },
          },
        },
        {
          $group: {
            _id: "$userId",
            hours: {
              $sum: {
                $divide: [{ $subtract: ["$endTime", "$startTime"] }, 3600000],
              },
            },
          },
        },
      ]),
    ]);

    const taskStatsMap = new Map(
      taskAgg.map((row) => [String(row._id), row]),
    );
    const timeStatsMap = new Map(
      timeAgg.map((row) => [String(row._id), row.hours]),
    );

    const data = users
      .map((u) => {
        const uid = String(u._id);
        const stats = taskStatsMap.get(uid) || {
          assigned: 0,
          completed: 0,
          overdue: 0,
          completedThisWeek: 0,
        };
        const assigned = stats.assigned || 0;
        const completed = stats.completed || 0;
        const overdue = stats.overdue || 0;
        const completedThisWeek = stats.completedThisWeek || 0;
        const completionRate =
          assigned > 0 ? Math.round((completed / assigned) * 100) : 0;
        const hoursLogged =
          Math.round((timeStatsMap.get(uid) || 0) * 10) / 10;
        const capacity = u.weeklyCapacityHours || 40;
        const workloadScore = Math.min(
          100,
          Math.round(((assigned - completed) / Math.max(1, capacity / 4)) * 100),
        );

        return {
          userId: u._id,
          name: u.name || "Unknown",
          email: u.email || "",
          profileImageUrl: u.profileImageUrl,
          role: u.role,
          assigned,
          completed,
          overdue,
          completedThisWeek,
          completionRate,
          hoursLoggedThisWeek: hoursLogged,
          capacityHoursPerWeek: capacity,
          workloadScore,
        };
      })
      .sort((a, b) => b.completedThisWeek - a.completedThisWeek);

    res.status(200).json({ message: "Team performance", data });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

/** GET /api/reports/sprint-velocity?projectId= */
export const getSprintVelocityReport = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const projectId = req.query.projectId as string | undefined;
    const filter: Record<string, unknown> = {};
    if (projectId) filter.projectId = projectId;

    const sprints = await Sprint.find(filter)
      .sort({ startDate: -1 })
      .limit(20)
      .lean();

    const sprintIds = sprints.map((s) => s._id);
    const sprintTasks =
      sprintIds.length > 0
        ? await Task.find({ sprintId: { $in: sprintIds } })
            .select("sprintId status effortHours")
            .lean()
        : [];

    const tasksBySprint = new Map<string, typeof sprintTasks>();
    for (const t of sprintTasks) {
      const sid = String(t.sprintId);
      const list = tasksBySprint.get(sid) || [];
      list.push(t);
      tasksBySprint.set(sid, list);
    }

    const report = sprints.map((sprint) => {
      const tasks = tasksBySprint.get(String(sprint._id)) || [];
      const totalTasks = tasks.length;
      const completedTasks = tasks.filter((t) => t.status === "Completed").length;
      const velocityHours = tasks
        .filter((t) => t.status === "Completed")
        .reduce((s, t) => s + (t.effortHours || 0), 0);
      const plannedHours = tasks.reduce((s, t) => s + (t.effortHours || 0), 0);

      return {
        sprintId: sprint._id,
        name: sprint.name,
        projectId: sprint.projectId,
        status: sprint.status,
        startDate: sprint.startDate,
        endDate: sprint.endDate,
        capacityHours: sprint.capacityHours || 0,
        totalTasks,
        completedTasks,
        completionRate:
          totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0,
        velocityHours,
        plannedHours,
      };
    });

    const completedSprints = report.filter((s) => s.status === "Completed");
    const avgVelocity =
      completedSprints.length > 0
        ? Math.round(
            (completedSprints.reduce((s, r) => s + r.velocityHours, 0) /
              completedSprints.length) *
              10,
          ) / 10
        : 0;

    res.status(200).json({
      message: "Sprint velocity",
      data: {
        sprints: report.reverse(),
        averageVelocityHours: avgVelocity,
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

/** GET /api/reports/burndown?sprintId= */
export const getBurndown = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const sprintId = req.query.sprintId as string;
    if (!sprintId) {
      res.status(400).json({ message: "sprintId is required" });
      return;
    }

    const sprint = await Sprint.findById(sprintId);
    if (!sprint) {
      res.status(404).json({ message: "Sprint not found" });
      return;
    }

    const tasks = await Task.find({ sprintId: sprint._id }).select(
      "_id effortHours status createdAt",
    );
    const totalScope = tasks.reduce((s, t) => s + (t.effortHours || 1), 0);
    const taskIds = tasks.map((t) => t._id);

    const start = new Date(sprint.startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(sprint.endDate);
    end.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const lastDay = today < end ? today : end;

    const completions = await TaskActivity.find({
      taskId: { $in: taskIds },
      createdAt: { $gte: start, $lte: new Date(end.getTime() + 86400000) },
      $or: [
        { action: "status_changed", to: "Completed" },
        { field: "status", to: "Completed" },
        { action: "completed" },
      ],
    })
      .select("taskId createdAt")
      .lean();

    const effortByTask = Object.fromEntries(
      tasks.map((t) => [String(t._id), t.effortHours || 1]),
    );
    const completedByDay: Record<string, number> = {};
    const seenTasks = new Set<string>();

    completions
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      )
      .forEach((c) => {
        const tid = String(c.taskId);
        if (seenTasks.has(tid)) return;
        seenTasks.add(tid);
        const key = toDayKey(new Date(c.createdAt));
        completedByDay[key] =
          (completedByDay[key] || 0) + (effortByTask[tid] || 1);
      });

    tasks.forEach((t) => {
      if (t.status === "Completed" && !seenTasks.has(String(t._id))) {
        const key = toDayKey(start);
        completedByDay[key] =
          (completedByDay[key] || 0) + (t.effortHours || 1);
      }
    });

    const dayCount = Math.max(
      1,
      Math.round((end.getTime() - start.getTime()) / 86400000) + 1,
    );
    const idealPerDay = totalScope / Math.max(1, dayCount - 1);

    const points: Array<{
      date: string;
      remaining: number;
      ideal: number;
      burned: number;
      scope: number;
    }> = [];
    let burned = 0;
    const cursor = new Date(start);
    let dayIndex = 0;
    while (cursor <= lastDay) {
      const key = toDayKey(cursor);
      burned += completedByDay[key] || 0;
      const remaining = Math.max(0, totalScope - burned);
      const ideal = Math.max(0, totalScope - idealPerDay * dayIndex);
      points.push({
        date: key,
        remaining,
        ideal: Math.round(ideal * 10) / 10,
        burned,
        scope: totalScope,
      });
      cursor.setDate(cursor.getDate() + 1);
      dayIndex++;
    }

    const burnup = points.map((p) => ({
      date: p.date,
      completed: p.burned,
      scope: p.scope,
    }));

    res.status(200).json({
      message: "Burndown",
      data: {
        sprint: {
          _id: sprint._id,
          name: sprint.name,
          startDate: sprint.startDate,
          endDate: sprint.endDate,
          status: sprint.status,
        },
        totalScope,
        burndown: points,
        burnup,
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

/** GET /api/reports/cumulative-flow?days=30 */
export const getCumulativeFlow = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const days = Math.min(
      60,
      Math.max(7, parseInt(String(req.query.days || "30"), 10) || 30),
    );
    const since = daysAgo(days - 1);

    const [activities, tasks] = await Promise.all([
      TaskActivity.find({
        createdAt: { $gte: since },
        $or: [
          { field: "status" },
          { action: "status_changed" },
          { action: "created" },
        ],
      })
        .select("taskId action field from to createdAt")
        .sort({ createdAt: 1 })
        .lean(),
      Task.find({}).select("status createdAt").lean(),
    ]);

    const statuses = ["Pending", "In Progress", "In Review", "Completed"];
    const state: Record<string, string> = {};
    tasks.forEach((t: any) => {
      if (new Date(t.createdAt) < since) {
        state[String(t._id)] = t.status;
      }
    });

    const actsByDay: Record<string, any[]> = {};
    activities.forEach((a: any) => {
      const key = toDayKey(new Date(a.createdAt));
      if (!actsByDay[key]) actsByDay[key] = [];
      actsByDay[key].push(a);
    });

    tasks.forEach((t: any) => {
      if (new Date(t.createdAt) >= since) {
        const key = toDayKey(new Date(t.createdAt));
        if (!actsByDay[key]) actsByDay[key] = [];
        actsByDay[key].push({
          taskId: t._id,
          action: "created",
          to: "Pending",
          createdAt: t.createdAt,
        });
      }
    });

    const series: Array<Record<string, unknown>> = [];
    for (let i = 0; i < days; i++) {
      const d = daysAgo(days - 1 - i);
      const key = toDayKey(d);
      const dayActs = actsByDay[key] || [];
      dayActs.forEach((a) => {
        const tid = String(a.taskId);
        if (a.action === "created") {
          state[tid] = "Pending";
        } else if (a.to && statuses.includes(a.to)) {
          state[tid] = a.to;
        }
      });

      const counts: Record<string, number> = {
        Pending: 0,
        "In Progress": 0,
        "In Review": 0,
        Completed: 0,
      };
      Object.values(state).forEach((s) => {
        if (counts[s] !== undefined) counts[s]++;
      });

      series.push({
        date: key,
        Pending: counts.Pending,
        "In Progress": counts["In Progress"],
        "In Review": counts["In Review"],
        Completed: counts.Completed,
      });
    }

    res.status(200).json({ message: "Cumulative flow", data: { days, series } });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

/** GET /api/reports/project-health */
export const getProjectHealth = async (
  _req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const [projects, allTasks, activeDeps] = await Promise.all([
      Project.find({}).lean(),
      Task.find({}).select("_id projectId status dueDate effortHours").lean(),
      Dependency.find({ status: "Active" })
        .select("fromTaskId toTaskId")
        .lean(),
    ]);

    const now = new Date();
    const tasksByProject = new Map<string, typeof allTasks>();
    const projectByTask = new Map<string, string>();
    for (const t of allTasks) {
      if (!t.projectId) continue;
      const pid = String(t.projectId);
      projectByTask.set(String(t._id), pid);
      const list = tasksByProject.get(pid) || [];
      list.push(t);
      tasksByProject.set(pid, list);
    }

    const depCountByProject = new Map<string, number>();
    for (const d of activeDeps) {
      const fromP = projectByTask.get(String(d.fromTaskId));
      const toP = projectByTask.get(String(d.toTaskId));
      if (fromP) {
        depCountByProject.set(fromP, (depCountByProject.get(fromP) || 0) + 1);
      }
      if (toP && toP !== fromP) {
        depCountByProject.set(toP, (depCountByProject.get(toP) || 0) + 1);
      }
    }

    const data = projects
      .map((project) => {
        const pid = String(project._id);
        const tasks = tasksByProject.get(pid) || [];
        const total = tasks.length;
        const completed = tasks.filter((t) => t.status === "Completed").length;
        const overdue = tasks.filter(
          (t) =>
            t.status !== "Completed" &&
            t.dueDate &&
            new Date(t.dueDate) < now,
        ).length;
        const completionRate =
          total > 0 ? Math.round((completed / total) * 100) : 0;
        const deps = depCountByProject.get(pid) || 0;

        let score = 100;
        score -= Math.min(40, overdue * 8);
        score -= Math.min(30, Math.max(0, 70 - completionRate) * 0.5);
        if (
          project.targetDate &&
          new Date(project.targetDate) < now &&
          project.status !== "Completed"
        ) {
          score -= 20;
        }
        score = Math.max(0, Math.min(100, Math.round(score)));
        const health =
          score >= 75 ? "healthy" : score >= 50 ? "at_risk" : "critical";

        return {
          projectId: project._id,
          name: project.name,
          status: project.status,
          targetDate: project.targetDate,
          totalTasks: total,
          completedTasks: completed,
          overdueTasks: overdue,
          completionRate,
          dependencyCount: deps,
          healthScore: score,
          health,
        };
      })
      .sort((a, b) => a.healthScore - b.healthScore);

    res.status(200).json({ message: "Project health", data });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

/** GET /api/reports/workload-heatmap */
export const getWorkloadHeatmap = async (
  _req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const users = await User.find({}).select("name").lean();
    const now = new Date();
    const startOfWeek = daysAgo(now.getDay());
    const days = Array.from({ length: 7 }, (_, i) => {
      const day = new Date(startOfWeek);
      day.setDate(startOfWeek.getDate() + i);
      const next = new Date(day);
      next.setDate(day.getDate() + 1);
      return { day, next, key: toDayKey(day) };
    });

    const weekStart = days[0].day;
    const weekEnd = days[days.length - 1].next;
    const userIds = users.map((u) => u._id);

    const weekTasks =
      userIds.length > 0
        ? await Task.find({
            assignedTo: { $in: userIds },
            status: { $ne: "Completed" },
            $or: [
              { dueDate: { $gte: weekStart, $lt: weekEnd } },
              { startDate: { $lt: weekEnd }, dueDate: { $gte: weekStart } },
            ],
          })
            .select("assignedTo startDate dueDate effortHours")
            .lean()
        : [];

    const tasksByUser = new Map<string, any[]>();
    for (const t of weekTasks) {
      const assignees = Array.isArray(t.assignedTo)
        ? t.assignedTo
        : [t.assignedTo];
      for (const a of assignees) {
        if (!a) continue;
        const uid = String(a);
        const list = tasksByUser.get(uid) || [];
        list.push(t);
        tasksByUser.set(uid, list);
      }
    }

    const cells: Array<{
      userId: string;
      name: string;
      day: string;
      taskCount: number;
      effortHours: number;
    }> = [];

    for (const user of users) {
      const uid = String(user._id);
      const userTasks = tasksByUser.get(uid) || [];
      for (const { day, next, key } of days) {
        const matching = userTasks.filter((t) => {
          const due = t.dueDate ? new Date(t.dueDate) : null;
          const start = t.startDate ? new Date(t.startDate) : null;
          if (!due) return false;
          return (
            (due >= day && due < next) ||
            (start !== null && start <= day && due >= day)
          );
        });
        cells.push({
          userId: uid,
          name: user.name,
          day: key,
          taskCount: matching.length,
          effortHours: matching.reduce((s, t) => s + (t.effortHours || 0), 0),
        });
      }
    }

    res.status(200).json({ message: "Workload heatmap", data: cells });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
