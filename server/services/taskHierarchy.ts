import Task from "../models/Task.js";
import Project from "../models/Project.js";
import Sprint from "../models/Sprint.js";
import Dependency from "../models/Dependency.js";
import Milestone from "../models/Milestone.js";
import KeyResult from "../models/KeyResult.js";

export class RelationError extends Error {
  statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

export interface PlainTask extends Record<string, unknown> {
  _id: unknown;
  status?: string;
  dueDate?: unknown;
  progress?: number;
  todoCheckList?: Array<{ text?: string; isCompleted?: boolean }>;
  parentTaskId?: unknown;
  projectId?: unknown;
  sprintId?: unknown;
  subtasks?: PlainTask[];
  subtaskCount?: number;
  completedSubtaskCount?: number;
  completedCount?: number;
  totalCount?: number;
}

function toPlainObject(doc: unknown): PlainTask {
  if (doc && typeof doc === "object" && "toObject" in doc && typeof (doc as { toObject?: () => unknown }).toObject === "function") {
    return (doc as { toObject: () => PlainTask }).toObject();
  }
  return { ...(doc as PlainTask) };
}

export function extractRelationId(val: unknown): string {
  if (!val) return "";
  if (typeof val === "object" && "_id" in val) {
    return String((val as { _id?: unknown })._id || "");
  }
  return String(val);
}

/**
 * Normalize checklist completion counts and effective task progress.
 */
export function enrichTaskProgress<T extends PlainTask>(rawTask: unknown): T & PlainTask {
  const plain = toPlainObject(rawTask);
  const checklist = Array.isArray(plain.todoCheckList) ? plain.todoCheckList : [];
  const completedCount = checklist.filter((todo) => todo?.isCompleted === true).length;
  const totalCount = checklist.length;

  let progress = typeof plain.progress === "number" ? plain.progress : 0;
  if (totalCount > 0) {
    progress = Math.round((completedCount / totalCount) * 100);
  }
  if (plain.status === "Pending") {
    if (progress === 100 || (totalCount > 0 && completedCount === totalCount)) {
      progress = 0;
    }
  } else if (plain.status === "Completed") {
    progress = 100;
  }

  return {
    ...(plain as T),
    completedCount,
    totalCount,
    progress,
  };
}

/**
 * Group child subtasks inside their parent tasks while preserving progress metadata.
 */
export function attachNestedSubtasks(
  parentDocs: unknown[],
  childDocs: unknown[],
): PlainTask[] {
  const enrichedParents = parentDocs.map((t) => enrichTaskProgress(t));
  const enrichedChildren = childDocs.map((c) => enrichTaskProgress(c));

  const childrenByParent = new Map<string, PlainTask[]>();
  for (const child of enrichedChildren) {
    const parentId = extractRelationId(child.parentTaskId);
    if (!parentId) continue;
    const list = childrenByParent.get(parentId) || [];
    list.push(child);
    childrenByParent.set(parentId, list);
  }

  return enrichedParents.map((parent) => {
    const subtasks = childrenByParent.get(String(parent._id)) || [];
    const completedSubtaskCount = subtasks.filter((s) => s.status === "Completed").length;
    return {
      ...parent,
      subtasks,
      subtaskCount: subtasks.length,
      completedSubtaskCount,
    };
  });
}

export interface TaskRelationInput {
  parentTaskId?: string | null;
  projectId?: string | null;
  sprintId?: string | null;
  teamId?: string | null;
}

export interface ResolvedTaskRelations {
  parentTaskId?: string;
  projectId?: string;
  sprintId?: string;
  teamId?: string;
}

/**
 * Validate and normalize Task <-> ParentTask <-> Project <-> Sprint relations.
 * Ensures subtasks inherit their parent's project/sprint when omitted and blocks cross-project sprint mismatches.
 */
export async function resolveTaskProjectAndSprintRelations(
  input: TaskRelationInput,
): Promise<ResolvedTaskRelations> {
  const cleanParentId = input.parentTaskId ? String(input.parentTaskId).trim() : "";
  let cleanProjectId = input.projectId ? String(input.projectId).trim() : "";
  let cleanSprintId = input.sprintId ? String(input.sprintId).trim() : "";
  let cleanTeamId = input.teamId ? String(input.teamId).trim() : "";

  if (cleanParentId) {
    const parent = await Task.findById(cleanParentId).select("projectId sprintId teamId");
    if (!parent) {
      throw new RelationError(404, "Parent task not found");
    }
    const parentProjectId = parent.projectId ? String(parent.projectId) : "";
    if (cleanProjectId && parentProjectId && cleanProjectId !== parentProjectId) {
      throw new RelationError(400, "Subtask project must match its parent task's project");
    }
    if (!cleanProjectId && parentProjectId) cleanProjectId = parentProjectId;
    if (!cleanSprintId && parent.sprintId) cleanSprintId = String(parent.sprintId);
    if (!cleanTeamId && parent.teamId) cleanTeamId = String(parent.teamId);
  }

  if (cleanSprintId) {
    const sprint = await Sprint.findById(cleanSprintId).select("projectId");
    if (!sprint) {
      throw new RelationError(404, "Sprint not found");
    }
    const sprintProjectId = String(sprint.projectId);
    if (cleanProjectId && cleanProjectId !== sprintProjectId) {
      throw new RelationError(400, "Sprint does not belong to the selected project");
    }
    if (!cleanProjectId) {
      cleanProjectId = sprintProjectId;
    }
  } else if (cleanProjectId) {
    const project = await Project.findById(cleanProjectId).select("_id");
    if (!project) {
      throw new RelationError(404, "Project not found");
    }
  }

  return {
    ...(cleanParentId ? { parentTaskId: cleanParentId } : {}),
    ...(cleanProjectId ? { projectId: cleanProjectId } : {}),
    ...(cleanSprintId ? { sprintId: cleanSprintId } : {}),
    ...(cleanTeamId ? { teamId: cleanTeamId } : {}),
  };
}

/**
 * Clean up all child subtasks, dependencies, milestone links, and key-result links for deleted tasks.
 */
export async function cleanupDeletedTaskRelations(taskIds: unknown[]): Promise<void> {
  if (taskIds.length === 0) return;

  const childTasks = await Task.find({ parentTaskId: { $in: taskIds } }).select("_id");
  const allDeletedIds = [...taskIds, ...childTasks.map((c) => c._id)];

  await Promise.all([
    Task.deleteMany({ parentTaskId: { $in: taskIds } }),
    Dependency.deleteMany({
      $or: [
        { fromTaskId: { $in: allDeletedIds } },
        { toTaskId: { $in: allDeletedIds } },
      ],
    }),
    Milestone.updateMany(
      { taskIds: { $in: allDeletedIds } },
      { $pull: { taskIds: { $in: allDeletedIds } } },
    ),
    KeyResult.updateMany(
      { linkedTaskIds: { $in: allDeletedIds } },
      { $pull: { linkedTaskIds: { $in: allDeletedIds } } },
    ),
  ]);
}
