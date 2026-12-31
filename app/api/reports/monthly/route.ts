import mongoose from 'mongoose';
import { ok, route } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { Challenge } from '@/models/Challenge';
import { Transaction } from '@/models/Transaction';
import { User } from '@/models/User';
import { getMonthlySavings, getSavingsFromTransactions } from '@/lib/totals';
import { MONTHS } from '@/lib/challengeGenerator';

export async function GET(req: Request) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const year = Number(new URL(req.url).searchParams.get('year')) || 2027;
    const [monthly, totals, challenges, methodRows] = await Promise.all([
      getMonthlySavings({ userId: session.id, year }),
      getSavingsFromTransactions({ userId: session.id }),
      Challenge.find({ userId: session.id }).select('name targetAmount isActive').lean(),
      Transaction.aggregate([
        {
          $match: {
            userId: new mongoose.Types.ObjectId(session.id),
            status: 'valid',
            date: {
              $gte: new Date(`${year}-01-01T00:00:00.000Z`),
              $lt: new Date(`${year + 1}-01-01T00:00:00.000Z`),
            },
          },
        },
        { $group: { _id: '$paymentMethod', amount: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
    ]);

    const user = await User.findById(session.id);
    const target = user?.targetAmount || 100000;
    const monthlyTarget = Math.round((target / 12) * 100) / 100;
    const months = monthly.map((entry, i) => ({
      month: entry.month,
      monthName: MONTHS[i],
      monthlyTarget,
      actualSavings: entry.saved,
      totalDeposits: entry.deposits,
      remainingTarget: Math.max(0, monthlyTarget - entry.saved),
      percentage: monthlyTarget > 0
        ? Math.min(100, Math.round((entry.saved / monthlyTarget) * 10000) / 100)
        : 0,
    }));

    return ok({
      year,
      ownerName: user?.name || session.name,
      goalName: user?.goalName || '2027 Savings Challenge',
      annualTarget: target,
      monthlyTarget,
      annualSaved: totals.saved,
      annualRemaining: Math.max(0, target - totals.saved),
      annualPercentage: target > 0 ? Math.min(100, Math.round((totals.saved / target) * 10000) / 100) : 0,
      totalDeposits: totals.deposits,
      months,
      paymentMethods: methodRows.map((r) => ({ method: r._id, amount: r.amount, count: r.count })),
      challenges: challenges.map((c) => ({
        id: String(c._id),
        name: c.name,
        targetAmount: c.targetAmount,
        isActive: c.isActive,
      })),
    });
  });
}
