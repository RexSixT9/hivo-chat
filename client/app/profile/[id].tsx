import { View, Text, Pressable, ActivityIndicator, Alert, ScrollView } from "react-native";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "@/assets/styles/UserProfile.styles";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import Avatar from "@/components/Avatar";
import EmptyState from "@/components/EmptyState";
import { LinearGradient } from "expo-linear-gradient";
import { api, useAppContext } from "@/context/AppContext";
import { formatTime } from "@/utils/formatTime";

export default function UserProfileScreen() {
  const { id, name, avatar, handle } = useLocalSearchParams<{
    id: string;
    name?: string;
    avatar?: string;
    handle?: string;
  }>();
  const router = useRouter();
  const { auth, users, selectedConversation, setSelectedConversation, getOrCreateConversation } =
    useAppContext();

  // Instant render from anything the chat screen already gave us, then hydrate
  // authoritative details (bio, join date, presence) from the server.
  const cached = useMemo(() => {
    if (selectedConversation?.participant?._id === id) {
      return selectedConversation.participant;
    }
    return users.find((u) => u._id === id);
  }, [id, selectedConversation, users]);

  const [user, setUser] = useState(cached ?? null);
  const [loading, setLoading] = useState<boolean>(!cached);
  const [missing, setMissing] = useState<boolean>(false);
  const [messaging, setMessaging] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setMissing(false);
    setLoading(true);
    (async () => {
      try {
        const { data } = await api.get<{ success: boolean; user: typeof user }>(
          `/api/users/${id}`,
        );
        if (active && data.success) {
          setUser(data.user);
        }
      } catch {
        if (active) {
          setUser(null);
          setMissing(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  const nameStr = name || user?.name || cached?.name || "User";
  const handleStr = handle || user?.handle || cached?.handle || "";
  const avatarStr = avatar || user?.avatar || cached?.avatar;
  const bio = user?.bio || cached?.bio || "";
  const isOnline = user?.isOnline ?? cached?.isOnline ?? false;
  const lastSeen = user?.lastSeen || cached?.lastSeen;
  const createdAt = user?.createdAt || cached?.createdAt;

  const joinedDate = useMemo(() => {
    if (!createdAt) return "";
    const date = new Date(createdAt);
    if (!Number.isFinite(date.getTime())) return "";
    return date.toLocaleDateString([], {
      month: "long",
      year: "numeric",
    });
  }, [createdAt]);

  const statusLabel = isOnline
    ? "Online"
    : lastSeen
      ? `Last seen ${formatTime(lastSeen)}`
      : "Offline";

  const openConversation = useCallback(async () => {
    if (!id || messaging) return;
    setMessaging(true);
    try {
      const conv = await getOrCreateConversation(id);
      if (conv?._id) {
        setSelectedConversation(conv);
        router.push(`/chat/${conv._id}`);
      } else {
        Alert.alert("Error", "Failed to open the conversation. Please try again.");
      }
    } catch (error) {
      console.error("Error opening conversation:", error);
      Alert.alert("Error", "Failed to open the conversation. Please try again.");
    } finally {
      setMessaging(false);
    }
  }, [id, messaging, getOrCreateConversation, setSelectedConversation, router]);

  const isSelf = id === auth.user?._id;

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
          <Ionicons name="chevron-back" size={24} color={Colors.onSurface} />
        </Pressable>
        <Text style={styles.title}>Profile</Text>
      </View>

      {loading && !cached ? (
        <View style={styles.stateWrap}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : missing ? (
        <View style={styles.stateWrap}>
          <EmptyState
            icon="person-outline"
            title="User not found"
            subtitle="This user could not be found. They may have removed their account."
          />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll}>
          {/* Hero */}
          <View style={styles.hero}>
            <Avatar name={nameStr} src={avatarStr} size={100} online={isOnline} />
            <Text style={styles.userName}>{nameStr}</Text>
            {handleStr ? <Text style={styles.userHandle}>@{handleStr}</Text> : null}
            {bio ? <Text style={styles.userBio}>{bio}</Text> : null}
          </View>

          {/* Info */}
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <View style={styles.infoIcon}>
                <Ionicons name="at-outline" size={18} color={Colors.onSurfaceVariant} />
              </View>
              <View style={styles.infoTextCol}>
                <Text style={styles.infoLabel}>HANDLE</Text>
                <Text style={[styles.infoValue, styles.infoValuePrimary]}>
                  @{handleStr || nameStr}
                </Text>
              </View>
            </View>

            <View style={styles.infoRow}>
              <View style={styles.infoIcon}>
                <Ionicons
                  name={isOnline ? "radio-button-on" : "time-outline"}
                  size={18}
                  color={isOnline ? Colors.online : Colors.onSurfaceVariant}
                />
              </View>
              <View style={styles.infoTextCol}>
                <Text style={styles.infoLabel}>STATUS</Text>
                <Text style={[styles.infoValue, isOnline && styles.infoValueOnline]}>
                  {statusLabel}
                </Text>
              </View>
            </View>

            {joinedDate ? (
              <View style={[styles.infoRow, styles.infoRowLast]}>
                <View style={styles.infoIcon}>
                  <Ionicons
                    name="calendar-outline"
                    size={18}
                    color={Colors.onSurfaceVariant}
                  />
                </View>
                <View style={styles.infoTextCol}>
                  <Text style={styles.infoLabel}>JOINED</Text>
                  <Text style={styles.infoValue}>{joinedDate}</Text>
                </View>
              </View>
            ) : null}
          </View>

          {/* Action */}
          {!isSelf && (
            <Pressable
              style={styles.messageWrap}
              onPress={openConversation}
              disabled={messaging || loading}
            >
              <LinearGradient
                colors={[Colors.primary, Colors.primaryContainer]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.messageBtn}
              >
                {messaging ? (
                  <ActivityIndicator size="small" color={Colors.onPrimary} />
                ) : (
                  <>
                    <Ionicons name="chatbubble-ellipses-outline" size={18} color={Colors.onPrimary} />
                    <Text style={styles.messageBtnText}>Message</Text>
                  </>
                )}
              </LinearGradient>
            </Pressable>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}