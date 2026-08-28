import {
  View,
  Text,
  Pressable,
  StyleSheet,
  BackHandler,
} from "react-native";
import React, { useEffect } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

export interface MessageOption {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color?: string;
  onPress: () => void;
}

interface MessageOptionsSheetProps {
  options: MessageOption[];
  onClose: () => void;
}

// WhatsApp/Telegram-style message actions popup. A centered card over a dimmed
// backdrop showing the message's quick actions. Simple fade, no slide/bounce.
// Tapping the backdrop (or any option) dismisses it.
export default function MessageOptionsSheet({
  options,
  onClose,
}: MessageOptionsSheetProps) {
  // Close on Android back button.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  return (
    <View style={styles.container}>
      <Animated.View
        entering={FadeIn.duration(120)}
        exiting={FadeOut.duration(120)}
        style={StyleSheet.absoluteFill}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
      </Animated.View>

      <Animated.View
        entering={FadeIn.duration(120)}
        exiting={FadeOut.duration(120)}
        style={styles.sheet}
      >
        <View style={styles.optionRow}>
          {options.map((opt) => (
            <Pressable
              key={opt.label}
              style={({ pressed }) => [
                styles.optionItem,
                pressed && styles.optionPressed,
              ]}
              onPress={() => {
                opt.onPress();
                onClose();
              }}
            >
              <View
                style={[
                  styles.optionIconWrap,
                  opt.color ? { backgroundColor: `${opt.color}1A` } : null,
                ]}
              >
                <Ionicons
                  name={opt.icon}
                  size={20}
                  color={opt.color ?? Colors.primary}
                />
              </View>
              <Text style={styles.optionLabel}>{opt.label}</Text>
            </Pressable>
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 20,
    elevation: 20,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sheet: {
    width: "80%",
    maxWidth: 360,
    backgroundColor: "#ffffff",
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 10,
    boxShadow: "0px 6px 30px rgba(0,0,0,0.25)",
    elevation: 18,
  },
  optionRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    gap: 4,
  },
  optionItem: {
    alignItems: "center",
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  optionPressed: {
    opacity: 0.5,
  },
  optionIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: `${Colors.primary}1A`,
  },
  optionLabel: {
    fontSize: 11,
    color: Colors.onSurfaceVariant,
  },
});
