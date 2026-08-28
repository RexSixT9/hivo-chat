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
  onLongPress?: () => void;
  onShowAllReactions?: () => void;
  reactions?: Record<string, string[]>;
  onToggleReaction?: (emoji: string) => void;
}

export default function Bubble({
  msg,
  isMine,
  onLongPress,
  onShowAllReactions,
  reactions,
  onToggleReaction,
}: BubbleProps) {
  const content = (
    <BubbleContent msg={msg} isMine={isMine} />
  );

  const showActions = () => {
    onLongPress?.();
  };

  return (
    <View style={[styles.row, isMine ? styles.rowMe : styles.rowThem]}>
      <View style={styles.bubbleColumn}>
        {isMine ? (
          <LinearGradient
            colors={[Colors.primary, Colors.primaryContainer]}
            style={[
              styles.bubbleMe,
              styles.bubble,
              styles.bubbleSelfMe,
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Pressable onLongPress={showActions} style={styles.pressable}>
              {content}
            </Pressable>
          </LinearGradient>
        ) : (
          <View
            style={[
              styles.bubbleThem,
              styles.bubble,
              styles.bubbleSelfThem,
            ]}
          >
            <Pressable onLongPress={showActions} style={styles.pressable}>
              {content}
            </Pressable>
          </View>
        )}
      {reactions && Object.keys(reactions).length > 0 && (
        <View
          style={[
            styles.reactionRow,
            isMine ? styles.reactionRowRight : styles.reactionRowLeft,
          ]}
        >
          {(() => {
            const sorted = Object.entries(reactions).sort(
              (a, b) => b[1].length - a[1].length,
            );
            const visible = sorted.slice(0, 3);
            const hiddenCount = sorted
              .slice(3)
              .reduce((sum, [, users]) => sum + users.length, 0);
            return (
              <>
                {visible.map(([emoji, users]) => (
                  <Pressable
                    key={emoji}
                    style={[
                      styles.reactionChip,
                      isMine && styles.reactionChipMe,
                    ]}
                    onPress={() => onToggleReaction?.(emoji)}
                  >
                    <Text style={styles.reactionEmoji}>{emoji}</Text>
                    <Text
                      style={[
                        styles.reactionCount,
                        isMine && styles.reactionCountMe,
                      ]}
                    >
                      {users.length}
                    </Text>
                  </Pressable>
                ))}
                {hiddenCount > 0 && (
                  <Pressable
                    onPress={onShowAllReactions}
                    style={[
                      styles.reactionChip,
                      styles.reactionMoreChip,
                      isMine && styles.reactionChipMe,
                    ]}
                  >
                    <Text
                      style={[
                        styles.reactionCount,
                        isMine && styles.reactionCountMe,
                      ]}
                    >
                      +{hiddenCount}
                    </Text>
                  </Pressable>
                )}
              </>
            );
          })()}
        </View>
      )}
      </View>
    </View>
  );
}

function BubbleContent({ msg, isMine }: { msg: Message; isMine: boolean }) {
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Deleted message placeholder
  if (msg.deleted) {
    return (
      <View>
        <Text
          style={[
            styles.msgText,
            styles.deletedText,
            isMine ? styles.msgTextMe : styles.msgTextThem,
          ]}
        >
          This message was deleted
        </Text>
        <View
          style={[
            styles.footer,
            isMine ? styles.footerRight : styles.footerLeft,
          ]}
        >
          <Text
            style={[
              styles.timeText,
              isMine ? styles.timeMe : styles.timeThem,
            ]}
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

  return (
    <View>
      {/* Reply quote block */}
      {msg.replyTo && (
        <View
          style={[
            styles.replyBlock,
            isMine ? styles.replyBlockMe : styles.replyBlockThem,
          ]}
        >
          <Text
            style={[
              styles.replySenderName,
              isMine ? styles.replySenderNameMe : styles.replySenderNameThem,
            ]}
          >
            {msg.replyTo.senderName}
          </Text>
          <Text
            style={[
              styles.replyText,
              isMine ? styles.replyTextMe : styles.replyTextThem,
            ]}
            numberOfLines={2}
          >
            {msg.replyTo.hasMedia
              ? msg.replyTo.text
                ? `📷 ${msg.replyTo.text}`
                : "📷 Photo"
              : msg.replyTo.text}
          </Text>
        </View>
      )}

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
          {msg.edited ? " (edited)" : ""}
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
