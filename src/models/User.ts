import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IUser extends Document {
  name: string;
  email: string;
  password?: string;
  image?: string;
  provider: 'credentials' | 'google';
  birthDetails?: {
    name: string;
    date: string;
    time: string;
    timeUnknown?: boolean;
    location: string;
    lat?: number;
    lng?: number;
    timezone?: string;
  };
  analyticsCache?: {
    lastReadingId: string;
    readingCount: number;
    summaryByLang: Record<string, string>;
    updatedAt: Date;
  };
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema: Schema<IUser> = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, index: true },
    password: { type: String },
    image: { type: String },
    provider: { type: String, enum: ['credentials', 'google'], default: 'credentials' },
    birthDetails: {
      name: { type: String },
      date: { type: String },
      time: { type: String },
      timeUnknown: { type: Boolean, default: false },
      location: { type: String },
      lat: { type: Number },
      lng: { type: Number },
      timezone: { type: String },
    },
    analyticsCache: {
      lastReadingId: { type: String },
      readingCount: { type: Number },
      summaryByLang: { type: Schema.Types.Mixed, default: {} },
      updatedAt: { type: Date },
    },
  },
  { timestamps: true },
);

const User: Model<IUser> = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);

export default User;
