import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { ApiError, ok, route } from '@/lib/api';
import { requireAdmin } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { User } from '@/models/User';
import { Challenge } from '@/models/Challenge';
import { SavingsBox } from '@/models/SavingsBox';
import { Transaction } from '@/models/Transaction';
import { computeProgress } from '@/lib/totals';
import { createDefaultChallengesForUser } from '@/lib/services/challengeService';

const adminCreateUserSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  email: z.string().trim().email('Enter a valid email').max(120),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  targetAmount: z.coerce.number().int().positive().max(100000000).default(100000),
  isAdmin: z.boolean().optional().default(false),
});

export async function GET() {
  return route(async () => {
    await requireAdmin();
    await connectDB();

    const [users, challenges, txTotals, boxTotals, recentTxs] = await Promise.all([
      User.find({}).sort({ isAdmin: -1, createdAt: 1 }).lean(),
      Challenge.find({}).select('userId name type targetAmount isActive status').lean(),
      Transaction.aggregate([
        { $match: { status: 'valid' } },
        {
          $group: {
            _id: '$userId',
            saved: { $sum: '$amount' },
            deposits: { $sum: 1 },
          },
        },
      ]),
      SavingsBox.aggregate([
        {
          $group: {
            _id: '$userId',
            totalBoxes: { $sum: 1 },
            completedBoxes: { $sum: { $cond: ['$isCompleted', 1, 0] } },
          },
        },
      ]),
      Transaction.find({ status: 'valid' }).sort({ date: -1 }).limit(25).lean(),
    ]);

    const txByUser = new Map<string, { saved: number; deposits: number }>();
    for (const r of txTotals) txByUser.set(String(r._id), { saved: r.saved || 0, deposits: r.deposits || 0 });

    const boxesByUser = new Map<string, { totalBoxes: number; completedBoxes: number }>();
    for (const r of boxTotals) {
      boxesByUser.set(String(r._id), { totalBoxes: r.totalBoxes || 0, completedBoxes: r.completedBoxes || 0 });
    }

    const challengeMap = new Map(challenges.map((c) => [String(c._id), c.name]));
    const challengesByUser = new Map<string, typeof challenges>();
    for (const c of challenges) {
      const uid = String(c.userId);
      const list = challengesByUser.get(uid) || [];
      list.push(c);
      challengesByUser.set(uid, list);
    }

    const userNameMap = new Map(users.map((u) => [String(u._id), u.name]));

    const memberRows = users.map((u) => {
      const id = String(u._id);
      const t = txByUser.get(id) || { saved: 0, deposits: 0 };
      const b = boxesByUser.get(id) || { totalBoxes: 0, completedBoxes: 0 };
      const userChallenges = challengesByUser.get(id) || [];
      const active = userChallenges.find((c) => c.isActive) || userChallenges[0];
      return {
        id,
        name: u.name,
        email: u.email,
        role: u.role,
        isAdmin: Boolean(u.isAdmin || u.role === 'admin'),
        goalName: u.goalName,
        targetAmount: u.targetAmount,
        progress: computeProgress(t.saved, u.targetAmount),
        deposits: t.deposits,
        completedBoxes: b.completedBoxes,
        totalBoxes: b.totalBoxes,
        activeChallenge: active ? active.name : 'None',
        challengeCount: userChallenges.length,
        createdAt: u.createdAt ? new Date(u.createdAt).toISOString() : null,
      };
    });

    const regularMembers = memberRows.filter((m) => !m.isAdmin);
    const summary = {
      totalUsers: regularMembers.length,
      totalTarget: regularMembers.reduce((s, m) => s + m.targetAmount, 0),
      totalSaved: regularMembers.reduce((s, m) => s + m.progress.saved, 0),
      totalRemaining: regularMembers.reduce((s, m) => s + m.progress.remaining, 0),
      totalDeposits: regularMembers.reduce((s, m) => s + m.deposits, 0),
    };

    const recentTransactions = recentTxs.map((tx) => ({
      id: String(tx._id),
      ownerId: String(tx.userId),
      ownerName: userNameMap.get(String(tx.userId)) || 'Deleted user',
      challengeName: challengeMap.get(String(tx.challengeId)) || '',
      amount: tx.amount,
      paymentMethod: tx.paymentMethod,
      note: tx.note || '',
      date: new Date(tx.date).toISOString(),
    }));

    return ok({ users: memberRows, summary, recentTransactions });
  });
}

export async function POST(req: Request) {
  return route(async () => {
    await requireAdmin();
    const input = adminCreateUserSchema.parse(await req.json());
    await connectDB();

    const email = input.email.toLowerCase();
    if (await User.exists({ email })) {
      throw new ApiError(409, 'An account with this email already exists');
    }

    const baseSlug =
      input.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 24) || 'member';

    let role = baseSlug;
    let suffix = 2;
    while (await User.exists({ role })) {
      role = `${baseSlug}-${suffix++}`;
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await User.create({
      name: input.name,
      email,
      passwordHash,
      role,
      isAdmin: input.isAdmin,
      targetAmount: input.targetAmount,
      goalName: input.isAdmin ? 'Admin Control Panel' : `${input.name}'s 2027 Savings`,
      motivationalMessage: 'Small steps every day build a year of abundance.',
    });

    if (!input.isAdmin) {
      await createDefaultChallengesForUser(user, input.targetAmount);
    }

    return ok(
      {
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          role: user.role,
          isAdmin: Boolean(user.isAdmin),
          targetAmount: user.targetAmount,
        },
      },
      201
    );
  });
}
