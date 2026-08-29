// Media limits — keep in sync with server/src/middlewares/upload.middleware.ts
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const CHAT_VIDEO_MAX_BYTES = 50 * 1024 * 1024; // 50 MB
export const STORY_VIDEO_MAX_BYTES = 30 * 1024 * 1024; // 30 MB
export const CHAT_VIDEO_MAX_SECONDS = 60;
export const STORY_VIDEO_MAX_SECONDS = 30;

export const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/heic",
  "image/heif",
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-m4v",
];

// Fallback MIME detection from the file name, because some pickers don't
// report asset.mimeType (especially on Android).
export function mimeFromFileName(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    gif: "image/gif",
    webp: "image/webp",
    heic: "image/heic",
    heif: "image/heif",
    mp4: "video/mp4",
    mov: "video/quicktime",
    m4v: "video/x-m4v",
    webm: "video/webm",
  };
  return map[ext] ?? "";
}