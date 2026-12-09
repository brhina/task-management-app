import express from "express";
import protect, { adminOnly } from "../middleware/authMiddleware.js";
import {
  getWorkosSummary,
  getWorkosScopes,
  executeWorkosAction,
} from "../controllers/workosControllers.js";

const router = express.Router();

router.get("/summary", protect, getWorkosSummary);
router.get("/scopes", protect, getWorkosScopes);
router.post("/actions/execute", protect, adminOnly, executeWorkosAction);

export default router;
