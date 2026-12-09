import express from "express";
import protect, { adminOnly } from "../middleware/authMiddleware.js";
import {
  listTeams,
  getTeamById,
  createTeam,
  updateTeam,
  deleteTeam,
  getTeamDashboard,
} from "../controllers/teamControllers.js";

const router = express.Router();

router.get("/", protect, listTeams);
router.get("/:id/dashboard", protect, getTeamDashboard);
router.get("/:id", protect, getTeamById);
router.post("/", protect, adminOnly, createTeam);
router.put("/:id", protect, adminOnly, updateTeam);
router.delete("/:id", protect, adminOnly, deleteTeam);

export default router;
