import mongoose, { Schema, type Model } from 'mongoose';
import type { IUser } from '@/types';

const notificationSchema = new Schema(
  {
    type: { type: String, enum: ['milestone', 'info'], required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    milestone: { type: Number, default: null },
    read: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    passwordHash: { type: String, required: true, select: false },
    profileImage: { type: String, default: '' },
    role: { type: String, required: true, trim: true, lowercase: true },
    isAdmin: { type: Boolean, default: false },
    goalName: { type: String, trim: true, maxlength: 80, default: '2027 Savings Challenge' },
    targetAmount: { type: Number, required: true, min: 1, default: 100000 },
    motivationalMessage: {
      type: String,
      trim: true,
      maxlength: 200,
      default: 'Small steps every day build a year of abundance.',
    },
    notifications: { type: [notificationSchema], default: [] },
  },
  { timestamps: true }
);

userSchema.index({ role: 1 }, { unique: true });

// Clear stale cached User model during dev HMR if schema changed (legacy enum or missing isAdmin).
const existingUserModel = mongoose.models.User as Model<IUser> | undefined;
if (existingUserModel) {
  const rolePath = existingUserModel.schema.path('role') as { enumValues?: string[] } | undefined;
  const hasIsAdmin = Boolean(existingUserModel.schema.path('isAdmin'));
  if ((rolePath?.enumValues && rolePath.enumValues.length > 0) || !hasIsAdmin) {
    mongoose.deleteModel('User');
  }
}

export const User: Model<IUser> =
  (mongoose.models.User as Model<IUser>) || mongoose.model<IUser>('User', userSchema);
