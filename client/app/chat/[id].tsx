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
} from "react-native";
import React, { useEffect, useRef, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "@/assets/styles/ChatScreen.styles";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import { formatTime } from "@/utils/formatTime";
import Avatar from "@/components/Avatar";
import Bubble from "@/components/Bubble";
import * as ImagePicker from "expo-image-picker";
import { LinearGradient } from "expo-linear-gradient";
import { api, useAppContext } from "@/context/AppContext";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Message } from "@/types";

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  let {
    auth,
    messages,
    users,
    selectedConversation,
    typingUsers,
    setConversations,
    setSelectedConversation,
    setMessages,
    sendWsEvent,
  } = useAppContext();

  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [mediaMime, setMediaMime] = useState<string>("image/jpeg");
  const [mediaName, setMediaName] = useState<string>("media.jpg");

  const flatListRef = useRef<FlatList>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const partner = selectedConversation?.participant;

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    const fetcMessages = async () => {
      api
        .get(`/api/messages/conversations/${id}/messages`)
        .then(({ data }) => {
          if (data.success) {
            setMessages(data.messages);
            setLoading(false);
          }
        })
        .catch(() => {
          setTimeout(fetcMessages, 2000);
        });
    };
    fetcMessages();
  }, []);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => {
        flatListRef.current?.scrollToEnd({ animated: true });
      }, 100);
    }
  }, [messages]);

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
              `/api/messages/conversations/${selectedConversation?._id}`,
            );
            if (data.success) {
              setConversations((prev) =>
                prev.filter((c) => c._id !== selectedConversation?._id),
              );
              setSelectedConversation(null);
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
      setMediaUrl(asset.uri);
      setMediaMime(asset.mimeType || "image/jpeg");
      setMediaName(
        asset.fileName ||
          (asset.mimeType?.startsWith("image") ? "photo.jpg" : "video.mp4"),
      );
    }
  };

  const handleTyping = (input: string) => {
    setText(input);
    const target = { receiverId: partner?._id };
    if (!target.receiverId) return;
    sendWsEvent({ type: "typing", isTyping: true, ...target });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      sendWsEvent({ type: "typing", isTyping: false, ...target });
    }, 1500);
  };

  const sendMessage = async () => {
    if ((!text.trim() && !mediaUrl) || !selectedConversation) return;
    setSending(true);
    try {
      const formData = new FormData();
      formData.append("receiverId", partner!._id);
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
        const target = { receiverId: partner!._id };
        sendWsEvent({ type: "message", payload: data.message, ...target });
        setText("");
        setMediaUrl(null);
      }
    } catch (error: any) {
      Alert.alert(
        "Error",
        error.response?.data?.message || "Failed to send the message.",
      );
    } finally {
      setLoading(false);
    }
  };

  const typingEntries = Object.entries(typingUsers).filter(
    ([userId, isTyping]) => {
      if (!isTyping || userId === auth.user?._id) return false;
      return true;
    },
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
            style={styles.backBtn}
            onPress={() =>
              router.push(`/chat/${selectedConversation._id}/call`)
            }
          >
            <Ionicons
              name="call-outline"
              size={20}
              color={Colors.onSurfaceVariant}
            />
          </Pressable>
          <Pressable
            onPress={() =>
              router.push(`/chat/${selectedConversation._id}/video`)
            }
            style={styles.backBtn}
          >
            <Ionicons
              name="videocam-outline"
              size={20}
              color={Colors.onSurfaceVariant}
            />
          </Pressable>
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
            keyExtractor={(item) => item._id}
            contentContainerStyle={styles.messageList}
            renderItem={({ item: msg, index }) => {
              const isMine = msg.sender === auth.user?._id;
              const prev = messages[index - 1];
              const showGap = !prev || prev.sender !== msg.sender;
              return (
                <View style={showGap && index > 0 ? { marginTop: 10 } : {}}>
                  <Bubble msg={msg} isMine={isMine} />
                </View>
              );
            }}
            onContentSizeChange={() =>
              flatListRef.current?.scrollToEnd({ animated: false })
            }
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
              placeholder="Message..."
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
                  <Ionicons name="send" size={16} color="#fff" />
                )}
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
