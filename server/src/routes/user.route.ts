import { Router } from "express";
import {
  getCurrentUserProfile,
  getUsers,
  searchUsers,
  updateCurrentUserProfile,
} from "../controllers/user.controller.js";
import { avatarUpload } from "../middlewares/upload.middleware.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";

const userRouter = Router();

userRouter.use(authMiddleware);

userRouter.get("/", getUsers);
userRouter.get("/search", searchUsers);
userRouter.get("/profile", getCurrentUserProfile);
userRouter.put(
  "/profile",
  avatarUpload.upload.single("avatar"),
  avatarUpload.handleOverLimit,
  updateCurrentUserProfile,
);

export default userRouter;
