import { describe, it, expect, vi } from "vitest";
import type { NextFunction, Response } from "express";
import User from "../../models/User.js";
import Invite from "../../models/Invite.js";
import { adminOnly, isAdmin, type AuthRequest } from "../../middleware/authMiddleware.js";

function createMockRes() {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  return { res: { status } as unknown as Response, status, json };
}

describe("Role & Admin Middleware Authorization", () => {
  it("User and Invite schemas support Admin and Member roles only", () => {
    const userRoleEnum = (User.schema.path("role") as { enumValues?: string[] })
      .enumValues;
    const inviteRoleEnum = (Invite.schema.path("role") as { enumValues?: string[] })
      .enumValues;

    expect(userRoleEnum).toEqual(["Admin", "Member"]);
    expect(inviteRoleEnum).toEqual(["Admin", "Member"]);
  });

  it("isAdmin accurately distinguishes Admin vs Member", () => {
    expect(isAdmin({ user: { role: "Admin" } } as AuthRequest)).toBe(true);
    expect(isAdmin({ user: { role: "Member" } } as AuthRequest)).toBe(false);
    expect(isAdmin({} as AuthRequest)).toBe(false);
  });

  it("adminOnly rejects unauthenticated requests with 401", () => {
    const { res, status, json } = createMockRes();
    const next = vi.fn() as unknown as NextFunction;

    adminOnly({} as AuthRequest, res, next);
    expect(status).toHaveBeenCalledWith(401);
    expect(json).toHaveBeenCalledWith({
      message: "Access denied. Authentication required.",
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("adminOnly rejects Member users with 403", () => {
    const { res, status, json } = createMockRes();
    const next = vi.fn() as unknown as NextFunction;

    adminOnly({ user: { role: "Member" } } as AuthRequest, res, next);
    expect(status).toHaveBeenCalledWith(403);
    expect(json).toHaveBeenCalledWith({
      message: "Access denied. Admin privileges required.",
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("adminOnly allows Admin users to proceed", () => {
    const { res, status } = createMockRes();
    const next = vi.fn() as unknown as NextFunction;

    adminOnly({ user: { role: "Admin" } } as AuthRequest, res, next);
    expect(status).not.toHaveBeenCalled();
    expect(next).toHaveBeenCalledTimes(1);
  });
});
