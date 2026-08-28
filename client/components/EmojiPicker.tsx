import { View, Text, Pressable, StyleSheet } from "react-native";
import React from "react";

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
      <Pressable style={styles.closeArea} onPress={onClose} />
      <View style={styles.picker}>
        {CHAT_EMOJIS.map((emoji) => {
          const isSelected = selectedEmojis.includes(emoji);
          return (
            <Pressable
              key={emoji}
              style={[styles.emojiBtn, isSelected && styles.emojiBtnSelected]}
              onPressIn={() => onSelect(emoji)}
            >
              <Text style={styles.emoji}>{emoji}</Text>
            </Pressable>
          );
        })}
      </View>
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
  closeArea: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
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
  emoji: {
    fontSize: 26,
  },
});
