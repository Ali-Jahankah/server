import mongoose, { Schema, Types } from 'mongoose';

export type IncidentStatus = 'Open' | 'In Progress' | 'Resolved' | 'Closed';
export type IncidentPriority = 'Low' | 'Medium' | 'High' | 'Critical';

export interface IIncident {
  title: string;
  description: string;
  category: 'Accounts' | 'Network' | 'Hardware' | 'Software' | 'Learning Systems';
  priority: IncidentPriority;
  status: IncidentStatus;
  reportedBy: Types.ObjectId;
  assignedTo?: Types.ObjectId;
  resolutionNotes: string;
  contactPreference: 'Email' | 'Phone';
  createdAt: Date;
  updatedAt: Date;
}

const incidentSchema = new Schema<IIncident>({
  title: { type: String, required: true, minlength: 5, maxlength: 120, trim: true },
  description: { type: String, required: true, minlength: 10, maxlength: 3000, trim: true },
  category: { type: String, required: true, enum: ['Accounts', 'Network', 'Hardware', 'Software', 'Learning Systems'] },
  priority: { type: String, required: true, enum: ['Low', 'Medium', 'High', 'Critical'], default: 'Medium' },
  status: { type: String, required: true, enum: ['Open', 'In Progress', 'Resolved', 'Closed'], default: 'Open' },
  reportedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  assignedTo: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  resolutionNotes: { type: String, maxlength: 3000, default: '' },
  contactPreference: { type: String, enum: ['Email', 'Phone'], default: 'Email' }
}, { timestamps: true });

incidentSchema.index({ status: 1, priority: -1, createdAt: -1 });
incidentSchema.index({ title: 'text', description: 'text' });

export const Incident = mongoose.model<IIncident>('Incident', incidentSchema);
