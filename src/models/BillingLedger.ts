import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IBillingLedger extends Document {
  userId?: mongoose.Types.ObjectId;
  astrologerId?: mongoose.Types.ObjectId;
  kind: 'user_sub' | 'user_time_topup' | 'astro_sub' | 'astro_daily_topup' | 'session_payout' | 'refund';
  amountPaise: number;
  currency: string;
  provider: 'razorpay' | 'stripe' | 'demo';
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const BillingLedgerSchema: Schema<IBillingLedger> = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    astrologerId: { type: Schema.Types.ObjectId, ref: 'AstrologerProfile', index: true },
    kind: {
      type: String,
      enum: ['user_sub', 'user_time_topup', 'astro_sub', 'astro_daily_topup', 'session_payout', 'refund'],
      required: true,
    },
    amountPaise: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    provider: { type: String, enum: ['razorpay', 'stripe', 'demo'], default: 'demo' },
    idempotencyKey: { type: String, required: true, unique: true },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

const BillingLedger: Model<IBillingLedger> =
  mongoose.models.BillingLedger ||
  mongoose.model<IBillingLedger>('BillingLedger', BillingLedgerSchema);

export default BillingLedger;
