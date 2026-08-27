import {
  View,
  Text,
  TextInput,
  Pressable,
  ActivityIndicator,
  FlatList,
} from "react-native";
import { useEffect, useState } from "react";
import { Conversation, UserStory } from "@/types";
import { useRouter } from "expo-router";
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
    selectedConversation,
    conversations,
    setConversations,
  } = useAppContext();

  const router = useRouter();

  const fetchConversations = async () => {
    setLoading(true);
    try {
      await api
        .get<{ success: boolean; conversations: Conversation[] }>(
          "/api/messages/conversations",
        )
        .then(({ data }) => {
          if (data.success) {
            setConversations(data.conversations);
          }
          setLoading(false);
        })
        .catch(() => {
          setTimeout(fetchConversations, 2000);
        });
    } catch (error) {
      console.error("Error fetching conversations:", error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConversations();
  }, []);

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
