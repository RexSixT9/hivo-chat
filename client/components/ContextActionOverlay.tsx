import {
  View,
  Text,
  Pressable,
  StyleSheet,
  BackHandler,
  Dimensions,
  LayoutChangeEvent,
} from "react-native";
import React, { useEffect, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  FadeIn,
  FadeOut,
  useSharedValue,
  useAnimatedStyle,
  withSpring,
} from "react-native-reanimated";

export interface ContextActionItem {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  color?: string;
  onPress: () => void;
}

export interface OverlayTheme {
  surfaceBackground: string;
  textPrimary: string;
  textSecondary: string;
  destructiveColor: string;
  iconTint: string;
  shadowElevation: number;
  backdropColor: string;
}

interface ContextActionOverlayProps {
  anchorRect: { x: number; y: number; width: number; height: number };
  quickEmojis: string[];
  actions?: ContextActionItem[];
  onSelectEmoji: (emoji: string) => void;
  onExpandEmoji: () => void;
  onClose: () => void;
  emojiOnly?: boolean;
  theme?: Partial<OverlayTheme>;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");
const EDGE_MARGIN = 16;
const MENU_WIDTH = 220;
const PILL_HEIGHT = 52;
const GAP = 8;
const PILL_EMOJI = 30;

// Defaults are drawn from the app theme tokens (no hardcoded magic values).
const DEFAULT_THEME: OverlayTheme = {
  surfaceBackground: Colors.surfaceLowest,
  textPrimary: Colors.onSurface,
  textSecondary: Colors.onSurfaceVariant,
  destructiveColor: Colors.error,
  iconTint: Colors.onSurface,
  shadowElevation: 14,
  backdropColor: "rgba(0,0,0,0.35)",
};

export default function ContextActionOverlay({
  anchorRect,
  quickEmojis,
  actions = [],
  onSelectEmoji,
  onExpandEmoji,
  onClose,
  emojiOnly = false,
  theme,
}: ContextActionOverlayProps) {
  const insets = useSafeAreaInsets();
  const t = { ...DEFAULT_THEME, ...theme };

  const [overlayH, setOverlayH] = useState(
    emojiOnly
      ? PILL_HEIGHT + 12
      : PILL_HEIGHT + GAP + actions.length * 48 + 12,
  );

  // Gentle spring-pop from 0.85 -> 1.0 on mount (no bounce/slide).
  const scale = useSharedValue(0.85);
  useEffect(() => {
    scale.value = withSpring(1, { damping: 26, stiffness: 340 });
  }, [scale]);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  // Dismiss on Android back.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const onLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (h > 0) setOverlayH((prev) => (prev === h ? prev : h));
  };

  // Vertical inversion: if the bubble sits too close to the top edge, render
  // the overlay below it instead of above.
  const flipped = anchorRect.y < overlayH + insets.top;

  // Horizontal origin. Emoji-only mode centers the pill over the bubble; the
  // default column keeps its left edge aligned to the bubble. Both are clamped
  // inside the screen margins.
  let left: number;
  if (emojiOnly) {
    const pillW = MENU_WIDTH;
    left = Math.max(
      EDGE_MARGIN,
      Math.min(
        anchorRect.x + anchorRect.width / 2 - pillW / 2,
        SCREEN_W - pillW - EDGE_MARGIN,
      ),
    );
  } else {
    left = Math.max(
      EDGE_MARGIN,
      Math.min(anchorRect.x, SCREEN_W - MENU_WIDTH - EDGE_MARGIN),
    );
  }

  const top = flipped
    ? anchorRect.y + anchorRect.height + GAP
    : anchorRect.y - overlayH - GAP;

  // Safety clamp so the overlay never goes off the top/bottom edges.
  const clampedTop = Math.max(
    insets.top + EDGE_MARGIN,
    Math.min(top, SCREEN_H - overlayH - EDGE_MARGIN),
  );

  const pill = (
    <Pill
      emojis={quickEmojis}
      onSelectEmoji={onSelectEmoji}
      onExpandEmoji={onExpandEmoji}
      theme={t}
    />
  );

  const column = emojiOnly ? (
    pill
  ) : flipped ? (
    <>
      <Menu actions={actions} theme={t} />
      {pill}
    </>
  ) : (
    <>
      {pill}
      <Menu actions={actions} theme={t} />
    </>
  );

