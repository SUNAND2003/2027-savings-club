import mongoose from 'mongoose';
import { ApiError } from '@/lib/api';
import { User } from '@/models/User';
import { Challenge } from '@/models/Challenge';
import { SavingsBox } from '@/models/SavingsBox';
import { Transaction } from '@/models/Transaction';
import { getSavingsFromTransactions, syncMilestoneNotifications } from '@/lib/totals';
import {
  BOX_DENOMINATIONS,
  CHALLENGE_TYPES,
  CHALLENGE_DEFAULTS,
  DEFAULT_TARGET,
  START_DATE,
  DEADLINE,
  MONTHS,
  generateChallengeAmounts,
  redistributeRemaining,
  validateChallengeAmounts,
} from '@/lib/challengeGenerator';
import type {
  ChallengeBundle,
  ChallengeDTO,
  ChallengeType,
  IChallenge,
  ISavingsBox,
  ITransaction,
  IUser,
  PaymentMethod,
  TransactionDTO,
} from '@/types';

function boxLabel(type: ChallengeType, index: number): string {
  switch (type) {
    case '52 Week Challenge':
      return `Week ${index + 1}`;
    case 'Daily Savings Challenge': {
      const date = new Date(Date.UTC(2027, 0, 1 + index));
      return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()].slice(0, 3)}`;
    }
    case 'Monthly Savings Challenge':
      return MONTHS[index] || `Month ${index + 1}`;
    case '250 Box Challenge':
      return `Box ${index + 1}`;
    default:
      return `Step ${index + 1}`;
  }
}

export async function createDefaultChallengesForUser(user: IUser, targetAmount = DEFAULT_TARGET) {
  const created: IChallenge[] = [];
  for (const type of CHALLENGE_TYPES) {
    const boxCount = CHALLENGE_DEFAULTS[type].boxCount;
    const amounts = generateChallengeAmounts({ challengeType: type, targetAmount, boxCount });
    const validation = validateChallengeAmounts(amounts, targetAmount, { count: boxCount });
    if (!validation.valid) {
      throw new Error(`Failed generating ${type}: ${validation.errors.join(', ')}`);
    }

    const challenge = await Challenge.create({
      userId: user._id,
      name: type,
      type,
      targetAmount,
      boxCount,
      startDate: new Date(`${START_DATE}T00:00:00.000Z`),
      deadline: new Date(`${DEADLINE}T23:59:59.999Z`),
      status: 'active',
      isActive: type === '250 Box Challenge',
    });

    await SavingsBox.insertMany(
      amounts.map((amount, boxIndex) => ({
        userId: user._id,
        challengeId: challenge._id,
        boxIndex,
        label: boxLabel(type, boxIndex),
        amount,
        isCompleted: false,
        completedAt: null,
        transactionId: null,
        custom: false,
      }))
    );
    created.push(challenge);
  }
  return created;
}

export async function getOwnedChallenge(userId: string, challengeId: string): Promise<IChallenge> {
  const challenge = await Challenge.findOne({ _id: challengeId, userId });
  if (!challenge) throw new ApiError(404, 'Challenge not found for this account');
  return challenge;
}

export async function getActiveChallenge(userId: string): Promise<IChallenge> {
  let challenge: IChallenge | null = await Challenge.findOne({ userId, isActive: true });
  if (!challenge) {
    challenge = await Challenge.findOne({ userId }).sort({ createdAt: 1 });
    if (!challenge) {
      const user = await User.findById(userId);
      if (!user) throw new ApiError(404, 'Account not found');
      const created = await createDefaultChallengesForUser(user, user.targetAmount);
      challenge = created[0];
      await Challenge.updateOne({ _id: challenge._id }, { $set: { isActive: true } });
      challenge.isActive = true;
    }
  }
  if (!challenge) throw new ApiError(404, 'No challenge available for this account');
  return challenge;
}

export async function getChallengeBundle(userId: string, challengeId?: string | null): Promise<ChallengeBundle> {
  const challenge = challengeId
    ? await getOwnedChallenge(userId, challengeId)
    : await getActiveChallenge(userId);

  const [boxes, txStats] = await Promise.all([
    SavingsBox.find({ userId, challengeId: challenge._id }).sort({ boxIndex: 1 }),
    getSavingsFromTransactions({ userId, challengeId: String(challenge._id) }),
  ]);

  const completedBoxes = boxes.filter((b) => b.isCompleted).length;
  const boxTotal = boxes.reduce((sum, b) => sum + b.amount, 0);
  const labels = CHALLENGE_DEFAULTS[challenge.type];
  const target = challenge.targetAmount;

  const dto: ChallengeDTO = {
    id: String(challenge._id),
    name: challenge.name,
    type: challenge.type,
    targetAmount: target,
    startDate: challenge.startDate.toISOString(),
    deadline: challenge.deadline.toISOString(),
    status: challenge.status,
    isActive: challenge.isActive,
    boxCount: boxes.length,
    unit: labels.unit,
    plural: labels.plural,
    columns: labels.columns,
  };

  return {
    challenge: dto,
    boxes: boxes.map((b) => ({
      id: String(b._id),
      boxIndex: b.boxIndex,
      label: b.label,
      amount: b.amount,
      isCompleted: b.isCompleted,
      completedAt: b.completedAt ? b.completedAt.toISOString() : null,
      transactionId: b.transactionId ? String(b.transactionId) : null,
      custom: b.custom,
    })),
    stats: {
      saved: txStats.saved,
      deposits: txStats.deposits,
      boxTotal,
      target,
      remaining: Math.max(0, target - txStats.saved),
      percentage: target > 0 ? Math.min(100, Math.round((txStats.saved / target) * 10000) / 100) : 0,
      completedBoxes,
      remainingBoxes: boxes.length - completedBoxes,
      totalBoxes: boxes.length,
      amountsValid: boxTotal === target,
    },
  };
}

export function serializeTransaction(
  tx: ITransaction,
  challengeMap: Map<string, string>
): TransactionDTO {
  return {
    id: String(tx._id),
    amount: tx.amount,
    date: tx.date.toISOString(),
    paymentMethod: tx.paymentMethod,
    note: tx.note,
    status: tx.status,
    type: tx.type,
    savingsBoxId: tx.savingsBoxId ? String(tx.savingsBoxId) : null,
    challengeId: String(tx.challengeId),
    challengeName: challengeMap.get(String(tx.challengeId)) || 'Savings Challenge',
  };
}

export async function getChallengeMap(userId: string): Promise<Map<string, string>> {
  const challenges = await Challenge.find({ userId }).select('name').lean();
  return new Map(challenges.map((c) => [String(c._id), c.name]));
}

async function checkIdempotency(userId: string, key?: string | null): Promise<ITransaction | null> {
  if (!key) return null;
  return Transaction.findOne({ userId, idempotencyKey: key, status: 'valid' });
}

export async function depositToBox({
  userId,
  challengeId,
  boxId,
  paymentMethod = 'UPI',
  note = '',
  date = new Date(),
  idempotencyKey = null,
  customAmount,
}: {
  userId: string;
  challengeId: string;
  boxId: string;
  paymentMethod?: PaymentMethod;
  note?: string;
  date?: Date;
  idempotencyKey?: string | null;
  customAmount?: number;
}) {
  const existing = await checkIdempotency(userId, idempotencyKey);
  if (existing) {
    const box = existing.savingsBoxId
      ? await SavingsBox.findById(existing.savingsBoxId)
      : null;
    return { transaction: existing, box, milestones: [] as number[], duplicateRequest: true };
  }

  const challenge = await getOwnedChallenge(userId, challengeId);
  const box = await SavingsBox.findOne({ _id: boxId, userId, challengeId: challenge._id });
  if (!box) throw new ApiError(404, 'Savings box not found for this account');
  if (box.isCompleted) throw new ApiError(409, 'This box has already been deposited');

  const isCustom = customAmount !== undefined && customAmount !== box.amount;
  if (isCustom && (!Number.isInteger(customAmount) || customAmount <= 0)) {
    throw new ApiError(400, 'Deposit amount must be a positive whole number');
  }
  const finalAmount = isCustom ? customAmount : box.amount;

  const transaction = await Transaction.create({
    userId,
    challengeId: challenge._id,
    savingsBoxId: box._id,
    amount: finalAmount,
    date,
    paymentMethod,
    note,
    status: 'valid',
    type: 'box',
    idempotencyKey,
  });

  // Atomic claim prevents two concurrent requests from completing the same box.
  const claimUpdate = isCustom
    ? { isCompleted: true, completedAt: date, transactionId: transaction._id, amount: finalAmount, custom: true }
    : { isCompleted: true, completedAt: date, transactionId: transaction._id };

  const claimed = await SavingsBox.findOneAndUpdate(
    { _id: box._id, userId, challengeId: challenge._id, isCompleted: false },
    claimUpdate,
    { new: true }
  );

  if (!claimed) {
    transaction.status = 'reversed';
    await transaction.save();
    throw new ApiError(409, 'This box has already been deposited');
  }

  const milestones = await syncMilestoneNotifications(userId);
  return { transaction, box: claimed, milestones, duplicateRequest: false };
}

/**
 * Cuts one or more user-selected unpaid boxes against a custom deposit amount
 * (e.g. invest ₹2,000 and pick which boxes to cross off).
 * Always records the exact `amount` entered so Remaining drops accurately.
 */
export async function cutBoxesForAmount({
  userId,
  challengeId,
  amount,
  boxIds,
  paymentMethod = 'UPI',
  note = '',
  date = new Date(),
}: {
  userId: string;
  challengeId: string;
  amount: number;
  boxIds: string[];
  paymentMethod?: PaymentMethod;
  note?: string;
  date?: Date;
}) {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new ApiError(400, 'Amount must be a positive whole number');
  }
  const uniqueIds = Array.from(new Set(boxIds));
  if (uniqueIds.length === 0) {
    throw new ApiError(400, 'Select at least one box to cut');
  }

  const challenge = await getOwnedChallenge(userId, challengeId);
  const foundBoxes = await SavingsBox.find({
    _id: { $in: uniqueIds },
    userId,
    challengeId: challenge._id,
    isCompleted: false,
  });

  if (foundBoxes.length !== uniqueIds.length) {
    throw new ApiError(409, 'One or more selected boxes are already deposited or not found');
  }

  const byId = new Map(foundBoxes.map((b) => [String(b._id), b]));
  const ordered = uniqueIds.map((id) => byId.get(id)!);
  const selectedTotal = ordered.reduce((sum, b) => sum + b.amount, 0);

  if (selectedTotal !== amount) {
    const diff = amount - selectedTotal;
    if (diff > 0) {
      throw new ApiError(
        400,
        `Selected boxes total ₹${selectedTotal.toLocaleString('en-IN')}. Select ₹${diff.toLocaleString('en-IN')} more to reach ₹${amount.toLocaleString('en-IN')}.`
      );
    }
    throw new ApiError(
      400,
      `Selected boxes total ₹${selectedTotal.toLocaleString('en-IN')}, which is ₹${Math.abs(diff).toLocaleString('en-IN')} over ₹${amount.toLocaleString('en-IN')}.`
    );
  }

  // Record a transaction and cross off every selected box at its exact original amount.
  for (const box of ordered) {
    const tx = await Transaction.create({
      userId,
      challengeId: challenge._id,
      savingsBoxId: box._id,
      amount: box.amount,
      date,
      paymentMethod,
      note,
      status: 'valid',
      type: 'box',
      idempotencyKey: null,
    });

    await SavingsBox.updateOne(
      { _id: box._id, userId, challengeId: challenge._id, isCompleted: false },
      { $set: { isCompleted: true, completedAt: date, transactionId: tx._id } }
    );
  }

  const milestones = await syncMilestoneNotifications(userId);
  return {
    cutCount: ordered.length,
    extraAmount: 0,
    totalDeposited: amount,
    milestones,
  };
}

export async function undoBoxDeposit({ userId, challengeId, boxId }: { userId: string; challengeId: string; boxId: string }) {
  const box = await SavingsBox.findOne({ _id: boxId, userId, challengeId });
  if (!box) throw new ApiError(404, 'Savings box not found for this account');
  if (!box.isCompleted || !box.transactionId) throw new ApiError(409, 'This box is not completed');

  const released = await SavingsBox.findOneAndUpdate(
    { _id: box._id, userId, challengeId, isCompleted: true, transactionId: box.transactionId },
    { isCompleted: false, completedAt: null, transactionId: null },
    { new: true }
  );
  if (!released) throw new ApiError(409, 'Box state changed; please refresh');

  const transaction = await Transaction.findOneAndUpdate(
    { _id: box.transactionId, userId, status: 'valid', type: 'box' },
    { status: 'reversed' },
    { new: true }
  );

  await syncMilestoneNotifications(userId);
  return { box: released, transaction };
}

export async function addCustomDeposit({
  userId,
  challengeId,
  amount,
  paymentMethod = 'UPI',
  note = '',
  date = new Date(),
  idempotencyKey = null,
}: {
  userId: string;
  challengeId: string;
  amount: number;
  paymentMethod?: PaymentMethod;
  note?: string;
  date?: Date;
  idempotencyKey?: string | null;
}) {
  const existing = await checkIdempotency(userId, idempotencyKey);
  if (existing) return { transaction: existing, milestones: [] as number[], duplicateRequest: true };

  const challenge = await getOwnedChallenge(userId, challengeId);
  const transaction = await Transaction.create({
    userId,
    challengeId: challenge._id,
    savingsBoxId: null,
    amount,
    date,
    paymentMethod,
    note,
    status: 'valid',
    type: 'custom',
    idempotencyKey,
  });

  const milestones = await syncMilestoneNotifications(userId);
  return { transaction, milestones, duplicateRequest: false };
}

export async function updateTransaction({
  userId,
  transactionId,
  amount,
  date,
  paymentMethod,
  note,
}: {
  userId: string;
  transactionId: string;
  amount?: number;
  date?: Date;
  paymentMethod?: PaymentMethod;
  note?: string;
}) {
  const tx = await Transaction.findOne({ _id: transactionId, userId, status: 'valid' });
  if (!tx) throw new ApiError(404, 'Transaction not found for this account');

  if (tx.type === 'box' && amount !== undefined && amount !== tx.amount) {
    throw new ApiError(400, 'Box deposits are tied to their box amount; undo the box deposit instead');
  }
  if (amount !== undefined && tx.type === 'custom') {
    if (amount <= 0) throw new ApiError(400, 'Amount must be positive');
    tx.amount = amount;
  }
  if (date !== undefined) tx.date = date;
  if (paymentMethod !== undefined) tx.paymentMethod = paymentMethod;
  if (note !== undefined) tx.note = note;
  await tx.save();

  const milestones = await syncMilestoneNotifications(userId);
  return { transaction: tx, milestones };
}

export async function deleteTransaction({ userId, transactionId }: { userId: string; transactionId: string }) {
  const tx = await Transaction.findOneAndUpdate(
    { _id: transactionId, userId, status: 'valid' },
    { status: 'deleted' },
    { new: true }
  );
  if (!tx) throw new ApiError(404, 'Transaction not found for this account');

  if (tx.savingsBoxId) {
    await SavingsBox.updateOne(
      { _id: tx.savingsBoxId, userId, transactionId: tx._id, isCompleted: true },
      { isCompleted: false, completedAt: null, transactionId: null }
    );
  }
  await syncMilestoneNotifications(userId);
  return { transaction: tx };
}

export async function randomizeChallenge(userId: string, challengeId: string): Promise<ChallengeBundle> {
  const challenge = await getOwnedChallenge(userId, challengeId);
  const boxes = await SavingsBox.find({ userId, challengeId: challenge._id }).sort({ boxIndex: 1 });
  const completed = boxes.map((b) => b.isCompleted);
  if (completed.every(Boolean)) {
    throw new ApiError(409, 'All boxes are completed; nothing left to randomize');
  }

  const denominations = challenge.type === '250 Box Challenge' ? [...BOX_DENOMINATIONS] : null;
  const newAmounts = redistributeRemaining({
    amounts: boxes.map((b) => b.amount),
    completed,
    target: challenge.targetAmount,
    denominations,
  });

  const validation = validateChallengeAmounts(newAmounts, challenge.targetAmount, { count: boxes.length });
  if (!validation.valid) {
    throw new ApiError(500, `Randomization failed validation: ${validation.errors.join(', ')}`);
  }

  await SavingsBox.bulkWrite(
    boxes.map((box, i) => ({
      updateOne: {
        filter: { _id: box._id, userId, isCompleted: false },
        update: { $set: { amount: newAmounts[i], custom: false } },
      },
    }))
  );

  return getChallengeBundle(userId, String(challenge._id));
}

export async function setCustomBoxAmount({
  userId,
  challengeId,
  boxId,
  amount,
}: {
  userId: string;
  challengeId: string;
  boxId: string;
  amount: number;
}): Promise<ChallengeBundle> {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new ApiError(400, 'Custom amount must be a positive whole number');
  }
  const challenge = await getOwnedChallenge(userId, challengeId);
  const boxes = await SavingsBox.find({ userId, challengeId: challenge._id }).sort({ boxIndex: 1 });
  const box = boxes.find((b) => String(b._id) === String(boxId));
  if (!box) throw new ApiError(404, 'Box not found for this account');
  if (box.isCompleted) throw new ApiError(409, 'Completed boxes cannot be edited; undo the deposit first');

  const delta = amount - box.amount;
  if (delta === 0) return getChallengeBundle(userId, String(challenge._id));

  const others = boxes.filter((b) => !b.isCompleted && !b._id.equals(box._id));
  const partner =
    delta > 0 ? others.find((b) => b.amount - delta >= 1) : others.find((b) => b.amount - delta <= 5000);
  if (!partner) throw new ApiError(400, 'No other unpaid box can offset this custom amount');

  const amounts = boxes.map((b) => b.amount);
  amounts[box.boxIndex] = amount;
  amounts[partner.boxIndex] = partner.amount - delta;

  const validation = validateChallengeAmounts(amounts, challenge.targetAmount, { count: boxes.length });
  if (!validation.valid) {
    throw new ApiError(400, `Custom amount invalid: ${validation.errors.join(', ')}`);
  }

  await Promise.all([
    SavingsBox.updateOne({ _id: box._id, userId }, { $set: { amount, custom: true } }),
    SavingsBox.updateOne({ _id: partner._id, userId }, { $set: { amount: partner.amount - delta, custom: true } }),
  ]);
  return getChallengeBundle(userId, String(challenge._id));
}

export async function addCustomBox({
  userId,
  challengeId,
  amount,
}: {
  userId: string;
  challengeId: string;
  amount: number;
}) {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new ApiError(400, 'Custom amount must be a positive whole number');
  }
  const challenge = await getOwnedChallenge(userId, challengeId);
  const count = await SavingsBox.countDocuments({ userId, challengeId: challenge._id });
  if (count >= 1000) throw new ApiError(400, 'Maximum of 1000 boxes per challenge');

  const box = await SavingsBox.create({
    userId,
    challengeId: challenge._id,
    boxIndex: count,
    label: `Custom ${count + 1}`,
    amount,
    isCompleted: false,
    custom: true,
  });

  const newTarget = challenge.targetAmount + amount;
  await Challenge.updateOne({ _id: challenge._id }, { $set: { targetAmount: newTarget } });

  if (challenge.isActive) {
    await User.updateOne({ _id: userId }, { $set: { targetAmount: newTarget } });
    await syncMilestoneNotifications(userId);
  }
  return { box, bundle: await getChallengeBundle(userId, String(challenge._id)) };
}

export async function resetChallenge(userId: string, challengeId: string): Promise<ChallengeBundle> {
  const challenge = await getOwnedChallenge(userId, challengeId);
  await Promise.all([
    Transaction.updateMany({ userId, challengeId: challenge._id, status: 'valid' }, { status: 'deleted' }),
    SavingsBox.updateMany(
      { userId, challengeId: challenge._id },
      { isCompleted: false, completedAt: null, transactionId: null }
    ),
  ]);
  await syncMilestoneNotifications(userId);
  return getChallengeBundle(userId, String(challenge._id));
}

export async function updateChallenge({
  userId,
  challengeId,
  updates,
}: {
  userId: string;
  challengeId: string;
  updates: {
    name?: string;
    targetAmount?: number;
    startDate?: Date;
    deadline?: Date;
  };
}): Promise<ChallengeBundle> {
  const challenge = await getOwnedChallenge(userId, challengeId);
  if (updates.name) challenge.name = updates.name;
  if (updates.startDate) challenge.startDate = updates.startDate;
  if (updates.deadline) {
    if (updates.deadline <= challenge.startDate) {
      throw new ApiError(400, 'Deadline must be after the start date');
    }
    challenge.deadline = updates.deadline;
  }

  if (updates.targetAmount !== undefined && updates.targetAmount !== challenge.targetAmount) {
    const boxes = await SavingsBox.find({ userId, challengeId: challenge._id }).sort({ boxIndex: 1 });
    const completed = boxes.map((b) => b.isCompleted);
    const completedSum = boxes.reduce((sum, b) => (b.isCompleted ? sum + b.amount : sum), 0);
    const openCount = boxes.length - completed.filter(Boolean).length;

    if (openCount === 0) {
      if (completedSum !== updates.targetAmount) {
        throw new ApiError(400, 'All boxes are completed; target cannot be changed');
      }
    } else {
      const denominations = challenge.type === '250 Box Challenge' ? [...BOX_DENOMINATIONS] : null;
      let newAmounts: number[];
      try {
        newAmounts = redistributeRemaining({
          amounts: boxes.map((b) => b.amount),
          completed,
          target: updates.targetAmount,
          denominations,
        });
      } catch {
        throw new ApiError(
          400,
          `Target ₹${updates.targetAmount.toLocaleString('en-IN')} is outside the feasible range for the remaining boxes`
        );
      }
      const validation = validateChallengeAmounts(newAmounts, updates.targetAmount, { count: boxes.length });
      if (!validation.valid) {
        throw new ApiError(400, `Target update failed validation: ${validation.errors.join(', ')}`);
      }
      await SavingsBox.bulkWrite(
        boxes.map((b, i) => ({
          updateOne: {
            filter: { _id: b._id, userId, isCompleted: false },
            update: { $set: { amount: newAmounts[i] } },
          },
        }))
      );
    }
    if (challenge.isActive) {
      await User.updateOne({ _id: userId }, { $set: { targetAmount: updates.targetAmount } });
    }
  }

  await Challenge.updateOne({ _id: challenge._id }, { $set: updates });
  await syncMilestoneNotifications(userId);
  return getChallengeBundle(userId, String(challenge._id));
}

export async function selectActiveChallenge(userId: string, challengeId: string): Promise<ChallengeBundle> {
  await getOwnedChallenge(userId, challengeId);
  await Challenge.updateMany({ userId }, { isActive: false });
  await Challenge.updateOne({ _id: challengeId, userId }, { isActive: true });
  const challenge = await Challenge.findById(challengeId);
  if (challenge) {
    await User.updateOne({ _id: userId }, { $set: { targetAmount: challenge.targetAmount } });
  }
  await syncMilestoneNotifications(userId);
  return getChallengeBundle(userId, challengeId);
}

export async function createAdditionalChallenge(
  userId: string,
  payload: {
    type: ChallengeType;
    name?: string;
    targetAmount?: number;
    boxCount?: number;
    customAmounts?: number[];
    activate?: boolean;
  }
): Promise<ChallengeBundle> {
  const { type, name = type, targetAmount = DEFAULT_TARGET, boxCount, customAmounts, activate = true } = payload;
  const exists = await Challenge.findOne({ userId, type });
  if (exists) throw new ApiError(409, `${type} already exists on this account`);

  const count = boxCount || CHALLENGE_DEFAULTS[type].boxCount;
  const amounts = generateChallengeAmounts({ challengeType: type, targetAmount, boxCount: count, customAmounts });
  const denominations = type === '250 Box Challenge' ? [...BOX_DENOMINATIONS] : null;
  const validation = validateChallengeAmounts(amounts, targetAmount, { count: amounts.length, denominations });
  if (!validation.valid) {
    throw new ApiError(400, `Challenge amounts invalid: ${validation.errors.join(', ')}`);
  }

  const challenge = await Challenge.create({
    userId,
    name,
    type,
    targetAmount,
    boxCount: amounts.length,
    startDate: new Date(`${START_DATE}T00:00:00.000Z`),
    deadline: new Date(`${DEADLINE}T23:59:59.999Z`),
    isActive: false,
  });

  await SavingsBox.insertMany(
    amounts.map((amount, index) => ({
      userId,
      challengeId: challenge._id,
      boxIndex: index,
      label: boxLabel(type, index),
      amount,
      custom: Boolean(customAmounts),
    }))
  );

  if (activate) return selectActiveChallenge(userId, String(challenge._id));
  return getChallengeBundle(userId, String(challenge._id));
}

export function serializeBox(b: ISavingsBox) {
  return {
    id: String(b._id),
    boxIndex: b.boxIndex,
    label: b.label,
    amount: b.amount,
    isCompleted: b.isCompleted,
    completedAt: b.completedAt ? b.completedAt.toISOString() : null,
    transactionId: b.transactionId ? String(b.transactionId) : null,
    custom: b.custom,
  };
}

export function toObjectId(id: string) {
  return new mongoose.Types.ObjectId(id);
}
