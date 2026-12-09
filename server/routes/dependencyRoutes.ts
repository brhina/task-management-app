import express from "express";
import protect, { adminOnly } from "../middleware/authMiddleware.js";
import {
  listDependencies,
  createDependency,
  deleteDependency,
  getDependencyAnalysis,
} from "../controllers/dependencyControllers.js";
import { validate, createDependencySchema } from "../middleware/validate.js";

const router = express.Router();

router.get("/", protect, listDependencies);
router.get("/analysis", protect, getDependencyAnalysis);
router.post("/", protect, adminOnly, validate(createDependencySchema), createDependency);
router.delete("/:id", protect, adminOnly, deleteDependency);

export default router;