  return (
    <View style={styles.container} pointerEvents="box-none">
      <Animated.View
        entering={FadeIn.duration(150)}
        exiting={FadeOut.duration(120)}
        style={StyleSheet.absoluteFill}
      >
        <Pressable
          style={[styles.backdrop, { backgroundColor: t.backdropColor }]}
          onPress={onClose}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.anchor,
          emojiOnly && styles.anchorCentered,
          popStyle,
          { left, top: clampedTop, transformOrigin: flipped ? "top left" : "bottom left" },
        ]}
        onLayout={onLayout}
        entering={FadeIn.duration(140)}
        exiting={FadeOut.duration(120)}
      >
        {column}
      </Animated.View>
    </View>
  );
}

function Pill({
  emojis,
  onSelectEmoji,
  onExpandEmoji,
  theme,
}: {
  emojis: string[];
  onSelectEmoji: (emoji: string) => void;
  onExpandEmoji: () => void;
  theme: OverlayTheme;
}) {
  return (
    <View
      style={[
        styles.pill,
        {
          backgroundColor: theme.surfaceBackground,
          elevation: theme.shadowElevation,
          shadowColor: "#000",
        },
      ]}
    >
      {emojis.map((emoji) => (
        <Pressable
          key={emoji}
          style={({ pressed }) => [
            styles.emojiBtn,
            pressed && styles.emojiBtnPressed,
          ]}
          onPress={() => onSelectEmoji(emoji)}
          hitSlop={8}
        >
          <Text style={styles.emojiText}>{emoji}</Text>
        </Pressable>
      ))}
      <Pressable
        style={({ pressed }) => [
          styles.expandBtn,
          pressed && styles.expandBtnPressed,
        ]}
        onPress={onExpandEmoji}
        hitSlop={8}
      >
        <Ionicons name="chevron-down" size={18} color={theme.iconTint} />
      </Pressable>
    </View>
  );
}

function Menu({
  actions,
  theme,
}: {
  actions: ContextActionItem[];
  theme: OverlayTheme;
}) {
  return (
    <View
      style={[
        styles.menu,
        {
          backgroundColor: theme.surfaceBackground,
          elevation: theme.shadowElevation,
          shadowColor: "#000",
        },
      ]}
    >
      {actions.map((action, index) => {
        const destructive = action.color === theme.destructiveColor;
        return (
          <View key={action.label}>
            {index > 0 && (
              <View
                style={[styles.separator, { backgroundColor: theme.textSecondary + "20" }]}
              />
            )}
            <Pressable
              style={({ pressed }) => [
                styles.menuItem,
                pressed && {
                  backgroundColor: `${theme.textPrimary}0F`,
                },
              ]}
              onPress={() => {
                action.onPress();
              }}
            >
              <View
                style={[
                  styles.iconTile,
                  {
                    backgroundColor: destructive
                      ? `${theme.destructiveColor}1A`
                      : `${theme.textPrimary}0F`,
                  },
                ]}
              >
                <Ionicons
                  name={action.icon}
                  size={18}
                  color={destructive ? theme.destructiveColor : theme.iconTint}
                />
              </View>
              <Text
                style={[
                  styles.menuLabel,
                  {
                    color: destructive
                      ? theme.destructiveColor
                      : theme.textPrimary,
                  },
                ]}
              >
                {action.label}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
    elevation: 20,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  anchor: {
    position: "absolute",
    width: MENU_WIDTH,
    alignItems: "flex-start",
  },
  anchorCentered: {
    alignItems: "center",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    borderRadius: 9999,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.04)",
    paddingHorizontal: 8,
    height: PILL_HEIGHT,
    alignSelf: "flex-start",
  },
  emojiBtn: {
    width: PILL_EMOJI,
    height: PILL_EMOJI,
    borderRadius: PILL_EMOJI / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  emojiBtnPressed: {
    transform: [{ scale: 0.92 }],
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  emojiText: {
    fontSize: 24,
  },
  expandBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
    backgroundColor: "rgba(0,0,0,0.05)",
  },
  expandBtnPressed: {
    opacity: 0.6,
    transform: [{ scale: 0.94 }],
  },
  menu: {
    borderRadius: 16,
    overflow: "hidden",
    marginTop: GAP,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 50,
    paddingHorizontal: 12,
  },
  iconTile: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  menuLabel: {
    fontSize: 15,
    fontWeight: "500",
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 46,
  },
});
