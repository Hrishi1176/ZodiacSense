import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IHoroscopeCache extends Document {
  cacheKey: string;
  rashi: string;
  timeframe: string;
  periodKey: string;
  language: string;
  result: string;
  plainSummary: Record<string, unknown>;
  expiresAt: Date;
}

const HoroscopeCacheSchema: Schema<IHoroscopeCache> = new Schema(
  {
    cacheKey: { type: String, required: true, unique: true, index: true },
    rashi: { type: String, required: true },
    timeframe: { type: String, required: true },
    periodKey: { type: String, required: true },
    language: { type: String, required: true },
    result: { type: String, required: true },
    plainSummary: { type: Schema.Types.Mixed, default: {} },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true },
);

const HoroscopeCache: Model<IHoroscopeCache> =
  mongoose.models.HoroscopeCache || mongoose.model<IHoroscopeCache>('HoroscopeCache', HoroscopeCacheSchema);

export default HoroscopeCache;
