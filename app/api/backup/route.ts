import mongoose from 'mongoose';
import { ok, route, ApiError } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { User } from '@/models/User';
import { Challenge } from '@/models/Challenge';
import { SavingsBox } from '@/models/SavingsBox';
import { Transaction } from '@/models/Transaction';
import { restoreSchema } from '@/lib/validations';
import { CHALLENGE_TYPES, validateChallengeAmounts } from '@/lib/challengeGenerator';
import { syncMilestoneNotifications } from '@/lib/totals';
import type { ChallengeType } from '@/types';

export async function GET() {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const [user, challenges, boxes, transactions] = await Promise.all([
      User.findById(session.id).select('-passwordHash'),
      Challenge.find({ userId: session.id }),
      SavingsBox.find({ userId: session.id }),
      Transaction.find({ userId: session.id }),
    ]);
    return ok({
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: {
        name: user?.name,
        goalName: user?.goalName,
        motivationalMessage: user?.motivationalMessage,
        targetAmount: user?.targetAmount,
        profileImage: user?.profileImage,
      },
      challenges: challenges.map((c) => ({
        id: String(c._id),
        name: c.name,
        type: c.type,
        targetAmount: c.targetAmount,
        startDate: c.startDate,
        deadline: c.deadline,
        status: c.status,
        isActive: c.isActive,
        boxCount: c.boxCount,
      })),
      boxes: boxes.map((b) => ({
        id: String(b._id),
        challengeId: String(b.challengeId),
        boxIndex: b.boxIndex,
        label: b.label,
        amount: b.amount,
        isCompleted: b.isCompleted,
        completedAt: b.completedAt,
        transactionId: b.transactionId ? String(b.transactionId) : null,
        custom: b.custom,
      })),
      transactions: transactions.map((t) => ({
        id: String(t._id),
        challengeId: String(t.challengeId),
        savingsBoxId: t.savingsBoxId ? String(t.savingsBoxId) : null,
        amount: t.amount,
        date: t.date,
        paymentMethod: t.paymentMethod,
        note: t.note,
        status: t.status,
        type: t.type,
        idempotencyKey: t.idempotencyKey,
      })),
    });
  });
}

export async function POST(req: Request) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const body = await req.json().catch(() => ({}));
    if (body?.confirm !== true) {
      throw new ApiError(400, 'Confirmation is required to restore a backup');
    }
    const backup = restoreSchema.parse(body);

    // Validate every challenge's box sum before touching existing data.
    for (const c of backup.challenges) {
      if (!CHALLENGE_TYPES.includes(c.type as ChallengeType)) {
        throw new ApiError(400, `Invalid challenge type in backup: ${c.type}`);
      }
      const target = Number(c.targetAmount);
      if (!Number.isInteger(target) || target <= 0) {
        throw new ApiError(400, 'Invalid target amount in backup');
      }
      const ownBoxes = backup.boxes.filter((b: { challengeId: string }) => String(b.challengeId) === String(c.id));
      const validation = validateChallengeAmounts(
        ownBoxes.map((b: { amount: number }) => Number(b.amount)),
        target,
        { count: ownBoxes.length }
      );
      if (!validation.valid) {
        throw new ApiError(400, `Backup validation failed for "${c.name}": ${validation.errors.join(', ')}`);
      }
    }

    // Replace only this user's data; never touch the other person's records.
    await Promise.all([
      Transaction.deleteMany({ userId: session.id }),
      SavingsBox.deleteMany({ userId: session.id }),
      Challenge.deleteMany({ userId: session.id }),
    ]);

    const challengeIdMap = new Map<string, string>();
    const boxIdMap = new Map<string, string>();

    for (const c of backup.challenges) {
      const created = await Challenge.create({
        userId: session.id,
        name: c.name,
        type: c.type,
        targetAmount: c.targetAmount,
        startDate: c.startDate ? new Date(c.startDate) : new Date('2027-01-01T00:00:00.000Z'),
        deadline: c.deadline ? new Date(c.deadline) : new Date('2027-12-31T23:59:59.999Z'),
        status: c.status || 'active',
        isActive: Boolean(c.isActive),
        boxCount: Number(c.boxCount) || backup.boxes.filter((b: { challengeId: string }) => String(b.challengeId) === String(c.id)).length,
      });
      challengeIdMap.set(String(c.id), String(created._id));
    }

    for (const b of backup.boxes) {
      const challengeId = challengeIdMap.get(String(b.challengeId));
      if (!challengeId) continue;
      const created = await SavingsBox.create({
        userId: session.id,
        challengeId: new mongoose.Types.ObjectId(challengeId),
        boxIndex: b.boxIndex,
        label: b.label,
        amount: b.amount,
        isCompleted: Boolean(b.isCompleted),
        completedAt: b.completedAt ? new Date(b.completedAt) : null,
        custom: Boolean(b.custom),
      });
      boxIdMap.set(String(b.id), String(created._id));
    }

    for (const t of backup.transactions) {
      const challengeId = challengeIdMap.get(String(t.challengeId));
      if (!challengeId) continue;
      const oldBoxId = t.savingsBoxId ? boxIdMap.get(String(t.savingsBoxId)) : null;
      await Transaction.create({
        userId: session.id,
        challengeId: new mongoose.Types.ObjectId(challengeId),
        savingsBoxId: oldBoxId ? new mongoose.Types.ObjectId(oldBoxId) : null,
        amount: t.amount,
        date: t.date ? new Date(t.date) : new Date(),
        paymentMethod: t.paymentMethod,
        note: t.note || '',
        status: t.status || 'valid',
        type: t.type || 'custom',
        idempotencyKey: null,
      });
    }

    // Reconnect box -> transaction references.
    for (const b of backup.boxes) {
      if (!b.transactionId) continue;
      const newBoxId = boxIdMap.get(String(b.id));
      if (!newBoxId) continue;
      const oldTx = backup.transactions.find((t: { id: string }) => String(t.id) === String(b.transactionId));
      if (!oldTx) continue;
      const challengeId = challengeIdMap.get(String(oldTx.challengeId));
      if (!challengeId) continue;
      const linked = await Transaction.findOne({
        userId: session.id,
        challengeId,
        amount: oldTx.amount,
        date: new Date(oldTx.date),
      });
      if (linked) {
        await SavingsBox.updateOne(
          { _id: new mongoose.Types.ObjectId(newBoxId) },
          { transactionId: linked._id }
        );
      }
    }

    if (backup.profile) {
      const updates: Record<string, unknown> = {};
      if (backup.profile.name) updates.name = backup.profile.name;
      if (backup.profile.goalName) updates.goalName = backup.profile.goalName;
      if (backup.profile.motivationalMessage !== undefined) updates.motivationalMessage = backup.profile.motivationalMessage;
      if (backup.profile.targetAmount) updates.targetAmount = backup.profile.targetAmount;
      if (backup.profile.profileImage !== undefined) updates.profileImage = backup.profile.profileImage;
      await User.updateOne({ _id: session.id }, { $set: updates });
    }

    await syncMilestoneNotifications(session.id);
    return ok({ restored: true, challenges: challengeIdMap.size, boxes: boxIdMap.size });
  });
}
