import { Request, Response } from 'express';
import { z } from 'zod';
import { Types } from 'mongoose';
import { Incident } from '../models/Incident.js';
import { IncidentHistory } from '../models/IncidentHistory.js';
import { User } from '../models/User.js';

export const createIncidentSchema = z.object({
  title: z.string().min(5).max(120),
  description: z.string().min(10).max(3000),
  category: z.enum(['Accounts', 'Network', 'Hardware', 'Software', 'Learning Systems']),
  priority: z.enum(['Low', 'Medium', 'High', 'Critical']),
  contactPreference: z.enum(['Email', 'Phone'])
});

export const updateIncidentSchema = z.object({
  status: z.enum(['Open', 'In Progress', 'Resolved', 'Closed']).optional(),
  assignedTo: z.string().nullable().optional(),
  resolutionNotes: z.string().max(3000).optional()
});

function ownerId(value: unknown): string {
  if (typeof value === 'object' && value !== null && '_id' in value) {
    return String(value._id);
  }
  return String(value);
}

const statusTransitions: Record<string, string[]> = {
  Open: ['In Progress'],
  'In Progress': ['Resolved'],
  Resolved: ['Closed'],
  Closed: []
};

export async function createIncident(req: Request, res: Response) {
  const incident = await Incident.create({ ...req.body, reportedBy: req.user?.id });
  await IncidentHistory.create({
    incident: incident._id,
    actor: req.user?.id,
    action: 'Incident reported',
    changes: { status: 'Open', priority: incident.priority }
  });
  res.status(201).json(incident);
}

export async function listIncidents(req: Request, res: Response) {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  const filter: Record<string, unknown> = {};
  if (req.user?.role === 'student') filter.reportedBy = req.user.id;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.assignedTo) filter.assignedTo = req.query.assignedTo;
  if (typeof req.query.search === 'string' && req.query.search.trim()) {
    filter.$text = { $search: req.query.search.trim() };
  }
  const sortBy = req.query.sortBy === 'updatedAt' ? 'updatedAt' : 'createdAt';
  const sortOrder = req.query.sortOrder === 'asc' ? 1 : -1;

  const [incidents, total] = await Promise.all([
    Incident.find(filter)
      .populate('reportedBy', 'name email department')
      .populate('assignedTo', 'name email department')
      .sort({ [sortBy]: sortOrder })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Incident.countDocuments(filter)
  ]);
  res.json({ incidents, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}

export async function getIncident(req: Request, res: Response) {
  const incident = await Incident.findById(req.params.id)
    .populate('reportedBy', 'name email department')
    .populate('assignedTo', 'name email department');
  if (!incident) return res.status(404).json({ message: 'Incident not found' });
  if (req.user?.role === 'student' && ownerId(incident.reportedBy) !== req.user.id) {
    return res.status(403).json({ message: 'You cannot access this incident' });
  }
  res.json(incident);
}

export async function updateIncident(req: Request, res: Response) {
  if (Object.keys(req.body).length === 0) {
    return res.status(400).json({ message: 'Provide at least one incident change' });
  }
  const incident = await Incident.findById(req.params.id);
  if (!incident) return res.status(404).json({ message: 'Incident not found' });

  if (req.body.assignedTo) {
    if (!Types.ObjectId.isValid(req.body.assignedTo)) {
      return res.status(400).json({ message: 'Assigned staff member is invalid' });
    }
    const assignedUser = await User.findById(req.body.assignedTo);
    if (!assignedUser || !['staff', 'admin'].includes(assignedUser.role)) {
      return res.status(400).json({ message: 'Incidents can only be assigned to support staff' });
    }
  }

  if (req.body.status && req.body.status !== incident.status &&
    !statusTransitions[incident.status].includes(req.body.status)) {
    return res.status(400).json({
      message: `An incident cannot move from ${incident.status} to ${req.body.status}`
    });
  }

  const changes: Record<string, unknown> = {};
  for (const field of ['status', 'assignedTo', 'resolutionNotes'] as const) {
    if (req.body[field] !== undefined) {
      changes[field] = req.body[field];
      (incident as unknown as Record<string, unknown>)[field] = req.body[field];
    }
  }
  await incident.save();
  await IncidentHistory.create({
    incident: incident._id,
    actor: req.user?.id,
    action: 'Incident updated',
    changes
  });
  res.json(incident);
}

export async function getHistory(req: Request, res: Response) {
  const incident = await Incident.findById(req.params.id);
  if (!incident) return res.status(404).json({ message: 'Incident not found' });
  if (req.user?.role === 'student' && ownerId(incident.reportedBy) !== req.user.id) {
    return res.status(403).json({ message: 'You cannot access this incident' });
  }
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  const [history, total] = await Promise.all([
    IncidentHistory.find({ incident: incident._id })
      .populate('actor', 'name role')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    IncidentHistory.countDocuments({ incident: incident._id })
  ]);
  if (req.query.page !== undefined || req.query.limit !== undefined) {
    return res.json({ history, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  }
  res.json(history);
}
