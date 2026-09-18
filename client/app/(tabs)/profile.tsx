import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
  Alert,
} from "react-native";
import React, { useEffect, useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { styles } from "@/assets/styles/ProfileScreen.styles";
import { Ionicons } from "@expo/vector-icons";
import { Colors } from "@/constants/Colors";
import Avatar from "@/components/Avatar";
import { LinearGradient } from "expo-linear-gradient";
import * as ImagePicker from "expo-image-picker";
import { api, useAppContext } from "@/context/AppContext";

export default function Profile() {
  const { auth, logout, updateUser } = useAppContext();
  const user = auth.user;

  const [editMode, setEditMode] = useState(false);
  const [profileName, setProfileName] = useState(auth.user?.name || "");
  const [profileHandle, setProfileHandle] = useState(auth.user?.handle || "");
  const [profileBio, setProfileBio] = useState(auth.user?.bio || "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [savedAvatar, setSavedAvatar] = useState<string | null>(
    user?.avatar || null,
  );

  const displayAvatar = avatarUrl || savedAvatar || user?.avatar;

  const joinedDate = (() => {
    const createdAt = user?.createdAt;
    if (!createdAt) return "";
    const date = new Date(createdAt);
    if (!Number.isFinite(date.getTime())) return "";
    return date.toLocaleDateString([], { month: "long", year: "numeric" });
  })();

  const pickAvatar = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      Alert.alert(
        "Permission Denied",
        "Permission to access media library is required!",
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]) {
      setAvatarUrl(result.assets[0].uri);
    }
  };

  const saveProfile = async () => {
    setLoading(true);

    try {
      const formData = new FormData();
      formData.append("name", profileName);
      formData.append("handle", profileHandle);
      formData.append("bio", profileBio);
      if (avatarUrl) {
        const avatarFile = {
          uri: avatarUrl,
          name: "avatar.jpg",
          type: "image/jpeg",
        } as any;
        formData.append("avatar", avatarFile);
      }

      const { data } = await api.put("/api/users/profile", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });
      if (data.success) {
        await updateUser(data.user);
        if (data.user.avatar) {
          setSavedAvatar(data.user.avatar);
        }
        Alert.alert("Success", "Profile updated successfully!");
        setEditMode(false);
        setAvatarUrl(null);
      }
    } catch (err: any) {
      console.error("Error saving profile:", err);
      Alert.alert(
        "Error",
        err.response?.data?.message || "Failed to update profile.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Sign Out", "Are you sure you want to sign out?", [
      {
        text: "Cancel",
        style: "cancel",
      },
      {
        text: "Sign Out",
        style: "destructive",
        onPress: logout,
      },
    ]);
  };

  const getUser = async () => {
    try {
      const { data } = await api.get("/api/users/profile");
      setProfileName(data.user.name);
      setProfileHandle(data.user.handle);
      setProfileBio(data.user.bio);
      if (data.user.avatar) {
        setSavedAvatar(data.user.avatar);
        setAvatarUrl(null);
      }
    } catch (err: any) {
      console.error("Error fetching user profile:", err);
    }
  };

  useEffect(() => {
    getUser();
  }, []);

  return (
    <SafeAreaView edges={["top"]} style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>Profile</Text>
          {!editMode && (
            <Pressable onPress={() => setEditMode(true)} style={styles.editBtn}>
              <Ionicons name="pencil" size={16} color={Colors.primary} />
              <Text style={styles.editBtnText}>Edit</Text>
            </Pressable>
          )}
        </View>

        {/* Hero */}
        <View style={styles.hero}>
          <Pressable onPress={editMode ? pickAvatar : undefined}>
            <View style={styles.avatarWrapper}>
              <Avatar
                name={profileName || "User"}
                src={displayAvatar}
                size={100}
                online={editMode ? undefined : user?.isOnline}
              />
              {editMode && (
                <View style={styles.cameraOverlay}>
                  <Ionicons name="camera" size={22} color={Colors.onPrimary} />
                </View>
              )}
            </View>
          </Pressable>

          <Text style={styles.userName}>{profileName}</Text>
          <Text style={styles.userHandle}>@{profileHandle}</Text>
          {profileBio ? <Text style={styles.userBio}>{profileBio}</Text> : null}
        </View>

        {/* Edit Form */}
        {editMode ? (
          <View style={styles.form}>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Name</Text>
              <TextInput
                style={styles.input}
                value={profileName}
                onChangeText={setProfileName}
                placeholder="Enter your name"
                placeholderTextColor={Colors.outlineVariant}
                autoCapitalize="words"
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Handle</Text>
              <View style={styles.handleRow}>
                <Text style={styles.atSign}>@</Text>
                <TextInput
                  style={[styles.input, styles.handleInput]}
                  value={profileHandle}
                  onChangeText={(v) =>
                    setProfileHandle(v.toLocaleLowerCase().replace(/\s/g, ""))
                  }
                  placeholder="Enter your username"
                  placeholderTextColor={Colors.outlineVariant}
                  autoCapitalize="none"
                />
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.fieldLabel}>Bio</Text>
              <TextInput
                style={[styles.input, styles.bioInput]}
                value={profileBio}
                onChangeText={setProfileBio}
                placeholder="Enter your bio"
                placeholderTextColor={Colors.outlineVariant}
                multiline
                numberOfLines={3}
              />
            </View>

            <Pressable
              style={styles.saveWrapper}
              onPress={saveProfile}
              disabled={loading}
            >
              <LinearGradient
                colors={[Colors.primary, Colors.primaryContainer]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.saveBtn}
              >
                {loading ? (
                  <ActivityIndicator size="small" color={Colors.onPrimary} />
                ) : (
                  <Text style={styles.saveBtnText}>Save Changes</Text>
                )}
              </LinearGradient>
            </Pressable>

            <Pressable
              onPress={() => {
                setEditMode(false);
                setAvatarUrl(null);
              }}
              style={styles.cancelBtn}
            >
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Details */}
            <View style={styles.detailsCard}>
              <View style={styles.detailRow}>
                <View style={styles.detailIcon}>
                  <Ionicons name="mail-outline" size={18} color={Colors.onSurfaceVariant} />
                </View>
                <View style={styles.detailTextCol}>
                  <Text style={styles.detailLabel}>EMAIL</Text>
                  <Text style={styles.detailValue} numberOfLines={1}>
                    {user?.email || "Not set"}
                  </Text>
                </View>
              </View>
              {joinedDate ? (
                <View style={[styles.detailRow, styles.detailRowLast]}>
                  <View style={styles.detailIcon}>
                    <Ionicons name="calendar-outline" size={18} color={Colors.onSurfaceVariant} />
                  </View>
                  <View style={styles.detailTextCol}>
                    <Text style={styles.detailLabel}>JOINED</Text>
                    <Text style={styles.detailValue}>{joinedDate}</Text>
                  </View>
                </View>
              ) : null}
            </View>

            {/* Profile Options */}
            <View style={styles.optionsSection}>
              <Pressable style={styles.optionRow}>
                <View style={styles.optionIcon}>
                  <Ionicons
                    name="settings-outline"
                    size={20}
                    color={Colors.outlineVariant}
                  />
                </View>
                <Text style={styles.optionText}>Settings</Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={Colors.outlineVariant}
                />
              </Pressable>

              <Pressable style={styles.optionRow}>
                <View style={styles.optionIcon}>
                  <Ionicons
                    name="notifications-outline"
                    size={20}
                    color={Colors.outlineVariant}
                  />
                </View>
                <Text style={styles.optionText}>Notifications</Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={Colors.outlineVariant}
                />
              </Pressable>

              <Pressable style={styles.optionRow}>
                <View style={styles.optionIcon}>
                  <Ionicons
                    name="shield-outline"
                    size={20}
                    color={Colors.outlineVariant}
                  />
                </View>
                <Text style={styles.optionText}>Privacy & Security</Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={Colors.outlineVariant}
                />
              </Pressable>

              <Pressable style={[styles.optionRow, styles.optionRowLast]}>
                <View style={styles.optionIcon}>
                  <Ionicons
                    name="help-circle-outline"
                    size={20}
                    color={Colors.outlineVariant}
                  />
                </View>
                <Text style={styles.optionText}>Help & Support</Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={Colors.outlineVariant}
                />
              </Pressable>
            </View>

            {/* Sign Out */}
            <View style={styles.signOutSection}>
              <Pressable style={styles.signOutBtn} onPress={handleLogout}>
                <Ionicons name="log-out-outline" size={18} color={Colors.error} />
                <Text style={styles.signOutText}>Sign Out</Text>
              </Pressable>
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}