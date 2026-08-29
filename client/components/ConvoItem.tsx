import { View, Text, Pressable } from "react-native";
import React from "react";
import { Conversation } from "@/types";
import { styles } from "@/assets/styles/ConvoItem.styles";
import Avatar from "./Avatar";
import { formatTime } from "@/utils/formatTime";
import { Ionicons } from "@expo/vector-icons";
import { useAppContext } from "@/context/AppContext";
import { Colors } from "@/constants/Colors";

interface ConvoItemProps {
  convo: Conversation;
  selected: boolean;
  onPress: () => void;
}

export default function ConvoItem({
  convo,
  selected,
  onPress,
}: ConvoItemProps) {
  const { auth } = useAppContext();
  const name = convo.participant?.name || "User";
  const avatar = convo.participant?.avatar;
  const online = convo.participant?.isOnline;
  const sub = `@${convo.participant?.handle}`;
  const lastMsg = !convo.lastMessage
    ? "Start a conversation"
    : convo.lastMessage.deleted
      ? "No messages"
      : convo.lastMessage.text ||
        (convo.lastMessage.mediaType === "image"
          ? "📷 Photo"
          : convo.lastMessage.mediaUrl
            ? "📹 Video"
            : "Start a conversation");

  const isLastMine =
    !!convo.lastMessage && convo.lastMessage.sender === auth.user?._id;

  return (
    <Pressable
      onPress={onPress}
      style={[styles.row, selected && styles.rowSelected]}
    >
      <Avatar name={name} src={avatar} size={48} online={online} />
      <View style={styles.info}>
        <View style={styles.topRow}>
          <View style={styles.nameCol}>
            <Text style={styles.name}>{name}</Text>
            <Text style={styles.handle}>{sub}</Text>
          </View>
          {convo.updatedAt && (
            <Text style={styles.time}>{formatTime(convo.updatedAt)}</Text>
          )}
        </View>
        <View style={styles.lastRow}>
          <Text style={styles.lastMsg} numberOfLines={1}>
            {lastMsg}
          </Text>
          {isLastMine && (
            <Ionicons
              name={convo.lastMessage!.read ? "checkmark-done" : "checkmark"}
              size={14}
              color={
                convo.lastMessage!.read
                  ? Colors.primary
                  : Colors.onSurfaceVariant
              }
            />
          )}
        </View>
      </View>
    </Pressable>
  );
}
