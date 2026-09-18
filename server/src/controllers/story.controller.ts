import { Response } from "express";
import { AuthRequest } from "../middlewares/auth.middleware.js";
import { getCloudinary } from "../config/cloudinary.js";
import { Readable } from "stream";
import Story from "../models/story.model.js";
import Conversation from "../models/conversation.model.js";
import User from "../models/user.model.js";
import {
  STORY_VIDEO_MAX_SECONDS,
  validateMedia,
} from "../middlewares/upload.middleware.js";
import { broadcastStoryEvent, sendEventToUser } from "../socket/socketManager.js";

// Delete a Cloudinary asset from a story URL. Stories upload under
// "hivo-chat/stories", so we rebuild the public_id from the URL path to avoid
// leaving orphaned files. Best-effort: never throws.
async function deleteStoryMedia(mediaUrl?: string) {
  if (!mediaUrl) return;
  const match = mediaUrl.match(/\/upload\/v\d+\/(.+)\.([a-z0-9]{1,10})$/i);
  if (!match) return;
  const publicId = match[1];
  try {
    await getCloudinary().uploader.destroy(publicId, { invalidate: true });
  } catch (error) {
    console.error("Error deleting story media from Cloudinary:", error);
  }
}

// The other participants a user talks to. Treated as that user's "bubbles"
// (the people whose stories are visible to them).
async function getFriendIds(userId: string): Promise<string[]> {
  const conversations = await Conversation.find({
    participants: userId,
  }).select("participants");
  const friends = new Set<string>();
  conversations.forEach((c) =>
    c.participants.forEach((p) => {
      if (String(p) !== userId) friends.add(String(p));
    }),
  );
  return Array.from(friends);
}

// Create a new story. Broadcasts story_created to every conversation partner
// so their story bars update live without a manual refetch.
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
      viewedBy: [],
    });
    await story.populate("user", "name avatar handle");

    // Tell the creator's conversation partners a new story is available.
    const conversations = await Conversation.find({
      participants: userId,
    }).select("_id");
    conversations.forEach((c) =>
      broadcastStoryEvent(userId, String(c._id), {
        type: "story_created",
        story,
      }),
    );

    res.status(201).json({ success: true, story });
  } catch (error) {
    console.error("Error uploading story media:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to upload story media.",
    });
  }
};

// Delete the caller's own story and remove the media from Cloudinary. Any other
// user's story is rejected. Broadcasts story_deleted to conversation partners.
export const deleteStory = async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { storyId } = req.params;

  try {
    const story = await Story.findById(storyId);
    if (!story) {
      return res
        .status(404)
        .json({ success: false, message: "Story not found" });
    }
    if (String(story.user) !== userId) {
      return res
        .status(403)
        .json({ success: false, message: "You can only delete your own stories" });
    }

    await deleteStoryMedia(story.mediaUrl);
    await Story.findByIdAndDelete(storyId);

    const conversations = await Conversation.find({
      participants: userId,
    }).select("_id");
    conversations.forEach((c) =>
      broadcastStoryEvent(userId, String(c._id), {
        type: "story_deleted",
        storyId,
        userId,
      }),
    );

    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting story:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// Mark a story as seen by the caller, then broadcast the new viewedBy to the
// story's owner (if online) so their "seen" list and ring stay in sync.
export const markStorySeen = async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { storyId } = req.params;

  try {
    const story = await Story.findById(storyId);
    if (!story) {
      return res
        .status(404)
        .json({ success: false, message: "Story not found" });
    }
    if (!story.viewedBy.includes(userId)) {
      story.viewedBy.push(userId);
      await story.save();
    }

    const ownerId = String(story.user);
    if (ownerId !== userId) {
      // Resolve the viewer's public info so the author's "seen by" sheet can
      // show real names without a refetch.
      const viewerUser = await User.findById(userId).select("name avatar handle");
      sendEventToUser(ownerId, {
        type: "story_seen",
        storyId,
        userId,
        viewedBy: story.viewedBy,
        viewer: viewerUser
          ? {
              _id: String(viewerUser._id),
              name: viewerUser.name,
              handle: viewerUser.handle,
              avatar: viewerUser.avatar,
            }
          : undefined,
      });
    }

    res.json({
      success: true,
      storyId,
      viewedBy: story.viewedBy,
    });
  } catch (error) {
    console.error("Error marking story seen:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// Get recent stories (grouped by user). Visible = the caller's own stories
// plus stories from their conversation partners. Own stories are listed first,
// then the rest newest-first. Expired stories (>24h) are purged (including
// their Cloudinary assets) before returning so nothing orphaned lingers.
export const getStories = async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;

  try {
    // Purge expired stories + their Cloudinary media.
    const expiry = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const expired = await Story.find({
      createdAt: { $lt: expiry },
    }).select("mediaUrl");
    await Story.deleteMany({ createdAt: { $lt: expiry } });
    await Promise.all(expired.map((s) => deleteStoryMedia(s.mediaUrl)));

    const friendIds = await getFriendIds(userId);
    const myStories = await Story.find({ user: userId })
      .sort({ createdAt: -1 })
      .populate("user", "name avatar handle");
    const friendStories = await Story.find({
      user: { $in: friendIds },
    })
      .sort({ createdAt: -1 })
      .populate("user", "name avatar handle");

    // Resolve every viewer id to a public user object once, then attach it to
    // each story as `viewers` (id order preserved) so the author's "seen by"
    // sheet always shows real names/avatars — independent of client-side state.
    const viewerIds = new Set<string>();
    const allStories = [...myStories, ...friendStories];
    allStories.forEach((story: any) =>
      (story.viewedBy || []).forEach((id: string) =>
        viewerIds.add(String(id)),
      ),
    );
    const viewerUsers = await User.find({
      _id: { $in: Array.from(viewerIds) },
    }).select("name avatar handle");
    const viewerMap = new Map(
      viewerUsers.map((u) => [String(u._id), u]),
    );
    const enrich = (story: any) => {
      const doc = story.toObject();
      doc.viewers = (doc.viewedBy || [])
        .map((id: string) => viewerMap.get(String(id)))
        .filter(Boolean)
        .map((u: any) => ({
          _id: String(u._id),
          name: u.name,
          handle: u.handle,
          avatar: u.avatar,
        }));
      return doc;
    };

    const groupedStories: any = {};
    myStories.forEach((story: any) => {
      const uid = String(story.user._id);
      if (!groupedStories[uid]) {
        groupedStories[uid] = { user: story.user, stories: [] };
      }
      groupedStories[uid].stories.push(enrich(story));
    });
    friendStories.forEach((story: any) => {
      const uid = String(story.user._id);
      if (!groupedStories[uid]) {
        groupedStories[uid] = { user: story.user, stories: [] };
      }
      groupedStories[uid].stories.push(enrich(story));
    });

    res
      .status(200)
      .json({ success: true, stories: Object.values(groupedStories) });
  } catch (error) {
    console.error("Error fetching stories:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch stories.",
    });
  }
};
