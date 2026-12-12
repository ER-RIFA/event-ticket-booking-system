const express = require('express');
const { z } = require('zod');
const { createAuthService } = require('../services/authService');
function authRoutes(db) {
  const router = express.Router(); const service = createAuthService(db);
  const registerSchema = z.object({ name:z.string().trim().min(2).max(80), email:z.string().email(), password:z.string().min(8).max(100) });
  const loginSchema = z.object({ email:z.string().email(), password:z.string().min(1) });
  router.post('/register', async (req,res,next) => { try { const data=registerSchema.parse(req.body); const user=await service.register(data); res.status(201).json({user}); } catch(e){next(e);} });
  router.post('/login', async (req,res,next) => { try { const data=loginSchema.parse(req.body); res.json(await service.login(data)); } catch(e){next(e);} });
  return router;
}
module.exports = authRoutes;
