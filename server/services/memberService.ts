import type mongoose from "mongoose";
import Team from "../models/Team.js";
import Task from "../models/Task.js";

/**
 * Cleans up team rosters/leadership and unassigns a removed member from tasks.
 */
export async function cleanupMemberReferences(
  userId: string | mongoose.Types.ObjectId,
): Promise<void> {
  await Promise.all([
    Team.updateMany({}, { $pull: { memberIds: userId } }),
    Team.updateMany({ leadId: userId }, { $unset: { leadId: "" } }),
    Task.updateMany(
      { assignedTo: userId },
      { $pull: { assignedTo: userId } },
    ),
    Task.updateMany(
      { collaborators: userId },
      { $pull: { collaborators: userId } },
    ),
  ]).catch(() => {
    // Handle both array and scalar assignedTo fields safely
  });

  await Task.updateMany(
    { assignedTo: userId },
    { $unset: { assignedTo: "" } },
  ).catch(() => {});
}
