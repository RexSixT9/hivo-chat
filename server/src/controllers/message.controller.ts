import { Response } from "express";
import { AuthRequest } from "../middlewares/auth.middleware.js";
import Conversation, {
  buildParticipantsKey,
} from "../models/conversation.model.js";
import { getCloudinary } from "../config/cloudinary.js";
import { Readable } from "stream";
import Message from "../models/message.model.js";
import User from "../models/user.model.js";
import {
  broadcastConversationMessage,
  handleConversationEvent,
} from "../socket/socketManager.js";
import {
  CHAT_VIDEO_MAX_SECONDS,
  validateMedia,
} from "../middlewares/upload.middleware.js";

// Find the 1-on-1 conversation for two users or create it.
// Retries on duplicate-key collisions to stay safe under concurrent creation.
async function findOrCreateConversation(userId: string, targetUserId: string) {
  const key = buildParticipantsKey([userId, targetUserId]);
  let conversation = await Conversation.findOne({ participantsKey: key });
  if (conversation) return conversation;

  try {
    conversation = await Conversation.create({
      participants: [userId, targetUserId],
      participantsKey: key,
    });
    return conversation;
  } catch (error: any) {
    if (error?.code === 11000) {
      const existing = await Conversation.findOne({ participantsKey: key });
      if (existing) return existing;
    }
    throw error;
  }
}

// Recalculate conversation.lastMessage after a message is deleted.
// Finds the most recent non-deleted message or sets to null.
async function recalculateLastMessage(conversationId: string) {
  const lastMsg = await Message.findOne({
    conversationId,
    deleted: { $ne: true },
  })
    .sort({ createdAt: -1 })
    .select("_id");

  await Conversation.findByIdAndUpdate(conversationId, {
    lastMessage: lastMsg?._id || null,
  });
  return lastMsg;
}

// Deletes a Cloudinary asset for a media URL. Uploads are stored under
// "hivo-chat/conversations", so we rebuild the public_id from the URL path to
// avoid leaving orphaned files. Best-effort: never throws.
async function deleteMediaFromCloudinary(mediaUrl?: string) {
  if (!mediaUrl) return;
  const match = mediaUrl.match(/\/upload\/v\d+\/(.+)\.([a-z0-9]{1,10})$/i);
  if (!match) return;
  const publicId = match[1];
  try {
    await getCloudinary().uploader.destroy(publicId, { invalidate: true });
  } catch (error) {
    console.error("Error deleting media from Cloudinary:", error);
  }
}

// Get or create a conversation
export const getOrCreateConversation = async (
  req: AuthRequest,
  res: Response,
) => {
  const userId = req.user!.id;
  const targetUserId = String(req.params.targetUserId);

  let conversation = await findOrCreateConversation(userId, String(targetUserId));
  await conversation.populate(
    "participants",
    "name handle avatar isOnline lastSeen",
  );
  await conversation.populate("lastMessage");
  const other = (conversation.participants as any[]).find(
    (p: any) => String(p._id) !== userId,
  );
  res.json({
    success: true,
    conversation: {
      _id: conversation._id,
      participant: other,
      lastMessage: conversation.lastMessage,
    },
  });
};

// Get all conversations for a user
export const getConversations = async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const conversations = await Conversation.find({
    participants: { $elemMatch: { $eq: userId } },
  })
    .populate("participants", "name handle avatar isOnline lastSeen")
    .populate("lastMessage")
    .sort({ updatedAt: -1 });

  const formattedConversations = conversations.map((conversation) => {
    const other = (conversation.participants as any[]).find(
      (p: any) => String(p._id) !== userId,
    );
    return {
      _id: conversation._id,
      isGroup: false,
      participant: other,
      lastMessage: conversation.lastMessage,
      updatedAt: conversation.updatedAt,
    };
  });

  res.json({ success: true, conversations: formattedConversations });
};

