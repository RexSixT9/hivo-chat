import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  FlatList,
  BackHandler,
} from "react-native";
import React, { useEffect, useMemo, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import Avatar from "./Avatar";
import { User } from "@/types";

interface ReactionsSheetProps {
  reactions: Record<string, string[]>;
  myUserId: string;
  users: User[];
  partner?: User | null;
  onToggleReaction: (emoji: string) => void;
  onClose: () => void;
}

// WhatsApp/Telegram-style "who reacted" popup. A centered card listing every
// reaction as a tappable emoji tab (tapping toggles YOUR reaction too) plus
// the people behind each one. Simple fade, no slide/bounce. Backdrop dismisses.
export default function ReactionsSheet({
  reactions,
  myUserId,
  users,
  partner,
  onToggleReaction,
  onClose,
}: ReactionsSheetProps) {
  const [selectedEmoji, setSelectedEmoji] = useState<string | null>(null);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const entries = useMemo(
    () =>
      Object.entries(reactions).sort((a, b) => b[1].length - a[1].length),
    [reactions],
  );

  const reactorIds = useMemo(() => {
    if (selectedEmoji) {
      return reactions[selectedEmoji] ?? [];
    }
    const seen = new Set<string>();
    entries.forEach(([, ids]) =>
      ids.forEach((id) => seen.add(id)),
    );
    return Array.from(seen);
  }, [selectedEmoji, reactions, entries]);

  // O(1) user lookup instead of a linear scan per row.
  const userMap = useMemo(() => {
    const map = new Map<string, User>();
    users.forEach((u) => map.set(u._id, u));
    if (partner) map.set(partner._id, partner);
    return map;
  }, [users, partner]);

  const resolveUser = (id: string): User | null => {
    if (id === myUserId) {
      return {
        _id: id,
        name: "You",
        handle: "",
        avatar: "",
        isOnline: true,
        lastSeen: "",
      };
    }
    return userMap.get(id) ?? null;
  };

  const renderTab = (emoji: string, count: number) => {
    const selected = selectedEmoji === emoji;
    return (
      <Pressable
        key={emoji}
        style={[
          styles.tab,
          selected && styles.tabSelected,
        ]}
        onPress={() => {
          setSelectedEmoji(selected ? null : emoji);
          onToggleReaction(emoji);
        }}
      >
        <Text style={styles.tabEmoji}>{emoji}</Text>
        <Text
          style={[styles.tabCount, selected && styles.tabCountSelected]}
        >
          {count}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <Animated.View
        entering={FadeIn.duration(120)}
        exiting={FadeOut.duration(120)}
        style={StyleSheet.absoluteFill}
      >
        <Pressable style={styles.backdrop} onPress={onClose} />
      </Animated.View>

      <Animated.View
        entering={FadeIn.duration(120)}
        exiting={FadeOut.duration(120)}
        style={styles.sheet}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Reactions</Text>
          <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
            <Ionicons
              name="close"
              size={20}
              color={Colors.onSurfaceVariant}
            />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabRow}
        >
          <Pressable
            key="all"
            style={[
              styles.tab,
              selectedEmoji === null && styles.tabSelected,
            ]}
            onPress={() => setSelectedEmoji(null)}
          >
            <Ionicons
              name="add"
              size={15}
              color={
                selectedEmoji === null ? Colors.onPrimary : Colors.primary
              }
            />
            <Text
              style={[
                styles.tabCount,
                selectedEmoji === null && styles.tabCountSelected,
              ]}
            >
              {reactorIds.length}
            </Text>
          </Pressable>
          {entries.map(([emoji, ids]) => renderTab(emoji, ids.length))}
        </ScrollView>

        <FlatList
          data={reactorIds}
          keyExtractor={(id) => id}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const user = resolveUser(item);
            const name = user?.name ?? item;
            return (
              <View style={styles.userRow}>
                <Avatar name={name} src={user?.avatar} size={32} />
                <Text style={styles.userName} numberOfLines={1}>
                  {name}
                </Text>
              </View>
            );
          }}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No reactions yet</Text>
          }
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "center",
    alignItems: "center",
    zIndex: 20,
    elevation: 20,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sheet: {
    width: "82%",
    maxWidth: 380,
    maxHeight: "70%",
    backgroundColor: "#ffffff",
    borderRadius: 18,
    overflow: "hidden",
    boxShadow: "0px 6px 30px rgba(0,0,0,0.25)",
    elevation: 18,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 6,
  },
  title: {
    fontSize: 16,
    fontWeight: "600",
    color: Colors.onSurface,
  },
  closeBtn: {
    padding: 4,
  },
  tabRow: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 8,
  },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: Colors.surfaceLow,
  },
  tabSelected: {
    backgroundColor: Colors.primary,
  },
  tabEmoji: {
    fontSize: 16,
  },
  tabCount: {
    fontSize: 13,
    fontWeight: "600",
    color: Colors.onSurfaceVariant,
  },
  tabCountSelected: {
    color: Colors.onPrimary,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.surfaceHigh,
  },
  userName: {
    fontSize: 15,
    color: Colors.onSurface,
    flex: 1,
  },
  emptyText: {
    textAlign: "center",
    paddingVertical: 16,
    color: Colors.onSurfaceVariant,
  },
});
