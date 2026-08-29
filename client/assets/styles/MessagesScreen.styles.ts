import { StyleSheet } from "react-native";
import { Colors } from "../../constants/Colors";

// Shared gutters: everything on the home screen sits on a consistent 16px
// inset (header, search bar, story rail, and conversation cards) so edges
// line up vertically.
export const styles = StyleSheet.create({
    safe: { flex: 1, backgroundColor: Colors.surface },
    header: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 20,
    },
    headerLeft: { flexDirection: "row", alignItems: "center", gap: 10 },
    title: { fontSize: 22, fontWeight: "700", color: Colors.onSurface, letterSpacing: -0.5 },
    headerRight: { flexDirection: "row", alignItems: "center", gap: 8 },
    badge: {
        minWidth: 22,
        height: 22,
        borderRadius: 11,
        paddingHorizontal: 6,
        backgroundColor: Colors.primary,
        alignItems: "center",
        justifyContent: "center",
    },
    badgeText: { color: Colors.onPrimary, fontSize: 12, fontWeight: "700" },
    searchRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        marginHorizontal: 16,
        marginBottom: 10,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 24,
        backgroundColor: Colors.surfaceHigh,
    },
    searchInput: { flex: 1, fontSize: 15, color: Colors.onSurface },
    divider: {
        height: StyleSheet.hairlineWidth,
        backgroundColor: Colors.surfaceHigh,
        marginHorizontal: 16,
        marginTop: 6,
    },
    // Give the conversation list the remaining column space so it fills the
    // screen and scrolls properly instead of overflowing its siblings.
    list: { flex: 1 },
    listContent: { paddingTop: 8, paddingBottom: 96, gap: 10 },
    empty: { alignItems: "center", paddingTop: 72, gap: 10 },
    emptyTitle: { fontSize: 16, fontWeight: "700", color: Colors.onSurface, textAlign: "center" },
    emptySubtitle: { fontSize: 13, color: Colors.onSurfaceVariant, textAlign: "center", maxWidth: 280, lineHeight: 19 },
    fab: {
        position: "absolute",
        right: 20,
        bottom: 24,
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: Colors.primary,
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0px 6px 20px rgba(70,82,176,0.35)",
        elevation: 8,
    },
});