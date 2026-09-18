import {
  View,
  Text,
  TextInput,
  Pressable,
  ActivityIndicator,
  FlatList,
  RefreshControl,
  Alert,
} from "react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Conversation, UserStory } from "@/types";
import { useFocusEffect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "@/assets/styles/MessagesScreen.styles";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import StoriesBar from "@/components/StoriesBar";
import StoryViewer from "@/components/StoryViewer";
import ConvoItem from "@/components/ConvoItem";
import BrandMark from "@/components/BrandMark";
import EmptyState from "@/components/EmptyState";
import { api, useAppContext } from "@/context/AppContext";

export default function MessagesScreen() {
  const [search, setSearch] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [selectedStory, setSelectedStory] = useState<UserStory | null>(null);

  const {
    auth,
    setSelectedConversation,
    conversations,
    setConversations,
    deleteConversation,
    fetchStories,
  } = useAppContext();

  const router = useRouter();
  const retryRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchConversations = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const { data } = await api.get<{
          success: boolean;
          conversations: Conversation[];
        }>("/api/messages/conversations");
        if (data.success) {
          setConversations(data.conversations);
        }
        retryRef.current = 0;
        if (!silent) setLoading(false);
      } catch (error) {
        console.error("Error fetching conversations:", error);
        // Retry a few times with backoff, then give up rather than looping forever.
        if (mountedRef.current && retryRef.current < 3) {
          retryRef.current += 1;
          setTimeout(() => fetchConversations(silent), 2000 * retryRef.current);
        } else if (!silent) {
          setLoading(false);
        }
      }
    },
    [setConversations],
  );

  // First focus: full load with spinner. Subsequent focuses (e.g. returning
  // from a chat) reconcile silently so the list never flickers.
  const firstFocusRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!firstFocusRef.current) {
        firstFocusRef.current = true;
        fetchConversations();
      } else {
        fetchConversations(true);
      }
    }, [fetchConversations]),
  );

  const lowerSearch = search.toLowerCase();
  const filtered = search
    ? conversations.filter((convo) => {
        const name = convo.participant?.name?.toLowerCase() || "";
        const handle = convo.participant?.handle?.toLowerCase() || "";
        return name.includes(lowerSearch) || handle.includes(lowerSearch);
      })
    : conversations;

  const openConversation = useCallback(
    (convo: Conversation) => {
      setSelectedConversation(convo);
      router.push(`/chat/${convo._id}`);
    },
    [setSelectedConversation, router],
  );

  const confirmDelete = useCallback(
    (convo: Conversation) => {
      const peer = convo.participant?.name || "this conversation";
      Alert.alert(
        "Delete Conversation",
        `Delete ${peer}? This action cannot be undone.`,
        [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: async () => {
              const ok = await deleteConversation(convo._id);
              if (!ok) {
                Alert.alert(
                  "Error",
                  "Failed to delete the conversation. Please try again.",
                );
              }
            },
          },
        ],
      );
    },
    [deleteConversation],
  );

  // Number of conversations with an unread message from the other person.
  const unreadCount = useMemo(() => {
    const me = auth.user?._id;
    if (!me) return 0;
    return conversations.filter(
      (c) =>
        !!c.lastMessage &&
        !c.lastMessage.deleted &&
        c.lastMessage.sender !== me &&
        !c.lastMessage.read,
    ).length;
  }, [conversations, auth.user?._id]);

  const closeStoryViewer = useCallback(() => {
    setSelectedStory(null);
    // Re-sync the story rail with the server's authoritative "seen" state so
    // a ring clears deterministically after a viewing session (the in-memory
    // markStorySeen update can be lost if it failed or raced a fetch).
    fetchStories();
  }, [fetchStories]);

  const renderItem = useCallback(
    ({ item }: { item: Conversation }) => (
      <ConvoItem
        convo={item}
        onPress={openConversation}
        onLongPress={confirmDelete}
        selected={false}
      />
    ),
    [openConversation, confirmDelete],
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    fetchConversations(true).finally(() => setRefreshing(false));
  }, [fetchConversations]);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <BrandMark size={30} />
          <Text style={styles.title}>Conversations</Text>
        </View>
        <View style={styles.headerRight}>
          {unreadCount > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                {unreadCount > 99 ? "99+" : unreadCount}
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Search Bar */}
      <View style={styles.searchRow}>
        <Ionicons name="search" size={16} color={Colors.outlineVariant} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search conversations..."
          placeholderTextColor={Colors.outlineVariant}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch("")} hitSlop={8}>
            <Ionicons
              name="close-circle"
              size={16}
              color={Colors.outlineVariant}
            />
          </Pressable>
        )}
      </View>

      {/* Stories */}
      <StoriesBar onViewStory={(us) => setSelectedStory(us)} />
      {selectedStory && (
        <StoryViewer
          userStory={selectedStory}
          onClose={closeStoryViewer}
        />
      )}

      {/* Divider */}
      <View style={styles.divider} />

      {/* Conversations List */}
      {loading ? (
        <ActivityIndicator
          size="large"
          color={Colors.primary}
          style={{ marginTop: 40 }}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item._id}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          initialNumToRender={10}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
          renderItem={renderItem}
          ListEmptyComponent={
            <View style={styles.empty}>
              {search ? (
                <EmptyState
                  icon="search-outline"
                  title="No conversations match your search."
                  subtitle="Try a different name or handle."
                />
              ) : (
                <EmptyState
                  icon="chatbubble-ellipses-outline"
                  title="No conversations found"
                  subtitle="Start a new conversation by searching for users or creating a new chat."
                  actionLabel="Find people"
                  onAction={() => router.push("/(tabs)/search")}
                />
              )}
            </View>
          }
        />
      )}

      {/* New chat FAB */}
      <Pressable
        style={styles.fab}
        onPress={() => router.push("/(tabs)/search")}
        accessibilityLabel="Start a new chat"
      >
        <Ionicons name="add" size={28} color={Colors.onPrimary} />
      </Pressable>
    </SafeAreaView>
  );
}
