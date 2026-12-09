import express from "express";
import protect, { adminOnly } from "../middleware/authMiddleware.js";
import {
  listAutomationRules,
  createAutomationRule,
  updateAutomationRule,
  deleteAutomationRule,
  runDailySummaryJob,
} from "../controllers/automationControllers.js";

const router = express.Router();

router.get("/rules", protect, adminOnly, listAutomationRules);
router.post("/rules", protect, adminOnly, createAutomationRule);
router.put("/rules/:id", protect, adminOnly, updateAutomationRule);
router.delete("/rules/:id", protect, adminOnly, deleteAutomationRule);
router.post("/jobs/daily-summary", protect, adminOnly, runDailySummaryJob);

export default router;
