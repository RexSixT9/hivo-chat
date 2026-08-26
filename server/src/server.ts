import "dotenv/config";
import express, { NextFunction, Request, Response } from "express";
import cors from "cors";
import { connectDB } from "./config/db.js";
import { clerkMiddleware } from "@clerk/express";
import mongoose from "mongoose";
import userRouter from "./routes/user.route.js";
import messageRouter from "./routes/message.routes.js";

const app = express();

const port = process.env.PORT || 3000;

// Database connection
await connectDB();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(clerkMiddleware());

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

// 404 handler
app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
  console.error(err.stack);
  res.status(404).json({
    success: false,
    message: err?.message || "Something went wrong",
  });
});

app.listen(port, () => {
  console.log(`Server is running at http://localhost:${port}`);
});
