import { Platform } from "react-native";

const FALLBACK_HOST = Platform.select({
  ios: "192.168.1.4",
  android: "192.168.1.4",
  default: "localhost",
});

// Prefer an env-provided server URL (http://192.168.1.4:3000).
// EXPO_PUBLIC_* variables are inlined at build time by Expo; keep both in sync.
const API_BASE_URL_RAW =
  process.env.EXPO_PUBLIC_API_URL ?? `http://${FALLBACK_HOST}:3000`;

export const API_BASE_URL = API_BASE_URL_RAW.replace(/\/+$/, "");

// Derive the WebSocket URL from the API URL so they can never drift.
// http -> ws, https -> wss
export const WS_URL = API_BASE_URL.replace(/^http/, "ws");