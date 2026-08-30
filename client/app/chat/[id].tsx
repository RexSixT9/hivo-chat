import {
  View,
  Text,
  Pressable,
  ActivityIndicator,
  FlatList,
  Image,
  TextInput,
  Alert,
  ListRenderItemInfo,
} from "react-native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useKeyboardHandler } from "react-native-keyboard-controller";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { styles } from "@/assets/styles/ChatScreen.styles";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import { formatTime } from "@/utils/formatTime";
import Avatar from "@/components/Avatar";
import Bubble from "@/components/Bubble";
import EmptyState from "@/components/EmptyState";
import EmojiPicker, { CHAT_EMOJIS } from "@/components/EmojiPicker";
import ContextActionOverlay, {
  type ContextActionItem,
} from "@/components/ContextActionOverlay";
import ReactionsSheet from "@/components/ReactionsSheet";
import Lightbox from "@/components/Lightbox";
import * as Clipboard from "expo-clipboard";
import * as ImagePicker from "expo-image-picker";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { api, useAppContext } from "@/context/AppContext";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { Message } from "@/types";
import { validateMedia } from "@/utils/mediaValidation";

const PAGE_SIZE = 30;

interface RowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface MessageRowProps {
  msg: Message;
  isMine: boolean;
  showGap: boolean;
  highlighted?: boolean;
  onToggleReaction: (msg: Message, emoji: string) => void;
  onOpenOptions: (msg: Message, rect: RowRect) => void;
  onOpenEmoji: (msg: Message, rect: RowRect) => void;
  onShowAllReactions: (msg: Message) => void;
  onPressReply: (replyToId: string) => void;
}

