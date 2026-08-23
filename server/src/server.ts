import "dotenv/config";
import express, { Request, Response } from "express";
import cors from "cors";

const app = express();

const port = process.env.PORT || 3000;

// --------------------
// Middleware
// --------------------

app.use(cors());
app.use(express.json());

// --------------------
// Routes
// --------------------

app.get("/", (_req: Request, res: Response) => {
  res.status(200).send("Server is Live!");
});

app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({
    status: "ok",
    message: "Server is healthy"
  });
});

// --------------------
// Start Server
// --------------------

app.listen(port, () => {
  console.log(`Server is running at http://localhost:${port}`);
});