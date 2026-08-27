import multer from "multer";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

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

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: { fileSize: MAX_FILE_SIZE },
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

export default upload;