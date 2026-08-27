import { NextFunction, Request, Response } from "express";
import { clerkMiddleware, clerkClient, getAuth } from "@clerk/express";
import User from "../models/user.model.js";

export interface AuthRequest extends Request {
  user?: {
    id: string;
    name: string;
    email: string;
  };
}

export const authMiddleware = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { userId } = getAuth(req);
    if (!userId) {
      console.error(
        `${req.method} ${req.path} -> 401 (${
          Boolean(req.headers.authorization)
            ? "Authorization header present but token rejected"
            : "no Authorization header"
        })`,
      );
      return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    let localUser = await User.findById(userId);
    if (!localUser) {
      const clerkUser = await clerkClient.users.getUser(userId);
      const email = (
        clerkUser.emailAddresses[0]?.emailAddress ??
        `user_${clerkUser.id}@hivo.local`
      ).toLocaleLowerCase();
      const name =
        [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ") ||
        clerkUser.username ||
        "Anonymous User";
      const handle =
        clerkUser.username ||
        email.split("@")[0] ||
        userId;
      let finalHandle = handle.toLocaleLowerCase().replace(/[^a-z0-9]/g, "");
      let handleExists = await User.findOne({ handle: finalHandle });
      let counter = 1;
      while (handleExists) {
        const testHandle = `${finalHandle}${counter}`;
        handleExists = await User.findOne({ handle: testHandle });
        if (!handleExists) {
          finalHandle = testHandle;
          break;
        }
        counter++;
      }

      localUser = await User.create({
        _id: clerkUser.id,
        name: name,
        email,
        handle: finalHandle,
        avatar: clerkUser.imageUrl || "",
        bio: "Hey there! I am using Hivo Chat.",
        isOnline: true,
        lastSeen: new Date(),
      });
    }

    req.user = {
      id: localUser._id,
      name: localUser.name,
      email: localUser.email,
    };

    next();
  } catch (error) {
    console.error("Authentication Middleware:", error);
    res.status(401).json({ success: false, message: "Unauthorized" });
  }
};
