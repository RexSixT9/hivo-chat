import {
  View,
  Text,
  Pressable,
  StyleSheet,
  ScrollView,
  FlatList,
} from "react-native";
import React, { useMemo, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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

// WhatsApp/Telegram-style reaction details sheet. Shows every reaction as a
// tappable emoji tab (tapping toggles YOUR reaction too) plus the list of
// people behind each one. Tapping the backdrop dismisses it.
export default function ReactionsSheet({
  reactions,
  myUserId,
  users,
  partner,
  onToggleReaction,
  onClose,
}: ReactionsSheetProps) {
  const insets = useSafeAreaInsets();
  const [selectedEmoji, setSelectedEmoji] = useState<string | null>(null);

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

  const resolveUser = (id: string) => {
    if (id === myUserId) {
      return { _id: id, name: "You", avatar: "" };
    }
    return (
      users.find((u) => u._id === id) ||
      (partner?._id === id ? partner : null)
    );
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
      <Pressable style={styles.backdrop} onPress={onClose} />

      <View
        style={[
          styles.sheet,
          { paddingBottom: insets.bottom + 12 },
        ]}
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
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: "flex-end",
    zIndex: 20,
    elevation: 20,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.35)",
  },
  sheet: {
    backgroundColor: "#ffffff",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "70%",
    boxShadow: "0px -2px 10px rgba(0,0,0,0.12)",
    elevation: 12,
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