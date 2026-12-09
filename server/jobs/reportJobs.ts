import cron from "node-cron";
import Task from "../models/Task.js";
import User from "../models/User.js";
import { emailTemplate, sendEmail } from "../services/emailService.js";

/** Weekly workspace analytics email to Admin users */
export async function processScheduledReports(): Promise<number> {
  let sent = 0;
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [total, completed, overdue, completedWeek, admins] = await Promise.all([
    Task.countDocuments({}),
    Task.countDocuments({ status: "Completed" }),
    Task.countDocuments({
      status: { $ne: "Completed" },
      dueDate: { $lt: now },
    }),
    Task.countDocuments({
      status: "Completed",
      updatedAt: { $gte: weekAgo },
    }),
    User.find({ role: "Admin" }).select("email name"),
  ]);

  const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

  for (const user of admins) {
    if (!user?.email) continue;

    const body = `
      <p>Hi ${user.name},</p>
      <p>Weekly workspace analytics summary:</p>
      <ul>
        <li><strong>${total}</strong> total tasks (${completionRate}% complete)</li>
        <li><strong>${completedWeek}</strong> completed this week</li>
        <li><strong>${overdue}</strong> currently overdue</li>
      </ul>
      <p>Open Reports for trends, burndown, and team performance.</p>
    `;

    await sendEmail({
      to: user.email,
      subject: "Cadence — weekly analytics report",
      html: emailTemplate({
        title: "Weekly analytics report",
        body,
        ctaLabel: "Open Reports",
        ctaUrl: `${process.env.CLIENT_URL || "http://localhost:5173"}/reports`,
      }),
    });
    sent += 1;
  }

  return sent;
}

export function startReportJobs(): void {
  // Every Monday at 08:00
  cron.schedule("0 8 * * 1", () => {
    void processScheduledReports().catch((err) => {
      console.error("Weekly report job failed:", err);
    });
  });
}