// Memoized row so a re-render of the screen (typing keystrokes, WS events,
// reaction updates) does not re-render every bubble in the list.
const MessageRow = React.memo(function MessageRow({
  msg,
  isMine,
  showGap,
  highlighted,
  onToggleReaction,
  onOpenOptions,
  onOpenEmoji,
  onShowAllReactions,
  onPressReply,
}: MessageRowProps) {
  const reactionData =
    msg.reactions && Object.keys(msg.reactions).length > 0
      ? msg.reactions
      : undefined;
  const rowRef = React.useRef<View>(null);

  // Single tap -> quick emoji bar anchored to this bubble.
  const handlePress = () => {
    rowRef.current?.measureInWindow((x, y, width, height) => {
      onOpenEmoji(msg, { x, y, width, height });
    });
  };

  // Long press -> message options (reply / copy / edit / delete).
  const handleLongPress = () => {
    rowRef.current?.measureInWindow((x, y, width, height) => {
      onOpenOptions(msg, { x, y, width, height });
    });
  };

  return (
    <View
      ref={rowRef}
      collapsable={false}
      style={showGap ? styles.chatGap : undefined}
    >
      <Bubble
        msg={msg}
        isMine={isMine}
        highlighted={highlighted}
        onPress={handlePress}
        onLongPress={handleLongPress}
        reactions={reactionData}
        onShowAllReactions={() => onShowAllReactions(msg)}
        onToggleReaction={(emoji) => onToggleReaction(msg, emoji)}
        onPressReply={onPressReply}
      />
    </View>
  );
});

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const params = useLocalSearchParams<{
    id: string;
    storyMedia?: string;
    caption?: string;
  }>();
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
  // True when mediaUrl is an already-hosted (Cloudinary) URL forwarded from a
  // story reply rather than a freshly picked local file.
  const [remoteMedia, setRemoteMedia] = useState(false);

  // Reply & edit state
  const [replyToMessage, setReplyToMessage] = useState<Message | null>(null);
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);

  // Emoji picker state (rendered as overlay, never inside keyboard view)
  const [emojiTarget, setEmojiTarget] = useState<Message | null>(null);

  // Message options + reactions detail sheets
  const [optionsMsg, setOptionsMsg] = useState<Message | null>(null);
  const [optionsRect, setOptionsRect] = useState<RowRect | null>(null);
  // Single-tap quick emoji bar (anchored, emoji-only).
  const [emojiMsg, setEmojiMsg] = useState<Message | null>(null);
  const [emojiRect, setEmojiRect] = useState<RowRect | null>(null);
  const [reactionMsg, setReactionMsg] = useState<Message | null>(null);

  // Message highlighted after tapping a reply (to focus the original).
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);

  // Full-screen view of the conversation partner's profile picture.
  const [viewImage, setViewImage] = useState<string | null>(null);

  const insets = useSafeAreaInsets();
  // Animated keyboard height so the input bar rides above the keyboard on both
  // platforms (handles edge-to-edge Android where adjustResize is unreliable).
  const keyboardHeight = useSharedValue(0);
  useKeyboardHandler(
    {
      onMove: (e) => {
        "worklet";
        keyboardHeight.value = Math.max(e.height, 0);
      },
      onEnd: (e) => {
        "worklet";
        keyboardHeight.value = Math.max(e.height, 0);
      },
    },
    [],
  );
  const keyboardSpacerStyle = useAnimatedStyle(() => ({
    height: keyboardHeight.value,
  }));
  const flatListRef = useRef<FlatList>(null);
  // True once the current loaded conversation has been scrolled to its newest
  // message on first layout (non-inverted list starts at the top). Reset each
  // time a conversation begins loading so the next layout lands on the latest.
  const didInitialScrollRef = useRef(false);
  const initialScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const textInputRef = useRef<TextInput>(null);
  // Tracks which conversation currently has messages loaded in state, so we
  // avoid wiping + refetching on a redundant re-focus of the same chat.
  const loadedConvIdRef = useRef<string | null>(null);
  // Whether the current loaded conversation has finished its first fetch.
  // Mirrors "messages loaded" without depending on `messages.length` in the
  // focus callback (which would re-register the effect on every message).
  const messagesLoadedRef = useRef(false);

  const partner = selectedConversation?.participant;

  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      setActiveConversation(id);

      // B2 fix: don't wipe + refetch on every re-focus of the same
      // conversation (e.g. returning from a lightbox / media sheet). Only
      // reload when this is a different conversation or nothing is loaded.
      const isSameConv =
        loadedConvIdRef.current === id && messagesLoadedRef.current;

      if (!isSameConv) {
        loadedConvIdRef.current = id;
        messagesLoadedRef.current = false;
        setMessages([]);
        setHasMoreMessages(true);
        setLoading(true);
      }

      let active = true;
      const fetcMessages = async () => {
        try {
          const { data } = await api.get(
            `/api/messages/conversations/${id}/messages?limit=${PAGE_SIZE}`,
          );
          if (active && data.success) {
            setMessages(data.messages);
            setHasMoreMessages(!!data.hasMore);
            messagesLoadedRef.current = true;
          }
        } catch (error) {
          console.error("Error fetching messages:", error);
        } finally {
          if (active) {
            setLoading(false);
          }
        }
      };

      if (!isSameConv) {
        fetcMessages();
      }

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
      loadedConvIdRef.current = null;
      messagesLoadedRef.current = false;
    };
  }, [setActiveConversation]);

  // Story-reply prefill: opening a chat from a story reply carries the hosted
  // story media + an optional caption. Prefill the composer (shared preview +
  // text) so the user just hits send.
  const storyReplyAppliedRef = useRef(false);
  useEffect(() => {
    if (storyReplyAppliedRef.current) return;
    const storyMedia = params.storyMedia;
    if (storyMedia) {
      storyReplyAppliedRef.current = true;
      setMediaUrl(storyMedia);
      setMediaMime("image/jpeg");
      setMediaName("story-reply.jpg");
      setRemoteMedia(true);
      if (params.caption) setText(params.caption);
    }
  }, [params.storyMedia, params.caption]);

  // Tracks whether the user is scrolled near the newest message so we only
  // auto-scroll when a new message arrives if they were already at the bottom.
  // Non-inverted list: newest message is the last row, so "at the bottom" means
  // contentOffset.y is within ~100px of the end of the content.
  const nearBottomRef = useRef(true);

  const handleScroll = useCallback(
    (e: {
      nativeEvent: {
        contentOffset: { y: number };
        contentSize?: { height: number };
        layoutMeasurement?: { height: number };
      };
    }) => {
      const { y } = e.nativeEvent.contentOffset;
      const contentH = e.nativeEvent.contentSize?.height ?? 0;
      const layoutH = e.nativeEvent.layoutMeasurement?.height ?? 0;
      nearBottomRef.current =
        contentH === 0 || y + layoutH >= contentH - 100;
    },
    [],
  );

  // Auto-scroll to the newest message when a brand-new message is appended
  // at the end (new incoming / just-sent). Older-message pagination prepends at
  // the head and must NOT trigger a jump to the newest.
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
      // Only auto-scroll when the user is already near the newest message,
      // otherwise they're reading older history and a new message shouldn't
      // yank them.
      if (nearBottomRef.current) {
        const timer = setTimeout(() => {
          flatListRef.current?.scrollToEnd({ animated: true });
        }, 50);
        return () => clearTimeout(timer);
      }
    }
  }, [messages]);

  // Reset the initial-scroll flag whenever a conversation begins loading so the
  // next layout scrolls to its (newest) last message.
  useEffect(() => {
    if (loading) {
      didInitialScrollRef.current = false;
      if (initialScrollTimerRef.current) {
        clearTimeout(initialScrollTimerRef.current);
        initialScrollTimerRef.current = null;
      }
    }
  }, [loading]);

  // On the first layout of a loaded conversation, jump to the newest message at
  // the bottom (non-inverted list renders oldest-first from the top). The list
  // renders rows in batches, so we re-scroll on each content-size change during
  // a short settling window — otherwise the viewport gets pinned to the oldest
  // message (message[0]) and the user has to scroll down manually.
  const handleContentSizeChange = useCallback(() => {
    if (!didInitialScrollRef.current) {
      if (initialScrollTimerRef.current) {
        clearTimeout(initialScrollTimerRef.current);
      }
      initialScrollTimerRef.current = setTimeout(() => {
        didInitialScrollRef.current = true;
      }, 300);
      requestAnimationFrame(() => {
        flatListRef.current?.scrollToEnd({ animated: false });
      });
    }
  }, []);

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
          if (older.length === 0) {
            setHasMoreMessages(false);
          }
          return [...older, ...prev];
        });
        if (data.hasMore === false) {
          setHasMoreMessages(false);
        } else {
          setHasMoreMessages(!!data.hasMore);
        }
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
        if (remoteMedia) {
          // Story-reply forwarding: send the already-hosted Cloudinary URL so
          // the server reuses it instead of re-uploading.
          formData.append("mediaUrl", mediaUrl);
          formData.append("mediaType", mediaMime.startsWith("video") ? "video" : "image");
        } else {
          formData.append("file", {
            uri: mediaUrl,
            type: mediaMime,
            name: mediaName,
          } as any);
        }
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
        setRemoteMedia(false);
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
  const openOptions = useCallback((msg: Message, rect: RowRect) => {
    if (msg.deleted) return;
    textInputRef.current?.blur();
    setOptionsRect({ ...rect });
    setOptionsMsg(msg);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  // Single tap -> anchored quick-emoji bar. Deleted messages have nothing to
  // react to.
  const openEmoji = useCallback((msg: Message, rect: RowRect) => {
    if (msg.deleted) return;
    textInputRef.current?.blur();
    setEmojiRect({ ...rect });
    setEmojiMsg(msg);
    Haptics.selectionAsync();
  }, []);

  // Opens the full reactions detail sheet.
  const openReactions = useCallback((msg: Message) => {
    textInputRef.current?.blur();
    Haptics.selectionAsync();
    setReactionMsg(msg);
  }, []);

  // Tapping a reply jumps the list to the original message and flashes a
  // highlight on it (Telegram-style). Handles rows that aren't rendered yet
  // via scrollToIndex's onScrollToIndexFailed fallback.
  const scrollToMessage = useCallback(
    (messageId: string) => {
      const index = messages.findIndex((m) => m._id === messageId);
      if (index === -1) return; // not in the loaded window
      setHighlightedMsgId(messageId);
      setTimeout(() => setHighlightedMsgId((cur) => (cur === messageId ? null : cur)), 1600);
      try {
        flatListRef.current?.scrollToIndex({ index, animated: true, viewPosition: 0.5 });
      } catch {
        // Row may not be mounted; fallback below handles it.
      }
    },
    [messages],
  );

  const onScrollToIndexFailed = useCallback(
    (info: { index: number; highestMeasuredFrameIndex: number; averageItemLength: number }) => {
      const offset = info.index * info.averageItemLength;
      flatListRef.current?.scrollToOffset({ offset, animated: true });
      // After the offset jump, try again once content is laid out.
      setTimeout(() => {
        flatListRef.current?.scrollToIndex({
          index: info.index,
          animated: true,
          viewPosition: 0.5,
        });
      }, 50);
    },
    [],
  );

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
          highlighted={highlightedMsgId === msg._id}
          onToggleReaction={handleToggleReaction}
          onOpenOptions={openOptions}
          onOpenEmoji={openEmoji}
          onShowAllReactions={openReactions}
          onPressReply={scrollToMessage}
        />
      );
    },
    [
      userId,
      messages,
      highlightedMsgId,
      handleToggleReaction,
      openOptions,
      openEmoji,
      openReactions,
      scrollToMessage,
    ],
  );

  if (!selectedConversation) {
    return (
      <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
        <Pressable onPress={() => router.back()}>
          <Ionicons name="chevron-back" size={24} color={Colors.onSurface} />
        </Pressable>
        <View style={styles.emptyState}>
          <EmptyState
            icon="chatbubble-ellipses-outline"
            title="No conversation selected"
            subtitle="Select a conversation from the Messages tab to start messaging."
          />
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

        <Pressable
          onPress={() =>
            router.push({
              pathname: "/profile/[id]",
              params: {
                id: partner!._id,
                name: headerName,
                avatar: headerAvatar ?? "",
                handle: partner!.handle ?? "",
              },
            })
          }
          onLongPress={() => {
            if (headerAvatar) {
              textInputRef.current?.blur();
              setViewImage(headerAvatar);
            }
          }}
        >
          <Avatar
            name={headerName}
            src={headerAvatar}
            size={38}
            online={partner?.isOnline}
          />
        </Pressable>
        <Pressable
          onPress={() =>
            router.push({
              pathname: "/profile/[id]",
              params: {
                id: partner!._id,
                name: headerName,
                avatar: headerAvatar ?? "",
                handle: partner!.handle ?? "",
              },
            })
          }
          style={styles.headerInfo}
        >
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
        </Pressable>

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
      <View style={styles.kav}>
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
              minIndexForVisible: 1,
              autoscrollToTopThreshold: 100,
            }}
            ListHeaderComponent={
              loadingOlder ? (
                <View style={styles.loadingFooter}>
                  <ActivityIndicator size="small" color={Colors.primary} />
                </View>
              ) : null
            }
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <EmptyState
                  icon="chatbubbles-outline"
                  title="No messages yet"
                  subtitle={`Say hello to ${headerName} to begin the conversation.`}
                />
              </View>
            }
            onContentSizeChange={handleContentSizeChange}
            renderItem={renderItem}
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            updateCellsBatchingPeriod={50}
            windowSize={7}
            onScroll={handleScroll}
            scrollEventThrottle={32}
            onScrollToIndexFailed={onScrollToIndexFailed}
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
        <View
          style={[styles.inputBar, { paddingBottom: Math.max(insets.bottom, 10) }]}
        >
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
        <Animated.View style={keyboardSpacerStyle} />
      </View>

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
        optionsRect &&
        (() => {
          const actions: ContextActionItem[] = [
            {
              icon: "arrow-undo-outline",
              label: "Reply",
              onPress: () => {
                setOptionsMsg(null);
                setOptionsRect(null);
                setReplyToMessage(optionsMsg);
              },
            },
            ...(optionsMsg.text
              ? [
                  {
                    icon: "copy-outline" as const,
                    label: "Copy",
                    onPress: () => {
                      Clipboard.setStringAsync(optionsMsg.text ?? "");
                      setOptionsMsg(null);
                      setOptionsRect(null);
                    },
                  },
                ]
              : []),
            ...(optionsMsg.sender === auth.user?._id && !optionsMsg.deleted
              ? [
                  {
                    icon: "create-outline" as const,
                    label: "Edit",
                    onPress: () => {
                      setOptionsMsg(null);
                      setOptionsRect(null);
                      handleEditMessage(optionsMsg);
                    },
                  },
                ]
              : []),
            ...(optionsMsg.sender === auth.user?._id && !optionsMsg.deleted
              ? [
                  {
                    icon: "trash-outline" as const,
                    label: "Delete",
                    color: Colors.error,
                    onPress: () => {
                      setOptionsMsg(null);
                      setOptionsRect(null);
                      handleDeleteMessage(optionsMsg);
                    },
                  },
                ]
              : []),
          ];
          return (
            <ContextActionOverlay
              anchorRect={optionsRect}
              quickEmojis={CHAT_EMOJIS.slice(0, 5)}
              actions={actions}
              theme={{ destructiveColor: Colors.error }}
              onSelectEmoji={(emoji) => {
                handleToggleReaction(optionsMsg, emoji);
                setOptionsMsg(null);
                setOptionsRect(null);
              }}
              onExpandEmoji={() => {
                setOptionsMsg(null);
                setOptionsRect(null);
                setEmojiTarget(optionsMsg);
              }}
              onClose={() => {
                setOptionsMsg(null);
                setOptionsRect(null);
              }}
            />
          );
        })()}

      {emojiMsg &&
        emojiRect && (
          <ContextActionOverlay
            anchorRect={emojiRect}
            quickEmojis={CHAT_EMOJIS.slice(0, 5)}
            emojiOnly
            theme={{ destructiveColor: Colors.error }}
            onSelectEmoji={(emoji) => {
              handleToggleReaction(emojiMsg, emoji);
              setEmojiMsg(null);
              setEmojiRect(null);
            }}
            onExpandEmoji={() => {
              setEmojiMsg(null);
              setEmojiRect(null);
              setEmojiTarget(emojiMsg);
            }}
            onClose={() => {
              setEmojiMsg(null);
              setEmojiRect(null);
            }}
          />
        )}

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

      {viewImage && (
        <Lightbox uri={viewImage} onClose={() => setViewImage(null)} />
      )}
    </SafeAreaView>
  );
}
