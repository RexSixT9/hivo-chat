import { View, Text, FlatList, TouchableOpacity, Alert } from "react-native";
import React, { useState } from "react";
import { styles } from "@/assets/styles/StoriesBar.styles";
import { UserStory } from "@/types";
import { dummyStoriesData } from "@/assets/assets";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import * as ImagePicker from "expo-image-picker";
import Avatar from "./Avatar";

interface StoriesBarProps {
  onViewStory: (us: UserStory) => void;
}

export default function StoriesBar({ onViewStory }: StoriesBarProps) {
  const [uploading, setUploading] = useState(false);
  const { userStories } = { userStories: dummyStoriesData };
  const pickAndUpload = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(
        "Permission Denied",
        "Permission to access media library is required!",
      );
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      quality: 0.8,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const formData = new FormData();
    formData.append("file", {
      uri: asset.uri,
      type: asset.mimeType || "image/jpeg",
      name: asset.fileName || "story.jpg",
    } as any);
    setUploading(true);
    setTimeout(() => {
      setUploading(false);
      Alert.alert("Story uploaded successfully!");
    }, 2000);
  };

  return (
    <FlatList
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
      data={[{ _addStory: true }, ...userStories] as any[]}
      keyExtractor={(item, index) =>
        item._addStory ? "add" : item.user._id || String(index)
      }
      renderItem={({ item }) => {
        if (item._addStory) {
          return (
            <TouchableOpacity
              onPress={pickAndUpload}
              style={styles.storyItem}
              disabled={uploading}
            >
              <View style={styles.addCircle}>
                <Ionicons
                  name={uploading ? "hourglass" : "add"}
                  size={24}
                  color={Colors.onSurfaceVariant}
                />
              </View>
              <Text style={styles.label}>
                {uploading ? "Uploading..." : "Add Story"}
              </Text>
            </TouchableOpacity>
          );
        }
        const us = item as UserStory;
        return (
          <TouchableOpacity
            onPress={() => onViewStory(us)}
            style={styles.storyItem}
          >
            <View style={styles.storyRing}>
              <Avatar name={us.user.name} size={52} src={us.user.avatar} />
            </View>
            <Text style={styles.label}>{us.user.name.split(" ")[0]}</Text>
          </TouchableOpacity>
        );
      }}
    />
  );
}
