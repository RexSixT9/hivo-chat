import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import multer from "multer";
import { connectDB } from "./config/db.js";
import { clerkMiddleware } from "@clerk/express";
import userRouter from "./routes/user.route.js";
import messageRouter from "./routes/message.routes.js";
import storyRouter from "./routes/story.routes.js";
import http from "http";
import { initializeSocketServer } from "./socket/socketManager.js";

const app = express();

const port = process.env.PORT || 3000;
const isProduction = process.env.NODE_ENV === "production";

// Database connection
await connectDB();

// Middleware
app.use(helmet());

// CORS: allow explicitly listed origins (comma-separated in CLIENT_ORIGINS).
// Native mobile apps do not send an Origin header, so they are always allowed.
const allowedOrigins = (process.env.CLIENT_ORIGINS ?? "*")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (
        !origin ||
        allowedOrigins.includes("*") ||
        allowedOrigins.includes(origin)
      ) {
        callback(null, true);
      } else {
        const error = new Error("Not allowed by CORS") as Error & {
          status: number;
        };
        error.status = 403;
        callback(error);
      }
    },
  }),
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(clerkMiddleware());

// General API rate limit
app.use(
  "/api",
  rateLimit({
    windowMs: 60_000,
    limit: 120,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  }),
);

// Stricter limits for expensive actions (media uploads / sends)
const writeLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});
app.use("/api/messages/send", writeLimiter);
app.use("/api/stories", writeLimiter);

// Routes
app.get("/", (_req: Request, res: Response) => {
  return res.status(200).json({
    status: "ok",
    message: "Welcome to Hivo Chat Server",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/users", userRouter);
app.use("/api/messages", messageRouter);
app.use("/api/stories", storyRouter);

// 404 handler for unmatched routes
app.use((_req: Request, res: Response) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

// Central error handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    const status = err.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    return res.status(status).json({
      success: false,
      message:
        err.code === "LIMIT_FILE_SIZE"
          ? "File is too large. Max size is 5MB."
          : `Upload error: ${err.code}`,
    });
  }

  if (err?.status) {
    return res.status(err.status).json({
      success: false,
      message: err.message,
    });
  }

  console.error(err);
  res.status(500).json({
    success: false,
    message: isProduction ? "Internal server error" : err?.message,
  });
});

// HTTP server attach websocket server
const server = http.createServer(app);
initializeSocketServer(server);

server.listen(port, () => {
  console.log(`Server is running at http://localhost:${port}`);
});