import { Request, Response } from 'express';
import { Incident } from '../models/Incident.js';

export async function dashboard(req: Request, res: Response) {
  const filter = req.user?.role === 'student' ? { reportedBy: req.user.id } : {};
  const [total, open, inProgress, resolved, closed, priorities, categories] = await Promise.all([
    Incident.countDocuments(filter),
    Incident.countDocuments({ ...filter, status: 'Open' }),
    Incident.countDocuments({ ...filter, status: 'In Progress' }),
    Incident.countDocuments({ ...filter, status: 'Resolved' }),
    Incident.countDocuments({ ...filter, status: 'Closed' }),
    Incident.aggregate([{ $match: filter }, { $group: { _id: '$priority', count: { $sum: 1 } } }]),
    Incident.aggregate([{ $match: filter }, { $group: { _id: '$category', count: { $sum: 1 } } }])
  ]);
  res.json({
    total, open, inProgress, resolved, closed,
    priorities: priorities.map((item) => ({ name: item._id, value: item.count })),
    categories: categories.map((item) => ({ name: item._id, value: item.count }))
  });
}
