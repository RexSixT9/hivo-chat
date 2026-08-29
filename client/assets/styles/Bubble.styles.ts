import { StyleSheet } from "react-native";
import { Colors } from "../../constants/Colors";

export const styles = StyleSheet.create({
  row: { flexDirection: "row", marginBottom: 2 },
  rowMe: { justifyContent: "flex-end" },
  rowThem: { justifyContent: "flex-start" },
  rowWithReactions: { marginBottom: 14 },
  bubbleColumn: {
    flexDirection: "column",
    maxWidth: "72%",
  },
  bubble: {
    overflow: "hidden",
    marginTop: 9,
  },
  bubbleSelfMe: { alignSelf: "flex-end" },
  bubbleSelfThem: { alignSelf: "flex-start" },
  bubbleMe: {
    borderRadius: 20,
    borderBottomRightRadius: 4,
  },
  bubbleThem: {
    borderRadius: 20,
    borderBottomLeftRadius: 4,
    backgroundColor: "#f0f0f0",
  },
  pressable: { flexDirection: "column" },
  // Large single-emoji message (no chat-bubble background, like modern apps)
  emojiBubble: {
    marginTop: 6,
  },
  emojiPressable: { flexDirection: "column", alignItems: "flex-end" },
  bigEmoji: {
    fontSize: 72,
    lineHeight: 84,
    paddingHorizontal: 10,
  },
  bigEmojiFooter: {
    paddingHorizontal: 10,
    paddingBottom: 4,
  },
  highlightOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(255, 235, 59, 0.35)",
    borderRadius: 20,
  },
  senderName: {
    fontSize: 10,
    fontWeight: "700",
    color: Colors.primary,
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  mediaWrapper: { padding: 4 },
  mediaImage: { width: 220, height: 180, borderRadius: 12 },
  mediaVideo: { width: 220, height: 160, borderRadius: 14 },
  msgText: {
    fontSize: 16,
    lineHeight: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  msgTextMe: { color: Colors.onPrimary },
  msgTextThem: { color: Colors.onSurface },
  deletedText: { fontStyle: "italic", opacity: 0.7 },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  footerRight: { justifyContent: "flex-end" },
  footerLeft: { justifyContent: "flex-start" },
  timeText: { fontSize: 11 },
  timeMe: { color: `${Colors.onPrimary}88` },
  timeThem: { color: Colors.onSurfaceVariant },
  // Reply quote block
  replyBlock: {
    marginHorizontal: 10,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderLeftWidth: 3,
  },
  replyBlockMe: {
    backgroundColor: `${Colors.primaryDim}66`,
    borderLeftColor: Colors.onPrimary,
  },
  replyBlockThem: {
    backgroundColor: "#e3e5e8",
    borderLeftColor: Colors.primary,
  },
  replyBlockPressed: {
    opacity: 0.6,
  },
  replySenderName: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 2,
  },
  replySenderNameMe: { color: Colors.onPrimary },
  replySenderNameThem: { color: Colors.primary },
  replyText: {
    fontSize: 13,
    lineHeight: 16,
  },
  replyTextMe: { color: `${Colors.onPrimary}CC` },
  replyTextThem: { color: Colors.onSurfaceVariant },
  // Reaction chips: attached to the bottom corner of the bubble (overlapping
  // its edge) like Telegram/WhatsApp, instead of a separate row below it.
  reactionRow: {
    position: "absolute",
    bottom: -13,
    flexDirection: "row",
    alignItems: "center",
    zIndex: 5,
  },
  reactionRowRight: {
    right: 3,
  },
  reactionRowLeft: {
    left: 3,
  },
  reactionChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingLeft: 8,
    paddingRight: 8,
    paddingVertical: 3,
    marginLeft: -3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.surfaceHigh,
    backgroundColor: "#ffffff",
  },
  reactionChipMe: { backgroundColor: Colors.surfaceLowest },
  reactionMoreChip: {
    marginLeft: 0,
  },
  reactionEmoji: { fontSize: 14 },
  reactionCount: {
    fontSize: 12,
    color: Colors.onSurfaceVariant,
  },
  reactionCountMe: { color: Colors.onSurfaceVariant },
});
