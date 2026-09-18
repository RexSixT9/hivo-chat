import { StyleSheet } from "react-native";
import { Colors } from "../../constants/Colors";

export const styles = StyleSheet.create({
    wrap: {
        alignItems: "center",
        justifyContent: "center",
        paddingHorizontal: 24,
        gap: 10,
    },
    iconTile: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: Colors.surfaceLow,
        alignItems: "center",
        justifyContent: "center",
    },
    title: {
        fontSize: 16,
        fontWeight: "700",
        color: Colors.onSurface,
        letterSpacing: -0.3,
        textAlign: "center",
    },
    subtitle: {
        fontSize: 13,
        color: Colors.onSurfaceVariant,
        textAlign: "center",
        maxWidth: 260,
        lineHeight: 19,
    },
    actionWrap: { marginTop: 6, borderRadius: 14, overflow: "hidden" },
    actionBtn: {
        paddingHorizontal: 24,
        paddingVertical: 12,
        alignItems: "center",
        justifyContent: "center",
    },
    actionText: { fontSize: 14, fontWeight: "700", color: Colors.onPrimary },
});