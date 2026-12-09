import express from "express";
import protect, { adminOnly } from "../middleware/authMiddleware.js";
import {
  listMilestones,
  getMilestoneById,
  createMilestone,
  updateMilestone,
  deleteMilestone,
  linkMilestoneTasks,
} from "../controllers/milestoneControllers.js";

const router = express.Router();

router.get("/", protect, listMilestones);
router.get("/:id", protect, getMilestoneById);
router.post("/", protect, adminOnly, createMilestone);
router.put("/:id", protect, adminOnly, updateMilestone);
router.delete("/:id", protect, adminOnly, deleteMilestone);
router.put("/:id/tasks", protect, adminOnly, linkMilestoneTasks);

export default router;
