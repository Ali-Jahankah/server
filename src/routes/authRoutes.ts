import { Router } from 'express';
import { authenticate, requireSupport } from '../middleware/auth.js';
import { validateBody } from '../utils/validate.js';
import { changePassword, changePasswordSchema, getProfile, login, loginSchema, register, registerSchema, updateProfile, updateProfileSchema, listSupport } from '../controllers/authController.js';

export const authRoutes = Router();
authRoutes.post('/register', validateBody(registerSchema), register);
authRoutes.post('/login', validateBody(loginSchema), login);
authRoutes.get('/profile', authenticate, getProfile);
authRoutes.patch('/profile', authenticate, validateBody(updateProfileSchema), updateProfile);
authRoutes.patch('/password', authenticate, validateBody(changePasswordSchema), changePassword);
authRoutes.get('/support', authenticate, requireSupport, listSupport);
