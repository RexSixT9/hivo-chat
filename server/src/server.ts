import "dotenv/config";
import express, { Request, Response } from "express";
import cors from "cors";
import { connectDB } from "./config/db.js";
import { clerkMiddleware } from '@clerk/express'
import mongoose from "mongoose";
import userRouter from "./routes/user.route.js";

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

// 404 handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: "Route Not Found",
  });
});

app.listen(port, () => {
  console.log(`Server is running at http://localhost:${port}`);
});