import { View, Animated, Modal, Text, Pressable, Image } from "react-native";
import React, { useEffect, useRef, useState } from "react";
import { UserStory } from "@/types";
import { styles } from "@/assets/styles/StoryViewer.styles";
import Avatar from "./Avatar";
import { Ionicons } from "@expo/vector-icons";
import { VideoView, useVideoPlayer } from "expo-video";

interface Props {
  userStory: UserStory;
  onClose: () => void;
}

const STORY_DURATION = 3000; // 5 seconds

export default function StoryViewer({ userStory, onClose }: Props) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const progressAnimation = useRef(new Animated.Value(0)).current;
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);

  const story = userStory.stories[currentIndex];
  const startProgress = () => {
    progressAnimation.setValue(0);
    animationRef.current = Animated.timing(progressAnimation, {
      toValue: 1,
      duration: STORY_DURATION,
      useNativeDriver: false,
    });
    animationRef.current.start(({ finished }) => {
      if (finished) {
        goNext();
      }
    });
  };

  useEffect(() => {
    startProgress();
    return () => animationRef.current?.stop();
  }, [currentIndex]);

  const goNext = () => {
    animationRef.current?.stop();
    if (currentIndex < userStory.stories.length - 1) {
      setCurrentIndex((i) => i + 1);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    animationRef.current?.stop();
    if (currentIndex > 0) {
      setCurrentIndex((i) => i - 1);
    }
  };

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
          <StoryVideoPlayer uri={story.mediaUrl} style={styles.media} />
        ) : (
          <Image
            source={{ uri: story.mediaUrl }}
            style={styles.media}
            resizeMode="contain"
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

function StoryVideoPlayer({ uri, style }: { uri: string; style: any }) {
  const player = useVideoPlayer({ uri }, (p) => {
    p.loop = false;
    p.play();
  });
  return <VideoView player={player} style={style} contentFit="contain" />;
}
