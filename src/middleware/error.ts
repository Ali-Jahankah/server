import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ message: 'Route not found' });
}

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (error instanceof mongoose.Error.CastError || error instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({ message: 'The submitted record information is invalid' });
  }
  if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
    return res.status(409).json({ message: 'A record with that information already exists' });
  }
  console.error(error);
  res.status(500).json({ message: 'An unexpected server error occurred' });
}
