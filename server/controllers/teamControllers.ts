import type { Response } from "express";
import mongoose from "mongoose";
import Team from "../models/Team.js";
import Task from "../models/Task.js";
import Project from "../models/Project.js";
import User from "../models/User.js";
import type { AuthRequest } from "../middleware/authMiddleware.js";

export const listTeams = async (
  _req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const teams = await Team.find({})
      .populate("leadId", "name email profileImageUrl")
      .populate("memberIds", "name email profileImageUrl")
      .populate("parentTeamId", "name")
      .sort({ name: 1 });
    res.status(200).json({ message: "Teams fetched", data: teams });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const getTeamById = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const team = await Team.findById(req.params.id)
      .populate("leadId", "name email profileImageUrl")
      .populate("memberIds", "name email profileImageUrl")
      .populate("parentTeamId", "name");
    if (!team) {
      res.status(404).json({ message: "Team not found" });
      return;
    }

    const memberIds = team.memberIds.map((m: any) => m._id || m);
    const [taskCount, projectCount, openTasks] = await Promise.all([
      Task.countDocuments({ teamId: team._id }),
      Project.countDocuments({ teamId: team._id }),
      Task.countDocuments({ teamId: team._id, status: { $ne: "Completed" } }),
    ]);

    res.status(200).json({
      message: "Team fetched",
      data: {
        ...team.toObject(),
        stats: {
          memberCount: memberIds.length,
          taskCount,
          openTasks,
          projectCount,
        },
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const createTeam = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ message: "Authentication required" });
      return;
    }
    const { name, description, leadId, memberIds, parentTeamId } = req.body;
    if (!name?.trim()) {
      res.status(400).json({ message: "Team name is required" });
      return;
    }

    if (parentTeamId) {
      const parent = await Team.findById(parentTeamId);
      if (!parent) {
        res.status(400).json({ message: "Parent team not found" });
        return;
      }
    }

    const uniqueMembers = Array.from(
      new Set(
        (memberIds || [])
          .filter((id: string) => mongoose.Types.ObjectId.isValid(id))
          .map((id: string) => String(id)),
      ),
    );
    if (uniqueMembers.length) {
      const count = await User.countDocuments({ _id: { $in: uniqueMembers } });
      if (count !== uniqueMembers.length) {
        res.status(400).json({ message: "All team members must be valid users" });
        return;
      }
    }

    const team = await Team.create({
      name: name.trim(),
      description: description?.trim(),
      leadId: leadId || undefined,
      memberIds: uniqueMembers,
      parentTeamId: parentTeamId || undefined,
      createdBy: req.user._id,
    });

    const populated = await Team.findById(team._id)
      .populate("leadId", "name email profileImageUrl")
      .populate("memberIds", "name email profileImageUrl");

    res.status(201).json({ message: "Team created", data: populated });
  } catch (error: any) {
    if (error.code === 11000) {
      res.status(400).json({ message: "A team with this name already exists" });
      return;
    }
    res.status(500).json({ message: error.message });
  }
};

export const updateTeam = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const team = await Team.findById(req.params.id);
    if (!team) {
      res.status(404).json({ message: "Team not found" });
      return;
    }

    const { name, description, leadId, memberIds, parentTeamId } = req.body;
    if (name !== undefined) team.name = String(name).trim();
    if (description !== undefined) team.description = String(description).trim();
    if (leadId !== undefined) team.leadId = leadId || undefined;
    if (parentTeamId !== undefined) {
      if (parentTeamId && String(parentTeamId) === String(team._id)) {
        res.status(400).json({ message: "Team cannot be its own parent" });
        return;
      }
      team.parentTeamId = parentTeamId || undefined;
    }
    if (memberIds !== undefined) {
      const uniqueMembers = Array.from(
        new Set(
          (memberIds || [])
            .filter((id: string) => mongoose.Types.ObjectId.isValid(id))
            .map((id: string) => String(id)),
        ),
      );
      team.memberIds = uniqueMembers as any;
    }

    await team.save();
    const populated = await Team.findById(team._id)
      .populate("leadId", "name email profileImageUrl")
      .populate("memberIds", "name email profileImageUrl")
      .populate("parentTeamId", "name");

    res.status(200).json({ message: "Team updated", data: populated });
  } catch (error: any) {
    if (error.code === 11000) {
      res.status(400).json({ message: "A team with this name already exists" });
      return;
    }
    res.status(500).json({ message: error.message });
  }
};

export const deleteTeam = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const team = await Team.findByIdAndDelete(req.params.id);
    if (!team) {
      res.status(404).json({ message: "Team not found" });
      return;
    }

    await Promise.all([
      Team.updateMany({ parentTeamId: team._id }, { $unset: { parentTeamId: 1 } }),
      Task.updateMany({ teamId: team._id }, { $unset: { teamId: 1 } }),
      Project.updateMany({ teamId: team._id }, { $unset: { teamId: 1 } }),
    ]);

    res.status(200).json({ message: "Team deleted" });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};

