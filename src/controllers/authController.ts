import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { User } from '../models/User.js';

export const registerSchema = z.object({
  name: z.string().min(2).max(80),
  email: z.string().email().max(120),
  password: z.string().min(8).max(72),
  department: z.string().max(80).optional()
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  department: z.string().trim().max(80).optional()
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: z.string().min(8).max(72)
});

function tokenFor(user: { _id: unknown; role: string }) {
  return jwt.sign(
    { id: String(user._id), role: user.role },
    process.env.JWT_SECRET || 'local-development-secret',
    { expiresIn: '8h' }
  );
}

export async function register(req: Request, res: Response) {
  const existing = await User.findOne({ email: req.body.email.toLowerCase() });
  if (existing) return res.status(409).json({ message: 'An account with this email already exists' });
  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const user = await User.create({
    name: req.body.name,
    email: req.body.email.toLowerCase(),
    passwordHash,
    department: req.body.department || 'General',
    role: 'student'
  });
  res.status(201).json({
    token: tokenFor(user),
    user: { id: user._id, name: user.name, email: user.email, role: user.role, department: user.department }
  });
}

export async function login(req: Request, res: Response) {
  const user = await User.findOne({ email: req.body.email.toLowerCase() }).select('+passwordHash');
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
    return res.status(401).json({ message: 'Email or password is incorrect' });
  }
  res.json({
    token: tokenFor(user),
    user: { id: user._id, name: user.name, email: user.email, role: user.role, department: user.department }
  });
}

export async function getProfile(req: Request, res: Response) {
  const user = await User.findById(req.user?.id);
  if (!user) return res.status(404).json({ message: 'User not found' });
  res.json({ id: user._id, name: user.name, email: user.email, role: user.role, department: user.department });
}

export async function updateProfile(req: Request, res: Response) {
  const user = await User.findByIdAndUpdate(
    req.user?.id,
    { name: req.body.name, department: req.body.department },
    { new: true, runValidators: true }
  );
  if (!user) return res.status(404).json({ message: 'User not found' });
  res.json({ id: user._id, name: user.name, email: user.email, role: user.role, department: user.department });
}

export async function changePassword(req: Request, res: Response) {
  const user = await User.findById(req.user?.id).select('+passwordHash');
  if (!user || !(await bcrypt.compare(req.body.currentPassword, user.passwordHash))) {
    return res.status(400).json({ message: 'Current password is incorrect' });
  }
  if (req.body.currentPassword === req.body.newPassword) {
    return res.status(400).json({ message: 'Choose a different password' });
  }
  user.passwordHash = await bcrypt.hash(req.body.newPassword, 12);
  await user.save();
  res.json({ message: 'Password updated' });
}

export async function listSupport(req: Request, res: Response) {
  const users = await User.find({ role: { $in: ['staff', 'admin'] } }).select('name email role department');
  res.json(users.map((user) => ({
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department
  })));
}
