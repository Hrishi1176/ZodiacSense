import mongoose, { Schema, Document, Model } from 'mongoose';
import type { AstrologerPlanCode } from '@/lib/consultations';

export interface IAstrologerProfile extends Document {
  userId: mongoose.Types.ObjectId;
  displayName: string;
  bio: string;
  languages: string[];
  specialties: string[];
  experienceYears: number;
  planCode: AstrologerPlanCode;
  kycStatus: 'pending' | 'approved' | 'rejected';
  isOnline: boolean;
  supportsChat: boolean;
  supportsVideo: boolean;
  ratingAvg: number;
  ratingCount: number;
  totalConsultations: number;
  totalEarningsPaise: number;
  createdAt: Date;
  updatedAt: Date;
}

const AstrologerProfileSchema: Schema<IAstrologerProfile> = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    displayName: { type: String, required: true, trim: true },
    bio: { type: String, default: '', maxlength: 500 },
    languages: { type: [String], default: ['English', 'Hindi'] },
    specialties: { type: [String], default: ['Vedic Kundali'] },
    experienceYears: { type: Number, default: 2, min: 0, max: 70 },
    planCode: { type: String, enum: ['starter_199', 'pro_599', 'master_1299'], default: 'starter_199' },
    kycStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
    isOnline: { type: Boolean, default: false, index: true },
    supportsChat: { type: Boolean, default: true },
    supportsVideo: { type: Boolean, default: true },
    ratingAvg: { type: Number, default: 4.8, min: 1, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    totalConsultations: { type: Number, default: 0, min: 0 },
    totalEarningsPaise: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

const AstrologerProfile: Model<IAstrologerProfile> =
  mongoose.models.AstrologerProfile ||
  mongoose.model<IAstrologerProfile>('AstrologerProfile', AstrologerProfileSchema);

export default AstrologerProfile;