export const getTeamDashboard = async (
  req: AuthRequest,
  res: Response,
): Promise<void> => {
  try {
    const team = await Team.findById(req.params.id)
      .populate("leadId", "name email profileImageUrl")
      .populate("memberIds", "name email profileImageUrl");
    if (!team) {
      res.status(404).json({ message: "Team not found" });
      return;
    }

    const memberIds = team.memberIds as any[];
    const memberObjectIds = memberIds.map((m) => m._id || m);
    const teamProjectIds = await Project.find({ teamId: team._id }).distinct(
      "_id",
    );

    const teamTaskScope = {
      $or: [
        { teamId: team._id },
        ...(teamProjectIds.length > 0
          ? [{ projectId: { $in: teamProjectIds } }]
          : []),
        ...(memberObjectIds.length > 0
          ? [{ assignedTo: { $in: memberObjectIds } }]
          : []),
      ],
    };

    const now = new Date();
    const topLevelMatch = {
      $or: [{ parentTaskId: null }, { parentTaskId: { $exists: false } }],
    };

    const [
      byStatus,
      byPriority,
      overdue,
      recentTasks,
      completedLast30,
      memberTaskAggregation,
    ] = await Promise.all([
      Task.aggregate([
        { $match: { $and: [teamTaskScope, topLevelMatch] } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Task.aggregate([
        { $match: { $and: [teamTaskScope, topLevelMatch] } },
        { $group: { _id: "$priority", count: { $sum: 1 } } },
      ]),
      Task.countDocuments({
        status: { $ne: "Completed" },
        dueDate: { $lt: now },
        $and: [teamTaskScope, topLevelMatch],
      }),
      Task.find(teamTaskScope)
        .sort({ updatedAt: -1 })
        .limit(15)
        .select("title status priority dueDate assignedTo updatedAt parentTaskId")
        .populate("assignedTo", "name email profileImageUrl")
        .populate({
          path: "parentTaskId",
          select: "title status priority assignedTo",
        }),
      Task.countDocuments({
        status: "Completed",
        updatedAt: { $gte: new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000) },
        $and: [teamTaskScope, topLevelMatch],
      }),
      Task.aggregate([
        { $match: { $and: [teamTaskScope, topLevelMatch] } },
        { $unwind: "$assignedTo" },
        {
          $group: {
            _id: "$assignedTo",
            total: { $sum: 1 },
            completed: {
              $sum: { $cond: [{ $eq: ["$status", "Completed"] }, 1, 0] },
            },
            inProgress: {
              $sum: { $cond: [{ $eq: ["$status", "In Progress"] }, 1, 0] },
            },
            pending: {
              $sum: { $cond: [{ $eq: ["$status", "Pending"] }, 1, 0] },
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
          },
        },
      ]),
    ]);

    const statusMap: Record<string, number> = {};
    byStatus.forEach((r) => {
      statusMap[r._id] = r.count;
    });
    const priorityMap: Record<string, number> = {};
    byPriority.forEach((r) => {
      priorityMap[r._id] = r.count;
    });

    const totalTasks = Object.values(statusMap).reduce((a, b) => a + b, 0);
    const completedTasks = statusMap["Completed"] || 0;
    const completionRate =
      totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const memberPerfMap = new Map(
      memberTaskAggregation.map((item) => [String(item._id), item]),
    );
    const memberPerformance = memberIds.map((m) => {
      const stats = memberPerfMap.get(String(m._id)) || {
        total: 0,
        completed: 0,
        inProgress: 0,
        pending: 0,
        overdue: 0,
      };
      const rate =
        stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;
      return {
        member: {
          _id: m._id,
          name: m.name,
          email: m.email,
          profileImageUrl: m.profileImageUrl,
        },
        totalTasks: stats.total,
        completedTasks: stats.completed,
        inProgressTasks: stats.inProgress,
        pendingTasks: stats.pending,
        overdueTasks: stats.overdue,
        completionRate: rate,
      };
    });

    res.status(200).json({
      message: "Team dashboard",
      data: {
        team: {
          _id: team._id,
          name: team.name,
          description: team.description,
          lead: team.leadId,
          memberCount: memberIds.length,
          members: team.memberIds,
        },
        statistics: {
          totalTasks,
          completedTasks,
          inProgressTasks: statusMap["In Progress"] || 0,
          pendingTasks: statusMap["Pending"] || 0,
          overdueTasks: overdue,
          completedLast30Days: completedLast30,
          completionRate,
          byStatus: statusMap,
          byPriority: priorityMap,
        },
        memberPerformance,
        recentTasks,
      },
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
};
