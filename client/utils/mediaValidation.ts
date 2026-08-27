import { ImagePickerAsset } from "expo-image-picker";
import {
  ALLOWED_MIME_TYPES,
  CHAT_VIDEO_MAX_BYTES,
  CHAT_VIDEO_MAX_SECONDS,
  IMAGE_MAX_BYTES,
  STORY_VIDEO_MAX_BYTES,
  STORY_VIDEO_MAX_SECONDS,
  mimeFromFileName,
} from "./mediaLimits";

export type MediaContext = "chat" | "story";

export type MediaValidation =
  | { ok: true; mime: string }
  | { ok: false; message: string };

export function validateMedia(
  asset: ImagePickerAsset,
  context: MediaContext,
): MediaValidation {
  const mime = (
    asset.mimeType || mimeFromFileName(asset.fileName || "")
  ).toLowerCase();

  if (!mime || !ALLOWED_MIME_TYPES.includes(mime)) {
    return {
      ok: false,
      message:
        "Please choose an image (JPG, PNG, GIF, WEBP, HEIC) or a video (MP4, MOV, WebM, M4V).",
    };
  }

  const isVideo = mime.startsWith("video");
  const maxSeconds =
    context === "story" ? STORY_VIDEO_MAX_SECONDS : CHAT_VIDEO_MAX_SECONDS;
  const maxVideoBytes =
    context === "story" ? STORY_VIDEO_MAX_BYTES : CHAT_VIDEO_MAX_BYTES;

  if (isVideo && typeof asset.duration === "number") {
    const seconds = asset.duration / 1000;
    if (seconds > maxSeconds) {
      return {
        ok: false,
        message: `Video is too long. Maximum length is ${maxSeconds} seconds.`,
      };
    }
  }

  if (typeof asset.fileSize === "number") {
    if (!isVideo && asset.fileSize > IMAGE_MAX_BYTES) {
      return { ok: false, message: "Image is too large. Maximum size is 5 MB." };
    }
    if (isVideo && asset.fileSize > maxVideoBytes) {
      return {
        ok: false,
        message: `Video is too large. Maximum size is ${Math.round(
          maxVideoBytes / 1024 / 1024,
        )} MB.`,
      };
    }
  }

  return { ok: true, mime };
}