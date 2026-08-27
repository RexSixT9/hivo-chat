import { verifyToken } from "@clerk/express";
import { IncomingMessage } from "http";
import { WebSocket, WebSocketServer } from "ws";
import User from "../models/user.model.js";
import Conversation from "../models/conversation.model.js";

// Map to store online users and their corresponding WebSocket connections
const onlineUsers = new Map<string, WebSocket>();

// Initialize socket server
export function initializeSocketServer(server: any) {
  const wss = new WebSocketServer({ server, path: "/ws" });

  wss.on("connection", async (ws: WebSocket, req: IncomingMessage) => {
    console.log("New WebSocket connection established.");

    // Extract token from query string
    const url = new URL(req.url!, `http://${req.headers.host}`);
    const token = url.searchParams.get("token");
    if (!token) {
      console.error("No token provided in WebSocket connection.");
      ws.close(1008, "Authentication required");
      return;
    }

    // Validate token and get user ID
    let userId: string;
    try {
      const decoded = await verifyToken(token, {
        secretKey: process.env.CLERK_SECRET_KEY!,
      });
      userId = decoded.sub;
    } catch (error) {
      console.error("Invalid token provided in WebSocket connection.");
      ws.close(1008, "Invalid token");
      return;
    }

    // Store the WebSocket connection for the user
    onlineUsers.set(userId, ws);
    await User.findByIdAndUpdate(userId, { isOnline: true });
    broadcastOnlineStatus(userId, true);

    ws.on("message", (data: Buffer) => {
      try {
        const message = JSON.parse(data.toString());
        if (message.type === "message") {
          const { receiverId, conversationId, payload } = message;
          if (conversationId) {
            // Direct message to the receiver if they are online
            handleConversationEvent(userId, conversationId, {
              type: "message",
              senderId: userId,
              payload,
            });
          } else if (receiverId) {
            // Legacy direct message to the receiver if they are online
            const receiverSocket = onlineUsers.get(receiverId);
            if (
              receiverSocket &&
              receiverSocket.readyState === WebSocket.OPEN
            ) {
              receiverSocket.send(
                JSON.stringify({
                  type: "message",
                  payload,
                }),
              );
            }
          }
        }

        // Forward typing indicators to the receiver if they are online
        if (message.type === "typing") {
          const { receiverId, conversationId, isTyping } = message;
          if (conversationId) {
            handleConversationEvent(userId, conversationId, {
              type: "typing",
              senderId: userId,
              isTyping,
            });
          } else if (receiverId) {
            const receiverSocket = onlineUsers.get(receiverId);
            if (
              receiverSocket &&
              receiverSocket.readyState === WebSocket.OPEN
            ) {
              receiverSocket.send(
                JSON.stringify({
                  type: "typing",
                  senderId: userId,
                  isTyping,
                }),
              );
            }
          }
        }
      } catch (error: any) {
        console.error("Error parsing WebSocket message:", error);
      }
    });

    ws.on("close", async () => {
      console.log(`WebSocket connection closed for user ${userId}.`);
      onlineUsers.delete(userId);
      await User.findByIdAndUpdate(userId, {
        isOnline: false,
        lastSeen: new Date(),
      });
      broadcastOnlineStatus(userId, false);
    });
  });

  return wss;
}

// Broadcast online status to all connected users
export function broadcastOnlineStatus(userId: string, isOnline: boolean) {
  const payload = JSON.stringify({
    type: "online_status",
    userId,
    isOnline,
  });
  onlineUsers.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  });
}

export async function handleConversationEvent(
  senderId: string,
  conversationId: string,
  event: any,
) {
  try {
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      console.error(`Conversation with ID ${conversationId} not found.`);
      return;
    }

    const payload = JSON.stringify(event);
    conversation.participants.forEach((participantId) => {
      const participantIdStr = String(participantId);
      if (participantIdStr === senderId) return; // Skip the sender

      const participantSocket = onlineUsers.get(participantIdStr);
      if (
        participantSocket &&
        participantSocket.readyState === WebSocket.OPEN
      ) {
        participantSocket.send(payload);
      }
    });
  } catch (error) {
    console.error(
      `Error occurred while handling conversation event for ID ${conversationId}:`,
      error,
    );
  }
}

export function broadcastUserUpdate(user: any) {
  const payload = JSON.stringify({
    type: "user_update",
    user,
  });
  onlineUsers.forEach((ws) => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(payload);
    }
  });
}

export { onlineUsers };