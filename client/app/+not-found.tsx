import { StyleSheet, View } from "react-native";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { Colors } from "@/constants/Colors";
import EmptyState from "@/components/EmptyState";

export default function NotFound() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.center}>
        <EmptyState
          icon="compass-outline"
          title="Page Not Found"
          subtitle="The page you are looking for doesn't exist or has moved."
          actionLabel="Go to Messages"
          onAction={() => router.replace("/(tabs)")}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.surface },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
});