import { View, Text, Pressable } from "react-native";
import React, { useState } from "react";
import { Image } from "expo-image";
import { Message } from "@/types";
import { styles } from "@/assets/styles/Bubble.styles";
import { LinearGradient } from "expo-linear-gradient";
import { Colors } from "@/constants/Colors";
import { useVideoPlayer, VideoView } from "expo-video";
import { formatTime } from "@/utils/formatTime";
import { Ionicons } from "@expo/vector-icons";
import Lightbox from "./Lightbox";
import { withImageWidth } from "@/utils/cloudinaryUrl";

interface BubbleProps {
  msg: Message;
  isMine: boolean;
}

export default function Bubble({ msg, isMine }: BubbleProps) {
  const content = <BubbleContent msg={msg} isMine={isMine} />;

  return (
    <View style={[styles.row, isMine ? styles.rowMe : styles.rowThem]}>
      {isMine ? (
        <LinearGradient
          colors={[Colors.primary, Colors.primaryContainer]}
          style={[styles.bubbleMe, styles.bubble]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          {content}
        </LinearGradient>
      ) : (
        <View style={[styles.bubbleThem, styles.bubble]}>{content}</View>
      )}
    </View>
  );
}

function BubbleContent({ msg, isMine }: BubbleProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);

  return (
    <View>
      {msg.mediaUrl && (
        <View style={styles.mediaWrapper}>
          {msg.mediaType === "image" ? (
            <>
              <Pressable onPress={() => setLightboxOpen(true)}>
                <Image
                  source={{ uri: withImageWidth(msg.mediaUrl!, 360) }}
                  style={styles.mediaImage}
                  contentFit="cover"
                  transition={120}
                  cachePolicy="memory-disk"
                />
              </Pressable>
              {lightboxOpen && (
                <Lightbox
                  uri={msg.mediaUrl!}
                  onClose={() => setLightboxOpen(false)}
                />
              )}
            </>
          ) : (
            <VideoPlayers uri={msg.mediaUrl!} style={styles.mediaVideo} />
          )}
        </View>
      )}
      {msg.text && (
        <Text
          style={[
            styles.msgText,
            isMine ? styles.msgTextMe : styles.msgTextThem,
          ]}
        >
          {msg.text}
        </Text>
      )}
      <View
        style={[styles.footer, isMine ? styles.footerRight : styles.footerLeft]}
      >
        <Text
          style={[styles.timeText, isMine ? styles.timeMe : styles.timeThem]}
        >
          {formatTime(msg.createdAt)}
        </Text>
        {isMine && (
          <Ionicons
            name={msg.read ? "checkmark-done" : "checkmark"}
            size={12}
            color={msg.read ? Colors.onPrimary : `${Colors.onPrimary}80`}
          />
        )}
      </View>
    </View>
  );
}

function VideoPlayers({ uri, style }: { uri: string; style: any }) {
  const player = useVideoPlayer({ uri }, (p) => {
    p.loop = false;
  });
  return <VideoView player={player} style={style} nativeControls />;
}