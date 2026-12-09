import express from "express";
import protect, { adminOnly } from "../middleware/authMiddleware.js";
import {
  listTemplates,
  getTemplate,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  createTaskFromTemplate,
} from "../controllers/taskTemplateControllers.js";

const router = express.Router();

router.get("/", protect, listTemplates);
router.get("/:id", protect, getTemplate);
router.post("/", protect, adminOnly, createTemplate);
router.put("/:id", protect, adminOnly, updateTemplate);
router.delete("/:id", protect, adminOnly, deleteTemplate);
router.post("/:id/create-task", protect, adminOnly, createTaskFromTemplate);

export default router;
