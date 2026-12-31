import mongoose, { Schema, type Model } from 'mongoose';
import type { IChallenge } from '@/types';
import { CHALLENGE_TYPES, DEFAULT_TARGET, START_DATE, DEADLINE } from '@/lib/challengeGenerator';

const challengeSchema = new Schema<IChallenge>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    type: { type: String, enum: CHALLENGE_TYPES, required: true },
    targetAmount: { type: Number, required: true, min: 1, default: DEFAULT_TARGET },
    startDate: {
      type: Date,
      required: true,
      default: new Date(`${START_DATE}T00:00:00.000Z`),
    },
    deadline: {
      type: Date,
      required: true,
      default: new Date(`${DEADLINE}T23:59:59.999Z`),
    },
    status: { type: String, enum: ['active', 'completed', 'archived'], default: 'active' },
    isActive: { type: Boolean, default: false },
    boxCount: { type: Number, required: true, min: 1 },
  },
  { timestamps: true }
);

challengeSchema.index({ userId: 1, type: 1 }, { unique: true });
challengeSchema.index({ userId: 1, isActive: 1 });

export const Challenge: Model<IChallenge> =
  (mongoose.models.Challenge as Model<IChallenge>) ||
  mongoose.model<IChallenge>('Challenge', challengeSchema);
