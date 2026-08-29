import {
  ActivityIndicator,
  Animated as RNAnimated,
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { UserStory } from "@/types";
import { styles } from "@/assets/styles/StoryViewer.styles";
import Avatar from "./Avatar";
import { Ionicons } from "@expo/vector-icons";
import { VideoView, useVideoPlayer } from "expo-video";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";

interface Props {
  userStory: UserStory;
  onClose: () => void;
}

const IMAGE_STORY_DURATION_MS = 5000;
const { width: SCREEN_W } = Dimensions.get("window");

function formatRelativeTime(iso: string): string {
  const diffSeconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diffSeconds < 20) return "just now";
  const minutes = Math.floor(diffSeconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export default function StoryViewer({ userStory, onClose }: Props) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const stories = userStory?.stories ?? [];
  const story = stories[currentIndex];
  const isImage = !story || story.mediaType !== "video";

  // ---- Progress (one source of truth per story) ----
  const progressAnimation = useRef(new RNAnimated.Value(0)).current;
  const animationRef = useRef<RNAnimated.CompositeAnimation | null>(null);
  const progressRef = useRef(0);

  const goNext = useCallback(() => {
    if (currentIndex >= stories.length - 1) {
      onClose();
      return;
    }
    setCurrentIndex(currentIndex + 1);
  }, [currentIndex, stories.length, onClose]);

  const goPrev = useCallback(() => {
    if (currentIndex <= 0) return;
    setCurrentIndex(currentIndex - 1);
  }, [currentIndex]);

  // Image stories advance on a timer; it resumes from where it stopped.
  const startImageTiming = useCallback(
    (fromValue: number) => {
      animationRef.current?.stop();
      const remaining = Math.max(
        IMAGE_STORY_DURATION_MS * (1 - Math.min(Math.max(fromValue, 0), 1)),
        1,
      );
      const animation = RNAnimated.timing(progressAnimation, {
        toValue: 1,
        duration: remaining,
        useNativeDriver: false,
      });
      animationRef.current = animation;
      animation.start(({ finished }) => {
        if (finished) {
          goNext();
        }
      });
    },
    [goNext, progressAnimation],
  );

  // Track the current numeric progress so pause/resume can resume mid-timer.
  useEffect(() => {
    const listenerId = progressAnimation.addListener(({ value }) => {
      progressRef.current = value;
    });
    return () => progressAnimation.removeListener(listenerId);
  }, [progressAnimation]);

  // Progress engine: restart from 0 whenever the story changes. Videos drive
  // the bar themselves; images are driven by the timer above.
  useEffect(() => {
    animationRef.current?.stop();
    progressAnimation.setValue(0);
    progressRef.current = 0;
    setPaused(false);
    if (isImage) {
      startImageTiming(0);
    }
    return () => {
      animationRef.current?.stop();
    };
  }, [currentIndex, startImageTiming, progressAnimation, isImage]);

  // Pause/resume: image timers stop the Animated loop (keeping the value);
  // videos pause the native player (see StoryVideoPlayer).
  useEffect(() => {
    if (!isImage) return;
    if (paused) {
      animationRef.current?.stop();
    } else {
      startImageTiming(progressRef.current);
    }
  }, [paused, isImage, startImageTiming]);

  const updateProgress = useCallback(
    (value: number) => {
      progressAnimation.setValue(value);
      progressRef.current = value;
    },
    [progressAnimation],
  );

  const togglePause = useCallback(() => {
    setPaused((prev) => !prev);
  }, []);

  // ---- Gestures: tap left/right third to navigate, long-press to pause ----
  const handleTapNav = useCallback(
    (x: number) => {
      if (x < SCREEN_W / 3) {
        goPrev();
      } else {
        goNext();
      }
    },
    [goPrev, goNext],
  );

  const tapNav = useMemo(
    () =>
      Gesture.Tap()
        .maxDuration(250)
        .maxDistance(12)
        .onEnd((event, success) => {
          if (!success) return;
          runOnJS(handleTapNav)(event.x);
        }),
    [handleTapNav],
  );

  const longPress = useMemo(
    () =>
      Gesture.LongPress()
        .minDuration(300)
        .onStart(() => {
          runOnJS(togglePause)();
        }),
    [togglePause],
  );

  const composed = useMemo(
    () => Gesture.Race(tapNav, longPress),
    [tapNav, longPress],
  );

  const closeModal = useCallback(
    (inner: React.ReactNode) => (
      <GestureHandlerRootView style={styles.container}>
        <View style={styles.container}>{inner}</View>
      </GestureHandlerRootView>
    ),
    [],
  );

  // Defensive: never render blank content if a viewer opens with no stories.
  if (!story) {
    return (
      <Modal
        visible
        statusBarTranslucent
        animationType="fade"
        onRequestClose={onClose}
      >
        {closeModal(
          <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={10}>
            <Ionicons name="close" size={22} color="#fff" />
          </Pressable>,
        )}
      </Modal>
    );
  }

  return (
    <Modal
      visible
      statusBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <GestureHandlerRootView style={styles.container}>
        <View style={styles.container}>
          <GestureDetector gesture={composed}>
            <View style={styles.fill}>
              {story.mediaType === "video" ? (
                <StoryVideoPlayer
                  key={story._id}
                  uri={story.mediaUrl}
                  paused={paused}
                  onProgress={updateProgress}
                  onEnd={goNext}
                />
              ) : (
                <Image
                  source={{ uri: story.mediaUrl }}
                  style={styles.media}
                  contentFit="contain"
                  transition={150}
                  cachePolicy="memory-disk"
                />
              )}

              {paused ? (
                <View pointerEvents="none" style={styles.pauseBadgeWrap}>
                  <View style={styles.pauseBadge}>
                    <Ionicons name="pause" size={30} color="#fff" />
                  </View>
                </View>
              ) : null}
            </View>
          </GestureDetector>

          {/* Chrome */}
          <LinearGradient
            colors={["rgba(0,0,0,0.55)", "transparent"]}
            style={styles.topFade}
            pointerEvents="none"
          />

          {/* Progress Bar */}
          <View style={styles.progressRow} pointerEvents="none">
            {stories.map((_, index) => (
              <View key={index} style={styles.progressTrack}>
                <RNAnimated.View
                  style={[
                    styles.progressFill,
                    index < currentIndex
                      ? { width: "100%" }
                      : index === currentIndex
                        ? {
                            width: progressAnimation.interpolate({
                              inputRange: [0, 1],
                              outputRange: ["0%", "100%"],
                            }),
                          }
                        : { width: "0%" },
                  ]}
                />
              </View>
            ))}
          </View>

          {/* Header */}
          <View style={styles.header} pointerEvents="box-none">
            <View style={styles.userRow} pointerEvents="none">
              <Avatar
                name={userStory.user.name}
                src={userStory.user.avatar}
                size={38}
              />
              <View>
                <Text style={styles.userName} numberOfLines={1}>
                  {userStory.user.name}
                </Text>
                <Text style={styles.userHandle} numberOfLines={1}>
                  @{userStory.user.handle} · {formatRelativeTime(story.createdAt)}
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={10}>
              <Ionicons name="close" size={22} color="#fff" />
            </Pressable>
          </View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function StoryVideoPlayer({
  uri,
  paused,
  onProgress,
  onEnd,
}: {
  uri: string;
  paused: boolean;
  onProgress: (value: number) => void;
  onEnd: () => void;
}) {
  const player = useVideoPlayer({ uri }, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.25;
    p.play();
  });
  const [ready, setReady] = useState(false);

  // Pause/resume playback; the timeUpdate listener stops naturally while
  // paused, so the progress bar freezes in place.
  useEffect(() => {
    if (paused) {
      player.pause();
    } else {
      player.play();
    }
  }, [paused, player]);

  useEffect(() => {
    const timeSub = player.addListener("timeUpdate", (event) => {
      const duration = player.duration;
      if (duration > 0) {
        onProgress(Math.min(1, event.currentTime / duration));
      }
    });
    const endSub = player.addListener("playToEnd", () => {
      onProgress(1);
      onEnd();
    });
    return () => {
      timeSub.remove();
      endSub.remove();
    };
  }, [player, onProgress, onEnd]);

  return (
    <View style={styles.media}>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        nativeControls={false}
        onFirstFrameRender={() => setReady(true)}
      />
      {!ready && (
        <View style={styles.videoLoader}>
          <ActivityIndicator size="large" color="#fff" />
        </View>
      )}
    </View>
  );
}