import { describe, it, expect } from "vitest";
import type { AuthRequest } from "../../middleware/authMiddleware.js";
import {
  isAdmin,
  canViewAllTasks,
  extractIdList,
  canUserAccessTask,
} from "../accessControl.js";

function makeReq(role: "Admin" | "Member" = "Member", userId = "user-1"): AuthRequest {
  return {
    user: { _id: userId, role } as AuthRequest["user"],
  } as AuthRequest;
}

describe("accessControl utilities", () => {
  describe("isAdmin() & canViewAllTasks()", () => {
    it("grants global access only to Admin role", () => {
      const adminReq = makeReq("Admin");
      const memberReq = makeReq("Member");

      expect(isAdmin(adminReq)).toBe(true);
      expect(canViewAllTasks(adminReq)).toBe(true);
      expect(isAdmin(memberReq)).toBe(false);
      expect(canViewAllTasks(memberReq)).toBe(false);
    });
  });

  describe("extractIdList()", () => {
    it("normalizes single strings, populated refs, arrays, and skips nulls", () => {
      expect(extractIdList(null)).toEqual([]);
      expect(extractIdList("abc")).toEqual(["abc"]);
      expect(extractIdList({ _id: "obj-1", name: "Alex" })).toEqual(["obj-1"]);
      expect(extractIdList(["u1", { _id: "u2" }, null, undefined])).toEqual([
        "u1",
        "u2",
      ]);
    });
  });

  describe("canUserAccessTask()", () => {
    it("returns false when task or user is missing", () => {
      expect(canUserAccessTask(null, makeReq("Admin"))).toBe(false);
      expect(
        canUserAccessTask({ createdBy: "user-1" }, {} as AuthRequest),
      ).toBe(false);
    });

    it("grants access to Admin regardless of assignee", () => {
      const task = { createdBy: "other", assignedTo: ["other-2"] };
      expect(canUserAccessTask(task, makeReq("Admin", "user-1"))).toBe(true);
    });

    it("restricts Member to assigned, collaborated, or created tasks", () => {
      const memberReq = makeReq("Member", "user-1");

      expect(
        canUserAccessTask(
          { createdBy: "user-2", assignedTo: [{ _id: "user-1" }] },
          memberReq,
        ),
      ).toBe(true);
      expect(
        canUserAccessTask(
          { createdBy: "user-2", collaborators: ["user-1"] },
          memberReq,
        ),
      ).toBe(true);
      expect(
        canUserAccessTask(
          { createdBy: "user-1", assignedTo: "user-2" },
          memberReq,
        ),
      ).toBe(true);
      expect(
        canUserAccessTask(
          { createdBy: "user-2", assignedTo: ["user-3"], collaborators: ["user-4"] },
          memberReq,
        ),
      ).toBe(false);
    });
  });
});
