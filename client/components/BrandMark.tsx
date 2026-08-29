import { View } from "react-native";
import React from "react";
import { SvgXml } from "react-native-svg";
import { Colors } from "@/constants/Colors";

const MARK_SVG = `<svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M54 0c5.523 0 10 4.477 10 10v44c0 5.523-4.477 10-10 10H37.871C35.368 46.753 41.8 29.002 55.437 17.423a52 52 0 0 0-8.057 3.847C31.593 30.553 22.59 46.956 22.043 64H10c-1.127 0-2.21-.19-3.222-.533-.18-3.525.037-7.127.692-10.75 4.105-22.71 23.963-38.605 46.276-38.46a47 47 0 0 0-7.84-2.128C27.81 8.858 10.266 16.473 0 30.304V10C0 4.477 4.477 0 10 0z" fill="#fff"/></svg>`;

interface BrandMarkProps {
  size?: number;
  tileColor?: string;
}

// The Hivo brand mark rendered inside an indigo rounded tile — mirrors the app
// icon built from `assets/images/logo.svg` while staying visible on the light
// surfaces used across the app.
export default function BrandMark({
  size = 28,
  tileColor = Colors.primary,
}: BrandMarkProps) {
  const icon = Math.round(size * 0.6);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.28),
        backgroundColor: tileColor,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <SvgXml xml={MARK_SVG} width={icon} height={icon} />
    </View>
  );
}