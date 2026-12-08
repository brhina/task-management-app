import mongoose from "mongoose";
import Task from "../models/Task.js";
import User from "../models/User.js";
import Project from "../models/Project.js";
import Goal from "../models/Goal.js";
import GoalLink from "../models/GoalLink.js";
import AutomationRule from "../models/AutomationRule.js";
import { analyzeDependencies } from "./dependencyEngine.js";
import { extractIdList } from "../utils/accessControl.js";
import {
  urgencyScore,
  impactScorePoints,
  strategicAlignmentPoints,
  delayTolerancePenalty,
  clamp,
  classifyPriority,
  classifyRisk,
  calculateHealthMetrics,
  classifyWorkloadStatus,
} from "./workosScoring.js";

export type WorkosScopeType = "All" | "Project" | "User";

function calcTaskRisk(
  task: any,
  blocked: boolean,
  assigneeOverloaded: boolean,
): number {
  let score = 0;
  score += urgencyScore(task);
  if (blocked) score += 15;
  if (assigneeOverloaded) score += 15;
  if (task.progress != null && task.status !== "Completed") {
    const p = clamp(Number(task.progress), 0, 100);
    if (p === 0) score += 8;
    else if (p < 30) score += 5;
  }
  return clamp(score, 0, 100);
}

function calcTaskPriority(
  task: any,
  params: { dependencyWeight: number; riskWeight: number },
) {
  const urgency = urgencyScore(task);
  const impact = impactScorePoints(task.impactScore);
  const dep = clamp(params.dependencyWeight, 0, 20);
  const risk = clamp(params.riskWeight, 0, 20);
  const align = strategicAlignmentPoints((task.goalIds || []).length);
  const delayPenalty = delayTolerancePenalty(task.priority);

  const score = clamp(
    urgency + impact + dep + risk + align - delayPenalty,
    0,
    100,
  );
  const level = classifyPriority(score);
  const reasoning: string[] = [];
  if (urgency >= 20) reasoning.push("Due soon/overdue");
  if (impact >= 18) reasoning.push("High business impact");
  if (dep >= 12) reasoning.push("Dependency bottleneck");
  if (risk >= 12) reasoning.push("Elevated risk");
  if (align >= 6) reasoning.push("Aligned to goals");
  if (delayPenalty >= 6) reasoning.push("Delay tolerated (lower priority)");

  return { score, level, reasoning };
}

