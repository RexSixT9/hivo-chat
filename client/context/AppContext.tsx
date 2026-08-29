import {
  AuthState,
  Conversation,
  Message,
  Story,
  StoryViewer,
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
  hasMoreMessages: boolean;
  setHasMoreMessages: React.Dispatch<React.SetStateAction<boolean>>;

  activeConversationId: string | null;
  setActiveConversation: (id: string | null) => void;

  fetchStories: () => Promise<void>;
  markStorySeen: (storyId: string) => Promise<void>;
  deleteStoryApi: (storyId: string) => Promise<boolean>;
  getOrCreateConversation: (targetUserId: string) => Promise<Conversation | null>;
  typingUsers: Record<string, boolean>;
  sendWsEvent: (data: object) => void;

  deleteMessageApi: (conversationId: string, messageId: string) => Promise<void>;
  deleteConversation: (conversationId: string) => Promise<boolean>;
  editMessageApi: (
    conversationId: string,
    messageId: string,
    text: string,
  ) => Promise<void>;
  toggleReactionApi: (messageId: string, emoji: string) => Promise<void>;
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
  const [hasMoreMessages, setHasMoreMessages] = useState(true);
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

  // Mark a story as seen by the caller.
  const markStorySeen = useCallback(async (storyId: string) => {
    try {
      const { data } = await api.post(`/api/stories/${storyId}/seen`);
      if (data.success) {
        // Reflect locally so rings update immediately without a refetch. Use
        // the server's authoritative viewedBy (includes the caller).
        setUserStories((prev) =>
          prev.map((us) => ({
            ...us,
            stories: us.stories.map((s) =>
              s._id !== storyId ? s : { ...s, viewedBy: data.viewedBy },
            ),
          })),
        );
      }
    } catch (error) {
      console.error("Error marking story seen:", error);
    }
  }, []);

  // Delete the caller's own story (removes Cloudinary media server-side).
  const deleteStoryApi = useCallback(async (storyId: string) => {
    try {
      await api.delete(`/api/stories/${storyId}`);
      setUserStories((prev) =>
        prev
          .map((us) => ({
            ...us,
            stories: us.stories.filter((s) => s._id !== storyId),
          }))
          .filter((us) => us.stories.length > 0),
      );
      return true;
    } catch (error) {
      console.error("Error deleting story:", error);
      return false;
    }
  }, []);

  // Get (or create) the 1-on-1 conversation with a user, so a story reply can
  // jump straight into that chat.
  const getOrCreateConversation = useCallback(
    async (targetUserId: string) => {
      try {
        const { data } = await api.get(
          `/api/messages/conversations/with/${targetUserId}`,
        );
        if (data.success) {
          setConversations((prev) => {
            if (prev.some((c) => c._id === data.conversation._id)) return prev;
            return [data.conversation, ...prev];
          });
          return data.conversation as Conversation;
        }
        return null;
      } catch (error) {
        console.error("Error getting/creating conversation:", error);
        return null;
      }
    },
    [],
  );

  // Delete a single message
  const deleteMessageApi = useCallback(
    async (conversationId: string, messageId: string) => {
      // Optimistic: remove from local state immediately
      setMessages((prev) => prev.filter((m) => m._id !== messageId));

      try {
        await api.delete(
          `/api/messages/conversations/${conversationId}/messages/${messageId}`,
        );
      } catch (error) {
        console.error("Error deleting message:", error);
        // Rollback: refetch messages
        try {
          const { data } = await api.get(
            `/api/messages/conversations/${conversationId}/messages?limit=50`,
          );
          if (data.success) {
            setMessages(data.messages);
          }
        } catch {
          // ignore rollback error
        }
      }
    },
    [],
  );

  // Delete an entire conversation
  const deleteConversation = useCallback(
    async (conversationId: string): Promise<boolean> => {
      try {
        const { data } = await api.delete(
          `/api/messages/conversations/${conversationId}`,
        );
        if (data.success) {
          setConversations((prev) =>
            prev.filter((c) => c._id !== conversationId),
          );
          return true;
        }
        return false;
      } catch (error) {
        console.error("Error deleting conversation:", error);
        return false;
      }
    },
    [],
  );

  // Edit a message
  const editMessageApi = useCallback(
    async (conversationId: string, messageId: string, text: string) => {
      try {
        const { data } = await api.put(
          `/api/messages/conversations/${conversationId}/messages/${messageId}`,
          { text },
        );
        if (data.success) {
          setMessages((prev) =>
            prev.map((m) =>
              m._id === messageId
                ? { ...m, text, edited: true, editedAt: data.message.editedAt }
                : m,
            ),
          );
        }
      } catch (error) {
        console.error("Error editing message:", error);
      }
    },
    [],
  );

  // Toggle a reaction
  const toggleReactionApi = useCallback(
    async (messageId: string, emoji: string) => {
      try {
        const { data } = await api.post(
          `/api/messages/${messageId}/reactions`,
          { emoji },
        );
        if (data.success) {
          setMessages((prev) =>
            prev.map((m) =>
              m._id === messageId ? { ...m, reactions: data.reactions } : m,
            ),
          );
        }
      } catch (error) {
        console.error("Error toggling reaction:", error);
      }
    },
    [],
  );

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
        const { userId, isOnline, lastSeen } = event;
        if (userId && isOnline !== undefined) {
          setUsers((prevUsers) =>
            prevUsers.map((user) =>
              user._id === userId
                ? { ...user, isOnline, ...(lastSeen ? { lastSeen } : {}) }
                : user,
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
                    ...(lastSeen ? { lastSeen } : {}),
                  },
                };
              }
              return conversation;
            }),
          );
          // Selected conversation too, so the open chat header updates live.
          setSelectedConversation((prevSelected) => {
            if (prevSelected?.participant?._id === userId) {
              return {
                ...prevSelected,
                participant: {
                  ...prevSelected.participant,
                  isOnline,
                  ...(lastSeen ? { lastSeen } : {}),
                },
              };
            }
            return prevSelected;
          });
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

      // Handle chat deleted (whole conversation)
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

      // Handle single message deleted
      if (event.type === "message_deleted") {
        const { conversationId, messageId, updatedLastMessage } = event;
        if (!messageId) return;

        // Remove from active conversation messages
        if (conversationId === activeConversationIdRef.current) {
          setMessages((prev) => prev.filter((m) => m._id !== messageId));
        }

        // Update conversation lastMessage
        if (conversationId) {
          setConversations((prev) =>
            prev.map((c) => {
              if (c._id !== conversationId) return c;
              if (updatedLastMessage !== undefined) {
                return { ...c, lastMessage: updatedLastMessage };
              }
              if (c.lastMessage?._id === messageId) {
                return { ...c, lastMessage: undefined };
              }
              return c;
            }),
          );
        }
      }

      // Handle message edited
      if (event.type === "message_updated") {
        const { conversationId, messageId, text, editedAt } = event;
        if (!messageId) return;

        if (conversationId === activeConversationIdRef.current) {
          setMessages((prev) =>
            prev.map((m) =>
              m._id === messageId
                ? { ...m, text, edited: true, editedAt }
                : m,
            ),
          );
        }
      }

      // Handle reaction updated
      if (event.type === "reaction_updated") {
        const { messageId, reactions } = event;
        if (!messageId) return;

        setMessages((prev) =>
          prev.map((m) =>
            m._id === messageId ? { ...m, reactions } : m,
          ),
        );
      }

      // Handle a friend posting a new story (or our own story).
      if (event.type === "story_created") {
        const story = event.story as Story;
        if (!story?._id || !story.user?._id) return;
        const uid = story.user._id;
        setUserStories((prev) => {
          const existing = prev.find((us) => us.user._id === uid);
          const newStory = {
            ...story,
            viewedBy: story.viewedBy ?? [],
            viewers: story.viewers ?? [],
          };
          if (!existing) {
            return [{ user: story.user, stories: [newStory] }, ...prev];
          }
          return prev.map((us) =>
            us.user._id !== uid
              ? us
              : {
                  ...us,
                  user: story.user,
                  stories: us.stories.some((s) => s._id === newStory._id)
                    ? us.stories
                    : [newStory, ...us.stories],
                },
          );
        });
      }

      // Handle a friend deleting a story.
      if (event.type === "story_deleted") {
        const { storyId, userId } = event;
        if (!storyId) return;
        setUserStories((prev) =>
          prev
            .map((us) =>
              us.user._id === userId
                ? { ...us, stories: us.stories.filter((s) => s._id !== storyId) }
                : us,
            )
            .filter((us) => us.stories.length > 0),
        );
      }

      // Handle our own story receiving a new viewer (ring / seen list update).
      if (event.type === "story_seen") {
        const { storyId, viewedBy, viewer } = event as {
          storyId?: string;
          viewedBy?: string[];
          viewer?: StoryViewer;
        };
        if (!storyId) return;
        setUserStories((prev) =>
          prev.map((us) => ({
            ...us,
            stories: us.stories.map((s) => {
              if (s._id !== storyId) return s;
              const nextViewers = [...(s.viewers ?? [])];
              if (viewer?._id && !nextViewers.some((v) => v._id === viewer._id)) {
                nextViewers.push(viewer);
              }
              return { ...s, viewedBy: viewedBy ?? s.viewedBy, viewers: nextViewers };
            }),
          })),
        );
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
          // Reconcile after any disconnect: story events that arrived while
          // the socket was down are never replayed, so refresh stories and the
          // conversation list to close the gap (fixes "story sometimes doesn't
          // show up until I reopen the app").
          fetchStories();
          api
            .get("/api/messages/conversations")
            .then(({ data }) => {
              if (isMounted && data.success) {
                setConversations(data.conversations);
              }
            })
            .catch(console.error);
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
  }, [isSignedIn, authLoaded, userLoaded, pushConversationMessage, fetchStories]);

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
        hasMoreMessages,
        setHasMoreMessages,
        activeConversationId,
        setActiveConversation,
        userStories,
        setUserStories,
        fetchStories,
        markStorySeen,
        deleteStoryApi,
        getOrCreateConversation,
        typingUsers,
        sendWsEvent,
        deleteMessageApi,
        deleteConversation,
        editMessageApi,
        toggleReactionApi,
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
