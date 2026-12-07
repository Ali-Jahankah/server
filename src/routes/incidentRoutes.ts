import { Router } from 'express';
import { authenticate, requireSupport } from '../middleware/auth.js';
import { validateBody } from '../utils/validate.js';
import { createIncident, createIncidentSchema, getIncident, getHistory, listIncidents, updateIncident, updateIncidentSchema } from '../controllers/incidentController.js';
import { validateIncidentQuery } from '../middleware/validateIncidentQuery.js';

export const incidentRoutes = Router();
incidentRoutes.use(authenticate);
incidentRoutes.get('/', validateIncidentQuery, listIncidents);
incidentRoutes.post('/', validateBody(createIncidentSchema), createIncident);
incidentRoutes.get('/:id', getIncident);
incidentRoutes.patch('/:id', requireSupport, validateBody(updateIncidentSchema), updateIncident);
incidentRoutes.get('/:id/history', validateIncidentQuery, getHistory);
