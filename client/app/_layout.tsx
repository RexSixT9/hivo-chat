import { AppProvider } from "@/context/AppContext";
import {
  SplashScreen,
  Stack,
  useRootNavigationState,
  useRouter,
  useSegments,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { ClerkLoaded, ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { useEffect } from "react";
import { Colors } from "@/constants/Colors";
import { View, ActivityIndicator } from "react-native";

SplashScreen.preventAutoHideAsync();

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;
if (!publishableKey) {
  throw new Error("Add your Clerk Publishable Key to the .env file");
}

// Made some important changes here using the copilot because the previous code was not working properly. Now it is working fine and handling the auth state properly.

function AuthGuard() {
  const { isSignedIn, isLoaded } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();
  useEffect(() => {
    if (!isLoaded) return;

    SplashScreen.hideAsync();

    // Wait until the root navigator is mounted before redirecting.
    if (!rootNavigationState?.key) return;

    const firstSegment = segments[0];
    const inAuthGroup = firstSegment === "(auth)";
    const isProtectedRoute = firstSegment === "(tabs)" || firstSegment === "chat";

    if (!isSignedIn && !inAuthGroup) {
      router.replace("/(auth)");
      return;
    }

    if (isSignedIn && !isProtectedRoute) {
      router.replace("/(tabs)");
    }
  }, [isLoaded, isSignedIn, rootNavigationState?.key, router, segments]);

  if (!isLoaded) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: Colors.surface,
        }}
      >
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }
  return null;
}

export default function RootLayout() {
  return (
    <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
      <ClerkLoaded>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <AppProvider>
            <AuthGuard />
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="(auth)" />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen
                name="chat/[id]"
                options={{ animation: "slide_from_right" }}
              />
            </Stack>
            <StatusBar style="dark" />
          </AppProvider>
        </GestureHandlerRootView>
      </ClerkLoaded>
    </ClerkProvider>
  );
}
