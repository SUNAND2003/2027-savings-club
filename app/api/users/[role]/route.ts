import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import { ok, route, ApiError } from '@/lib/api';
import { requireUser, SESSION_COOKIE } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { User } from '@/models/User';
import { Challenge } from '@/models/Challenge';
import { SavingsBox } from '@/models/SavingsBox';
import { Transaction } from '@/models/Transaction';
import { computeProgress, getMonthlySavings, getSavingsFromTransactions } from '@/lib/totals';
import { getChallengeMap, serializeTransaction } from '@/lib/services/challengeService';
import { DEADLINE } from '@/lib/challengeGenerator';

async function findMemberByParam(param: string) {
  const raw = decodeURIComponent(param).trim();
  const lower = raw.toLowerCase();
  const normalized = lower === 'person-1' ? 'person1' : lower === 'person-2' ? 'person2' : lower;
  let user = await User.findOne({ role: normalized });
  if (!user && mongoose.Types.ObjectId.isValid(raw)) {
    user = await User.findById(raw);
  }
  return user;
}

export async function GET(_req: Request, { params }: { params: Promise<{ role: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { role } = await params;
    const user = await findMemberByParam(role);
    if (!user) throw new ApiError(404, 'Member not found');

    const userId = String(user._id);
    if (userId !== session.id) {
      throw new ApiError(403, 'You can only view your own savings profile');
    }

    const [totals, monthly, challenges, recent, challengeMap] = await Promise.all([
      getSavingsFromTransactions({ userId }),
      getMonthlySavings({ userId, year: 2027 }),
      Challenge.find({ userId }).sort({ isActive: -1, createdAt: 1 }),
      Transaction.find({ userId, status: 'valid' }).sort({ date: -1 }).limit(8),
      getChallengeMap(userId),
    ]);
    const active = challenges.find((c) => c.isActive) || challenges[0];

    return ok({
      user: {
        id: userId,
        name: user.name,
        email: user.email,
        role: user.role,
        profileImage: user.profileImage,
        goalName: user.goalName,
        motivationalMessage: user.motivationalMessage,
        targetAmount: user.targetAmount,
        notifications: user.notifications || [],
      },
      isOwnAccount: true,
      readOnly: false,
      progress: computeProgress(totals.saved, user.targetAmount),
      deposits: totals.deposits,
      monthly,
      challenges: challenges.map((c) => ({
        id: String(c._id),
        name: c.name,
        type: c.type,
        targetAmount: c.targetAmount,
        isActive: c.isActive,
        status: c.status,
      })),
      activeChallengeId: active ? String(active._id) : null,
      recentTransactions: recent.map((tx) => serializeTransaction(tx, challengeMap)),
      deadline: `${DEADLINE}T23:59:59.999Z`,
    });
  });
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ role: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { role } = await params;
    const user = await findMemberByParam(role);
    if (!user) throw new ApiError(404, 'Member not found');

    const deletedId = String(user._id);
    if (deletedId !== session.id) {
      throw new ApiError(403, 'You can only delete your own profile');
    }

    const deletedRole = user.role;
    const deletedName = user.name;

    await Promise.all([
      Transaction.deleteMany({ userId: user._id }),
      SavingsBox.deleteMany({ userId: user._id }),
      Challenge.deleteMany({ userId: user._id }),
    ]);
    await User.deleteOne({ _id: user._id });

    const res = NextResponse.json({
      ok: true,
      deletedId,
      deletedRole,
      deletedName,
      signedOut: true,
      nextActiveUser: null,
    });
    res.cookies.set(SESSION_COOKIE, '', {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });
    return res;
  });
}
