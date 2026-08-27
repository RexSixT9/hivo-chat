import { Router } from "express";
import { storyMediaUpload } from "../middlewares/upload.middleware.js";
import { createStory, getStories } from "../controllers/story.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";

const storyRouter = Router();

storyRouter.use(authMiddleware);

storyRouter.post(
  "/",
  storyMediaUpload.upload.single("file"),
  storyMediaUpload.handleOverLimit,
  createStory,
);
storyRouter.get("/", getStories);

export default storyRouter;