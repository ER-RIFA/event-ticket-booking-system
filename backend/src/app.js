
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const { ZodError } = require("zod/v3");

const authRoutes = require("./routes/authRoutes");
const eventRoutes = require("./routes/eventRoutes");
const bookingRoutes = require("./routes/bookingRoutes");

function createApp(db) {
  const app = express();

  // Render runs behind a reverse proxy.
  if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }

  // Security headers.
  app.use(helmet());

  app.use(cors({ origin: process.env.CLIENT_URL || true }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/api/health", (req, res) => {
    res.json({
      status: "ok",
      service: "event-ticket-booking-api",
    });
  });

  app.use("/api/auth", authRoutes(db));
  app.use("/api/events", eventRoutes(db));
  app.use("/api/bookings", bookingRoutes(db));

  app.use((req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  app.use((err, req, res, next) => {
    if (err instanceof ZodError) {
      return res.status(400).json({
        error: "Validation failed",
        details: err.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const status = err.status || 500;

    if (status >= 500) {
      console.error(err);
    }

    res.status(status).json({
      error: status >= 500 ? "Internal server error" : err.message,
    });
  });

  return app;
}

module.exports = { createApp };
