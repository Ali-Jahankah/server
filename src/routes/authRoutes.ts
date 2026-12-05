import { Router } from 'express';
import { authenticate, requireSupport } from '../middleware/auth.js';
import { validateBody } from '../utils/validate.js';
import { getProfile, login, loginSchema, register, registerSchema, updateProfile, listSupport } from '../controllers/authController.js';

export const authRoutes = Router();
authRoutes.post('/register', validateBody(registerSchema), register);
authRoutes.post('/login', validateBody(loginSchema), login);
authRoutes.get('/profile', authenticate, getProfile);
authRoutes.patch('/profile', authenticate, validateBody(registerSchema.pick({ name: true, department: true })), updateProfile);
authRoutes.get('/support', authenticate, requireSupport, listSupport);
