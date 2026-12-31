import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { z } from 'zod';
import { ApiError, ok, route } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { User } from '@/models/User';
import { Challenge } from '@/models/Challenge';
import { SavingsBox } from '@/models/SavingsBox';
import { Transaction } from '@/models/Transaction';
import { computeProgress, getSavingsFromTransactions } from '@/lib/totals';

const adminUpdateUserSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  email: z.string().trim().email().max(120).optional(),
  targetAmount: z.coerce.number().int().positive().max(100000000).optional(),
  goalName: z.string().trim().min(2).max(80).optional(),
  newPassword: z.string().min(6, 'Password must be at least 6 characters').max(100).optional(),
});

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    await requireAdmin();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, 'Invalid user ID');
    await connectDB();

    const user = await User.findById(id).lean();
    if (!user) throw new ApiError(404, 'User not found');

    const [totals, challenges, transactions] = await Promise.all([
      getSavingsFromTransactions({ userId: id }),
      Challenge.find({ userId: id }).sort({ isActive: -1, createdAt: 1 }).lean(),
      Transaction.find({ userId: id, status: 'valid' }).sort({ date: -1 }).limit(50).lean(),
    ]);

    const challengeMap = new Map(challenges.map((c) => [String(c._id), c.name]));

    return ok({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        isAdmin: Boolean(user.isAdmin || user.role === 'admin'),
        goalName: user.goalName,
        targetAmount: user.targetAmount,
        progress: computeProgress(totals.saved, user.targetAmount),
        deposits: totals.deposits,
      },
      challenges: challenges.map((c) => ({
        id: String(c._id),
        name: c.name,
        type: c.type,
        targetAmount: c.targetAmount,
        isActive: c.isActive,
        status: c.status,
      })),
      transactions: transactions.map((tx) => ({
        id: String(tx._id),
        amount: tx.amount,
        date: new Date(tx.date).toISOString(),
        paymentMethod: tx.paymentMethod,
        note: tx.note || '',
        type: tx.type,
        challengeName: challengeMap.get(String(tx.challengeId)) || '',
      })),
    });
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    await requireAdmin();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, 'Invalid user ID');
    const updates = adminUpdateUserSchema.parse(await req.json());
    await connectDB();

    const user = await User.findById(id).select('+passwordHash');
    if (!user) throw new ApiError(404, 'User not found');

    if (updates.email && updates.email.toLowerCase() !== user.email) {
      const taken = await User.exists({ email: updates.email.toLowerCase(), _id: { $ne: user._id } });
      if (taken) throw new ApiError(409, 'Email is already in use');
      user.email = updates.email.toLowerCase();
    }
    if (updates.name !== undefined) user.name = updates.name;
    if (updates.goalName !== undefined) user.goalName = updates.goalName;
    if (updates.targetAmount !== undefined) user.targetAmount = updates.targetAmount;
    if (updates.newPassword) {
      user.passwordHash = await bcrypt.hash(updates.newPassword, 10);
    }
    await user.save();

    return ok({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        isAdmin: Boolean(user.isAdmin || user.role === 'admin'),
        goalName: user.goalName,
        targetAmount: user.targetAmount,
      },
    });
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const admin = await requireAdmin();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(400, 'Invalid user ID');
    if (id === admin.id) {
      throw new ApiError(400, 'You cannot delete the currently signed-in admin account');
    }
    await connectDB();

    const user = await User.findById(id);
    if (!user) throw new ApiError(404, 'User not found');

    await Promise.all([
      Transaction.deleteMany({ userId: user._id }),
      SavingsBox.deleteMany({ userId: user._id }),
      Challenge.deleteMany({ userId: user._id }),
    ]);
    await User.deleteOne({ _id: user._id });

    return ok({ ok: true, deletedId: id, deletedName: user.name });
  });
}
