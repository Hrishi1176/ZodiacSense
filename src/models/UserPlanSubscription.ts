import mongoose, { Schema, Document, Model } from 'mongoose';
import type { UserPlanCode } from '@/lib/consultations';

export interface IUserPlanSubscription extends Document {
  userId: mongoose.Types.ObjectId;
  planCode: UserPlanCode;
  status: 'active' | 'cancelled';
  includedChatMinutesRemaining: number;
  includedVideoMinutesRemaining: number;
  topupChatMinutes: number;
  topupVideoMinutes: number;
  renewsAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserPlanSubscriptionSchema: Schema<IUserPlanSubscription> = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    planCode: { type: String, enum: ['free', 'basic_99', 'plus_299'], default: 'free' },
    status: { type: String, enum: ['active', 'cancelled'], default: 'active' },
    includedChatMinutesRemaining: { type: Number, default: 0, min: 0 },
    includedVideoMinutesRemaining: { type: Number, default: 0, min: 0 },
    topupChatMinutes: { type: Number, default: 0, min: 0 },
    topupVideoMinutes: { type: Number, default: 0, min: 0 },
    renewsAt: { type: Date, default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) },
  },
  { timestamps: true },
);

const UserPlanSubscription: Model<IUserPlanSubscription> =
  mongoose.models.UserPlanSubscription ||
  mongoose.model<IUserPlanSubscription>('UserPlanSubscription', UserPlanSubscriptionSchema);

export default UserPlanSubscription;
