import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { ok, route, ApiError } from '@/lib/api';
import { ensureDefaultUsers, requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { User } from '@/models/User';
import { Challenge } from '@/models/Challenge';
import { Transaction } from '@/models/Transaction';
import { addMemberSchema, profileUpdateSchema } from '@/lib/validations';
import { computeProgress } from '@/lib/totals';
import {
  createDefaultChallengesForUser,
  getChallengeBundle,
  updateChallenge,
} from '@/lib/services/challengeService';
import { START_DATE, DEADLINE } from '@/lib/challengeGenerator';
import type { ITransaction } from '@/types';

function serializeLeanTx(tx: ITransaction, challengeMap: Map<string, string>) {
  return {
    id: String(tx._id),
    amount: tx.amount,
    date: new Date(tx.date).toISOString(),
    paymentMethod: tx.paymentMethod,
    note: tx.note || '',
    status: tx.status,
    type: tx.type,
    savingsBoxId: tx.savingsBoxId ? String(tx.savingsBoxId) : null,
    challengeId: String(tx.challengeId),
    challengeName: challengeMap.get(String(tx.challengeId)) || '',
  };
}

export async function GET() {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    await ensureDefaultUsers();
    const myOid = new mongoose.Types.ObjectId(session.id);

    // Strictly scoped to the logged-in user only — never exposes other members' savings.
    const [users, allChallenges, txTotals, recentAll] = await Promise.all([
      User.find({ _id: myOid }).lean(),
      Challenge.find({ userId: myOid })
        .select('userId name type targetAmount isActive status createdAt')
        .sort({ isActive: -1, createdAt: 1 })
        .lean(),
      Transaction.aggregate([
        { $match: { userId: myOid, status: 'valid' } },
        {
          $project: {
            userId: 1,
            amount: 1,
            month2027: {
              $cond: [
                {
                  $and: [
                    { $gte: ['$date', new Date('2027-01-01T00:00:00.000Z')] },
                    { $lt: ['$date', new Date('2028-01-01T00:00:00.000Z')] },
                  ],
                },
                { $month: '$date' },
                0,
              ],
            },
          },
        },
        {
          $group: {
            _id: { userId: '$userId', month: '$month2027' },
            saved: { $sum: '$amount' },
            deposits: { $sum: 1 },
          },
        },
      ]),
      Transaction.find({ userId: myOid, status: 'valid' }).sort({ date: -1 }).limit(10).lean(),
    ]);

    // Index challenges per user
    const challengesByUser = new Map<string, typeof allChallenges>();
    const allMaps = new Map<string, string>();
    for (const c of allChallenges) {
      const uid = String(c.userId);
      const list = challengesByUser.get(uid) || [];
      list.push(c);
      challengesByUser.set(uid, list);
      allMaps.set(String(c._id), c.name);
    }

    // Index totals & monthly buckets per user
    const totalsByUser = new Map<string, { saved: number; deposits: number }>();
    const monthlyByUser = new Map<string, { month: number; saved: number; deposits: number }[]>();
    for (const row of txTotals) {
      const uid = String(row._id.userId);
      const cur = totalsByUser.get(uid) || { saved: 0, deposits: 0 };
      cur.saved += row.saved || 0;
      cur.deposits += row.deposits || 0;
      totalsByUser.set(uid, cur);

      const m = row._id.month;
      if (m >= 1 && m <= 12) {
        let months = monthlyByUser.get(uid);
        if (!months) {
          months = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, saved: 0, deposits: 0 }));
          monthlyByUser.set(uid, months);
        }
        months[m - 1].saved += row.saved || 0;
        months[m - 1].deposits += row.deposits || 0;
      }
    }

    // Index up to 8 recent transactions per user from the single recent query
    const recentByUser = new Map<string, ITransaction[]>();
    for (const tx of recentAll) {
      const uid = String(tx.userId);
      const list = recentByUser.get(uid) || [];
      if (list.length < 8) {
        list.push(tx as unknown as ITransaction);
        recentByUser.set(uid, list);
      }
    }

    const emptyMonths = () => Array.from({ length: 12 }, (_, i) => ({ month: i + 1, saved: 0, deposits: 0 }));

    const people = users.map((user) => {
      const userId = String(user._id);
      const totals = totalsByUser.get(userId) || { saved: 0, deposits: 0 };
      const monthly = monthlyByUser.get(userId) || emptyMonths();
      const challenges = challengesByUser.get(userId) || [];
      const active = challenges.find((c) => c.isActive) || challenges[0];
      const recent = recentByUser.get(userId) || [];
      return {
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
        recentTransactions: recent.map((tx) => serializeLeanTx(tx, allMaps)),
      };
    });

    const combinedTarget = people.reduce((s, p) => s + p.user.targetAmount, 0);
    const combinedSaved = people.reduce((s, p) => s + p.progress.saved, 0);
    const combinedMonthly = Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      saved: people.reduce((s, p) => s + (p.monthly[i]?.saved || 0), 0),
      deposits: people.reduce((s, p) => s + (p.monthly[i]?.deposits || 0), 0),
    }));

    const userMap = new Map(people.map((p) => [p.user.id, p.user]));
    const recentTransactions = recentAll.slice(0, 10).map((tx) => ({
      ...serializeLeanTx(tx as unknown as ITransaction, allMaps),
      ownerId: String(tx.userId),
      ownerName: userMap.get(String(tx.userId))?.name || 'Unknown',
      ownerRole: userMap.get(String(tx.userId))?.role || 'person1',
    }));

    return ok({
      people,
      combined: {
        ...computeProgress(combinedSaved, combinedTarget),
        deposits: people.reduce((s, p) => s + p.deposits, 0),
        monthly: combinedMonthly,
        recentTransactions,
      },
      startDate: `${START_DATE}T00:00:00.000Z`,
      deadline: `${DEADLINE}T23:59:59.999Z`,
    });
  });
}