// Send a message
export const sendMessage = async (req: AuthRequest, res: Response) => {
  const senderId = req.user!.id;
  const {
    receiverId,
    conversationId,
    text,
    replyToMessageId,
    mediaUrl: forwardedMediaUrl,
    mediaType: forwardedMediaType,
  } = req.body;
  const file = req.file;

  if (
    (!conversationId && !receiverId) ||
    (!text?.trim() && !file && !forwardedMediaUrl)
  ) {
    return res.status(400).json({
      success: false,
      message:
        "Invalid request. Either conversationId or receiverId must be provided, and either text or a file must be present.",
    });
  }

  let mediaUrl = "";
  let mediaType: "image" | "video" | undefined;

  // Allow forwarding an already-hosted asset (e.g. a story reply) without
  // re-uploading it. Never allow this for arbitrary external URLs - only
  // Cloudinary-hosted content that this server uploaded.
  if (!file && forwardedMediaUrl) {
    if (typeof forwardedMediaUrl === "string" && forwardedMediaUrl.startsWith("https://res.cloudinary.com/")) {
      mediaUrl = forwardedMediaUrl;
      mediaType =
        forwardedMediaType === "video" ? "video" : "image";
    } else {
      return res.status(400).json({
        success: false,
        message: "Invalid media URL.",
      });
    }
  } else if (file) {
    const mediaError = await validateMedia(file, CHAT_VIDEO_MAX_SECONDS);
    if (mediaError) {
      return res.status(400).json({ success: false, message: mediaError });
    }

    try {
      const resourceType = file.mimetype.startsWith("video")
        ? "video"
        : "image";
      mediaType = resourceType;

      const uploadPromise = new Promise<{ secure_url: string }>(
        (resolve, reject) => {
          const uploadStream = getCloudinary().uploader.upload_stream(
            { resource_type: resourceType, folder: "hivo-chat/conversations" },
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
      mediaUrl = result.secure_url;
    } catch (error) {
      console.error("Error uploading media:", error);
      return res.status(500).json({
        success: false,
        message: "Failed to upload media.",
      });
    }
  }

  let conversation;
  if (conversationId) {
    conversation = await Conversation.findOne({
      _id: conversationId,
      participants: { $in: [senderId] },
    });
  } else {
    conversation = await findOrCreateConversation(senderId, receiverId);
  }
  if (!conversation) {
    return res.status(404).json({
      success: false,
      message: "Conversation not found or you are not a participant.",
    });
  }

  // Build reply snapshot if replying to a message
  let replyToSnapshot: any = undefined;
  if (replyToMessageId) {
    const repliedMsg = await Message.findById(replyToMessageId).select(
      "sender text mediaType",
    );
    if (repliedMsg) {
      const senderDoc = await User.findById(repliedMsg.sender).select("name");
      replyToSnapshot = {
        messageId: repliedMsg._id,
        senderName: senderDoc?.name || "User",
        text: repliedMsg.text,
        hasMedia: !!repliedMsg.mediaType,
      };
    }
  }

  const messageData: any = {
    sender: senderId,
    receiver:
      receiverId ||
      conversation.participants.find((p: any) => String(p) !== senderId),
    conversationId: conversation._id,
    text: text?.trim(),
    mediaUrl: mediaUrl || undefined,
    mediaType,
  };
  if (replyToSnapshot) {
    messageData.replyTo = replyToSnapshot;
  }

  const message = await Message.create(messageData);
  conversation.lastMessage = message._id as any;
  conversation.updatedAt = new Date();
  await conversation.save();

  // Broadcast the saved message to the other online participant(s).
  await broadcastConversationMessage(senderId, String(conversation._id), message);

  res.json({ success: true, message });
};

// Mark unread messages addressed to `userId` in a conversation as read and
// notify the sender(s) in realtime. Returns the set of read message ids.
async function markConversationMessagesRead(
  userId: string,
  conversationId: string,
): Promise<Set<string>> {
  const unread = await Message.find({
    conversationId,
    receiver: userId,
    read: false,
  }).select("_id");

  if (unread.length === 0) return new Set();

  const unreadIds = unread.map((m) => String(m._id));
  await Message.updateMany(
    { _id: { $in: unreadIds } },
    { $set: { read: true } },
  );
  await handleConversationEvent(userId, conversationId, {
    type: "read_receipt",
    payload: {
      conversationId,
      messageIds: unreadIds,
      readAt: new Date().toISOString(),
    },
  });
  return new Set(unreadIds);
}

// Get messages for a conversation with pagination
export const getMessages = async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { conversationId } = req.params;
  const limit = Math.min(parseInt(req.query.limit as string) || 30, 50);
  const before = req.query.before as string | undefined;

  const conversation = await Conversation.findOne({
    _id: conversationId,
    participants: { $in: [userId] },
  });
  if (!conversation) {
    return res.status(404).json({
      success: false,
      message: "Conversation not found or you are not a participant.",
    });
  }

  const query: any = { conversationId };
  if (before) {
    query.createdAt = { $lt: new Date(before) };
  }

  const messages = await Message.find(query)
    .sort({ createdAt: -1 })
    .limit(limit + 1);

  const hasMore = messages.length > limit;
  if (hasMore) messages.pop();
  messages.reverse();

  // Opening a conversation counts as reading it: mark unread incoming
  // messages and flip the sender's ticks in realtime.
  if (!before) {
    const readIds = await markConversationMessagesRead(
      userId,
      String(conversationId),
    );
    if (readIds.size > 0) {
      messages.forEach((m: any) => {
        if (readIds.has(String(m._id))) {
          m.read = true;
        }
      });
    }
  }

  res.json({ success: true, messages, hasMore });
};

// Mark the target user's unread messages in a conversation as read.
export const markConversationRead = async (
  req: AuthRequest,
  res: Response,
) => {
  const userId = req.user!.id;
  const { conversationId } = req.params;

  const conversation = await Conversation.findOne({
    _id: conversationId,
    participants: { $in: [userId] },
  });
  if (!conversation) {
    return res.status(404).json({
      success: false,
      message: "Conversation not found or you are not a participant.",
    });
  }

  await markConversationMessagesRead(userId, String(conversationId));
  res.json({ success: true });
};

// Delete a single message
export const deleteMessage = async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { conversationId, messageId } = req.params;
  const convStr = String(conversationId);

  try {
    const conversation = await Conversation.findById(convStr);
    if (!conversation) {
      return res
        .status(404)
        .json({ success: false, message: "Conversation not found" });
    }

    const isParticipant = conversation.participants.some(
      (p) => String(p) === userId,
    );
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: "You are not a participant in this conversation",
      });
    }

    const message = await Message.findById(messageId);
    if (!message) {
      return res
        .status(404)
        .json({ success: false, message: "Message not found" });
    }

    if (String(message.sender) !== userId) {
      return res.status(403).json({
        success: false,
        message: "You can only delete your own messages",
      });
    }

    // Remove the uploaded media from Cloudinary before soft-deleting the message.
    await deleteMediaFromCloudinary(message.mediaUrl);

    // Soft-delete: clear content, mark deleted
    await Message.findByIdAndUpdate(messageId, {
      deleted: true,
      text: undefined,
      mediaUrl: undefined,
      mediaType: undefined,
    });

    // Recalculate lastMessage if this was the last message
    let updatedLastMessage = null;
    if (String(conversation.lastMessage) === messageId) {
      const newLast = await recalculateLastMessage(convStr);
      if (newLast) {
        updatedLastMessage = await Message.findById(newLast._id);
      }
    }

    // Broadcast deletion to other participant
    await handleConversationEvent(userId, convStr, {
      type: "message_deleted",
      conversationId: convStr,
      messageId,
      updatedLastMessage,
    });

    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting message:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// Edit a single message
