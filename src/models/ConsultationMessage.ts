import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IConsultationMessage extends Document {
  sessionId: mongoose.Types.ObjectId;
  senderId: mongoose.Types.ObjectId;
  senderRole: 'user' | 'astrologer';
  type: 'text' | 'audio' | 'chart_ref';
  body: string;
  mediaUrl?: string;
  createdAt: Date;
}

const ConsultationMessageSchema: Schema<IConsultationMessage> = new Schema(
  {
    sessionId: { type: Schema.Types.ObjectId, ref: 'ConsultationSession', required: true, index: true },
    senderId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    senderRole: { type: String, enum: ['user', 'astrologer'], required: true },
    type: { type: String, enum: ['text', 'audio', 'chart_ref'], default: 'text' },
    body: { type: String, required: true, maxlength: 2000 },
    mediaUrl: { type: String },
  },
  { timestamps: true },
);

ConsultationMessageSchema.index({ sessionId: 1, createdAt: 1 });

const ConsultationMessage: Model<IConsultationMessage> =
  mongoose.models.ConsultationMessage ||
  mongoose.model<IConsultationMessage>('ConsultationMessage', ConsultationMessageSchema);

export default ConsultationMessage;
