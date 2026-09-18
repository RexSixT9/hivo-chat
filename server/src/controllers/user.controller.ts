import { Response } from "express";
import { AuthRequest } from "../middlewares/auth.middleware.js";
import User from "../models/user.model.js";
import { getCloudinary } from "../config/cloudinary.js";
import { Readable } from "stream";
import { broadcastUserUpdate } from "../socket/socketManager.js";

// Get all users
export const getUsers = async (req: AuthRequest, res: Response) => {
  const users = await User.find({ _id: { $ne: req.user!.id } }).select(
    "name handle avatar bio isOnline lastSeen",
  );
  res.status(200).json({ success: true, users });
};

// Escape regex metacharacters to prevent invalid regex / ReDoS injections
function escapeRegex(str: string) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Search users by name, handle or email
export const searchUsers = async (req: AuthRequest, res: Response) => {
  const { query } = req.query;
  if (!query || typeof query !== "string" || !query.trim()) {
    return res
      .status(400)
      .json({ success: false, message: "Query parameter is required" });
  }

  const regex = new RegExp(escapeRegex(query.trim()), "i");
  const users = await User.find({
    _id: { $ne: req.user!.id },
    $or: [{ name: regex }, { handle: regex }],
  })
    .select("name handle avatar bio isOnline lastSeen")
    .limit(10);

  res.status(200).json({ success: true, users });
};

// Get current user profile
export const getCurrentUserProfile = async (
  req: AuthRequest,
  res: Response,
) => {
  const user = await User.findById(req.user!.id);
  if (!user) {
    return res.status(404).json({ success: false, message: "User not found" });
  }
  res.status(200).json({ success: true, user });
};

// Get a user's public profile by id (used for the profile info page opened
// from a chat header): full name, handle, avatar, bio, presence and join date.
export const getUserById = async (req: AuthRequest, res: Response) => {
  const { id } = req.params;
  try {
    const user = await User.findById(id).select(
      "name handle avatar bio isOnline lastSeen createdAt",
    );
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User not found" });
    }
    res.status(200).json({ success: true, user });
  } catch (error) {
    console.error("Error fetching user by id:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// Update current user profile
export const updateCurrentUserProfile = async (
  req: AuthRequest,
  res: Response,
) => {
  const { name, handle, bio } = req.body;
  const file = req.file;

  if (handle) {
    const handleExists = await User.findOne({
      handle: handle.toLowerCase().trim(),
      _id: { $ne: req.user!.id },
    });
    if (handleExists) {
      return res
        .status(400)
        .json({ success: false, message: "Handle already exists" });
    }
  }

  let avatarUrl = "";
  if (file) {
    try {
      const uploadPromise = new Promise<{ secure_url: string }>(
        (resolve, reject) => {
          const uploadStream = getCloudinary().uploader.upload_stream(
            { folder: "hivo-chat/avatars" },
            (error, result) => {
              if (error) reject(error);
              else resolve(result as any);
            },
          );
          const readableStream = new Readable();
          readableStream.push(file.buffer);
          readableStream.push(null);
          readableStream.pipe(uploadStream);
        },
      );
      const result = await uploadPromise;
      avatarUrl = result.secure_url;
    } catch (err) {
      console.error("Error uploading avatar:", err);
      return res
        .status(500)
        .json({ success: false, message: "Error uploading avatar" });
    }
  }

  const updateData: any = {
    ...(name && { name }),
    ...(handle && { handle: handle.toLowerCase().trim() }),
    ...(bio && { bio }),
  };

  if (avatarUrl) {
    updateData.avatar = avatarUrl;
  }

  const updatedUser = await User.findByIdAndUpdate(req.user!.id, updateData, {
    returnDocument: "after",
  });

  // Broadcast the updated user profile to all connected clients
  if (updatedUser){
    broadcastUserUpdate(updatedUser);
  }

  res.status(200).json({ success: true, user: updatedUser });
};
