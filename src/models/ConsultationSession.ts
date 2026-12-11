import mongoose, { Schema, Document, Model } from 'mongoose';
import type { ConsultationMode } from '@/lib/consultations';

export interface IConsultationSession extends Document {
  userId: mongoose.Types.ObjectId;
  astrologerId: mongoose.Types.ObjectId;
  mode: ConsultationMode;
  durationMinutes: number;
  readingId?: mongoose.Types.ObjectId;
  fundingSource: 'subscription' | 'topup';
  grossAmountPaise: number;
  platformFeePaise: number;
  astrologerEarningPaise: number;
  livekitRoomName: string;
  status: 'pending_accept' | 'active' | 'completed' | 'refunded' | 'cancelled';
  startedAt?: Date;
  endsAt?: Date;
  userRating?: number;
  createdAt: Date;
  updatedAt: Date;
}

const ConsultationSessionSchema: Schema<IConsultationSession> = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    astrologerId: { type: Schema.Types.ObjectId, ref: 'AstrologerProfile', required: true, index: true },
    mode: { type: String, enum: ['chat', 'video'], required: true },
    durationMinutes: { type: Number, required: true, min: 15, max: 120 },
    readingId: { type: Schema.Types.ObjectId, ref: 'Reading' },
    fundingSource: { type: String, enum: ['subscription', 'topup'], required: true },
    grossAmountPaise: { type: Number, required: true, min: 0 },
    platformFeePaise: { type: Number, required: true, min: 0 },
    astrologerEarningPaise: { type: Number, required: true, min: 0 },
    livekitRoomName: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ['pending_accept', 'active', 'completed', 'refunded', 'cancelled'],
      default: 'pending_accept',
      index: true,
    },
    startedAt: { type: Date },
    endsAt: { type: Date },
    userRating: { type: Number, min: 1, max: 5 },
  },
  { timestamps: true },
);

ConsultationSessionSchema.index({ userId: 1, createdAt: -1 });
ConsultationSessionSchema.index({ astrologerId: 1, status: 1, createdAt: -1 });

const ConsultationSession: Model<IConsultationSession> =
  mongoose.models.ConsultationSession ||
  mongoose.model<IConsultationSession>('ConsultationSession', ConsultationSessionSchema);

export default ConsultationSession;
