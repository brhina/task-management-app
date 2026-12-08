import { isAdmin, type AuthRequest } from "../middleware/authMiddleware.js";

/**
 * Returns true if the current user can view every task across the workspace.
 */
export function canViewAllTasks(req: AuthRequest): boolean {
  return isAdmin(req);
}

/**
 * Extracts normalized string IDs from either a populated ref, ObjectId, string, or array thereof.
 */
export function extractIdList(value: unknown): string[] {
  if (!value) return [];
  const items = Array.isArray(value) ? value : [value];
  const ids: string[] = [];
  for (const item of items) {
    if (!item) continue;
    if (typeof item === "object" && "_id" in (item as Record<string, unknown>)) {
      ids.push(String((item as { _id: unknown })._id));
    } else {
      ids.push(String(item));
    }
  }
  return ids;
}

/**
 * Determines whether the authenticated user may view/access a specific task document.
 */
export function canUserAccessTask(
  task:
    | { createdBy?: unknown; assignedTo?: unknown; collaborators?: unknown }
    | null
    | undefined,
  req: AuthRequest,
): boolean {
  if (!task || !req.user) return false;
  if (canViewAllTasks(req)) return true;

  const userId = String(req.user._id);
  const assignees = extractIdList(task.assignedTo);
  if (assignees.includes(userId)) return true;

  const collaborators = extractIdList(task.collaborators);
  if (collaborators.includes(userId)) return true;

  const creators = extractIdList(task.createdBy);
  return creators.includes(userId);
}

export { isAdmin };
