import { Router } from "express";
import {
  getCurrentUserProfile,
  getUsers,
  getUserById,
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
// Keep /:id last so it never shadows /search or /profile.
userRouter.get("/:id", getUserById);
userRouter.put(
  "/profile",
  avatarUpload.upload.single("avatar"),
  avatarUpload.handleOverLimit,
  updateCurrentUserProfile,
);

export default userRouter;
