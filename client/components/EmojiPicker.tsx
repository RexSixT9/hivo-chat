import { View, Text, Pressable, StyleSheet } from "react-native";
import React from "react";
import Animated, {
  FadeIn,
  FadeOut,
} from "react-native-reanimated";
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
  return (
    <View style={styles.container}>
      <Animated.View
        entering={FadeIn.duration(120)}
        style={StyleSheet.absoluteFill}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>
      <Animated.View
        entering={FadeIn.duration(120)}
        exiting={FadeOut.duration(120)}
        style={styles.picker}
      >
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
            >
              <Text style={styles.emoji}>{emoji}</Text>
            </Pressable>
          );
        })}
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
    flexDirection: "row",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: "#ffffff",
    borderTopWidth: 1,
    borderTopColor: "#ebebebff",
    boxShadow: "0px -2px 4px rgba(0,0,0,0.1)",
    elevation: 6,
  },
  emojiBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f0f1f2",
  },
  emojiBtnSelected: {
    backgroundColor: "#e3e6fb",
  },
  emojiBtnPressed: {
    transform: [{ scale: 0.85 }],
    opacity: 0.8,
  },
  emoji: {
    fontSize: 26,
  },
});
