import mongoose, { Schema, type Model } from 'mongoose';
import type { ITransaction } from '@/types';

const transactionSchema = new Schema<ITransaction>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    challengeId: { type: Schema.Types.ObjectId, ref: 'Challenge', required: true, index: true },
    savingsBoxId: { type: Schema.Types.ObjectId, ref: 'SavingsBox', default: null },
    amount: { type: Number, required: true, min: 1 },
    date: { type: Date, required: true, default: Date.now },
    paymentMethod: {
      type: String,
      enum: ['Cash', 'UPI', 'Bank Transfer', 'Other'],
      required: true,
    },
    note: { type: String, trim: true, maxlength: 300, default: '' },
    status: {
      type: String,
      enum: ['valid', 'deleted', 'reversed'],
      default: 'valid',
      required: true,
    },
    type: { type: String, enum: ['box', 'custom'], default: 'custom' },
    idempotencyKey: { type: String, default: null },
  },
  { timestamps: true }
);

transactionSchema.index(
  { userId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'valid', idempotencyKey: { $type: 'string' } },
  }
);
transactionSchema.index({ userId: 1, status: 1, date: -1 });
transactionSchema.index({ userId: 1, challengeId: 1, status: 1 });

export const Transaction: Model<ITransaction> =
  (mongoose.models.Transaction as Model<ITransaction>) ||
  mongoose.model<ITransaction>('Transaction', transactionSchema);
