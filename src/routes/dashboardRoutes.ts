import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { dashboard } from '../controllers/dashboardController.js';

export const dashboardRoutes = Router();
dashboardRoutes.get('/', authenticate, dashboard);
