import {
  View,
  Text,
  Pressable,
  TextInput,
  ActivityIndicator,
  FlatList,
  Alert,
} from "react-native";
import React, { useCallback, useEffect, useRef, useState } from "react";
import type { Conversation, User as IUser } from "@/types";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "@/assets/styles/SearchScreen.styles";
import { Colors } from "@/constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import Avatar from "@/components/Avatar";
import EmptyState from "@/components/EmptyState";
import { api, useAppContext } from "@/context/AppContext";

export default function Search() {
  const [search, setSearch] = useState<string>("");
  const [users, setUsers] = useState<IUser[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  const router = useRouter();
  const retryRef = useRef(0);
  const mountedRef = useRef(true);

  const { setConversations, setSelectedConversation } = useAppContext();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const endpoint = search
        ? `/api/users/search?query=${encodeURIComponent(search)}`
        : "/api/users";
      const { data } = await api.get<{ success: boolean; users: IUser[] }>(
        endpoint,
      );
      if (data.success) {
        setUsers(data.users);
      }
      retryRef.current = 0;
      setLoading(false);
    } catch (error: any) {
      console.error("Error fetching users:", error);
      // Retry a few times with backoff, then give up rather than looping forever.
      if (mountedRef.current && retryRef.current < 3) {
        retryRef.current += 1;
        setTimeout(fetchUsers, 2000 * retryRef.current);
      } else {
        setLoading(false);
      }
    }
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(fetchUsers, 500);
    return () => clearTimeout(timer);
  }, [fetchUsers]);

  const startChat = async (user: IUser) => {
    try {
      const { data } = await api.get<{
        success: boolean;
        conversation: Conversation;
      }>(`/api/messages/conversations/with/${user._id}`);
      if (data.success) {
        setSelectedConversation(data.conversation);
      }
      setConversations((prev) =>
        prev.some((c) => c._id === data.conversation._id)
          ? prev
          : [...prev, data.conversation],
      );
      router.push(`/chat/${data.conversation._id}`);
    } catch (error) {
      console.error("Error starting chat:", error);
      Alert.alert("Error", "Failed to start chat. Please try again later.");
    }
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Search</Text>
      </View>

      {/* Search Bar */}
      <View style={styles.searchRow}>
        <Ionicons name="search" size={16} color={Colors.outlineVariant} />
        <TextInput
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="Search users..."
          placeholderTextColor={Colors.outlineVariant}
          autoCapitalize="none"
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

      {/* User List */}
      {loading ? (
        <ActivityIndicator
          size="large"
          color={Colors.primary}
          style={{ marginTop: 40 }}
        />
      ) : (
        <FlatList
          data={users}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.list}
          renderItem={({ item: user }) => (
            <Pressable style={styles.userRow} onPress={() => startChat(user)}>
              <Avatar
                name={user.name}
                src={user.avatar}
                size={44}
                online={user.isOnline}
              />
              <View style={styles.userInfo}>
                <View style={styles.nameRow}>
                  <Text style={styles.userName}>{user.name}</Text>
                  <Text style={styles.userHandle}>@{user.handle}</Text>
                </View>
                {user.bio ? (
                  <Text style={styles.userBio} numberOfLines={1}>
                    {user.bio}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          )}
ListEmptyComponent={() => (
            <View style={styles.empty}>
              {search ? (
                <EmptyState
                  icon="search-outline"
                  title="No users found"
                  subtitle="Try a different name or handle."
                />
              ) : (
                <EmptyState
                  icon="person-outline"
                  title="Search Hivo"
                  subtitle="Start typing to find friends and start chatting."
                />
              )}
            </View>
          )}
        />
      )}
    </SafeAreaView>
  );
}
