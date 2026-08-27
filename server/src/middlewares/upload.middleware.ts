import { execFile } from "child_process";
import { randomUUID } from "crypto";
import { NextFunction, Request, Response } from "express";
import { promises as fs } from "fs";
import { tmpdir } from "os";
import path from "path";
import { promisify } from "util";
import multer from "multer";
import ffprobe from "@ffprobe-installer/ffprobe";

const execFileAsync = promisify(execFile);

// Returns the duration in seconds of a video buffer, or NaN when it cannot be
// determined (valid files are never rejected because of this).
async function getVideoDurationSeconds(buffer: Buffer): Promise<number> {
  const tmpFile = path.join(tmpdir(), `video-${randomUUID()}.mp4`);
  await fs.writeFile(tmpFile, buffer);
  try {
    const { stdout } = await execFileAsync(ffprobe.path, [
      "-v",
      "error",
      "-show_entries",
      "format=duration",
      "-of",
      "json",
      tmpFile,
    ]);
    const parsed = JSON.parse(stdout) as { format?: { duration?: string } };
    const duration = Number(parsed?.format?.duration);
    return Number.isFinite(duration) ? duration : NaN;
  } finally {
    await fs.unlink(tmpFile).catch(() => {});
  }
}

// Media limits (kept in sync with client/utils/mediaLimits.ts)
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
export const CHAT_VIDEO_MAX_BYTES = 50 * 1024 * 1024; // 50 MB
export const STORY_VIDEO_MAX_BYTES = 30 * 1024 * 1024; // 30 MB
export const CHAT_VIDEO_MAX_SECONDS = 60;
export const STORY_VIDEO_MAX_SECONDS = 30;

const ALLOWED_MIME_TYPES = [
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

interface UploadOptions {
  maxBytes: number;
  sizeErrorMessage: string;
}

// Builds a multer instance with a route-specific size limit and a matching
// 413 handler (multer rejects oversized files before the controller runs).
function createUpload({ maxBytes, sizeErrorMessage }: UploadOptions) {
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes },
    fileFilter: (_req, file, cb) => {
      if (!file.mimetype || !ALLOWED_MIME_TYPES.includes(file.mimetype)) {
        const error = new Error(
          "Unsupported file type. Allowed: JPG, PNG, GIF, WEBP, HEIC images and MP4, MOV, WebM, M4V videos.",
        ) as NodeJS.ErrnoException & { status: number };
        error.status = 400;
        return cb(error);
      }
      cb(null, true);
    },
  });

  const handleOverLimit = (
    err: any,
    _req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ success: false, message: sizeErrorMessage });
    }
    next(err);
  };

  return { upload, handleOverLimit };
}

export const avatarUpload = createUpload({
  maxBytes: IMAGE_MAX_BYTES,
  sizeErrorMessage: "Avatar image is too large. Maximum size is 5 MB.",
});

export const chatMediaUpload = createUpload({
  maxBytes: CHAT_VIDEO_MAX_BYTES,
  sizeErrorMessage: "Video is too large. Maximum size is 50 MB.",
});

export const storyMediaUpload = createUpload({
  maxBytes: STORY_VIDEO_MAX_BYTES,
  sizeErrorMessage: "Video is too large. Maximum size is 30 MB.",
});

// Enforces the image size cap (route limits are sized for videos) and the
// video duration cap. Returns a rejection message, or null when OK. Videos
// whose duration cannot be determined are allowed (never block a valid file).
export async function validateMedia(
  file: Express.Multer.File,
  videoMaxSeconds: number,
): Promise<string | null> {
  const isVideo = file.mimetype.startsWith("video");

  if (!isVideo && file.size > IMAGE_MAX_BYTES) {
    return "Images are limited to 5 MB.";
  }

  if (isVideo) {
    let seconds: number | null = null;
    try {
      seconds = await getVideoDurationSeconds(file.buffer);
    } catch (error) {
      console.warn("Could not determine video duration:", error);
    }
    if (
      seconds != null &&
      Number.isFinite(seconds) &&
      seconds > videoMaxSeconds
    ) {
      return `Video is too long. Maximum length is ${videoMaxSeconds} seconds.`;
    }
  }

  return null;
}