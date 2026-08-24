import { Router } from "express";
import {
  getCurrentUserProfile,
  getUsers,
  searchUsers,
  updateCurrentUserProfile,
} from "../controllers/user.controller.js";
import upload from "../middlewares/upload.middleware.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";

const userRouter = Router();

userRouter.get("/", getUsers);
userRouter.get("/search", searchUsers);
userRouter.get("/profile", authMiddleware, getCurrentUserProfile);
userRouter.put(
  "/profile",
  upload.single("avatar"),
  authMiddleware,
  updateCurrentUserProfile,
);

export default userRouter;
