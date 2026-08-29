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
        entering={FadeIn.duration(140)}
        exiting={FadeOut.duration(120)}
        style={styles.sheet}
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Reactions</Text>
            <Text style={styles.subtitle}>
              {entries.length} emoji · {reactorIds.length} people
            </Text>
          </View>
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
              name="people"
              size={14}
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
                <Avatar
                  name={name}
                  src={user?.avatar}
                  size={36}
                  online={user?.isOnline}
                />
                <View style={styles.userInfo}>
                  <Text style={styles.userName} numberOfLines={1}>
                    {name}
                  </Text>
                  {!user?.isOnline && (
                    <Text style={styles.userHandle} numberOfLines={1}>
                      @{user?.handle || "user"}
                    </Text>
                  )}
                </View>
                <Text style={styles.youBadge}>
                  {item === myUserId ? "You" : ""}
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
    maxHeight: "72%",
    backgroundColor: Colors.surfaceLowest,
    borderRadius: 20,
    overflow: "hidden",
    boxShadow: "0px 8px 32px rgba(0,0,0,0.22)",
    elevation: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.surfaceHigh,
  },
  title: {
    fontSize: 17,
    fontWeight: "700",
    color: Colors.onSurface,
  },
  subtitle: {
    fontSize: 12,
    color: Colors.onSurfaceVariant,
    marginTop: 1,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 18,
    backgroundColor: Colors.surfaceLow,
  },
  tabRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: Colors.surfaceLow,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.surfaceHigh,
  },
  tabSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  tabEmoji: {
    fontSize: 16,
  },
  tabCount: {
    fontSize: 13,
    fontWeight: "700",
    color: Colors.onSurfaceVariant,
  },
  tabCountSelected: {
    color: Colors.onPrimary,
  },
  list: {
    flexGrow: 0,
  },
  listContent: {
    paddingHorizontal: 18,
    paddingBottom: 10,
  },
  userRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.surfaceHigh,
  },
  userInfo: {
    flex: 1,
    minWidth: 0,
  },
  userName: {
    fontSize: 15,
    fontWeight: "500",
    color: Colors.onSurface,
  },
  userHandle: {
    fontSize: 12,
    color: Colors.onSurfaceVariant,
    marginTop: 1,
  },
  youBadge: {
    fontSize: 12,
    fontWeight: "600",
    color: Colors.primary,
  },
  emptyText: {
    textAlign: "center",
    paddingVertical: 20,
    color: Colors.onSurfaceVariant,
  },
});
