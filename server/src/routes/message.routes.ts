import { Router } from "express";
import {
  deleteConversation,
  deleteMessage,
  editMessage,
  getConversations,
  getMessages,
  getOrCreateConversation,
  markConversationRead,
  sendMessage,
  toggleReaction,
} from "../controllers/message.controller.js";
import { chatMediaUpload } from "../middlewares/upload.middleware.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";

const messageRouter = Router();

messageRouter.use(authMiddleware);

messageRouter.get("/conversations", getConversations);
messageRouter.post("/conversations/:conversationId/read", markConversationRead);
messageRouter.get("/conversations/:conversationId/messages", getMessages);
messageRouter.get("/conversations/with/:targetUserId", getOrCreateConversation);
messageRouter.post(
  "/send",
  chatMediaUpload.upload.single("file"),
  chatMediaUpload.handleOverLimit,
  sendMessage,
);
messageRouter.delete("/conversations/:conversationId", deleteConversation);
messageRouter.delete(
  "/conversations/:conversationId/messages/:messageId",
  deleteMessage,
);
messageRouter.put(
  "/conversations/:conversationId/messages/:messageId",
  editMessage,
);
messageRouter.post("/:messageId/reactions", toggleReaction);

export default messageRouter;