export async function POST(req: Request) {
  return route(async () => {
    await requireUser();
    await connectDB();
    const input = addMemberSchema.parse(await req.json());
    const baseSlug = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 24) || 'member';

    let role = baseSlug;
    let suffix = 2;
    while (await User.exists({ role })) {
      role = `${baseSlug}-${suffix++}`;
    }

    let email = `${role}@savings2027.local`;
    while (await User.exists({ email })) {
      email = `${role}-${crypto.randomBytes(2).toString('hex')}@savings2027.local`;
    }

    const passwordHash = await bcrypt.hash(process.env.PERSON1_PASSWORD || 'Savings2027!', 10);
    const user = await User.create({
      name: input.name,
      email,
      passwordHash,
      role,
      targetAmount: input.targetAmount,
      goalName: input.goalName || `${input.name}'s 2027 Savings`,
      motivationalMessage: input.motivationalMessage || 'Small steps every day build a year of abundance.',
    });

    await createDefaultChallengesForUser(user, input.targetAmount);

    return ok(
      {
        user: {
          id: String(user._id),
          name: user.name,
          email: user.email,
          role: user.role,
          profileImage: user.profileImage,
          goalName: user.goalName,
          motivationalMessage: user.motivationalMessage,
          targetAmount: user.targetAmount,
          notifications: user.notifications || [],
        },
      },
      201
    );
  });
}

export async function PATCH(req: Request) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const updates = profileUpdateSchema.parse(await req.json());
    const user = await User.findById(session.id);
    if (!user) throw new ApiError(404, 'Account not found');

    if (updates.name !== undefined) user.name = updates.name;
    if (updates.profileImage !== undefined) user.profileImage = updates.profileImage;
    if (updates.goalName !== undefined) user.goalName = updates.goalName;
    if (updates.motivationalMessage !== undefined) user.motivationalMessage = updates.motivationalMessage;

    if (updates.targetAmount !== undefined) {
      const active = await Challenge.findOne({ userId: session.id, isActive: true });
      if (active && updates.targetAmount !== active.targetAmount) {
        await updateChallenge({
          userId: session.id,
          challengeId: String(active._id),
          updates: { targetAmount: updates.targetAmount },
        });
      } else {
        user.targetAmount = updates.targetAmount;
      }
    }
    await user.save();
    const refreshed = await User.findById(session.id);
    return ok({
      user: {
        id: String(refreshed!._id),
        name: refreshed!.name,
        email: refreshed!.email,
        role: refreshed!.role,
        profileImage: refreshed!.profileImage,
        goalName: refreshed!.goalName,
        motivationalMessage: refreshed!.motivationalMessage,
        targetAmount: refreshed!.targetAmount,
        notifications: refreshed!.notifications,
      },
      activeChallenge: await getChallengeBundle(session.id),
    });
  });
}
