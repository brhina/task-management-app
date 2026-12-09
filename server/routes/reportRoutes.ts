import express from "express";
import protect, { adminOnly } from "../middleware/authMiddleware.js";
import {
  exportTasksReport,
  exportUsersReport,
  exportProjectsReport,
  exportGoalsReport,
  getReportSummary,
} from "../controllers/reportControllers.js";
import {
  getTrends,
  getTeamPerformance,
  getSprintVelocityReport,
  getBurndown,
  getCumulativeFlow,
  getProjectHealth,
  getWorkloadHeatmap,
} from "../controllers/analyticsControllers.js";

const router = express.Router();

router.get("/summary", protect, adminOnly, getReportSummary);
router.get("/trends", protect, adminOnly, getTrends);
router.get("/team-performance", protect, adminOnly, getTeamPerformance);
router.get("/sprint-velocity", protect, adminOnly, getSprintVelocityReport);
router.get("/burndown", protect, adminOnly, getBurndown);
router.get("/cumulative-flow", protect, adminOnly, getCumulativeFlow);
router.get("/project-health", protect, adminOnly, getProjectHealth);
router.get("/workload-heatmap", protect, adminOnly, getWorkloadHeatmap);

router.get("/export-tasks", protect, adminOnly, exportTasksReport);
router.get("/export-users", protect, adminOnly, exportUsersReport);
router.get("/export-projects", protect, adminOnly, exportProjectsReport);
router.get("/export-goals", protect, adminOnly, exportGoalsReport);

export default router;
