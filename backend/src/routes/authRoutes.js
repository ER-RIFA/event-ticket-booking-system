
const express = require("express");
const { z } = require("zod/v3");

const { createAuthService } = require("../services/authService");

const {
  loginLimiter,
  registrationLimiter,
} = require("../middleware/rateLimiters");

function authRoutes(db) {
  const router = express.Router();
  const service = createAuthService(db);

  const emailSchema = z
    .string()
    .trim()
    .email()
    .transform((email) => email.toLowerCase());

  const registerSchema = z.object({
    name: z.string().trim().min(2).max(80),
    email: emailSchema,
    password: z.string().min(8).max(100),
  });

  const loginSchema = z.object({
    email: emailSchema,
    password: z.string().min(1),
  });

  router.post("/register", registrationLimiter, async (req, res, next) => {
    try {
      const data = registerSchema.parse(req.body);
      const user = await service.register(data);

      return res.status(201).json({ user });
    } catch (error) {
      return next(error);
    }
  });

  router.post("/login", loginLimiter, async (req, res, next) => {
    try {
      const data = loginSchema.parse(req.body);
      const result = await service.login(data);

      return res.json(result);
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

module.exports = authRoutes;
