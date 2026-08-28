import {
  View,
  Text,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  FlatList,
  Image,
  TextInput,
  Alert,
  ListRenderItemInfo,
} from "react-native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "@/assets/styles/ChatScreen.styles";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import { formatTime } from "@/utils/formatTime";
import Avatar from "@/components/Avatar";
import Bubble from "@/components/Bubble";
import EmojiPicker from "@/components/EmojiPicker";
import MessageOptionsSheet, {
  type MessageOption,
} from "@/components/MessageOptionsSheet";
import ReactionsSheet from "@/components/ReactionsSheet";
import * as Clipboard from "expo-clipboard";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { api, useAppContext } from "@/context/AppContext";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { Message } from "@/types";
import { validateMedia } from "@/utils/mediaValidation";

const PAGE_SIZE = 30;

interface MessageRowProps {
  msg: Message;
  isMine: boolean;
  showGap: boolean;
  onToggleReaction: (msg: Message, emoji: string) => void;
  onOpenOptions: (msg: Message) => void;
  onShowAllReactions: (msg: Message) => void;
}

// Memoized row so a re-render of the screen (typing keystrokes, WS events,
// reaction updates) does not re-render every bubble in the list.
const MessageRow = React.memo(function MessageRow({
  msg,
  isMine,
  showGap,
  onToggleReaction,
  onOpenOptions,
  onShowAllReactions,
}: MessageRowProps) {
  const reactionData =
    msg.reactions && Object.keys(msg.reactions).length > 0
      ? msg.reactions
      : undefined;
  return (
    <View style={showGap ? styles.chatGap : undefined}>
      <Bubble
        msg={msg}
        isMine={isMine}
        onLongPress={() => onOpenOptions(msg)}
        reactions={reactionData}
        onShowAllReactions={() => onShowAllReactions(msg)}
        onToggleReaction={(emoji) => onToggleReaction(msg, emoji)}
      />
    </View>
  );
});

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const {
    auth,
    messages,
    users,
    selectedConversation,
    typingUsers,
    setConversations,
    setSelectedConversation,
    setMessages,
    hasMoreMessages,
    setHasMoreMessages,
    setActiveConversation,
    pushConversationMessage,
    sendWsEvent,
    deleteMessageApi,
    editMessageApi,
    toggleReactionApi,
  } = useAppContext();

  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaMime, setMediaMime] = useState<string>("image/jpeg");
  const [mediaName, setMediaName] = useState<string>("media.jpg");

  // Reply & edit state
  const [replyToMessage, setReplyToMessage] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);

  // Emoji picker state (rendered as overlay, never inside keyboard view)
  const [emojiTarget, setEmojiTarget] = useState<Message | null>(null);

  // Message options + reactions detail sheets
  const [optionsMsg, setOptionsMsg] = useState<Message | null>(null);
  const [reactionMsg, setReactionMsg] = useState<Message | null>(null);

  const flatListRef = useRef<FlatList>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textInputRef = useRef<TextInput>(null);

  const partner = selectedConversation?.participant;

  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      setActiveConversation(id);
      setMessages([]);
      setHasMoreMessages(true);
      setLoading(true);

      let active = true;
      const fetcMessages = async () => {
        try {
          const { data } = await api.get(
            `/api/messages/conversations/${id}/messages?limit=${PAGE_SIZE}`,
          );
          if (active && data.success) {
            setMessages(data.messages);
            setHasMoreMessages(!!data.hasMore);
            if (data.messages.length > 0) {
              // Scroll to the newest message once on initial load.
              requestAnimationFrame(() => {
                flatListRef.current?.scrollToEnd({ animated: false });
              });
            }
          }
        } catch (error) {
          console.error("Error fetching messages:", error);
        } finally {
          if (active) {
            setLoading(false);
          }
        }
      };
      fetcMessages();

      return () => {
        active = false;
      };
    }, [id, setActiveConversation, setMessages, setHasMoreMessages]),
  );

  useEffect(() => {
    return () => {
      if (typingTimerRef.current) {
        clearTimeout(typingTimerRef.current);
      }
      setActiveConversation(null);
    };
  }, [setActiveConversation]);

  // Auto-scroll to the newest message only when a brand-new message is appended
  // at the end (new incoming / just-sent). Older-message pagination prepends at
  // the top and must NOT trigger a jump to the bottom.
  const prevEndRef = useRef<string | null>(null);
  useEffect(() => {
    if (messages.length === 0) {
      prevEndRef.current = null;
      return;
    }
    const curEnd = messages[messages.length - 1]._id;
    const grewAtTail = prevEndRef.current !== null && prevEndRef.current !== curEnd;
    prevEndRef.current = curEnd;
    if (grewAtTail) {
      const timer = setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [messages]);

  // Load older messages when scrolling to top
  const loadOlderMessages = useCallback(async () => {
    if (loadingOlder || !hasMoreMessages || messages.length === 0 || !id) {
      return;
    }
    setLoadingOlder(true);
    try {
      const oldest = messages[0];
      const { data } = await api.get(
        `/api/messages/conversations/${id}/messages?limit=${PAGE_SIZE}&before=${oldest.createdAt}`,
      );
      if (data.success) {
        setMessages((prev) => {
          const existing = new Set(prev.map((m) => m._id));
          const older = data.messages.filter((m: Message) => !existing.has(m._id));
          return [...older, ...prev];
        });
        setHasMoreMessages(!!data.hasMore);
      }
    } catch (error) {
      console.error("Error loading older messages:", error);
    } finally {
      setLoadingOlder(false);
    }
  }, [loadingOlder, hasMoreMessages, messages, id, setMessages, setHasMoreMessages]);

  const deleteChat = (conversationId: string) => {
    const msg =
      "Are you sure you want to delete this conversation? This action cannot be undone.";
    Alert.alert("Delete Conversation", msg, [
      {
        text: "Cancel",
        style: "cancel",
      },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            const { data } = await api.delete(
              `/api/messages/conversations/${conversationId}`,
            );
            if (data.success) {
              setConversations((prev) =>
                prev.filter((c) => c._id !== conversationId),
              );
              setSelectedConversation(null);
              setMessages([]);
              setActiveConversation(null);
              router.back();
            }
          } catch (error) {
            Alert.alert(
              "Error",
              "Failed to delete the conversation. Please try again.",
            );
            console.error("Error deleting conversation:", error);
          }
        },
      },
    ]);
  };

  const handleDeleteMessage = useCallback(
    (msg: Message) => {
      Alert.alert("Delete Message", "Delete this message?", [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            deleteMessageApi(selectedConversation!._id, msg._id);
            if (editingMessage?._id === msg._id) {
              setEditingMessage(null);
              setText("");
            }
          },
        },
      ]);
    },
    [deleteMessageApi, selectedConversation, editingMessage],
  );

  const handleEditMessage = useCallback((msg: Message) => {
    setEditingMessage(msg);
    setText(msg.text || "");
    textInputRef.current?.focus();
  }, []);

  const pickMedia = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(
        "Permission Needed",
        "You need to grant permission to access the media library.",
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const validation = validateMedia(asset, "chat");
      if (!validation.ok) {
        Alert.alert("Unsupported file", validation.message);
        return;
      }
      setMediaUrl(asset.uri);
      setMediaMime(validation.mime);
      setMediaName(
        asset.fileName ||
          (validation.mime.startsWith("image") ? "photo.jpg" : "video.mp4"),
      );
    }
  };

  const handleTyping = (input: string) => {
    setText(input);
    const conversationId = selectedConversation?._id;
    if (!conversationId) return;
    sendWsEvent({ type: "typing", conversationId, isTyping: true });
    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }
    typingTimerRef.current = setTimeout(() => {
      sendWsEvent({ type: "typing", conversationId, isTyping: false });
    }, 1500);
  };

  const sendMessage = async () => {
    if (
      (!text.trim() && !mediaUrl) ||
      !selectedConversation ||
      !partner?._id ||
      sending
    ) {
      return;
    }

    // If editing, call update endpoint instead of creating new
    if (editingMessage) {
      if (!text.trim()) {
        Alert.alert("Message can't be empty", "Please enter some text.");
        return;
      }
      setSending(true);
      try {
        await editMessageApi(
          selectedConversation._id,
          editingMessage._id,
          text.trim(),
        );
        setText("");
        setEditingMessage(null);
      } catch (error: any) {
        Alert.alert(
          "Error",
          error.response?.data?.message || "Failed to edit the message.",
        );
      } finally {
        setSending(false);
      }
      return;
    }

    setSending(true);
    try {
      const formData = new FormData();
      formData.append("receiverId", partner._id);
      if (text.trim()) {
        formData.append("text", text.trim());
      }
      if (mediaUrl) {
        formData.append("file", {
          uri: mediaUrl,
          type: mediaMime,
          name: mediaName,
        } as any);
      }
      if (replyToMessage) {
        formData.append("replyToMessageId", replyToMessage._id);
      }

      const { data } = await api.post<{ success: boolean; message: Message }>(
        "/api/messages/send",
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        },
      );
      if (data.success) {
        setMessages((prev) => [...prev, data.message]);
        pushConversationMessage(data.message);
        setText("");
        setMediaUrl(null);
        setReplyToMessage(null);
      }
    } catch (error: any) {
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to send the message.",
      );
    } finally {
      setSending(false);
    }
  };

  const handleToggleReaction = useCallback(
    (msg: Message, emoji: string) => {
      toggleReactionApi(msg._id, emoji);
      setEmojiTarget(null);
      textInputRef.current?.focus();
    },
    [toggleReactionApi],
  );

  // Opens the message options sheet. Deleted messages have nothing to offer.
  const openOptions = useCallback((msg: Message) => {
    if (msg.deleted) return;
    textInputRef.current?.blur();
    setOptionsMsg(msg);
  }, []);

  // Opens the full reactions detail sheet.
  const openReactions = useCallback((msg: Message) => {
    textInputRef.current?.blur();
    setReactionMsg(msg);
  }, []);

  // Keep the reactions sheet showing live data: toggling a reaction updates
  // `messages`, so refresh `reactionMsg` from it; close if the message is gone.
  useEffect(() => {
    if (!reactionMsg) return;
    const fresh = messages.find((m) => m._id === reactionMsg._id);
    if (!fresh) {
      setReactionMsg(null);
    } else if (fresh !== reactionMsg) {
      setReactionMsg(fresh);
    }
  }, [messages, reactionMsg]);

  const typingEntries = Object.entries(typingUsers).filter(
    ([userId, isTyping]) => {
      if (!isTyping || userId === auth.user?._id) return false;
      return true;
    },
  );

  const userId = auth.user?._id;

  // Stable row renderer + key extractor so FlatList skips recomputation when
  // the screen re-renders (typing, WS events); memoized MessageRow prevents
  // unchanged bubbles from rebuilding.
  const keyExtractor = useCallback((item: Message) => item._id, []);

  const renderItem = useCallback(
    ({ item: msg, index }: ListRenderItemInfo<Message>) => {
      const isMine = msg.sender === userId;
      const showGap = index > 0 && messages[index - 1].sender !== msg.sender;
      return (
        <MessageRow
          msg={msg}
          isMine={isMine}
          showGap={showGap}
          onToggleReaction={handleToggleReaction}
          onOpenOptions={openOptions}
          onShowAllReactions={openReactions}
        />
      );
    },
    [
      userId,
      messages,
      handleToggleReaction,
      openOptions,
      openReactions,
    ],
  );

  if (!selectedConversation) {
    return (
      <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
        <Pressable onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color={Colors.onSurface} />
        </Pressable>
        <View style={styles.emptyState}>
          <Ionicons
            name="chatbubble-ellipses-outline"
            size={52}
            color={Colors.onSurface}
          />
          <Text style={styles.emptyText}>No conversation selected</Text>
        </View>
      </SafeAreaView>
    );
  }

  const headerName = partner!.name;
  const headerAvatar = partner!.avatar;
  const headerSub = partner!.isOnline
    ? "Online"
    : partner?.lastSeen
      ? `Last seen ${formatTime(partner.lastSeen)}`
      : "Offline";

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons
            name="chevron-back"
            size={20}
            color={Colors.onSurfaceVariant}
          />
        </Pressable>

        <Avatar
          name={headerName}
          src={headerAvatar}
          size={38}
          online={partner?.isOnline}
        />
        <View style={styles.headerInfo}>
          <Text style={styles.headerName} numberOfLines={1}>
            {headerName}
          </Text>
          <Text
            style={[
              styles.headerSub,
              partner?.isOnline && { color: Colors.online },
            ]}
          >
            {headerSub}
          </Text>
        </View>

        <View style={styles.headerActions}>
          <Pressable
            onPress={() => deleteChat(selectedConversation._id)}
            style={styles.backBtn}
          >
            <Ionicons
              name="trash-outline"
              size={20}
              color={Colors.onSurfaceVariant}
            />
          </Pressable>
        </View>
      </View>

      {/* Messages */}
      <KeyboardAvoidingView
        style={styles.kav}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
      >
        {loading ? (
          <ActivityIndicator
            style={{ flex: 1 }}
            size="large"
            color={Colors.primary}
          />
        ) : (
          <FlatList
            data={messages}
            ref={flatListRef}
            keyExtractor={keyExtractor}
            contentContainerStyle={styles.messageList}
            onStartReached={loadOlderMessages}
            onStartReachedThreshold={0.5}
            maintainVisibleContentPosition={{
              minIndexForVisible: 0,
              autoscrollToTopThreshold: 50,
            }}
            ListHeaderComponent={
              loadingOlder ? (
                <View style={styles.loadingFooter}>
                  <ActivityIndicator size="small" color={Colors.primary} />
                </View>
              ) : null
            }
            renderItem={renderItem}
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            updateCellsBatchingPeriod={50}
            windowSize={7}
          />
        )}

        {/* Typing Indicator */}
        {typingEntries.length > 0 && (
          <View style={styles.typingRow}>
            {typingEntries.map(([userId]) => {
              const user = users.find((u) => u._id === userId) || partner;
              return (
                <Text key={userId} style={styles.typingText}>
                  {user?.name || "Someone"} is typing...
                </Text>
              );
            })}
          </View>
        )}

        {/* Input box */}
        <View style={styles.inputBar}>
          {/* Reply preview */}
          {replyToMessage && (
            <View style={styles.replyPreview}>
              <View style={styles.replyPreviewContent}>
                <Text style={styles.replyPreviewLabel}>
                  {replyToMessage.sender === auth.user?._id
                    ? "You"
                    : partner?.name || "User"}{" "}
                  this message
                </Text>
                <Text style={styles.replyPreviewText} numberOfLines={1}>
                  {replyToMessage.text ||
                    (replyToMessage.mediaType === "image" ? "📷 Photo" : "📹 Video")}
                </Text>
              </View>
              <Pressable
                onPress={() => setReplyToMessage(null)}
                style={styles.replyPreviewCancel}
              >
                <Ionicons
                  name="close"
                  size={18}
                  color={Colors.onPrimaryContainer}
                />
              </Pressable>
            </View>
          )}

          {/* Edit banner */}
          {editingMessage && (
            <View style={styles.editBanner}>
              <Text style={styles.editBannerText}>Editing message</Text>
              <Pressable
                onPress={() => {
                  setEditingMessage(null);
                  setText("");
                }}
                style={styles.editBannerCancel}
              >
                <Ionicons name="close" size={18} color={Colors.onPrimaryContainer} />
              </Pressable>
            </View>
          )}

          {/* Media Preview */}
          {mediaUrl && (
            <View style={styles.mediaPreview}>
              <Image source={{ uri: mediaUrl }} style={styles.mediaThumb} />
              <Pressable
                onPress={() => setMediaUrl(null)}
                style={styles.mediaRemove}
              >
                <Ionicons
                  name="close-circle"
                  size={20}
                  color={Colors.onSurface}
                />
              </Pressable>
            </View>
          )}

          {/* Input Box */}
          <View style={styles.inputRow}>
            <Pressable onPress={pickMedia} style={styles.attachBtn}>
              <Ionicons
                name="image-outline"
                size={22}
                color={Colors.onSurfaceVariant}
              />
            </Pressable>
            <TextInput
              ref={textInputRef}
              placeholder={
                editingMessage ? "Edit message..." : "Message..."
              }
              style={styles.textInput}
              value={text}
              onChangeText={handleTyping}
              placeholderTextColor={Colors.onSurfaceVariant}
              multiline
              maxLength={1000}
            />
            <Pressable
              onPress={sendMessage}
              style={styles.sendBtn}
              disabled={(!text.trim() && !mediaUrl) || sending}
            >
              <LinearGradient
                colors={[Colors.primary, Colors.primaryContainer]}
                style={[
                  styles.sendBtn,
                  !text.trim() && !mediaUrl && styles.sendBtnDisabled,
                ]}
              >
                {sending ? (
                  <ActivityIndicator size="small" color={Colors.onSurface} />
                ) : (
                  <Ionicons
                    name={editingMessage ? "checkmark" : "send"}
                    size={16}
                    color="#fff"
                  />
                )}
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Overlays - rendered OUTSIDE the keyboard view so they cover the whole
          screen (header included) and never conflict with the keyboard. */}
      {emojiTarget && (
        <EmojiPicker
          selectedEmojis={
            emojiTarget.reactions
              ? Object.keys(emojiTarget.reactions).filter((e) =>
                  emojiTarget.reactions![e].includes(auth.user?._id || ""),
                )
              : []
          }
          onSelect={(emoji) => handleToggleReaction(emojiTarget, emoji)}
          onClose={() => setEmojiTarget(null)}
        />
      )}

      {optionsMsg &&
        (() => {
          const options: MessageOption[] = [
            {
              icon: "heart-outline",
              label: "React",
              onPress: () => setEmojiTarget(optionsMsg),
            },
            {
              icon: "arrow-undo-outline",
              label: "Reply",
              onPress: () => setReplyToMessage(optionsMsg),
            },
            ...(optionsMsg.text
              ? [
                  {
                    icon: "copy-outline" as const,
                    label: "Copy",
                    onPress: () => {
                      Clipboard.setStringAsync(optionsMsg.text ?? "");
                    },
                  },
                ]
              : []),
            ...(optionsMsg.sender === auth.user?._id && !optionsMsg.deleted
              ? [
                  {
                    icon: "create-outline" as const,
                    label: "Edit",
                    onPress: () => handleEditMessage(optionsMsg),
                  },
                ]
              : []),
            ...(optionsMsg.sender === auth.user?._id && !optionsMsg.deleted
              ? [
                  {
                    icon: "trash-outline" as const,
                    label: "Delete",
                    color: Colors.error,
                    onPress: () => handleDeleteMessage(optionsMsg),
                  },
                ]
              : []),
          ];
          return (
            <MessageOptionsSheet
              options={options}
              onClose={() => setOptionsMsg(null)}
            />
          );
        })()}

      {reactionMsg && (
        <ReactionsSheet
          reactions={reactionMsg.reactions || {}}
          myUserId={auth.user?._id ?? ""}
          users={users}
          partner={partner}
          onToggleReaction={(emoji) =>
            toggleReactionApi(reactionMsg._id, emoji)
          }
          onClose={() => setReactionMsg(null)}
        />
      )}
    </SafeAreaView>
  );
}
