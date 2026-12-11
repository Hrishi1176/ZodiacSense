import mongoose, { Schema, Document, Model } from 'mongoose';
import type { AstrologerPlanCode } from '@/lib/consultations';

export interface IAstrologerPlanQuota extends Document {
  astrologerId: mongoose.Types.ObjectId;
  planCode: AstrologerPlanCode;
  dayKey: string;
  dailyUsersLimit: number;
  dailyUsersUsed: number;
  dailyTopupUsersAdded: number;
  monthKey: string;
  monthlyUsersLimit: number;
  monthlyUsersUsed: number;
  createdAt: Date;
  updatedAt: Date;
}

const AstrologerPlanQuotaSchema: Schema<IAstrologerPlanQuota> = new Schema(
  {
    astrologerId: { type: Schema.Types.ObjectId, ref: 'AstrologerProfile', required: true, unique: true, index: true },
    planCode: { type: String, enum: ['starter_199', 'pro_599', 'master_1299'], default: 'starter_199' },
    dayKey: { type: String, required: true },
    dailyUsersLimit: { type: Number, default: 3, min: 1 },
    dailyUsersUsed: { type: Number, default: 0, min: 0 },
    dailyTopupUsersAdded: { type: Number, default: 0, min: 0 },
    monthKey: { type: String, required: true },
    monthlyUsersLimit: { type: Number, default: 45, min: 1 },
    monthlyUsersUsed: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

const AstrologerPlanQuota: Model<IAstrologerPlanQuota> =
  mongoose.models.AstrologerPlanQuota ||
  mongoose.model<IAstrologerPlanQuota>('AstrologerPlanQuota', AstrologerPlanQuotaSchema);

export default AstrologerPlanQuota;
