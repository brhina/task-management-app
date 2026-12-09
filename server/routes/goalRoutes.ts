import express from "express";
import protect, { adminOnly } from "../middleware/authMiddleware.js";
import {
  listGoals,
  getGoalById,
  createGoal,
  updateGoal,
  deleteGoal,
  linkGoalToProject,
  unlinkGoalFromProject,
} from "../controllers/goalControllers.js";
import { getOkrTree } from "../controllers/keyResultControllers.js";
import { validate, createGoalSchema } from "../middleware/validate.js";

const router = express.Router();

router.get("/", protect, listGoals);
router.get("/:id/okr-tree", protect, getOkrTree);
router.get("/:id", protect, getGoalById);
router.post("/", protect, adminOnly, validate(createGoalSchema), createGoal);
router.put("/:id", protect, adminOnly, updateGoal);
router.delete("/:id", protect, adminOnly, deleteGoal);
router.post("/:id/link-project", protect, adminOnly, linkGoalToProject);
router.post("/:id/unlink-project", protect, adminOnly, unlinkGoalFromProject);

export default router;
