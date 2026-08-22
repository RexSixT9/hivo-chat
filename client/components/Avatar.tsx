import { View, Text, Image } from "react-native";
import React from "react";
import { styles } from "@/assets/styles/Avatar.styles";

interface AvatarProps {
  name: string;
  size?: number;
  online?: boolean;
  src?: string;
}

const PALETTE = ["#4652b0", "#933880", "#3946a4", "#6750A4", "#7965AF"];

export default function Avatar({ name, size = 40, online, src }: AvatarProps) {
  const color = PALETTE[name.charCodeAt(0) % PALETTE.length];
  const indicatorSize = Math.round(size * 0.28);
  const initials = name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <View style={[styles.root, { width: size, height: size }]}>
      <View
        style={[
          styles.circle,
          {
            width: size,
            height: size,
            backgroundColor: src ? "transparent" : color,
            borderRadius: size / 2,
          },
        ]}
      >
        {src ? (
          <Image
            source={{ uri: src }}
            style={{ width: size, height: size, borderRadius: size / 2 }}
          />
        ) : (
          <Text style={[styles.initials, { fontSize: size * 0.38 }]}>
            {initials}
          </Text>
        )}
      </View>
      {online !== undefined && (
        <View
          style={[
            styles.indicator,
            {
              right: 0,
              bottom: 0,
              width: indicatorSize,
              height: indicatorSize,
              backgroundColor: online ? "#22c55e" : "#ababae",
              borderRadius: indicatorSize / 2,
            },
          ]}
        />
      )}
    </View>
  );
}
