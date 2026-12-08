import { describe, it, expect, vi, beforeEach } from "vitest";
import mongoose from "mongoose";

const projectId = new mongoose.Types.ObjectId();
const userId = new mongoose.Types.ObjectId();

vi.mock("../../models/Project.js", () => ({
  default: {
    findById: vi.fn(),
    find: vi.fn(),
  },
}));
vi.mock("../../models/User.js", () => ({
  default: {
    findById: vi.fn(),
    find: vi.fn(),
  },
}));
vi.mock("../../models/Task.js", () => ({
  default: {
    find: vi.fn(),
  },
}));
vi.mock("../../models/Goal.js", () => ({
  default: {
    find: vi.fn(),
  },
}));
vi.mock("../../models/GoalLink.js", () => ({
  default: {
    find: vi.fn(),
  },
}));
vi.mock("../../models/AutomationRule.js", () => ({
  default: {
    find: vi.fn(),
  },
}));
vi.mock("../dependencyEngine.js", () => ({
  analyzeDependencies: vi.fn(),
}));

import Project from "../../models/Project.js";
import User from "../../models/User.js";
import Task from "../../models/Task.js";
import Goal from "../../models/Goal.js";
import GoalLink from "../../models/GoalLink.js";
import AutomationRule from "../../models/AutomationRule.js";
import { analyzeDependencies } from "../dependencyEngine.js";
import { buildWorkosSummary } from "../workosSummary.js";

function chainable<T>(result: T) {
  const c: any = {
    select: vi.fn(() => c),
    populate: vi.fn(() => c),
    sort: vi.fn(() => c),
    limit: vi.fn(() => c),
    lean: vi.fn().mockResolvedValue(result),
    then: (resolve: (val: T) => void, reject: (err: unknown) => void) =>
      Promise.resolve(result).then(resolve, reject),
  };
  return c;
}

describe("workosSummary unified service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (User.find as any).mockReturnValue(
      chainable([
        {
          _id: userId,
          name: "Alex",
          email: "alex@example.com",
          weeklyCapacityHours: 40,
        },
      ]),
    );
    (Goal.find as any).mockReturnValue(chainable([]));
    (GoalLink.find as any).mockReturnValue(chainable([]));
    (Project.find as any).mockReturnValue(
      chainable([{ _id: projectId, name: "Launch", status: "Active" }]),
    );
    (AutomationRule.find as any).mockReturnValue(chainable([]));
    (analyzeDependencies as any).mockResolvedValue({
      cycles: [],
      blockedTaskIds: ["t-2"],
      criticalPath: ["t-1", "t-2"],
      bottlenecks: [{ taskId: "t-1", title: "API Spec", blockedDependents: 1 }],
    });
  });

  it("queries Task once for All scope, includes bottlenecks, and omits stub arrays", async () => {
    (Task.find as any).mockReturnValue(
      chainable([
        {
          _id: "t-1",
          title: "API Spec",
          description: "Write spec",
          status: "In Progress",
          priority: "High",
          dueDate: new Date(Date.now() + 86400000),
          assignedTo: [{ _id: userId, name: "Alex", email: "alex@example.com" }],
          effortHours: 6,
          impactScore: 8,
          goalIds: [],
          projectId,
        },
      ]),
    );

    const res: any = await buildWorkosSummary({ scopeType: "All" });

    expect(Task.find).toHaveBeenCalledTimes(1);
    expect(res.scope).toBe("All");
    expect(res.bottlenecks).toEqual([
      { taskId: "t-1", title: "API Spec", blockedDependents: 1 },
    ]);
    expect(res.subtasks).toBeUndefined();
    expect(res.milestones).toBeUndefined();
    expect(res.dependencies).toBeUndefined();
    expect(res.resource_requirements).toBeUndefined();
  });

  it("scopes Project metrics strictly to project tasks without double-fetching All scope", async () => {
    (Project.findById as any).mockReturnValue(
      chainable({ _id: projectId, name: "Launch" }),
    );
    (Task.find as any).mockReturnValue(
      chainable([
        {
          _id: "t-p1",
          title: "Scoped Task",
          description: "Desc",
          status: "Pending",
          priority: "Medium",
          dueDate: new Date(Date.now() + 86400000 * 2),
          assignedTo: [{ _id: userId, name: "Alex", email: "alex@example.com" }],
          effortHours: 10,
          impactScore: 5,
          goalIds: [],
          projectId,
        },
      ]),
    );

    const res: any = await buildWorkosSummary({
      scopeType: "Project",
      projectId,
    });

    expect(Task.find).toHaveBeenCalledTimes(1);
    expect(Task.find).toHaveBeenCalledWith({ projectId });
    expect(analyzeDependencies).toHaveBeenCalledWith({
      taskQuery: { projectId },
    });
    expect(res.scope).toBe("Project");
    expect(res.summary).toContain('Project "Launch" has 1 tasks');
    expect(res.estimated_effort.hours).toBe(10);
  });
});
