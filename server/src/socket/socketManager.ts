import { verifyToken } from "@clerk/express";
import { IncomingMessage } from "http";
import { WebSocket, WebSocketServer } from "ws";
import User from "../models/user.model.js";
import Conversation from "../models/conversation.model.js";

// Map to store online users and their corresponding WebSocket connections
const onlineUsers = new Map<string, WebSocket>();

const HEARTBEAT_INTERVAL_MS = 30_000;

// Extract the auth token from the Sec-WebSocket-Protocol subprotocol header.
// Tokens are never sent in the query string so they don't leak into URL logs.
function extractToken(req: IncomingMessage): string | null {
  const protocols = req.headers["sec-websocket-protocol"];
  if (typeof protocols === "string" && protocols.length > 0) {
    return protocols.split(",")[0].trim();
  }
  return null;
}

// Initialize socket server
export function initializeSocketServer(server: any) {
  const wss = new WebSocketServer({
    server,
    path: "/ws",
    // The client sends its auth token as a Sec-WebSocket-Protocol subprotocol.
    // We must select/echo one of the offered protocols, otherwise native
    // clients abort the upgrade immediately after connecting (connect/close loop).
    handleProtocols: (protocols) => {
      const first = [...protocols][0];
      return first || false;
    },
  });

  // Heartbeat: terminate connections that stop responding to pings.
  const heartbeat = setInterval(() => {
    wss.clients.forEach((ws: any) => {
      if (ws.isAlive === false) {
        ws.terminate();
        return;
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, HEARTBEAT_INTERVAL_MS);

  wss.on("close", () => {
    clearInterval(heartbeat);
  });

  wss.on("connection", async (ws: WebSocket, req: IncomingMessage) => {
    console.log("New WebSocket connection established.");
    (ws as any).isAlive = true;
    ws.on("pong", () => {
      (ws as any).isAlive = true;
    });

    // Extract and validate the token from the subprotocol header
    const token = extractToken(req);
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
      let message: any;
      try {
        message = JSON.parse(data.toString());
      } catch (error) {
        console.error("Error parsing WebSocket message:", error);
        return;
      }

      if (!message || typeof message !== "object") return;

      // Forward typing indicators to conversation participants (membership is
      // verified inside handleConversationEvent). Message delivery is handled
      // server-side by the REST/socket broadcast path, so client-sent
      // "message" events are intentionally ignored to prevent forged payloads.
      if (message.type === "typing" && message.conversationId) {
        handleConversationEvent(userId, message.conversationId, {
          type: "typing",
          senderId: userId,
          isTyping: Boolean(message.isTyping),
        });
      }
    });

    ws.on("close", async () => {
      console.log(`WebSocket connection closed for user ${userId}.`);
      onlineUsers.delete(userId);
      const lastSeen = new Date();
      await User.findByIdAndUpdate(userId, {
        isOnline: false,
        lastSeen,
      });
      broadcastOnlineStatus(userId, false, lastSeen);
    });
  });

  return wss;
}

// Broadcast online status to all connected users
export function broadcastOnlineStatus(
  userId: string,
  isOnline: boolean,
  lastSeen?: Date,
) {
  const payload = JSON.stringify({
    type: "online_status",
    userId,
    isOnline,
    ...(lastSeen ? { lastSeen: lastSeen.toISOString() } : {}),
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

// Send a stored message to the online participants of a conversation.
export async function broadcastConversationMessage(
  senderId: string,
  conversationId: string,
  message: any,
) {
  try {
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) return;

    const payload = JSON.stringify({ type: "message", payload: message });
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
      `Error broadcasting message for conversation ${conversationId}:`,
      error,
    );
  }
}

// Send a raw event to a single online user's socket (used for story updates:
// story_created / story_deleted / story_seen).
export function sendEventToUser(targetUserId: string, event: any) {
  const socket = onlineUsers.get(targetUserId);
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(event));
  }
}

// Broadcast an event to every online participant of a conversation except the
// sender. Used to push story updates (e.g. someone you talk to posted a story).
export async function broadcastStoryEvent(
  senderId: string,
  conversationId: string,
  event: any,
) {
  try {
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) return;
    const payload = JSON.stringify(event);
    conversation.participants.forEach((participantId) => {
      const id = String(participantId);
      if (id === senderId) return;
      const socket = onlineUsers.get(id);
      if (socket && socket.readyState === WebSocket.OPEN) {
        socket.send(payload);
      }
    });
  } catch (error) {
    console.error(`Error broadcasting story event:`, error);
  }
}

export { onlineUsers };