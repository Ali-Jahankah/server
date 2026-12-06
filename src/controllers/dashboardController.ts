import { Request, Response } from 'express';
import { Types } from 'mongoose';
import { Incident } from '../models/Incident.js';

export async function dashboard(req: Request, res: Response) {
  const filter = req.user?.role === 'student'
    ? { reportedBy: new Types.ObjectId(req.user.id) }
    : {};
  const [summary] = await Incident.aggregate([
    { $match: filter },
    {
      $facet: {
        statuses: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        priorities: [{ $group: { _id: '$priority', count: { $sum: 1 } } }],
        categories: [{ $group: { _id: '$category', count: { $sum: 1 } } }]
      }
    }
  ]);
  const statusCount = (status: string) =>
    summary.statuses.find((item: { _id: string; count: number }) => item._id === status)?.count || 0;
  const open = statusCount('Open');
  const inProgress = statusCount('In Progress');
  const resolved = statusCount('Resolved');
  const closed = statusCount('Closed');
  res.json({
    total: open + inProgress + resolved + closed,
    open,
    inProgress,
    resolved,
    closed,
    priorities: summary.priorities.map((item: { _id: string; count: number }) => ({ name: item._id, value: item.count })),
    categories: summary.categories.map((item: { _id: string; count: number }) => ({ name: item._id, value: item.count }))
  });
}
