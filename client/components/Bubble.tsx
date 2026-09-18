import { View, Text, Pressable } from "react-native";
import React, { useMemo, useState } from "react";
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
import { isSingleEmoji } from "@/utils/isEmojiOnly";

interface BubbleProps {
  msg: Message;
  isMine: boolean;
  highlighted?: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  onShowAllReactions?: () => void;
  reactions?: Record<string, string[]>;
  onToggleReaction?: (emoji: string) => void;
  onPressReply?: (replyToId: string) => void;
}

export default function Bubble({
  msg,
  isMine,
  highlighted,
  onPress,
  onLongPress,
  onShowAllReactions,
  reactions,
  onToggleReaction,
  onPressReply,
}: BubbleProps) {
  // A message whose text is exactly one emoji (no media/reply/deleted) renders
  // as a large floating emoji like modern chat apps, with no chat-bubble
  // background.
  const bigEmoji =
    isSingleEmoji(msg.text) && !msg.mediaUrl && !msg.replyTo && !msg.deleted;

  const content = (
    <BubbleContent
      msg={msg}
      isMine={isMine}
      isBigEmoji={bigEmoji}
      onPressReply={onPressReply}
    />
  );

  const showActions = () => {
    onLongPress?.();
  };

  const highlightOverlay = highlighted ? (
    <View pointerEvents="none" style={styles.highlightOverlay} />
  ) : null;

  const bubbleBody = (
    <Pressable
      onPress={onPress}
      onLongPress={showActions}
      style={bigEmoji ? styles.emojiPressable : styles.pressable}
    >
      {content}
    </Pressable>
  );

  const bubbleShell = bigEmoji ? (
    <View style={styles.emojiBubble}>{bubbleBody}</View>
  ) : isMine ? (
    <LinearGradient
      colors={[Colors.primary, Colors.primaryContainer]}
      style={[styles.bubbleMe, styles.bubble, styles.bubbleSelfMe]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
    >
      {bubbleBody}
      {highlightOverlay}
    </LinearGradient>
  ) : (
    <View style={[styles.bubbleThem, styles.bubble, styles.bubbleSelfThem]}>
      {bubbleBody}
      {highlightOverlay}
    </View>
  );

  // Memoize reaction chip computation so it only re-runs when the reactions
  // object reference actually changes (not on every unrelated re-render).
  const reactionChips = useMemo(() => {
    if (!reactions || Object.keys(reactions).length === 0) return null;
    const sorted = Object.entries(reactions).sort(
      (a, b) => b[1].length - a[1].length,
    );
    const visible = sorted.slice(0, 3);
    const hiddenCount = sorted
      .slice(3)
      .reduce((sum, [, users]) => sum + users.length, 0);
    return { visible, hiddenCount };
  }, [reactions]);

  return (
    <View
      style={[
        styles.row,
        isMine ? styles.rowMe : styles.rowThem,
        reactionChips && styles.rowWithReactions,
      ]}
    >
      <View style={styles.bubbleColumn}>
        {bubbleShell}
      {reactionChips && (
        <View
          style={[
            styles.reactionRow,
            isMine ? styles.reactionRowRight : styles.reactionRowLeft,
          ]}
        >
          {reactionChips.visible.map(([emoji, users]) => (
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
          {reactionChips.hiddenCount > 0 && (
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
                +{reactionChips.hiddenCount}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      </View>
    </View>
  );
}

const BubbleContent = React.memo(function BubbleContentInner({
  msg,
  isMine,
  isBigEmoji,
  onPressReply,
}: {
  msg: Message;
  isMine: boolean;
  isBigEmoji?: boolean;
  onPressReply?: (replyToId: string) => void;
}) {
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
        <Pressable
          onPress={
            onPressReply && msg.replyTo.messageId
              ? () => onPressReply(msg.replyTo!.messageId)
              : undefined
          }
          disabled={!onPressReply || !msg.replyTo.messageId}
          style={({ pressed }) => [
            styles.replyBlock,
            isMine ? styles.replyBlockMe : styles.replyBlockThem,
            pressed && onPressReply ? styles.replyBlockPressed : null,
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
        </Pressable>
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
      {isBigEmoji ? (
        <>
          <Text style={styles.bigEmoji}>{msg.text}</Text>
          <View
            style={[
              styles.footer,
              styles.bigEmojiFooter,
              isMine ? styles.footerRight : styles.footerLeft,
            ]}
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
                color={Colors.primary}
              />
            )}
          </View>
        </>
      ) : (
        <>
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
            style={[
              styles.footer,
              isMine ? styles.footerRight : styles.footerLeft,
            ]}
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
        </>
      )}
    </View>
  );
});

function VideoPlayers({ uri, style }: { uri: string; style: any }) {
  const player = useVideoPlayer({ uri }, (p) => {
    p.loop = false;
  });
  return <VideoView player={player} style={style} nativeControls />;
}
