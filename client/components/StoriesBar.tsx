import { View, Text, FlatList, TouchableOpacity, Alert } from "react-native";
import React, { useEffect, useState } from "react";
import { styles } from "@/assets/styles/StoriesBar.styles";
import { UserStory } from "@/types";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { LinearGradient } from "expo-linear-gradient";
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

type StoryBarItem = { _addStory: true } | UserStory;

export default function StoriesBar({ onViewStory }: StoriesBarProps) {
  const [uploading, setUploading] = useState(false);
  const { auth, userStories, fetchStories } = useAppContext();
  const myId = auth.user?._id;

  useEffect(() => {
    fetchStories();
  }, [fetchStories]);

  // The caller's own story group (+ a synthetic "add" tile).
  const myStory = userStories.find((us) => us.user._id === myId) ?? null;
  const others = userStories
    .filter((us) => us.user._id !== myId)
    .sort((a, b) => {
      // Group by the author's most recent story so the friend list is clearly
      // "newest first", regardless of what order events/state updates arrive in.
      const aNewest = Math.max(
        ...a.stories.map((s) => new Date(s.createdAt).getTime()),
      );
      const bNewest = Math.max(
        ...b.stories.map((s) => new Date(s.createdAt).getTime()),
      );
      return bNewest - aNewest;
    });

  // The add tile already renders the caller's own story (avatar + ring + "+"
  // badge, tap to view) when one exists, so `myStory` is NOT duplicated here.
  const data: StoryBarItem[] = [
    { _addStory: true },
    ...others,
  ];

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
        // Videos up to 30 MB + Cloudinary processing can take a while; give
        // the request a generous ceiling so a stalled upload surfaces as an
        // error instead of leaving the spinner spinning forever.
        timeout: 120000,
      });
      if (data.success) {
        fetchStories();
      }
    } catch (error: any) {
      console.error("Error uploading story:", error);
      Alert.alert(
        "Upload Failed",
        (error as any)?.code === "ECONNABORTED"
          ? "Upload timed out. Please check your connection and try again."
          : error.response?.data?.message ||
            "Failed to upload the story. Please try again.",
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <FlatList
      horizontal
      style={styles.list}
      removeClippedSubviews={false}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
      data={data}
      keyExtractor={(item, index) =>
        "_addStory" in item ? "add" : item.user._id || String(index)
      }
      renderItem={({ item }: { item: StoryBarItem }) => {
        if ("_addStory" in item) {
          const label = myStory
            ? myStory.user.name.split(" ")[0]
            : "Add Story";
          return (
            <TouchableOpacity
              onPress={
                myStory ? () => onViewStory(myStory) : pickAndUpload
              }
              style={styles.storyItem}
            >
              {myStory ? (
                <View style={styles.storyRing}>
                  <LinearGradient
                    colors={[Colors.primary, Colors.tertiary]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.ringGradient}
                  >
                    <Avatar
                      name={myStory.user.name}
                      size={44}
                      src={myStory.user.avatar}
                    />
                  </LinearGradient>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={pickAndUpload}
                  disabled={uploading}
                  style={styles.addCircle}
                >
                  <Ionicons
                    name={uploading ? "hourglass" : "add"}
                    size={24}
                    color={Colors.onSurfaceVariant}
                  />
                </TouchableOpacity>
              )}
              {myStory && (
                <TouchableOpacity
                  onPress={pickAndUpload}
                  style={styles.addBadge}
                  disabled={uploading}
                >
                  <Ionicons
                    name={uploading ? "hourglass" : "add"}
                    size={14}
                    color={Colors.onPrimary}
                  />
                </TouchableOpacity>
              )}
              <Text style={styles.label}>{label}</Text>
            </TouchableOpacity>
          );
        }
        const us = item as UserStory;
        const allSeen = us.stories.every(
          (s) => s.viewedBy?.includes(myId ?? "") ?? false,
        );
        return (
          <TouchableOpacity
            onPress={() => onViewStory(us)}
            style={styles.storyItem}
          >
            <View style={styles.storyRing}>
              {allSeen ? (
                <View style={styles.ringSeen}>
                  <Avatar
                    name={us.user.name}
                    size={44}
                    src={us.user.avatar}
                  />
                </View>
              ) : (
                <LinearGradient
                  colors={[Colors.primary, Colors.tertiary]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.ringGradient}
                >
                  <Avatar
                    name={us.user.name}
                    size={44}
                    src={us.user.avatar}
                  />
                </LinearGradient>
              )}
            </View>
            <Text style={styles.label}>
              {us.user.name.split(" ")[0]}
            </Text>
          </TouchableOpacity>
        );
      }}
    />
  );
}
