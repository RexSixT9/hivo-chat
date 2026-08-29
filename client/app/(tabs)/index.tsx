import {
  View,
  Text,
  TextInput,
  Pressable,
  ActivityIndicator,
  FlatList,
} from "react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Conversation, UserStory } from "@/types";
import { useFocusEffect, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "@/assets/styles/MessagesScreen.styles";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import StoriesBar from "@/components/StoriesBar";
import StoryViewer from "@/components/StoryViewer";
import ConvoItem from "@/components/ConvoItem";
import { api, useAppContext } from "@/context/AppContext";

export default function MessagesScreen() {
  const [search, setSearch] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [selectedStory, setSelectedStory] = useState<UserStory | null>(null);

  const {
    setSelectedConversation,
    conversations,
    setConversations,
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

  const openConversation = (convo: Conversation) => {
    setSelectedConversation(convo);
    router.push(`/chat/${convo._id}`);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Conversations</Text>
        <View style={styles.headerRight}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{conversations.length}</Text>
          </View>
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
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch("")}>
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
          onClose={() => setSelectedStory(null)}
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
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => (
            <ConvoItem
              convo={item}
              onPress={() => openConversation(item)}
              selected={false}
            />
          )}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons
                name="chatbubble-ellipses-outline"
                size={44}
                color={Colors.outlineVariant}
              />
              <Text style={styles.emptyTitle}>No conversations found.</Text>
              <Text style={styles.emptySubtitle}>
                Start a new conversation by searching for users or creating a
                new chat.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}