export const editMessage = async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { conversationId, messageId } = req.params;
  const convStr = String(conversationId);
  const { text } = req.body;

  if (!text?.trim()) {
    return res.status(400).json({
      success: false,
      message: "Text is required",
    });
  }

  try {
    const conversation = await Conversation.findById(convStr);
    if (!conversation) {
      return res
        .status(404)
        .json({ success: false, message: "Conversation not found" });
    }

    const isParticipant = conversation.participants.some(
      (p) => String(p) === userId,
    );
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: "You are not a participant in this conversation",
      });
    }

    const message = await Message.findById(messageId);
    if (!message) {
      return res
        .status(404)
        .json({ success: false, message: "Message not found" });
    }

    if (String(message.sender) !== userId) {
      return res.status(403).json({
        success: false,
        message: "You can only edit your own messages",
      });
    }

    if (message.deleted) {
      return res.status(400).json({
        success: false,
        message: "Cannot edit a deleted message",
      });
    }

    const updated = await Message.findByIdAndUpdate(
      messageId,
      {
        text: text.trim(),
        edited: true,
        editedAt: new Date(),
      },
      { returnDocument: "after" },
    );

    // Broadcast update to other participant
    await handleConversationEvent(userId, convStr, {
      type: "message_updated",
      conversationId: convStr,
      messageId,
      text: text.trim(),
      editedAt: updated!.editedAt,
    });

    res.json({ success: true, message: updated });
  } catch (error) {
    console.error("Error editing message:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};

// Toggle a reaction on a message
export const toggleReaction = async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { messageId } = req.params;
  const { emoji } = req.body;

  if (!emoji || typeof emoji !== "string") {
    return res.status(400).json({
      success: false,
      message: "Emoji is required",
    });
  }

  const maxRetries = 3;

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const message = await Message.findById(messageId);
      if (!message) {
        return res
          .status(404)
          .json({ success: false, message: "Message not found" });
      }

      if (message.deleted) {
        return res.status(400).json({
          success: false,
          message: "Cannot react to a deleted message",
        });
      }

      const reactions = message.reactions || new Map();

      // Enforce one emoji per user per message: find any existing emoji this
      // user has already reacted with and remove them from it first.
      for (const [key, ids] of reactions) {
        if (key !== emoji && ids.includes(userId)) {
          const rest = ids.filter((id: string) => id !== userId);
          if (rest.length === 0) {
            reactions.delete(key);
          } else {
            reactions.set(key, rest);
          }
        }
      }

      const users = (reactions.get(emoji) as string[]) || [];

      if (users.includes(userId)) {
        const filtered = users.filter((u) => u !== userId);
        if (filtered.length === 0) {
          reactions.delete(emoji);
        } else {
          reactions.set(emoji, filtered);
        }
      } else {
        users.push(userId);
        reactions.set(emoji, users);
      }

      message.reactions = reactions;
      await message.save();

      await handleConversationEvent(userId, String(message.conversationId), {
        type: "reaction_updated",
        messageId,
        reactions: Object.fromEntries(reactions),
      });

      return res.json({
        success: true,
        reactions: Object.fromEntries(reactions),
      });
    } catch (error) {
      if (
        error instanceof Error &&
        error.name === "VersionError" &&
        attempt < maxRetries - 1
      ) {
        continue;
      }
      console.error("Error toggling reaction:", error);
      return res
        .status(500)
        .json({ success: false, message: "Internal server error" });
    }
  }

  return res
    .status(500)
    .json({ success: false, message: "Internal server error" });
};

// Delete a conversation and its messages
export const deleteConversation = async (req: AuthRequest, res: Response) => {
  const userId = req.user!.id;
  const { conversationId } = req.params;

  try {
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return res
        .status(404)
        .json({ success: false, message: "Conversation not found" });
    }

    const isParticipant = conversation.participants.some(
      (participantId) => String(participantId) === userId,
    );
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        message: "You are not a participant in this conversation",
      });
    }

    // Notify the other participant about the deletion (if needed)
    await handleConversationEvent(userId, String(conversationId), {
      type: "chat_deleted",
      conversationId,
    });

    // Remove every uploaded media file from Cloudinary before purging the
    // conversation, so no orphaned assets are left behind.
    const mediaMessages = await Message.find({
      conversationId,
      mediaUrl: { $exists: true, $ne: "" },
    }).select("mediaUrl");
    await Promise.all(
      mediaMessages.map((m) => deleteMediaFromCloudinary(m.mediaUrl)),
    );

    await Message.deleteMany({ conversationId });
    await Conversation.findByIdAndDelete(conversationId);

    res.json({ success: true, message: "Conversation deleted successfully" });
  } catch (error) {
    console.error("Error deleting conversation:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};
