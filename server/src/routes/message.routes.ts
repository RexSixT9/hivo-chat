import { Router } from "express";
import {
  deleteConversation,
  getConversations,
  getMessages,
  getOrCreateConversation,
  markConversationRead,
  sendMessage,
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

export default messageRouter;