import {
  ActivityIndicator,
  Alert,
  Animated as RNAnimated,
  Dimensions,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { User, UserStory } from "@/types";
import { styles } from "@/assets/styles/StoryViewer.styles";
import Avatar from "./Avatar";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import { VideoView, useVideoPlayer } from "expo-video";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import { runOnJS } from "react-native-reanimated";
import { useAppContext } from "@/context/AppContext";
import { useRouter } from "expo-router";

interface Props {
  userStory: UserStory;
  onClose: () => void;
}

const IMAGE_STORY_DURATION_MS = 5000;
const { width: SCREEN_W } = Dimensions.get("window");

function formatRelativeTime(iso: string): string {
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time) || time > Date.now()) return "just now";
  const diffSeconds = Math.max(
    0,
    Math.floor((Date.now() - time) / 1000),
  );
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
  const [replyText, setReplyText] = useState("");
  const [showViewers, setShowViewers] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);

  const { auth, users, conversations, userStories, markStorySeen, deleteStoryApi, getOrCreateConversation } =
    useAppContext();
  const router = useRouter();
  const myId = auth.user?._id;

  // Always play newest-first, no matter the arrival order of realtime events
  // or a stale fetch (the server already returns newest-first; this is a lock).
  const stories = useMemo(
    () =>
      [...(userStory?.stories ?? [])].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    [userStory],
  );
  const story = stories[currentIndex];
  const isImage = !story || story.mediaType !== "video";
  const isMyStory = !!myId && story?.user?._id === myId;
  const viewers = story?.viewedBy ?? [];

  // Name resolution for the "seen by" sheet: prefer the enriched viewer data
  // the server attaches to each story, then fall back to every local source
  // (users list, conversation participants, other story authors) so a name
  // is shown even when the `users` list hasn't been loaded yet.
  const viewerLookup = useMemo(() => {
    const map = new Map<
      string,
      { name: string; handle?: string; avatar?: string }
    >();
    const add = (u: Partial<User> | undefined | null) => {
      if (!u?._id || !u.name) return;
      if (!map.has(String(u._id))) {
        map.set(String(u._id), {
          name: u.name,
          handle: u.handle,
          avatar: u.avatar,
        });
      }
    };
    users.forEach(add);
    conversations.forEach((c) => add(c.participant));
    userStories.forEach((us) => {
      add(us.user);
      us.stories.forEach((s) => add(s.user));
    });
    return map;
  }, [users, conversations, userStories]);

  const resolveViewer = useCallback(
    (id: string): { name: string; handle?: string; avatar?: string } => {
      if (id === myId) return { name: "You" };
      const enriched = story?.viewers?.find((v) => v._id === id);
      if (enriched) return enriched;
      const local = viewerLookup.get(id);
      if (local) return local;
      return { name: "Hivo user" };
    },
    [story, myId, viewerLookup],
  );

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

  // Mark the currently-playing (non-own) story as seen once, as soon as it
  // starts playing.
  const seenRef = useRef<string | null>(null);
  useEffect(() => {
    const s = stories[currentIndex];
    if (!s || !myId) return;
    if (s.user?._id !== myId && seenRef.current !== s._id) {
      seenRef.current = s._id;
      markStorySeen(s._id);
    }
  }, [currentIndex, stories, myId, markStorySeen]);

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

  const handleDelete = useCallback(() => {
    if (!story) return;
    Alert.alert(
      "Delete story?",
      "This story will be removed for everyone. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            const ok = await deleteStoryApi(story._id);
            if (ok) onClose();
          },
        },
      ],
    );
  }, [story, deleteStoryApi, onClose]);

  const handleReplySend = useCallback(async () => {
    if (!story || sendingReply) return;
    const targetId = story.user?._id;
    if (!targetId) return;
    const caption = replyText.trim();
    setSendingReply(true);
    try {
      const conv = await getOrCreateConversation(targetId);
      if (conv?._id) {
        Keyboard.dismiss();
        onClose();
        router.push({
          pathname: "/chat/[id]",
          params: {
            id: conv._id,
            storyMedia: story.mediaUrl,
            ...(caption ? { caption } : {}),
          },
        });
      }
    } catch (error) {
      console.error("Error replying to story:", error);
    } finally {
      setSendingReply(false);
    }
  }, [story, replyText, sendingReply, getOrCreateConversation, router, onClose]);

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
          <LinearGradient
            colors={["transparent", "rgba(0,0,0,0.55)"]}
            style={styles.bottomFade}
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
                  {userStory.user.handle
                    ? `@${userStory.user.handle}`
                    : ""}
                  {userStory.user.handle ? " · " : ""}
                  {formatRelativeTime(story.createdAt)}
                </Text>
              </View>
            </View>

            <View style={styles.headerActions}>
              {isMyStory && (
                <Pressable
                  onPress={() => setShowViewers((v) => !v)}
                  style={styles.viewedBtn}
                  hitSlop={8}
                >
                  <Ionicons
                    name={showViewers ? "eye" : "eye-outline"}
                    size={14}
                    color="#fff"
                  />
                  <Text style={styles.viewedText}>{viewers.length}</Text>
                </Pressable>
              )}
              {isMyStory && (
                <Pressable
                  onPress={handleDelete}
                  style={styles.headerBtn}
                  hitSlop={8}
                >
                  <Ionicons name="trash-outline" size={18} color="#fff" />
                </Pressable>
              )}
              <Pressable
                onPress={onClose}
                style={styles.closeBtn}
                hitSlop={10}
              >
                <Ionicons name="close" size={22} color="#fff" />
              </Pressable>
            </View>
          </View>

          {/* Reply bar (others' stories only) */}
          {!isMyStory && !showViewers && (
            <View style={styles.replyRow}>
              <TextInput
                style={styles.replyInput}
                placeholder="Reply to story..."
                placeholderTextColor="rgba(0,0,0,0.4)"
                value={replyText}
                onChangeText={setReplyText}
                selectionColor={Colors.primary}
                autoCorrect={false}
                returnKeyType="send"
                onSubmitEditing={handleReplySend}
                onFocus={() => setPaused(true)}
                onBlur={() => {
                  setPaused(false);
                  if (!isImage) return;
                  startImageTiming(progressRef.current);
                }}
              />
              <Pressable
                onPress={handleReplySend}
                style={[
                  styles.replySend,
                  (sendingReply || !replyText.trim()) && { opacity: 0.5 },
                ]}
              >
                <Ionicons name="arrow-up" size={20} color="#fff" />
              </Pressable>
            </View>
          )}

          {/* Viewers sheet */}
          {showViewers && (
            <>
              <Pressable
                onPress={() => setShowViewers(false)}
                style={styles.viewerBackdrop}
              />
              <View style={styles.viewerSheet}>
                <Pressable
                  onPress={() => setShowViewers(false)}
                  style={styles.sheetHandle}
                  hitSlop={8}
                >
                  <View style={styles.sheetHandleBar} />
                </Pressable>
                <Text style={styles.viewerSheetTitle}>
                  Seen by {viewers.length}
                </Text>
                <ScrollView>
                  {viewers.length === 0 ? (
                    <Text style={styles.viewerEmpty}>
                      Nobody has seen this story yet.
                    </Text>
                  ) : (
                    viewers.map((id) => {
                      const resolved = resolveViewer(id);
                      return (
                        <View key={id} style={styles.viewerRow}>
                          <Avatar
                            name={resolved.name}
                            size={32}
                            src={resolved.avatar}
                          />
                          <View style={styles.viewerTextCol}>
                            <Text style={styles.viewerName} numberOfLines={1}>
                              {resolved.name}
                            </Text>
                            {resolved.handle ? (
                              <Text
                                style={styles.viewerHandle}
                                numberOfLines={1}
                              >
                                @{resolved.handle}
                              </Text>
                            ) : null}
                          </View>
                        </View>
                      );
                    })
                  )}
                </ScrollView>
              </View>
            </>
          )}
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