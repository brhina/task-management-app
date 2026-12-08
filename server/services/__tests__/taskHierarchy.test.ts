import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("../../models/Task.js", () => ({
  default: {
    findById: vi.fn(),
    find: vi.fn(),
    deleteMany: vi.fn(),
  },
}));
vi.mock("../../models/Project.js", () => ({
  default: {
    findById: vi.fn(),
  },
}));
vi.mock("../../models/Sprint.js", () => ({
  default: {
    findById: vi.fn(),
  },
}));
vi.mock("../../models/Dependency.js", () => ({
  default: {
    deleteMany: vi.fn(),
  },
}));
vi.mock("../../models/Milestone.js", () => ({
  default: {
    updateMany: vi.fn(),
  },
}));
vi.mock("../../models/KeyResult.js", () => ({
  default: {
    updateMany: vi.fn(),
  },
}));

import Task from "../../models/Task.js";
import Project from "../../models/Project.js";
import Sprint from "../../models/Sprint.js";
import Dependency from "../../models/Dependency.js";
import Milestone from "../../models/Milestone.js";
import KeyResult from "../../models/KeyResult.js";
import {
  RelationError,
  attachNestedSubtasks,
  cleanupDeletedTaskRelations,
  enrichTaskProgress,
  resolveTaskProjectAndSprintRelations,
} from "../taskHierarchy.js";

function selectMock<T>(value: T) {
  return {
    select: vi.fn().mockResolvedValue(value),
  };
}

describe("taskHierarchy relations and nesting helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("normalizes checklist counts and status-driven progress in enrichTaskProgress", () => {
    const inProgress = enrichTaskProgress({
      _id: "t1",
      status: "In Progress",
      todoCheckList: [
        { text: "Step 1", isCompleted: true },
        { text: "Step 2", isCompleted: false },
      ],
    });
    expect(inProgress.completedCount).toBe(1);
    expect(inProgress.totalCount).toBe(2);
    expect(inProgress.progress).toBe(50);

    const pendingCompletedChecklist = enrichTaskProgress({
      _id: "t2",
      status: "Pending",
      todoCheckList: [{ text: "Step 1", isCompleted: true }],
    });
    expect(pendingCompletedChecklist.progress).toBe(0);

    const completed = enrichTaskProgress({
      _id: "t3",
      status: "Completed",
      todoCheckList: [],
      progress: 20,
    });
    expect(completed.progress).toBe(100);
  });

  it("nests subtasks inside parent tasks and computes subtask completion counts", () => {
    const nested = attachNestedSubtasks(
      [
        { _id: "p1", title: "Parent 1", status: "In Progress", todoCheckList: [] },
        { _id: "p2", title: "Parent 2", status: "Pending", todoCheckList: [] },
      ],
      [
        { _id: "c1", title: "Sub 1", parentTaskId: "p1", status: "Completed", todoCheckList: [] },
        { _id: "c2", title: "Sub 2", parentTaskId: "p1", status: "In Progress", todoCheckList: [] },
      ],
    );

    expect(nested).toHaveLength(2);
    expect(nested[0].subtaskCount).toBe(2);
    expect(nested[0].completedSubtaskCount).toBe(1);
    expect(nested[0].subtasks).toHaveLength(2);
    expect(nested[1].subtaskCount).toBe(0);
    expect(nested[1].subtasks).toEqual([]);
  });

  it("inherits parent projectId, sprintId, and teamId when creating a subtask", async () => {
    (Task.findById as any).mockReturnValue(
      selectMock({
        _id: "parent-1",
        projectId: "proj-1",
        sprintId: "sprint-1",
        teamId: "team-1",
      }),
    );
    (Sprint.findById as any).mockReturnValue(
      selectMock({ _id: "sprint-1", projectId: "proj-1" }),
    );

    const resolved = await resolveTaskProjectAndSprintRelations({
      parentTaskId: "parent-1",
    });

    expect(resolved).toEqual({
      parentTaskId: "parent-1",
      projectId: "proj-1",
      sprintId: "sprint-1",
      teamId: "team-1",
    });
  });

  it("rejects mismatched subtask project or cross-project sprint assignment", async () => {
    (Task.findById as any).mockReturnValue(
      selectMock({ _id: "parent-1", projectId: "proj-1" }),
    );

    await expect(
      resolveTaskProjectAndSprintRelations({
        parentTaskId: "parent-1",
        projectId: "proj-2",
      }),
    ).rejects.toMatchObject({ statusCode: 400 } satisfies Partial<RelationError>);

    (Project.findById as any).mockReturnValue(selectMock({ _id: "proj-1" }));
    (Sprint.findById as any).mockReturnValue(
      selectMock({ _id: "sprint-9", projectId: "proj-9" }),
    );

    await expect(
      resolveTaskProjectAndSprintRelations({
        projectId: "proj-1",
        sprintId: "sprint-9",
      }),
    ).rejects.toMatchObject({ statusCode: 400 } satisfies Partial<RelationError>);
  });

  it("cleans up subtasks, dependencies, milestone links, and key results on task delete", async () => {
    (Task.find as any).mockReturnValue(selectMock([{ _id: "sub-1" }]));
    (Task.deleteMany as any).mockResolvedValue({});
    (Dependency.deleteMany as any).mockResolvedValue({});
    (Milestone.updateMany as any).mockResolvedValue({});
    (KeyResult.updateMany as any).mockResolvedValue({});

    await cleanupDeletedTaskRelations(["task-1"]);

    expect(Task.deleteMany).toHaveBeenCalledWith({
      parentTaskId: { $in: ["task-1"] },
    });
    expect(Dependency.deleteMany).toHaveBeenCalledWith({
      $or: [
        { fromTaskId: { $in: ["task-1", "sub-1"] } },
        { toTaskId: { $in: ["task-1", "sub-1"] } },
      ],
    });
    expect(Milestone.updateMany).toHaveBeenCalledWith(
      { taskIds: { $in: ["task-1", "sub-1"] } },
      { $pull: { taskIds: { $in: ["task-1", "sub-1"] } } },
    );
    expect(KeyResult.updateMany).toHaveBeenCalledWith(
      { linkedTaskIds: { $in: ["task-1", "sub-1"] } },
      { $pull: { linkedTaskIds: { $in: ["task-1", "sub-1"] } } },
    );
  });
});
