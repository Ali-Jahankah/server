import mongoose, { Schema, Types } from 'mongoose';

export interface IIncidentHistory {
  incident: Types.ObjectId;
  actor: Types.ObjectId;
  action: string;
  changes: Record<string, unknown>;
  createdAt: Date;
}

const historySchema = new Schema<IIncidentHistory>({
  incident: { type: Schema.Types.ObjectId, ref: 'Incident', required: true },
  actor: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  action: { type: String, required: true, maxlength: 120 },
  changes: { type: Schema.Types.Mixed, default: {} }
}, { timestamps: true });

historySchema.index({ incident: 1, createdAt: -1 });

export const IncidentHistory = mongoose.model<IIncidentHistory>('IncidentHistory', historySchema);
