import { Response } from "express";
import { AuthRequest } from "../middlewares/auth.middleware.js";
import { getCloudinary } from "../config/cloudinary.js";
import { Readable } from "stream";
import Story from "../models/story.model.js";
import {
  STORY_VIDEO_MAX_SECONDS,
  validateMedia,
} from "../middlewares/upload.middleware.js";

// Create a new story
export const createStory = async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const file = req.file;

  if (!file) {
    return res
      .status(400)
      .json({ success: false, message: "No file uploaded" });
  }

  try {
    const mediaError = await validateMedia(file, STORY_VIDEO_MAX_SECONDS);
    if (mediaError) {
      return res.status(400).json({ success: false, message: mediaError });
    }

    const resourceType = file.mimetype.startsWith("video") ? "video" : "image";
    const uploadPromise = new Promise<{ secure_url: string }>(
      (resolve, reject) => {
        const uploadStream = getCloudinary().uploader.upload_stream(
          { resource_type: resourceType, folder: "hivo-chat/stories" },
          (error, result) => {
            if (error) {
              reject(error);
            } else {
              resolve(result as any);
            }
          },
        );
        const readableStream = new Readable();
        readableStream.push(file.buffer);
        readableStream.push(null);
        readableStream.pipe(uploadStream);
      },
    );

    const result = await uploadPromise;
    const story = await Story.create({
      user: userId,
      mediaUrl: result.secure_url,
      mediaType: resourceType,
    });
    await story.populate("user", "name avatar handle");

    res.status(201).json({ success: true, story });
  } catch (error) {
    console.error("Error uploading story media:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to upload story media.",
    });
  }
};

// Get all recent stories (grouped by user)
export const getStories = async (req: AuthRequest, res: Response) => {
  try {
    const stories = await Story.find()
      .sort({ createdAt: -1 })
      .populate("user", "name avatar handle");

    const groupedStories: any = {};
    stories.forEach((story: any) => {
      const userId = String(story.user._id);
      if (!groupedStories[userId]) {
        groupedStories[userId] = {
          user: story.user,
          stories: [],
        };
      }
      groupedStories[userId].stories.push(story);
    });

    res.status(200).json({ success: true, stories: Object.values(groupedStories) });
  } catch (error) {
    console.error("Error fetching stories:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch stories.",
    });
  }
};
