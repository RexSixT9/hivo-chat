import { Response } from "express";
import { AuthRequest } from "../middlewares/auth.middleware.js";
import Conversation, {
  buildParticipantsKey,
} from "../models/conversation.model.js";
import { getCloudinary } from "../config/cloudinary.js";
import { Readable } from "stream";
import Message from "../models/message.model.js";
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
  const { receiverId, conversationId, text } = req.body;
  const file = req.file;

  if ((!conversationId && !receiverId) || (!text?.trim() && !file)) {
    return res.status(400).json({
      success: false,
      message:
        "Invalid request. Either conversationId or receiverId must be provided, and either text or a file must be present.",
    });
  }

  let mediaUrl = "";
  let mediaType: "image" | "video" | undefined;

  if (file) {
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

// Get all messages for a conversation
export const getMessages = async (req: AuthRequest, res: Response) => {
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

  const messages = await Message.find({ conversationId }).sort({
    createdAt: 1,
  });

  // Opening a conversation counts as reading it: mark unread incoming
  // messages and flip the sender's ticks in realtime.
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

  res.json({ success: true, messages });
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
    await Message.deleteMany({ conversationId });
    await Conversation.findByIdAndDelete(conversationId);

    res.json({ success: true, message: "Conversation deleted successfully" });
  } catch (error) {
    console.error("Error deleting conversation:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
};
