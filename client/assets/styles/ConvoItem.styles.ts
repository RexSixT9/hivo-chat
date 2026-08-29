import { StyleSheet } from "react-native";
import { Colors } from "../../constants/Colors";

export const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        marginHorizontal: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderRadius: 20,
        backgroundColor: Colors.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: Colors.surfaceHigh,
    },
    rowSelected: { backgroundColor: Colors.surfaceHigh },
    info: { flex: 1, minWidth: 0 },
    topRow: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
    nameCol: { flex: 1, minWidth: 0 },
    name: {
        fontSize: 16,
        fontWeight: "600",
        color: Colors.onSurface,
    },
    nameUnread: { fontWeight: "600", color: Colors.onSurface },
    handle: {
        fontSize: 12,
        fontWeight: "600",
        color: Colors.primary,
        opacity: 0.6,
        marginTop: 1,
    },
    time: { fontSize: 12, color: Colors.onSurfaceVariant, marginLeft: 8 },
    timeUnread: { color: Colors.primary, fontWeight: "600" },
    lastRow: {
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        marginTop: 4,
    },
    lastMsg: {
        fontSize: 13,
        color: Colors.onSurfaceVariant,
        flex: 1,
    },
    lastMsgUnread: { color: Colors.onSurface, fontWeight: "500" },
    unreadDot: {
        width: 9,
        height: 9,
        borderRadius: 5,
        backgroundColor: Colors.primary,
        marginLeft: 6,
        flexShrink: 0,
    },
});