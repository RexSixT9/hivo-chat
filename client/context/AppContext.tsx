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
  selectedConversation: Conversation | null;
  setSelectedConversation: (conversation: Conversation | null) => void;

  messages: Message[];
  setMessages: React.Dispatch<React.SetStateAction<Message[]>>;

  fetchStories: () => Promise<void>;
  typingUsers: Record<string, boolean>;
  sendWsEvent: (data: object) => void;
}

const AppContext = createContext<AppContextType | null>(null);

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

  const wsRef = useRef<WebSocket | null>(null);

  const { getToken, isSignedIn, isLoaded: authLoaded, signOut } = useAuth();
  const { user: clerkUser, isLoaded: userLoaded } = useUser();

  const getTokeRef = useRef(getToken());
  useEffect(() => {
    getTokeRef.current = getToken();
  }, [getToken]);

  useEffect(() => {
    const interceptor = api.interceptors.request.use(async (config) => {
      try {
        if (isSignedIn) {
          const token = await getTokeRef.current;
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
    return () => {
      api.interceptors.request.eject(interceptor);
    };
  }, [isSignedIn]);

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
  }, [signOut]);

  const updateUser = useCallback((user: User) => {
    setAuth((prevAuth) => ({
      ...prevAuth,
      user,
    }));
  }, []);

  const fetchStories = useCallback(async () => {
    try {
      const { data } = await api.get("/api/stories");
      if (data.success) {
        setUserStories(data.stories);
      }
    } catch (error) {
      setTimeout(() => {
        fetchStories();
      }, 5000); // Retry after 5 seconds
      console.error("Failed to fetch stories:", error);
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
      return;
    }

    let isMounted = true;
    let ws: WebSocket | null = null;

    const connectWebSocket = async () => {
      try {
        const token = await getTokeRef.current;
        if (!token || !isMounted) return;

        ws = new WebSocket(`ws://${WS_URL}/ws?token=${token}`);
        wsRef.current = ws;
        ws.onmessage = (e) => {
          const event: WsEvent = JSON.parse(e.data);

          //  Handle incoming messages
          if (event.type === "message") {
            const incoming = event.payload as Message;
            setMessages((prevMessages) => {
              if (
                prevMessages.length > 0 &&
                prevMessages[0].conversationId === incoming.conversationId
              ) {
                return [incoming, ...prevMessages];
              }
              return prevMessages;
            });

            setConversations((prevConversations) => {
              const exists = prevConversations.some(
                (c) => c._id === incoming.conversationId,
              );
              if (!exists) {
                api
                  .get(`/api/messages/conversation/`)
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
                  c._id === incoming.conversationId
                    ? {
                        ...c,
                        lastMessage: incoming,
                        updatedAt: incoming.createdAt,
                      }
                    : c,
                )
                .sort(
                  (a, b) =>
                    new Date(b.updatedAt).getTime() -
                    new Date(a.updatedAt).getTime(),
                );
            });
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
            }
          }
        };
        ws.onclose = () => ws?.close();
      } catch (error) {
        console.error("Failed to get token for WebSocket:", error);
        return;
      }
    };

    connectWebSocket();

    return () => {
      isMounted = false;
      ws?.close();
    };
  }, [isSignedIn, authLoaded, userLoaded]);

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
        selectedConversation,
        setSelectedConversation,
        messages,
        setMessages,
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
