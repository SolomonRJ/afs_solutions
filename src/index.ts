import "dotenv/config";
import express from "express";
import cors from "cors";
import { clerkAuth } from "./middleware/auth.js";
import { uploadRouter } from "./routes/upload.js";
import { downloadRouter } from "./routes/download.js";
import { clerkRouter } from "./routes/clerk.js";
import { pollingRouter } from "./routes/polling.js";
import { razorpayRouter } from "./routes/razorpay-checkout.js";

const app = express();
const port = Number(process.env.PORT ?? 3001);

console.log("BACKEND CLERK KEY:", process.env.CLERK_PUBLISHABLE_KEY);

app.use(
  cors({
    origin: process.env.CORS_ORIGIN?.split(",") ?? ["http://localhost:5173"],
    credentials: true,
  }),
);

app.use(clerkAuth);



// Razorpay webhook needs raw body in production; JSON ok for dev
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok", service: "afs-solutions-backend" });
});

app.use("/upload", uploadRouter);
app.use("/download", downloadRouter);
app.use("/clerk", clerkRouter);
app.use("/", pollingRouter);
app.use("/razorpay", razorpayRouter);

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    console.error(err);
    res.status(500).json({ error: err.message ?? "Internal server error" });
  },
);

app.listen(port, () => {
  console.log(`AFS backend listening on http://localhost:${port}`);
});
