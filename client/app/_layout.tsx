import { AppProvider, useAppContext } from "@/context/AppContext";
import * as SplashScreen from "expo-splash-screen";
import {
  Stack,
  useRootNavigationState,
  useRouter,
  useSegments,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { ClerkLoaded, ClerkProvider, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { useEffect, useRef } from "react";
import { Colors } from "@/constants/Colors";
import { View, ActivityIndicator } from "react-native";

SplashScreen.preventAutoHideAsync();

// Fade out the native splash (iOS) instead of an abrupt cut.
SplashScreen.setOptions({ fade: true, duration: 400 });

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;
if (!publishableKey) {
  throw new Error("Add your Clerk Publishable Key to the .env file");
}

// Made some important changes here using the copilot because the previous code was not working properly. Now it is working fine and handling the auth state properly.

function AuthGuard() {
  const { isSignedIn, isLoaded } = useAuth();
  const { auth } = useAppContext();
  const segments = useSegments();
  const router = useRouter();
  const rootNavigationState = useRootNavigationState();

  // The app (care: read from AppContext, which lives below Clerk) is only "ready"
  // once the auth->user mapping has finished. auth.loading starts true and flips
  // to false after that. Hide the splash only once, when everything is ready.
  const appReady = !auth.loading;

  const splashHidden = useRef(false);
  useEffect(() => {
    if (!isLoaded || !appReady || splashHidden.current) return;
    splashHidden.current = true;
    SplashScreen.hideAsync().catch(() => {});
  }, [isLoaded, appReady]);

  useEffect(() => {
    if (!isLoaded || !appReady) return;

    // Wait until the root navigator is mounted before redirecting.
    if (!rootNavigationState?.key) return;

    const firstSegment = segments[0];
    const inAuthGroup = firstSegment === "(auth)";

    if (!isSignedIn && !inAuthGroup) {
      router.replace("/(auth)");
      return;
    }

    // Signed-in users landing on the (auth) screens are bounced to Messages.
    // Unknown routes must NOT be redirected here: with no matching route the
    // stack renders +not-found, so a signed-in user navigating somewhere bogus
    // should see the styled 404 instead of being silently dumped on Messages.
    if (isSignedIn && inAuthGroup) {
      router.replace("/(tabs)");
    }
  }, [isLoaded, appReady, isSignedIn, rootNavigationState?.key, router, segments]);

  if (!isLoaded || !appReady) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: Colors.primary,
        }}
      >
        <ActivityIndicator size="large" color={Colors.onPrimary} />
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
          <KeyboardProvider>
            <AppProvider>
              <AuthGuard />
              <Stack screenOptions={{ headerShown: false }}>
                <Stack.Screen name="(auth)" />
                <Stack.Screen name="(tabs)" />
                <Stack.Screen
                  name="chat/[id]"
                  options={{ animation: "slide_from_right" }}
                />
                <Stack.Screen
                  name="profile/[id]"
                  options={{ animation: "slide_from_right" }}
                />
              </Stack>
              <StatusBar style="dark" />
            </AppProvider>
          </KeyboardProvider>
        </GestureHandlerRootView>
      </ClerkLoaded>
    </ClerkProvider>
  );
}
