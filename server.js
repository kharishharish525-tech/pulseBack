import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { connectDatabase } from "./config/database.js";
import aiRoutes from "./routes/aiRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import { aiRateLimiter } from "./middleware/rateLimiter.js";
import { errorHandler } from "./middleware/errorHandler.js";

const app = express();
const port = Number(process.env.PORT) || 5000;
const frontendDist = fileURLToPath(new URL("../frontend/dist/", import.meta.url));

app.set("trust proxy", "loopback");
app.use(helmet());
app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  }),
);
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});
app.use("/api/auth", authRoutes);
app.use("/api/chats", chatRoutes);
app.use("/api/ai", aiRateLimiter, aiRoutes);
app.use(express.static(frontendDist));
app.use((req, res) => {
  if (!req.path.startsWith("/api/") && req.method === "GET") {
    return res.sendFile(path.join(frontendDist, "index.html"));
  }
  res.status(404).json({ error: "Endpoint not found." });
});
app.use(errorHandler);

async function startServer() {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is required. Add it to backend/.env.");
  }
  await connectDatabase();
  app.listen(port, () => {
    console.log(`Chatbot API listening on http://localhost:${port}`);
  });
}

startServer().catch((error) => {
  console.error("Could not start the API server:", error.message);
  process.exitCode = 1;
});