export async function buildWorkosSummary(params: {
  scopeType: WorkosScopeType;
  projectId?: string | mongoose.Types.ObjectId;
  userId?: string | mongoose.Types.ObjectId;
}) {
  let scopedProject: { _id: mongoose.Types.ObjectId; name: string } | null =
    null;
  let scopedUser: { _id: mongoose.Types.ObjectId; name: string } | null = null;
  let taskQuery: Record<string, unknown> = {};

  if (params.scopeType === "Project") {
    if (!params.projectId || !mongoose.Types.ObjectId.isValid(String(params.projectId))) {
      throw new Error("Project not found");
    }
    const project = await Project.findById(params.projectId)
      .select("_id name")
      .lean();
    if (!project) throw new Error("Project not found");
    scopedProject = { _id: project._id, name: project.name };
    taskQuery = { projectId: project._id };
  } else if (params.scopeType === "User") {
    if (!params.userId || !mongoose.Types.ObjectId.isValid(String(params.userId))) {
      throw new Error("User not found");
    }
    const user = await User.findById(params.userId)
      .select("_id name email")
      .lean();
    if (!user) throw new Error("User not found");
    scopedUser = { _id: user._id, name: user.name };
    taskQuery = { assignedTo: user._id };
  }

  const [
    tasks,
    allUsers,
    allGoals,
    projectGoalLinks,
    projects,
    depAnalysis,
    activeRules,
  ] = await Promise.all([
    Task.find(taskQuery)
      .populate("assignedTo", "name email")
      .sort({ dueDate: 1 }),
    User.find(params.scopeType === "User" ? { _id: params.userId } : {})
      .select("_id name email weeklyCapacityHours")
      .lean(),
    Goal.find(params.scopeType === "User" ? { ownerId: params.userId } : {})
      .select("_id title ownerId")
      .lean(),
    params.scopeType === "Project" && scopedProject
      ? GoalLink.find({ projectId: scopedProject._id }).select("goalId").lean()
      : Promise.resolve([]),
    Project.find(
      params.scopeType === "Project" && scopedProject
        ? { _id: scopedProject._id }
        : {},
    )
      .select("_id name status")
      .lean(),
    analyzeDependencies({ taskQuery }),
    AutomationRule.find({ enabled: true })
      .select("name trigger")
      .sort({ createdAt: 1 })
      .limit(10)
      .lean(),
  ]);

  const linkedGoalIdSet = new Set<string>([
    ...projectGoalLinks.map((l: any) => String(l.goalId)),
    ...tasks.flatMap((t) => extractIdList(t.goalIds)),
  ]);
  const goals =
    params.scopeType === "Project"
      ? allGoals.filter((g) => linkedGoalIdSet.has(String(g._id)))
      : allGoals;

  const overdue = tasks.filter(
    (t) => t.status !== "Completed" && new Date(t.dueDate).getTime() < Date.now(),
  );
  const completedCount = tasks.filter((t) => t.status === "Completed").length;
  const blockedSet = new Set(depAnalysis.blockedTaskIds);

  const loadMap = new Map<string, number>();
  const taskCountMap = new Map<string, number>();
  const projectParticipantIds = new Set<string>();
  const next7 = Date.now() + 7 * 24 * 60 * 60 * 1000;

  for (const t of tasks) {
    const assigneeIds = extractIdList(t.assignedTo);
    for (const uid of assigneeIds) {
      projectParticipantIds.add(uid);
    }
    if (t.status === "Completed" || assigneeIds.length === 0) continue;

    const perAssigneeEffort = Number(t.effortHours ?? 1) / assigneeIds.length;
    const dueWithinWeek =
      !t.dueDate || new Date(t.dueDate).getTime() <= next7;

    for (const uid of assigneeIds) {
      taskCountMap.set(uid, (taskCountMap.get(uid) || 0) + 1);
      if (dueWithinWeek) {
        loadMap.set(uid, (loadMap.get(uid) || 0) + perAssigneeEffort);
      }
    }
  }

  const workloadUsers =
    params.scopeType === "Project" && projectParticipantIds.size > 0
      ? allUsers.filter((u) => projectParticipantIds.has(String(u._id)))
      : allUsers;

  const memberWorkloadList: Array<{
    userId: string;
    name: string;
    email: string;
    activeTaskCount: number;
    assignedHours: number;
    capacityHours: number;
    utilizationRate: number;
    status: "Optimal" | "Overloaded" | "Available";
  }> = [];
  const capacityMap = new Map<string, number>();
  let totalCapacity = 0;
  let totalLoad = 0;
  let overloadedCount = 0;
  const workloadRecommendations: string[] = [];

  for (const userObj of workloadUsers) {
    const uid = String(userObj._id);
    const cap = Number(
      (userObj as { weeklyCapacityHours?: number }).weeklyCapacityHours ?? 40,
    );
    const load = loadMap.get(uid) || 0;
    const activeTasks = taskCountMap.get(uid) || 0;
    capacityMap.set(uid, cap);
    totalCapacity += cap;
    totalLoad += load;

    const rate = cap > 0 ? Math.round((load / cap) * 100) : 0;
    const status = classifyWorkloadStatus(rate);
    if (status === "Overloaded") {
      overloadedCount++;
      workloadRecommendations.push(
        `Rebalance workload: ${userObj.name || userObj.email} is at ${rate}% capacity (${Math.round(load)}h / ${cap}h).`,
      );
    }

    memberWorkloadList.push({
      userId: uid,
      name: userObj.name || "Team Member",
      email: userObj.email || "",
      activeTaskCount: activeTasks,
      assignedHours: Math.round(load * 10) / 10,
      capacityHours: cap,
      utilizationRate: rate,
      status,
    });
  }

  const capacityUtilization =
    totalCapacity > 0 ? Math.round((totalLoad / totalCapacity) * 100) : 0;

  const taskCards = tasks.map((t) => {
    const isBlocked = blockedSet.has(String(t._id));
    const assigneeIds = extractIdList(t.assignedTo);
    const assigneeOverloaded = assigneeIds.some((uid) => {
      const cap = capacityMap.get(uid) || 40;
      const load = loadMap.get(uid) || 0;
      return load > cap * 1.1;
    });

    const riskScore = calcTaskRisk(t, isBlocked, assigneeOverloaded);
    const riskWeight = Math.round((clamp(riskScore, 0, 100) / 100) * 20);
    const dependencyWeight = isBlocked ? 12 : 0;
    const p = calcTaskPriority(t, { dependencyWeight, riskWeight });

    return {
      _id: String(t._id),
      title: t.title,
      description: t.description,
      status: t.status,
      priority: { ...p },
      risk: { score: riskScore, level: classifyRisk(riskScore) },
      dueDate: t.dueDate,
      assignedTo: t.assignedTo,
      effortHours: t.effortHours,
      impactScore: t.impactScore,
      goalIds: t.goalIds || [],
      projectId: t.projectId || null,
      blocked: isBlocked,
    };
  });

  const topPriority = taskCards
    .filter((t) => t.status !== "Completed")
    .sort((a, b) => b.priority.score - a.priority.score)
    .slice(0, 10);

  const avgRisk = taskCards.length
    ? Math.round(
        taskCards.reduce((acc, t) => acc + t.risk.score, 0) / taskCards.length,
      )
    : 0;
  const riskLevel = classifyRisk(avgRisk);
  const blockedCount = depAnalysis.blockedTaskIds.length;
  const tasksWithGoalsCount = taskCards.filter(
    (t) => (t.goalIds || []).length > 0,
  ).length;

  const healthMetrics = calculateHealthMetrics({
    totalTasks: tasks.length,
    completedTasks: completedCount,
    overdueTasks: overdue.length,
    blockedTasks: blockedCount,
    avgRiskScore: avgRisk,
    goalsLinkedCount: tasksWithGoalsCount,
    totalGoalsCount: goals.length,
    overloadedMembersCount: overloadedCount,
    totalMembersCount: memberWorkloadList.length,
  });

  const next_best_actions: string[] = [];
  const interactive_actions: Array<{
    id: string;
    type: string;
    title: string;
    description: string;
    targetCount?: number;
    impactScore?: string;
  }> = [];

  if (overdue.length) {
    next_best_actions.push(
      `Triage overdue tasks (${overdue.length}) and renegotiate due dates or scope.`,
    );
    interactive_actions.push({
      id: "triage_overdue",
      type: "triage_overdue",
      title: "Auto-Triage Overdue Tasks",
      description: `Shift target dates forward by 3 days for ${overdue.length} overdue tasks to keep your timeline realistic.`,
      targetCount: overdue.length,
      impactScore: "High Impact",
    });
  }

  if (blockedCount) {
    next_best_actions.push(
      `Unblock work: resolve prerequisites for ${blockedCount} blocked tasks.`,
    );
    interactive_actions.push({
      id: "unblock_dependencies",
      type: "unblock_dependencies",
      title: "Prioritize Bottlenecks",
      description: `Elevate priority for root prerequisite tasks blocking ${blockedCount} dependent work items.`,
      targetCount: blockedCount,
      impactScore: "High Impact",
    });
  }

  if (overloadedCount > 0) {
    next_best_actions.push(
      `Rebalance capacity for ${overloadedCount} overloaded team member(s).`,
    );
    interactive_actions.push({
      id: "rebalance_workload",
      type: "rebalance_workload",
      title: "Smart Workload Rebalance",
      description: `Distribute non-critical tasks from ${overloadedCount} overloaded member(s) to members with open capacity.`,
      targetCount: overloadedCount,
      impactScore: "Medium Impact",
    });
  }

  if (topPriority[0]) {
    next_best_actions.push(
      `Start highest leverage task: "${topPriority[0].title}".`,
    );
  }

  const automations: string[] =
    activeRules.length > 0
      ? activeRules.map((r) => `${r.name} (${r.trigger})`)
      : [
          "On task completion: notify assignees and unlock dependent tasks.",
          "Daily summary: send overdue, blocked, and top priorities to admins.",
        ];

  const suggested_schedule = topPriority.slice(0, 5).map((t) => ({
    taskId: t._id,
    suggestion: `Block ${Math.max(1, Math.round(Number(t.effortHours ?? 1)))}h deep-work for "${t.title}" before ${new Date(t.dueDate).toLocaleDateString()}.`,
  }));

  const unestimatedOpen = tasks.filter(
    (t) => t.status !== "Completed" && (t.effortHours == null || t.impactScore == null),
  ).length;
  const unalignedOpen = tasks.filter(
    (t) => t.status !== "Completed" && (!t.goalIds || t.goalIds.length === 0),
  ).length;
  const dynamicRecommendations: string[] = [];
  if (unestimatedOpen > 0) {
    dynamicRecommendations.push(
      `Add effort hours & impact scores to ${unestimatedOpen} open task(s) to refine WorkOS priority scoring.`,
    );
  }
  if (unalignedOpen > 0 && goals.length > 0) {
    dynamicRecommendations.push(
      `Link ${unalignedOpen} unaligned open task(s) to active goals to sharpen OKR alignment.`,
    );
  }
  if (depAnalysis.bottlenecks.length > 0) {
    const topBottleneck = depAnalysis.bottlenecks[0];
    dynamicRecommendations.push(
      `Clear bottleneck "${topBottleneck.title || topBottleneck.taskId}" blocking ${topBottleneck.blockedDependents} dependent task(s).`,
    );
  }
  if (dynamicRecommendations.length === 0) {
    dynamicRecommendations.push(
      "Execution metrics are well-calibrated with clean dependencies and goal coverage.",
    );
  }

  const priorityScore = topPriority[0]?.priority?.score ?? 0;
  const priorityLevel = classifyPriority(priorityScore);

  const summary =
    params.scopeType === "Project" && scopedProject
      ? `Project "${scopedProject.name}" has ${tasks.length} tasks (${overdue.length} overdue, ${blockedCount} blocked).`
      : params.scopeType === "User" && scopedUser
        ? `${scopedUser.name} has ${tasks.length} assigned tasks (${overdue.length} overdue, ${blockedCount} blocked).`
        : `Workspace has ${tasks.length} tasks across ${projects.length} projects and ${goals.length} goals.`;

  return {
    scope: params.scopeType,
    summary,
    objective:
      "Maximize execution effectiveness by prioritizing high-impact, low-friction work and preventing risks early.",
    health_status: healthMetrics.status,
    health: healthMetrics,
    priority: {
      score: priorityScore,
      level: priorityLevel,
      reasoning: topPriority[0]?.priority?.reasoning ?? [],
    },
    risk: {
      score: avgRisk,
      level: riskLevel,
      risks: [
        overdue.length ? `${overdue.length} overdue tasks` : null,
        blockedCount ? `${blockedCount} blocked tasks` : null,
        overloadedCount > 0 ? `${overloadedCount} capacity overload(s)` : null,
      ].filter(Boolean),
      mitigations: [
        overdue.length
          ? "Re-plan overdue tasks: adjust due dates, split scope, or reassign."
          : null,
        blockedCount
          ? "Resolve prerequisites on the critical path first."
          : null,
        overloadedCount > 0
          ? "Reassign tasks or reduce WIP for overloaded members."
          : null,
      ].filter(Boolean),
    },
    workload: {
      capacity_utilization: capacityUtilization,
      overloaded: overloadedCount > 0,
      overloadedCount,
      members: memberWorkloadList,
      recommendations: workloadRecommendations.length
        ? workloadRecommendations
        : ["No overload detected across active team members."],
    },
    tasks: taskCards,
    critical_path: depAnalysis.criticalPath,
    blockers: depAnalysis.blockedTaskIds,
    bottlenecks: depAnalysis.bottlenecks,
    next_best_actions,
    interactive_actions,
    automations,
    goal_alignment: {
      score: goals.length
        ? Math.round((tasksWithGoalsCount / (tasks.length || 1)) * 100)
        : 20,
      related_goals: goals
        .map((g: any) => ({ _id: String(g._id), title: g.title }))
        .slice(0, 20),
    },
    estimated_effort: {
      hours: Math.round(
        taskCards
          .filter((t) => t.status !== "Completed")
          .reduce((acc, t) => acc + Number(t.effortHours ?? 1), 0),
      ),
      confidence: unestimatedOpen === 0 && tasks.length > 0 ? "high" : "medium",
    },
    suggested_schedule,
    recommendations: dynamicRecommendations,
  };
}
