import {
  AuthState,
  Conversation,
  Message,
  User,
  UserStory,
  WsEvent,
} from "@/types";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { create } from "axios";
import { API_BASE_URL, WS_URL } from "@/constants/config";
import { useAuth, useUser } from "@clerk/expo";

export const api = create({
  baseURL: API_BASE_URL,
});

const _tokenRef = { current: null as string | null };

// Stable, module-scope token provider. Kept as a ref so the axios interceptor
// (also module scope) never depends on component effects: the token is attached
// to every request from the moment the app starts, before any screen mounts.
const getTokenRef = { current: null as (() => Promise<string | null>) | null };

api.interceptors.request.use(async (config) => {
  try {
    const getToken = getTokenRef.current;
    if (getToken) {
      const token = await getToken();
      if (token) {
        config.headers.Authorization = `Bearer ${token}`;
        _tokenRef.current = token;
      }
    }
  } catch (error) {
    console.error("Axios request error:", error);
  }
  return config;
});

interface AppContextType {
  auth: AuthState;
  logout: () => Promise<void>;
  updateUser: (user: User) => void;
  users: User[];
  setUsers: React.Dispatch<React.SetStateAction<User[]>>;

  userStories: UserStory[];
  setUserStories: React.Dispatch<React.SetStateAction<UserStory[]>>;

  conversations: Conversation[];
  setConversations: React.Dispatch<React.SetStateAction<Conversation[]>>;
  pushConversationMessage: (message: Message) => void;
  selectedConversation: Conversation | null;
  setSelectedConversation: (conversation: Conversation | null) => void;

  messages: Message[];
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;

  activeConversationId: string | null;
  setActiveConversation: (id: string | null) => void;

  fetchStories: () => Promise<void>;
  typingUsers: Record<string, boolean>;
  sendWsEvent: (data: object) => void;
}

const AppContext = createContext<AppContextType | null>(null);

