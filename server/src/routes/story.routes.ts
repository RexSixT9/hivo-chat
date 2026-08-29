import { Router } from "express";
import { storyMediaUpload } from "../middlewares/upload.middleware.js";
import {
  createStory,
  deleteStory,
  getStories,
  markStorySeen,
} from "../controllers/story.controller.js";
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
storyRouter.delete("/:storyId", deleteStory);
storyRouter.post("/:storyId/seen", markStorySeen);

export default storyRouter;
