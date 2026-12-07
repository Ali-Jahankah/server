import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';

const incidentQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  status: z.enum(['Open', 'In Progress', 'Resolved', 'Closed']).optional(),
  category: z.enum(['Accounts', 'Network', 'Hardware', 'Software', 'Learning Systems']).optional(),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']).optional(),
  search: z.string().max(120).optional(),
  sortBy: z.enum(['createdAt', 'updatedAt']).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional()
});

export function validateIncidentQuery(req: Request, res: Response, next: NextFunction) {
  const query = { ...req.query };
  for (const field of ['status', 'category', 'priority', 'sortBy', 'sortOrder'] as const) {
    if (query[field] === '') delete query[field];
  }
  const result = incidentQuerySchema.safeParse(query);
  if (!result.success) {
    return res.status(400).json({
      message: 'Invalid incident search filters',
      errors: result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message
      }))
    });
  }
  next();
}
