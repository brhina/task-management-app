import mongoose from "mongoose";
import AutomationRule, {
  type AutomationTrigger,
} from "../models/AutomationRule.js";
import Task from "../models/Task.js";
import User from "../models/User.js";
import { buildWorkosSummary } from "./workosSummary.js";
import InsightSnapshot from "../models/InsightSnapshot.js";
import { notifyMany } from "./notificationService.js";
import { extractIdList } from "../utils/accessControl.js";

function matchesConditions(rule: any, task: any): boolean {
  const c = rule.conditions || {};
  if (c.status && task.status !== c.status) return false;
  if (c.priority && task.priority !== c.priority) return false;
  if (c.projectId && String(task.projectId || "") !== String(c.projectId))
    return false;
  if (c.tagIncludes) {
    const tags: string[] = task.tags || [];
    if (!tags.includes(String(c.tagIncludes))) return false;
  }
  return true;
}

async function runActions(params: {
  trigger: AutomationTrigger;
  task?: any;
  rule: any;
}): Promise<void> {
  for (const action of params.rule.actions || []) {
    const type = action.type;
    if (type === "notify") {
      const targetIds = new Set<string>();
      if (action.userId) {
        targetIds.add(String(action.userId));
      } else if (params.task) {
        for (const id of extractIdList(params.task.assignedTo)) {
          targetIds.add(id);
        }
        if (params.task.createdBy) {
          targetIds.add(String(params.task.createdBy));
        }
      }
      if (targetIds.size === 0) {
        const admins = await User.find({ role: "Admin" })
          .select("_id")
          .lean();
        for (const u of admins) targetIds.add(String(u._id));
      }
      if (targetIds.size > 0) {
        const msgTemplate = String(
          action.message || `Automation "${params.rule.name}" triggered`,
        );
        const message = params.task?.title
          ? msgTemplate.replace(/\{\{title\}\}/g, params.task.title)
          : msgTemplate;
        await notifyMany([...targetIds], {
          type: "automation_alert",
          title: params.rule.name,
          message,
          link: params.task?._id ? `/tasks/${params.task._id}` : "/settings/workos",
          meta: {
            ruleId: String(params.rule._id),
            trigger: params.trigger,
            ...(params.task?._id ? { taskId: String(params.task._id) } : {}),
          },
        });
      }
      continue;
    }

    if (type === "set_priority" && params.task?._id && action.priority) {
      await Task.updateOne(
        { _id: params.task._id },
        { priority: action.priority },
      );
      continue;
    }

    if (type === "add_tag" && params.task?._id && action.tag) {
      await Task.updateOne(
        { _id: params.task._id },
        { $addToSet: { tags: String(action.tag).trim() } },
      );
      continue;
    }

    if (type === "create_dependent_task" && params.task) {
      const titleTemplate = String(action.title || "Follow-up: {{title}}");
      const descriptionTemplate = String(
        action.description || "Auto-created from {{title}} completion.",
      );
      const title = titleTemplate.replace(/\{\{title\}\}/g, params.task.title);
      const description = descriptionTemplate.replace(
        /\{\{title\}\}/g,
        params.task.title,
      );
      const assignedTo = action.assignedTo || params.task.assignedTo;

      await Task.create({
        title,
        description,
        priority: action.priority || "Medium",
        status: "Pending",
        dueDate:
          action.dueDate || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        assignedTo,
        createdBy: params.task.createdBy,
        attachments: [],
        todoCheckList: [],
        progress: 0,
        projectId: params.task.projectId,
        goalIds: params.task.goalIds || [],
        tags: params.task.tags || [],
        category: params.task.category,
        impactScore: params.task.impactScore,
        effortHours: params.task.effortHours,
      });
      continue;
    }

    if (type === "generate_org_snapshot" || type === "generate_snapshot") {
      const payload = await buildWorkosSummary({ scopeType: "All" });
      await InsightSnapshot.create({
        scopeType: "All",
        scopeId: null,
        computedAt: new Date(),
        payload,
      });
      continue;
    }
  }
}

export async function runAutomations(params: {
  trigger: AutomationTrigger;
  task?: any;
}): Promise<void> {
  const rules = await AutomationRule.find({
    enabled: true,
    trigger: params.trigger,
  }).sort({ createdAt: 1 });
  for (const rule of rules) {
    if (params.task && !matchesConditions(rule, params.task)) continue;
    await runActions({
      trigger: params.trigger,
      task: params.task,
      rule,
    });
  }
}
