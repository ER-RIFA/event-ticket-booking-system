const { rateLimit } = require("express-rate-limit");

const isTest = process.env.NODE_ENV === "test";

function createLimiter(windowMs, limit, message) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: () => isTest,
    handler: (req, res) => {
      res.status(429).json({ error: message });
    },
  });
}

const loginLimiter = createLimiter(
  15 * 60 * 1000,
  10,
  "Too many login attempts. Please try again after 15 minutes."
);

const registrationLimiter = createLimiter(
  60 * 60 * 1000,
  5,
  "Too many registration attempts. Please try again later."
);

const bookingLimiter = createLimiter(
  60 * 1000,
  10,
  "Too many booking requests. Please try again in a minute."
);

module.exports = {
  loginLimiter,
  registrationLimiter,
  bookingLimiter,
};