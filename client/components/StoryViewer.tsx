import { View, Animated, Modal, Text, Pressable } from "react-native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Image } from "expo-image";
import { UserStory } from "@/types";
import { styles } from "@/assets/styles/StoryViewer.styles";
import Avatar from "./Avatar";
import { Ionicons } from "@expo/vector-icons";
import { VideoView, useVideoPlayer } from "expo-video";

interface Props {
  userStory: UserStory;
  onClose: () => void;
}

const IMAGE_STORY_DURATION_MS = 5000;

export default function StoryViewer({ userStory, onClose }: Props) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const progressAnimation = useRef(new Animated.Value(0)).current;
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);
  const currentIndexRef = useRef(0);
  currentIndexRef.current = currentIndex;

  const story = userStory.stories[currentIndex];

  const goNext = useCallback(() => {
    animationRef.current?.stop();
    progressAnimation.setValue(0);
    const index = currentIndexRef.current;
    if (index < userStory.stories.length - 1) {
      setCurrentIndex(index + 1);
    } else {
      onClose();
    }
  }, [progressAnimation, onClose, userStory.stories.length]);

  const goPrev = useCallback(() => {
    animationRef.current?.stop();
    progressAnimation.setValue(0);
    if (currentIndexRef.current > 0) {
      setCurrentIndex((index) => index - 1);
    }
  }, [progressAnimation]);

  const startImageProgress = useCallback(() => {
    animationRef.current?.stop();
    progressAnimation.setValue(0);
    const animation = Animated.timing(progressAnimation, {
      toValue: 1,
      duration: IMAGE_STORY_DURATION_MS,
      useNativeDriver: false,
    });
    animationRef.current = animation;
    animation.start(({ finished }) => {
      if (finished) {
        goNext();
      }
    });
  }, [goNext, progressAnimation]);

  // Image stories advance on a fixed timer. Video stories drive the progress
  // bar themselves (see StoryVideoPlayer) and advance when playback ends.
  useEffect(() => {
    if (story.mediaType !== "image") {
      progressAnimation.setValue(0);
      return;
    }
    startImageProgress();
    return () => {
      animationRef.current?.stop();
    };
  }, [story._id, story.mediaType, startImageProgress, progressAnimation]);

  const updateProgress = useCallback(
    (value: number) => {
      progressAnimation.setValue(value);
    },
    [progressAnimation],
  );

  return (
    <Modal visible={true} statusBarTranslucent animationType="fade">
      <View style={styles.container}>
        {/* Progress Bar */}
        <View style={styles.progressRow}>
          {userStory.stories.map((_, index) => (
            <View key={index} style={styles.progressTrack}>
              <Animated.View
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
        <View style={styles.header}>
          <View style={styles.userRow}>
            <Avatar
              name={userStory.user.name}
              src={userStory.user.avatar}
              size={38}
            />
            <View>
              <Text style={styles.userName}>{userStory.user.name}</Text>
              <Text style={styles.userHandle}>@{userStory.user.handle}</Text>
            </View>
          </View>
          <Pressable onPress={onClose} style={styles.closeBtn}>
            <Ionicons
              name="close"
              size={24}
              color="rgba(255, 255, 255, 0.85)"
            />
          </Pressable>
        </View>

        {/* Media */}
        {story.mediaType === "video" ? (
          <StoryVideoPlayer
            key={story._id}
            uri={story.mediaUrl}
            style={styles.media}
            onProgress={updateProgress}
            onEnd={goNext}
          />
        ) : (
          <Image
            key={story._id}
            source={{ uri: story.mediaUrl }}
            style={styles.media}
            contentFit="contain"
            transition={150}
            cachePolicy="memory-disk"
          />
        )}

        {/* Tap Areas */}
        <View style={styles.tapZones}>
          <Pressable style={styles.tapHalf} onPress={goPrev} />
          <Pressable style={styles.tapHalf} onPress={goNext} />
        </View>
      </View>
    </Modal>
  );
}

function StoryVideoPlayer({
  uri,
  style,
  onProgress,
  onEnd,
}: {
  uri: string;
  style: any;
  onProgress: (value: number) => void;
  onEnd: () => void;
}) {
  const player = useVideoPlayer({ uri }, (p) => {
    p.loop = false;
    p.play();
  });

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

  return <VideoView player={player} style={style} contentFit="contain" />;
}