import mongoose from 'mongoose';
import { Transaction } from '@/models/Transaction';
import { User } from '@/models/User';
import { Challenge } from '@/models/Challenge';

export const MILESTONES = [25, 50, 75, 100] as const;

function oid(id: string) {
  return new mongoose.Types.ObjectId(id);
}

/**
 * Savings are ALWAYS calculated from valid transactions, never from client
 * totals or denormalized balances.
 */
export async function getSavingsFromTransactions({
  userId,
  challengeId = null,
  from = null,
  to = null,
}: {
  userId: string;
  challengeId?: string | null;
  from?: Date | null;
  to?: Date | null;
}): Promise<{ saved: number; deposits: number }> {
  const match: Record<string, unknown> = { userId: oid(userId), status: 'valid' };
  if (challengeId) match.challengeId = oid(challengeId);
  if (from || to) {
    match.date = {};
    if (from) (match.date as Record<string, Date>).$gte = from;
    if (to) (match.date as Record<string, Date>).$lt = to;
  }

  const [row] = await Transaction.aggregate([
    { $match: match },
    { $group: { _id: null, saved: { $sum: '$amount' }, deposits: { $sum: 1 } } },
  ]);
  return { saved: row?.saved || 0, deposits: row?.deposits || 0 };
}

export async function getMonthlySavings({ userId, year = 2027 }: { userId: string; year?: number }) {
  const rows = await Transaction.aggregate([
    {
      $match: {
        userId: oid(userId),
        status: 'valid',
        date: {
          $gte: new Date(`${year}-01-01T00:00:00.000Z`),
          $lt: new Date(`${year + 1}-01-01T00:00:00.000Z`),
        },
      },
    },
    { $group: { _id: { $month: '$date' }, saved: { $sum: '$amount' }, deposits: { $sum: 1 } } },
  ]);

  const byMonth = Array.from({ length: 12 }, (_, i) => ({
    month: i + 1,
    saved: 0,
    deposits: 0,
  }));
  for (const r of rows) {
    if (r._id >= 1 && r._id <= 12) {
      byMonth[r._id - 1].saved = r.saved;
      byMonth[r._id - 1].deposits = r.deposits;
    }
  }
  return byMonth;
}

export function computeProgress(saved: number, target: number) {
  const rawPercentage = target > 0 ? Math.round((saved / target) * 10000) / 100 : 0;
  return {
    saved,
    target,
    remaining: Math.max(0, target - saved),
    percentage: Math.min(100, Math.max(0, rawPercentage)),
    rawPercentage,
  };
}

/** Create persistent milestone notifications exactly once per threshold. */
export async function syncMilestoneNotifications(userId: string): Promise<number[]> {
  const user = await User.findById(userId);
  if (!user) return [];
  const { saved } = await getSavingsFromTransactions({ userId });
  const progress = computeProgress(saved, user.targetAmount);
  const existing = new Set(
    (user.notifications || []).filter((n) => n.type === 'milestone').map((n) => n.milestone)
  );
  const reached: number[] = [];

  for (const milestone of MILESTONES) {
    if (progress.rawPercentage >= milestone && !existing.has(milestone)) {
      user.notifications.unshift({
        type: 'milestone',
        title: `${milestone}% Milestone Reached!`,
        message:
          milestone === 100
            ? `Congratulations! ${user.name} completed the ${user.goalName} goal of ₹${user.targetAmount.toLocaleString('en-IN')}.`
            : `${user.name} has saved ${milestone}% of their ₹${user.targetAmount.toLocaleString('en-IN')} goal. Keep going!`,
        milestone,
        read: false,
        createdAt: new Date(),
      });
      reached.push(milestone);
    }
  }

  const challenge = await Challenge.findOne({ userId, isActive: true });
  if (challenge) {
    const challengeTotals = await getSavingsFromTransactions({ userId, challengeId: String(challenge._id) });
    const nextStatus = challengeTotals.saved >= challenge.targetAmount ? 'completed' : 'active';
    if (challenge.status !== nextStatus) {
      challenge.status = nextStatus;
      await challenge.save();
    }
  }

  if (reached.length) await user.save();
  return reached;
}
