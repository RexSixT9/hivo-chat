import { View, Modal, Pressable, StyleSheet, Dimensions } from "react-native";
import React from "react";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

interface LightboxProps {
  uri: string;
  onClose: () => void;
}

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get("window");
const MAX_ZOOM = 4;

// Keeps the zoomed image within the viewport. Inlined inside the worklets
// below (never called from them as a cross-module import — that can crash
// on the UI thread in Expo Go).
function clampTranslate(
  scale: number,
  translateX: number,
  translateY: number,
): { x: number; y: number } {
  "worklet";
  const dx = (scale - 1) * (SCREEN_W / 2);
  const dy = (scale - 1) * (SCREEN_H / 2);
  const x = Math.min(dx, Math.max(-dx, translateX));
  const y = Math.min(dy, Math.max(-dy, translateY));
  return { x, y };
}

export default function Lightbox({ uri, onClose }: LightboxProps) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);
  const isPinching = useSharedValue(false);

  const reset = () => {
    scale.value = withTiming(1);
    savedScale.value = 1;
    translateX.value = withTiming(0);
    translateY.value = withTiming(0);
    savedX.value = 0;
    savedY.value = 0;
  };

  // Pinch zooms around the fingers' focal point so the spot under your thumb
  // stays put instead of the image scaling away from it.
  const pinch = React.useMemo(
    () =>
      Gesture.Pinch()
        .onStart(() => {
          isPinching.value = true;
        })
        .onUpdate((e) => {
          const newScale = Math.min(
            MAX_ZOOM,
            Math.max(1, savedScale.value * e.scale),
          );
          const focalX = Number.isFinite(e.focalX) ? e.focalX : SCREEN_W / 2;
          const focalY = Number.isFinite(e.focalY) ? e.focalY : SCREEN_H / 2;
          const fx = focalX - SCREEN_W / 2;
          const fy = focalY - SCREEN_H / 2;
          const ratio = 1 - newScale / savedScale.value;
          scale.value = newScale;
          const { x, y } = clampTranslate(
            newScale,
            savedX.value + fx * ratio,
            savedY.value + fy * ratio,
          );
          translateX.value = x;
          translateY.value = y;
        })
        .onEnd(() => {
          if (scale.value <= 1.01) {
            translateX.value = withTiming(0);
            translateY.value = withTiming(0);
            savedX.value = 0;
            savedY.value = 0;
          } else {
            const { x, y } = clampTranslate(
              scale.value,
              translateX.value,
              translateY.value,
            );
            translateX.value = x;
            translateY.value = y;
            savedX.value = x;
            savedY.value = y;
          }
          savedScale.value = scale.value;
        })
        .onFinalize(() => {
          isPinching.value = false;
        }),
    [
      isPinching,
      scale,
      savedScale,
      translateX,
      translateY,
      savedX,
      savedY,
    ],
  );

  const pan = React.useMemo(
    () =>
      Gesture.Pan()
        .maxPointers(2)
        .activeOffsetX([-20, 20])
        .activeOffsetY([-20, 20])
        .onUpdate((e) => {
          if (isPinching.value || scale.value <= 1.01) return;
          const { x, y } = clampTranslate(
            scale.value,
            savedX.value + e.translationX,
            savedY.value + e.translationY,
          );
          translateX.value = x;
          translateY.value = y;
        })
        .onEnd(() => {
          savedX.value = translateX.value;
          savedY.value = translateY.value;
        }),
    [isPinching, scale, translateX, translateY, savedX, savedY],
  );

  const tap = React.useMemo(
    () =>
      Gesture.Tap()
        .maxDistance(10)
        .onEnd((_event, success) => {
          if (!success) return;
          if (scale.value > 1) {
            reset();
          } else {
            onClose();
          }
        }),
    // reset is recreated each render but only touches stable shared values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scale],
  );

  const composed = React.useMemo(
    () => Gesture.Race(tap, Gesture.Simultaneous(pinch, pan)),
    [tap, pinch, pan],
  );

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: scale.value },
      { translateX: translateX.value },
      { translateY: translateY.value },
    ],
  }));

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.overlay}>
        <View style={styles.overlay}>
          <GestureDetector gesture={composed}>
            <Animated.View
              collapsable={false}
              style={[styles.imageStage, animatedStyle]}
            >
              <Image
                source={{ uri }}
                style={styles.image}
                contentFit="contain"
                transition={150}
              />
            </Animated.View>
          </GestureDetector>

          <Pressable
            onPress={() => {
              reset();
              onClose();
            }}
            style={styles.closeBtn}
            hitSlop={12}
          >
            <Ionicons name="close" size={28} color="#fff" />
          </Pressable>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.96)",
  },
  imageStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  closeBtn: {
    position: "absolute",
    top: 48,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.15)",
  },
});