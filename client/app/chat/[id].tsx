import { View, Text } from "react-native";
import React from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "@/assets/styles/ChatScreen.styles";

export default function ChatScreen() {
  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safe}>
      <Text>[id]</Text>
    </SafeAreaView>
  );
}
