import { View, Text, Pressable, StyleSheet } from "react-native";
import React from "react";
import Animated, {
  FadeIn,
  FadeOut,
} from "react-native-reanimated";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

// Basic Unicode emoji supported across iOS 14+, Android 11+, and all modern
// keyboards/devices. Avoids newer emoji that render as tofu boxes on old devices.
export const CHAT_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🔥"];

interface EmojiPickerProps {
  selectedEmojis?: string[];
  onSelect: (emoji: string) => void;
  onClose?: () => void;
}

export default function EmojiPicker({
  selectedEmojis = [],
  onSelect,
  onClose,
}: EmojiPickerProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container} pointerEvents="box-none">
      <Animated.View
        entering={FadeIn.duration(120)}
        style={StyleSheet.absoluteFill}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      <Animated.View
        entering={FadeIn.duration(140)}
        exiting={FadeOut.duration(120)}
        style={[
          styles.picker,
          { paddingBottom: Math.max(insets.bottom, 14) },
        ]}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>React</Text>
          <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
            <Ionicons
              name="close"
              size={20}
              color={Colors.onSurfaceVariant}
            />
          </Pressable>
        </View>

        {/* Emoji row */}
        <View style={styles.emojiRow}>
          {CHAT_EMOJIS.map((emoji) => {
            const isSelected = selectedEmojis.includes(emoji);
            return (
              <Pressable
                key={emoji}
                style={({ pressed }) => [
                  styles.emojiBtn,
                  isSelected && styles.emojiBtnSelected,
                  pressed && styles.emojiBtnPressed,
                ]}
                onPress={() => {
                  Haptics.selectionAsync();
                  onSelect(emoji);
                }}
                hitSlop={6}
              >
                <Text style={styles.emoji}>{emoji}</Text>
              </Pressable>
            );
          })}
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    top: 0,
    zIndex: 10,
    justifyContent: "flex-end",
  },
  picker: {
    backgroundColor: Colors.surfaceLowest,
    borderTopWidth: 1,
    borderTopColor: Colors.surfaceHigh,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 12,
    paddingHorizontal: 16,
    boxShadow: "0px -4px 24px rgba(0,0,0,0.08)",
    elevation: 10,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: "600",
    color: Colors.onSurface,
  },
  closeBtn: {
    padding: 4,
  },
  emojiRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  emojiBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surfaceLow,
  },
  emojiBtnSelected: {
    backgroundColor: Colors.primaryContainer,
    borderWidth: 2,
    borderColor: Colors.primary,
  },
  emojiBtnPressed: {
    transform: [{ scale: 0.88 }],
    opacity: 0.85,
  },
  emoji: {
    fontSize: 28,
  },
});
