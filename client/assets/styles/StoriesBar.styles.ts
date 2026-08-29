import { StyleSheet } from "react-native";
import { Colors } from "../../constants/Colors";

export const styles = StyleSheet.create({
    // The horizontal list must never stretch to fill vertical space: it has a
    // fixed tile height, so claim no extra flex or it will push the
    // conversation list out of the layout and overlap it.
    list: { flexGrow: 0 },
    container: {
        paddingHorizontal: 16,
        paddingVertical: 14,
        gap: 14,
    },
    storyItem: { alignItems: "center", gap: 6, position: "relative" },
    addCircle: {
        width: 52,
        height: 52,
        borderRadius: 26,
        borderWidth: 2,
        borderStyle: "dashed",
        borderColor: Colors.outlineVariant,
        alignItems: "center",
        justifyContent: "center",
    },
    storyRing: {
        width: 52,
        height: 52,
        padding: 2,
        borderRadius: 30,
        borderWidth: 2,
        borderColor: Colors.primary,
    },
    ringGradient: {
        width: 44,
        height: 44,
        borderRadius: 24,
        alignItems: "center",
        justifyContent: "center",
    },
    ringSeen: {
        width: 44,
        height: 44,
        borderRadius: 24,
        borderWidth: 2,
        borderColor: Colors.outlineVariant,
    },
    addBadge: {
        position: "absolute",
        right: -4,
        bottom: 18,
        width: 20,
        height: 20,
        borderRadius: 10,
        backgroundColor: Colors.primary,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 2,
        borderColor: Colors.surfaceLowest,
    },
    label: {
        fontSize: 13,
        fontWeight: "500",
        color: Colors.onSurface,
        width: 64,
        textAlign: "center",
    },
});