import { View, Text, FlatList, TouchableOpacity, Alert } from "react-native";
import React, { useEffect, useState } from "react";
import { styles } from "@/assets/styles/StoriesBar.styles";
import { UserStory } from "@/types";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import Avatar from "./Avatar";
import { api, useAppContext } from "@/context/AppContext";
import { validateMedia } from "@/utils/mediaValidation";

const STORY_IMAGE_MAX_EDGE = 1080;

// Resizes (max 1080px long edge) and compresses (JPEG 80%) a picked image so
// 24-hour stories don't waste Cloudinary storage. On failure the original is
// uploaded unchanged.
async function compressStoryImage(asset: ImagePicker.ImagePickerAsset) {
  const context = ImageManipulator.manipulate(asset.uri);
  const maxEdge = Math.max(asset.width, asset.height);
  if (maxEdge > STORY_IMAGE_MAX_EDGE) {
    const scale = STORY_IMAGE_MAX_EDGE / maxEdge;
    context.resize({
      width: Math.max(1, Math.round(asset.width * scale)),
      height: Math.max(1, Math.round(asset.height * scale)),
    });
  }
  const rendered = await context.renderAsync();
  return rendered.saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
}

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

    // Videos upload as-is; images are compressed first to save storage.
    let uploadUri = asset.uri;
    let uploadMime = validation.mime;
    let uploadName = asset.fileName || "story.jpg";
    if (!validation.mime.startsWith("video")) {
      try {
        const compressed = await compressStoryImage(asset);
        uploadUri = compressed.uri;
        uploadMime = "image/jpeg";
        uploadName = "story.jpg";
      } catch (error) {
        console.warn("Story image compression failed, using original:", error);
      }
    }

    const formData = new FormData();
    formData.append("file", {
      uri: uploadUri,
      type: uploadMime,
      name: uploadName,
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
