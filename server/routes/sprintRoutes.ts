import express from "express";
import protect, { adminOnly } from "../middleware/authMiddleware.js";
import {
  listSprints,
  getSprintById,
  createSprint,
  updateSprint,
  deleteSprint,
  assignSprintTasks,
} from "../controllers/sprintControllers.js";

const router = express.Router();

router.get("/", protect, listSprints);
router.get("/:id", protect, getSprintById);
router.post("/", protect, adminOnly, createSprint);
router.put("/:id", protect, adminOnly, updateSprint);
router.delete("/:id", protect, adminOnly, deleteSprint);
router.put("/:id/tasks", protect, adminOnly, assignSprintTasks);

export default router;
