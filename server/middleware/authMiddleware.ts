import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import User, { type IUserDocument } from "../models/User.js";

export interface AuthRequest extends Request {
  user?: IUserDocument & Record<string, any>;
}

interface JwtPayload {
  id: string;
}

const protect = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    let token = req.headers.authorization;
    if (!token || !token.startsWith("Bearer ")) {
      res.status(401).json({
        message: "Not authorized, no token provided",
      });
      return;
    }

    token = token.split(" ")[1];
    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) {
      res.status(500).json({ message: "Server configuration error" });
      return;
    }

    const decoded = jwt.verify(token, jwtSecret) as JwtPayload;
    const user = await User.findById(decoded.id).select("-password");
    if (!user) {
      res.status(401).json({
        message: "Not authorized, user not found",
      });
      return;
    }

    req.user = user as IUserDocument & Record<string, any>;
    next();
  } catch (error) {
    res.status(401).json({
      message: "Token failed or expired",
      error: error instanceof Error ? error.message : String(error),
    });
  }
};

export function isAdmin(req: AuthRequest): boolean {
  return req.user?.role === "Admin";
}

export const adminOnly = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.user) {
    res.status(401).json({
      message: "Access denied. Authentication required.",
    });
    return;
  }
  if (!isAdmin(req)) {
    res.status(403).json({
      message: "Access denied. Admin privileges required.",
    });
    return;
  }
  next();
};

export default protect;
