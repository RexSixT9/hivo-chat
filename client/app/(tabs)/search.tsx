import {
  View,
  Text,
  Pressable,
  TextInput,
  ActivityIndicator,
  FlatList,
  Alert,
} from "react-native";
import React, { useEffect, useState } from "react";
import type { Conversation, User as IUser } from "@/types";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "@/assets/styles/SearchScreen.styles";
import { Colors } from "@/constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import Avatar from "@/components/Avatar";
import { api, useAppContext } from "@/context/AppContext";

export default function Search() {
  const [search, setSearch] = useState<string>("");
  const [users, setUsers] = useState<IUser[]>([]);
  const [loading, setLoading] = useState<boolean>(false);

  const router = useRouter();

  const { setConversations, setSelectedConversation } = useAppContext();

  const fetchUsers = async () => {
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
      setLoading(false);
    } catch (error: any) {
      console.error("Error fetching users:", error);
      setTimeout(fetchUsers, 2000);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(fetchUsers, 500);
    return () => clearTimeout(timer);
  }, [search]);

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
                <Text style={styles.userEmail} numberOfLines={1}>
                  {user.email}
                </Text>
              </View>
            </Pressable>
          )}
          ListEmptyComponent={() => (
            <Text style={styles.empty}>
              {search ? "No users found." : "Start typing to search for users."}
            </Text>
          )}
        />
      )}
    </SafeAreaView>
  );
}
