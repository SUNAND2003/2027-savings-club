import mongoose, { Schema, type Model } from 'mongoose';
import type { ISavingsBox } from '@/types';

const savingsBoxSchema = new Schema<ISavingsBox>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    challengeId: { type: Schema.Types.ObjectId, ref: 'Challenge', required: true, index: true },
    boxIndex: { type: Number, required: true, min: 0 },
    label: { type: String, required: true },
    amount: { type: Number, required: true, min: 1 },
    isCompleted: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
    transactionId: { type: Schema.Types.ObjectId, ref: 'Transaction', default: null },
    custom: { type: Boolean, default: false },
  },
  { timestamps: true }
);

savingsBoxSchema.index({ challengeId: 1, boxIndex: 1 }, { unique: true });
savingsBoxSchema.index({ userId: 1, challengeId: 1, isCompleted: 1 });

export const SavingsBox: Model<ISavingsBox> =
  (mongoose.models.SavingsBox as Model<ISavingsBox>) ||
  mongoose.model<ISavingsBox>('SavingsBox', savingsBoxSchema);
