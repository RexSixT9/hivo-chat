import { AuthState, User } from "@/types";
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
import { API_BASE_URL } from "@/constants/config";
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
}

const AppContext = createContext<AppContextType | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>({
    token: null,
    user: null,
    loading: true,
  });
  const [users, setUsers] = useState<User[]>([]);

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
    await signOut();
    setAuth({ token: null, user: null, loading: false });
  }, [signOut]);

  const updateUser = useCallback((user: User) => {
    setAuth((prevAuth) => ({
      ...prevAuth,
      user,
    }));
  }, []);

  return (
    <AppContext.Provider value={{ auth, logout, updateUser, users, setUsers }}>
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
