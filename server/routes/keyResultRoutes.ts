import express from "express";
import protect, { adminOnly } from "../middleware/authMiddleware.js";
import {
  listKeyResults,
  createKeyResult,
  updateKeyResult,
  deleteKeyResult,
} from "../controllers/keyResultControllers.js";

const router = express.Router();

router.get("/", protect, listKeyResults);
router.post("/", protect, adminOnly, createKeyResult);
router.put("/:id", protect, adminOnly, updateKeyResult);
router.delete("/:id", protect, adminOnly, deleteKeyResult);

export default router;
