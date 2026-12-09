import express from "express";
import {
  getAllUsers,
  getUserById,
  createUser,
  updateUserRole,
  inviteUser,
  getPendingInvites,
  revokeInvite,
  deleteUser,
  getUserPerformance,
} from "../controllers/userControllers.js";
import protect, { adminOnly } from "../middleware/authMiddleware.js";
import {
  validate,
  createUserSchema,
  updateUserRoleSchema,
  inviteMemberSchema,
} from "../middleware/validate.js";

const router = express.Router();

router.get("/", protect, getAllUsers);
router.get("/invites", protect, adminOnly, getPendingInvites);
router.post("/invite", protect, adminOnly, validate(inviteMemberSchema), inviteUser);
router.delete("/invites/:id", protect, adminOnly, revokeInvite);
router.post("/", protect, adminOnly, validate(createUserSchema), createUser);
router.put("/:id/role", protect, adminOnly, validate(updateUserRoleSchema), updateUserRole);
router.get("/performance/:id", protect, getUserPerformance);
router.get("/:id/performance", protect, getUserPerformance);
router.get("/:id", protect, getUserById);
router.delete("/:id", protect, adminOnly, deleteUser);

export default router;
