import express, { Request, Response } from "express";
import cors from "cors";
import mongoose from "mongoose";
import router from "./app/routes";
import notFound from "./app/middleware/notFoundRoute";
import errorMiddleware from "./app/middleware/globalErrorHandler";
import config from "./app/config";
import { AuthServices } from "./app/modules/auth/auth.service";

const app = express();

let dbReady: Promise<void> | null = null;
export const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return;
  if (!dbReady) {
    dbReady = mongoose
      .connect(config.db_url as string)
      .then(async () => {
        await AuthServices.ensureAdmin().catch((e) =>
          console.error("[auth] ensureAdmin failed", e)
        );
      })
      .catch((err) => {
        dbReady = null;
        throw err;
      });
  }
  return dbReady;
};

app.set("trust proxy", true);
app.disable("x-powered-by");

const allowedOrigins = [
  "https://mahfuj-alam.vercel.app",
  "https://portfolio-dashboard-eight-alpha.vercel.app",
  "http://localhost:3000",
  "http://localhost:3001",
  ...config.cors_origins,
];

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json({ limit: "2mb" }));
// analytics beacons are sent as text/plain to avoid CORS preflight requests
app.use(express.text({ type: "text/plain", limit: "16kb" }));

app.use("/api/v1", async (_req, _res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
}, router);

app.get("/", (req: Request, res: Response) => {
  res.send({ message: "Portfolio server is running😍" });
});

app.use(notFound);
app.use(errorMiddleware);

export default app;
