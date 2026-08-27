import { View, Text, FlatList, TouchableOpacity, Alert } from "react-native";
import React, { useEffect, useState } from "react";
import { styles } from "@/assets/styles/StoriesBar.styles";
import { UserStory } from "@/types";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import * as ImagePicker from "expo-image-picker";
import Avatar from "./Avatar";
import { api, useAppContext } from "@/context/AppContext";
import { validateMedia } from "@/utils/mediaValidation";

interface StoriesBarProps {
  onViewStory: (us: UserStory) => void;
}

export default function StoriesBar({ onViewStory }: StoriesBarProps) {
  const [uploading, setUploading] = useState(false);
  const { userStories, fetchStories } = useAppContext();

  useEffect(() => {
    fetchStories();
  }, [fetchStories]);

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

    const validation = validateMedia(asset, "story");
    if (!validation.ok) {
      Alert.alert("Unsupported file", validation.message);
      return;
    }

    const formData = new FormData();
    formData.append("file", {
      uri: asset.uri,
      type: validation.mime,
      name: asset.fileName || "story.jpg",
    } as any);
    setUploading(true);
    try {
      const { data } = await api.post("/api/stories", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      if (data.success) {
        fetchStories();
      }
    } catch (error: any) {
      console.error("Error uploading story:", error);
      Alert.alert(
        "Upload Failed",
        error.response?.data?.message || "Failed to upload the story.",
      );
    } finally {
      setUploading(false);
    }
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
