import { View, Text, Pressable, StyleSheet } from "react-native";
import React from "react";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import { useSafeAreaInsets } from "react-native-safe-area-context";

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

// WhatsApp/Telegram-style quick action sheet. A transparent full-screen overlay
// with a bottom-docked bar of icon+label actions. Tapping the backdrop (or any
// option) dismisses it.
export default function MessageOptionsSheet({
  options,
  onClose,
}: MessageOptionsSheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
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
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    zIndex: 20,
    elevation: 20,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sheet: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 18,
    paddingHorizontal: 16,
    boxShadow: "0px -2px 10px rgba(0,0,0,0.12)",
    elevation: 12,
  },
  optionRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignSelf: "center",
    maxWidth: 420,
    width: "100%",
  },
  optionItem: {
    alignItems: "center",
    gap: 6,
    paddingVertical: 4,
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