function compareCreatedAt(a: Message, b: Message) {
  return (
    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>({
    token: null,
    user: null,
    loading: true,
  });
  const [users, setUsers] = useState<User[]>([]);
  const [userStories, setUserStories] = useState<UserStory[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] =
    useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [typingUsers, setTypingUsers] = useState<Record<string, boolean>>({});
  const [activeConversationId, setActiveConversationIdState] = useState<
    string | null
  >(null);

  const wsRef = useRef<WebSocket | null>(null);
  const activeConversationIdRef = useRef<string | null>(null);
  const fetchStoriesRetriesRef = useRef(0);

  const { getToken, isSignedIn, isLoaded: authLoaded, signOut } = useAuth();
  const { user: clerkUser, isLoaded: userLoaded } = useUser();

  // Keep the module-scope ref pointing at Clerk's latest getToken. Clerk may
  // return a new function identity across renders; the stable ref keeps the
  // axios interceptor and WebSocket code from restarting on every state change.
  getTokenRef.current = getToken;

  const setActiveConversation = useCallback((id: string | null) => {
    activeConversationIdRef.current = id;
    setActiveConversationIdState(id);
  }, []);

  useEffect(() => {
    if (!authLoaded || !userLoaded) return;
    if (isSignedIn && clerkUser) {
      const mappedUser: User = {
        _id: clerkUser.id,
        name: clerkUser.fullName || "Anonymous",
        email: clerkUser.primaryEmailAddress?.emailAddress || "",
        handle:
          clerkUser.username ||
          clerkUser.primaryEmailAddress?.emailAddress.split("@")[0] ||
          clerkUser.id,
        avatar: clerkUser.imageUrl || "",
        bio:
          (clerkUser.publicMetadata?.bio as string) ||
          "Hey there! I am using Hivo.",
        isOnline: true,
        lastSeen: new Date().toISOString(),
      };
      setAuth({
        token: _tokenRef.current,
        user: mappedUser,
        loading: false,
      });
    } else {
      setAuth({ token: null, user: null, loading: false });
    }
  }, [authLoaded, userLoaded, isSignedIn, clerkUser]);

  const logout = useCallback(async () => {
    _tokenRef.current = null;
    wsRef.current?.close();
    await signOut();
    setAuth({ token: null, user: null, loading: false });
    setConversations([]);
    setMessages([]);
    setSelectedConversation(null);
    setActiveConversationIdState(null);
    activeConversationIdRef.current = null;
  }, [signOut]);

  const updateUser = useCallback((user: User) => {
    setAuth((prevAuth) => ({
      ...prevAuth,
      user,
    }));
  }, []);

  // Upserts a message into the conversation list: sets lastMessage, bumps the
  // sort position and, for an unknown conversation, refetches the whole list.
  // Used for WS-received messages AND the sender's own just-sent messages (the
  // server never broadcasts a message back to its sender).
  const pushConversationMessage = useCallback((message: Message) => {
    if (!message?.conversationId) return;
    setConversations((prevConversations) => {
      const exists = prevConversations.some(
        (c) => c._id === message.conversationId,
      );
      if (!exists) {
        api
          .get(`/api/messages/conversations`)
          .then(({ data }) => {
            if (data.success) {
              setConversations(data.conversations);
            }
          })
          .catch(console.error);
        return prevConversations;
      }
      return prevConversations
        .map((c) =>
          c._id === message.conversationId
            ? {
                ...c,
                lastMessage: message,
                updatedAt: message.createdAt,
              }
            : c,
        )
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        );
    });
  }, []);

  const fetchStories = useCallback(async () => {
    try {
      const { data } = await api.get("/api/stories");
      if (data.success) {
        setUserStories(data.stories);
      }
      fetchStoriesRetriesRef.current = 0;
    } catch (error) {
      console.error("Failed to fetch stories:", error);
      if (fetchStoriesRetriesRef.current < 5) {
        fetchStoriesRetriesRef.current += 1;
        setTimeout(() => {
          fetchStories();
        }, 5000);
      }
    }
  }, []);

  const sendWsEvent = useCallback((data: object) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  useEffect(() => {
    if (!isSignedIn || !authLoaded || !userLoaded) {
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }

    let isMounted = true;
    let closing = false;
    let retryCount = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const handleEvent = (raw: any) => {
      let event: WsEvent;
      try {
        event = JSON.parse(raw);
      } catch (error) {
        console.error("Invalid WebSocket payload:", error);
        return;
      }

      // Handle incoming messages
      if (event.type === "message") {
        const incoming = event.payload as Message;
        if (!incoming?.conversationId) return;

        if (incoming.conversationId === activeConversationIdRef.current) {
          setMessages((prevMessages) => {
            if (prevMessages.some((m) => m._id === incoming._id)) {
              return prevMessages;
            }
            const next = [...prevMessages, incoming];
            next.sort(compareCreatedAt);
            return next;
          });

          // The two users are looking at the chat at the same time. Mark the
          // message we just received as read so the sender sees the double
          // tick immediately, without closing/reopening the chat.
          api
            .post(`/api/messages/conversations/${incoming.conversationId}/read`)
            .catch(() => {
              // Best-effort; the next fetch will reconcile read state.
            });
        }

        pushConversationMessage(incoming);
      }

      // Handle read receipts: the other user opened the conversation and read
      // our messages, so flip their ticks to "read" in realtime.
      if (event.type === "read_receipt") {
        const receipt = event.payload as {
          conversationId?: string;
          messageIds?: string[];
        };
        if (!receipt?.conversationId || !Array.isArray(receipt.messageIds)) {
          return;
        }
        if (receipt.conversationId === activeConversationIdRef.current) {
          setMessages((prevMessages) =>
            prevMessages.map((m) =>
              receipt.messageIds!.includes(m._id) ? { ...m, read: true } : m,
            ),
          );
        }
        setConversations((prevConversations) =>
          prevConversations.map((c) =>
            c._id === receipt.conversationId &&
            c.lastMessage &&
            receipt.messageIds!.includes(c.lastMessage._id)
              ? { ...c, lastMessage: { ...c.lastMessage, read: true } }
              : c,
          ),
        );
      }

      // Handle typing events
      if (event.type === "typing") {
        const { senderId, isTyping } = event;
        if (senderId && isTyping !== undefined) {
          setTypingUsers((prev) => ({ ...prev, [senderId]: isTyping }));
        }
      }

      // Handle online status updates
      if (event.type === "online_status") {
        const { userId, isOnline } = event;
        if (userId && isOnline !== undefined) {
          setUsers((prevUsers) =>
            prevUsers.map((user) =>
              user._id === userId ? { ...user, isOnline } : user,
            ),
          );
          setConversations((prevConversations) =>
            prevConversations.map((conversation) => {
              if (conversation.participant?._id === userId) {
                return {
                  ...conversation,
                  participant: {
                    ...conversation.participant,
                    isOnline,
                  },
                };
              }
              return conversation;
            }),
          );
        }
      }

      // Handle user updates
      if (event.type === "user_update") {
        const updatedUser = event.user as User;
        if (updatedUser) {
          setUsers((prevUsers) =>
            prevUsers.map((user) =>
              user._id === updatedUser._id ? updatedUser : user,
            ),
          );

          setConversations((prevConversations) =>
            prevConversations.map((conversation) => {
              if (conversation.participant?._id === updatedUser._id) {
                return {
                  ...conversation,
                  participant: updatedUser,
                };
              }
              return conversation;
            }),
          );

          setSelectedConversation((prevSelected) => {
            if (
              prevSelected &&
              prevSelected.participant?._id === updatedUser._id
            ) {
              return {
                ...prevSelected,
                participant: updatedUser,
              };
            }
            return prevSelected;
          });

          setUserStories((prevStories) =>
            prevStories.map((story) =>
              story.user._id === updatedUser._id
                ? { ...story, user: updatedUser }
                : story,
            ),
          );
        }
      }

      if (event.type === "chat_deleted") {
        const { conversationId } = event;
        if (conversationId) {
          setConversations((prevConversations) =>
            prevConversations.filter((c) => c._id !== conversationId),
          );
          setSelectedConversation((prevSelected) =>
            prevSelected && prevSelected._id === conversationId
              ? null
              : prevSelected,
          );
          if (activeConversationIdRef.current === conversationId) {
            setMessages([]);
          }
        }
      }
    };

    const connectWebSocket = async () => {
      try {
        const getToken = getTokenRef.current;
        if (!getToken) return;
        const token = await getToken();
        if (!token || !isMounted) return;

        // Close any stale socket before opening a fresh one.
        if (wsRef.current) {
          wsRef.current.onclose = null;
          wsRef.current.close();
        }

        // Pass the token as a Sec-WebSocket-Protocol subprotocol instead of a
        // query string so it never leaks into URL logs.
        const ws = new WebSocket(`${WS_URL}/ws`, [token]);
        wsRef.current = ws;

        ws.onopen = () => {
          retryCount = 0;
        };

        ws.onmessage = (e) => handleEvent(e.data);

        ws.onerror = () => {
          try {
            ws.close();
          } catch {
            // ignore
          }
        };

        ws.onclose = () => {
          if (wsRef.current === ws) {
            wsRef.current = null;
          }
          if (!isMounted || closing) return;
          const delay = Math.min(1000 * 2 ** Math.min(retryCount, 5), 30000);
          retryCount += 1;
          reconnectTimer = setTimeout(connectWebSocket, delay);
        };
      } catch (error) {
        console.error("Failed to get token for WebSocket:", error);
        return;
      }
    };

    connectWebSocket();

    return () => {
      isMounted = false;
      closing = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [isSignedIn, authLoaded, userLoaded, pushConversationMessage]);

  return (
    <AppContext.Provider
      value={{
        auth,
        logout,
        updateUser,
        users,
        setUsers,
        conversations,
        setConversations,
        pushConversationMessage,
        selectedConversation,
        setSelectedConversation,
        messages,
        setMessages,
        activeConversationId,
        setActiveConversation,
        userStories,
        setUserStories,
        fetchStories,
        typingUsers,
        sendWsEvent,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useAppContext must be used within an AppProvider");
  }
  return context;
}