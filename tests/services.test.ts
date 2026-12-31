import test from 'node:test';
import assert from 'node:assert/strict';

process.env.MONGODB_URI =
  process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/money_saving_2027_test';

let connectDB: typeof import('../lib/mongodb').connectDB;
let disconnectDB: typeof import('../lib/mongodb').disconnectDB;
let User: typeof import('../models/User').User;
let Challenge: typeof import('../models/Challenge').Challenge;
let SavingsBox: typeof import('../models/SavingsBox').SavingsBox;
let Transaction: typeof import('../models/Transaction').Transaction;
let svc: typeof import('../lib/services/challengeService');
let totals: typeof import('../lib/totals');
let ApiError: typeof import('../lib/api').ApiError;

let u1 = '';
let u2 = '';
let id1 = '';
let id2 = '';
let user1Id: unknown;
let user2Id: unknown;

test.before(async () => {
  ({ connectDB, disconnectDB } = await import('../lib/mongodb'));
  ({ User } = await import('../models/User'));
  ({ Challenge } = await import('../models/Challenge'));
  ({ SavingsBox } = await import('../models/SavingsBox'));
  ({ Transaction } = await import('../models/Transaction'));
  svc = await import('../lib/services/challengeService');
  totals = await import('../lib/totals');
  ({ ApiError } = await import('../lib/api'));

  await connectDB();
  const user1 = await User.create({
    name: 'Test Person One',
    email: `test1-${Date.now()}@example.com`,
    passwordHash: 'hashed-test-password',
    role: 'person1',
    targetAmount: 100000,
  });
  const user2 = await User.create({
    name: 'Test Person Two',
    email: `test2-${Date.now()}@example.com`,
    passwordHash: 'hashed-test-password',
    role: 'person2',
    targetAmount: 100000,
  });
  user1Id = user1._id;
  user2Id = user2._id;
  u1 = String(user1._id);
  u2 = String(user2._id);

  await svc.createDefaultChallengesForUser(user1, 100000);
  await svc.createDefaultChallengesForUser(user2, 100000);
  id1 = String((await svc.getActiveChallenge(u1))._id);
  id2 = String((await svc.getActiveChallenge(u2))._id);
});

test.after(async () => {
  await Promise.all([
    Transaction.deleteMany({ userId: { $in: [user1Id, user2Id] } }),
    SavingsBox.deleteMany({ userId: { $in: [user1Id, user2Id] } }),
    Challenge.deleteMany({ userId: { $in: [user1Id, user2Id] } }),
    User.deleteMany({ _id: { $in: [user1Id, user2Id] } }),
  ]);
  await disconnectDB();
});

test('both users get independent 250-box challenges summing to exactly ₹1,00,000', async () => {
  const b1 = await svc.getChallengeBundle(u1, id1);
  const b2 = await svc.getChallengeBundle(u2, id2);
  assert.equal(b1.boxes.length, 250);
  assert.equal(b2.boxes.length, 250);
  assert.equal(b1.stats.boxTotal, 100000);
  assert.equal(b2.stats.boxTotal, 100000);
  assert.equal(b1.stats.amountsValid, true);
  assert.notEqual(b1.boxes[0].id, b2.boxes[0].id);
});

test('box deposit records valid transaction, updates balance, prevents duplicates', async () => {
  const before = await svc.getChallengeBundle(u1, id1);
  const target = before.boxes.find((b) => !b.isCompleted)!;
  const res = await svc.depositToBox({
    userId: u1,
    challengeId: id1,
    boxId: target.id,
    paymentMethod: 'UPI',
    note: 'First box',
  });
  assert.equal(res.transaction.status, 'valid');
  assert.equal(res.transaction.amount, target.amount);

  const after = await svc.getChallengeBundle(u1, id1);
  assert.equal(after.stats.saved, target.amount);
  assert.equal(after.stats.completedBoxes, 1);
  assert.equal(after.boxes.find((b) => b.id === target.id)?.isCompleted, true);

  await assert.rejects(
    () => svc.depositToBox({ userId: u1, challengeId: id1, boxId: target.id }),
    (err: unknown) => err instanceof ApiError && err.status === 409
  );

  const idemKey = 'idem-test-key-12345678';
  const r1 = await svc.depositToBox({ userId: u1, challengeId: id1, boxId: after.boxes[2].id, idempotencyKey: idemKey });
  const r2 = await svc.depositToBox({ userId: u1, challengeId: id1, boxId: after.boxes[3].id, idempotencyKey: idemKey });
  assert.equal(r2.duplicateRequest, true);
  assert.equal(String(r2.transaction._id), String(r1.transaction._id));

  const otherUserBalance = await totals.getSavingsFromTransactions({ userId: u2 });
  assert.equal(otherUserBalance.saved, 0);
});

test('undo reverses transaction and recalculates savings from valid transactions only', async () => {
  const bundle = await svc.getChallengeBundle(u1, id1);
  const completed = bundle.boxes.find((b) => b.isCompleted)!;
  const savedBefore = bundle.stats.saved;
  await svc.undoBoxDeposit({ userId: u1, challengeId: id1, boxId: completed.id });
  const after = await svc.getChallengeBundle(u1, id1);
  assert.equal(after.stats.saved, savedBefore - completed.amount);
  assert.equal(after.boxes.find((b) => b.id === completed.id)?.isCompleted, false);
  const reversed = await Transaction.findById(completed.transactionId);
  assert.equal(reversed?.status, 'reversed');
});

test('custom deposit, edit, and delete recalculate balance safely', async () => {
  const baseline = (await totals.getSavingsFromTransactions({ userId: u1 })).saved;
  const created = await svc.addCustomDeposit({
    userId: u1,
    challengeId: id1,
    amount: 25000,
    paymentMethod: 'Bank Transfer',
    note: 'Bonus',
  });
  assert.equal((await totals.getSavingsFromTransactions({ userId: u1 })).saved, baseline + 25000);

  await svc.updateTransaction({
    userId: u1,
    transactionId: String(created.transaction._id),
    amount: 30000,
    note: 'Corrected bonus',
  });
  assert.equal((await totals.getSavingsFromTransactions({ userId: u1 })).saved, baseline + 30000);

  await svc.deleteTransaction({ userId: u1, transactionId: String(created.transaction._id) });
  assert.equal((await totals.getSavingsFromTransactions({ userId: u1 })).saved, baseline);
});

test('randomize preserves completed boxes and exact target total', async () => {
  const before = await svc.getChallengeBundle(u2, id2);
  const box = before.boxes.find((b) => !b.isCompleted)!;
  await svc.depositToBox({ userId: u2, challengeId: id2, boxId: box.id });
  const randomized = await svc.randomizeChallenge(u2, id2);
  assert.equal(randomized.stats.boxTotal, 100000);
  assert.equal(randomized.stats.amountsValid, true);
  assert.equal(randomized.boxes.find((b) => b.id === box.id)?.amount, box.amount);
  assert.equal(randomized.boxes.find((b) => b.id === box.id)?.isCompleted, true);
});

test('target update rebalances unpaid boxes and keeps exact total', async () => {
  const updated = await svc.updateChallenge({
    userId: u1,
    challengeId: id1,
    updates: { targetAmount: 125000, name: 'Elevated 250 Box' },
  });
  assert.equal(updated.challenge.targetAmount, 125000);
  assert.equal(updated.stats.boxTotal, 125000);
  assert.equal(updated.stats.amountsValid, true);
  const user = await User.findById(u1);
  assert.equal(user?.targetAmount, 125000);
});

test('milestone notifications persist once per threshold', async () => {
  await totals.syncMilestoneNotifications(u1);
  const user = await User.findById(u1);
  const milestones = (user?.notifications || []).filter((n) => n.type === 'milestone');
  assert.ok(milestones.length >= 1);
  assert.equal(new Set(milestones.map((m) => m.milestone)).size, milestones.length);
});

test('cross-user access is rejected', async () => {
  await assert.rejects(
    () => svc.getOwnedChallenge(u2, id1),
    (err: unknown) => err instanceof ApiError && err.status === 404
  );
  const b2 = await svc.getChallengeBundle(u2, id2);
  await assert.rejects(
    () => svc.depositToBox({ userId: u1, challengeId: id2, boxId: b2.boxes[1].id }),
    (err: unknown) => err instanceof ApiError && err.status === 404
  );
});

test('reset clears valid deposits and keeps boxes unpaid with exact total', async () => {
  const reset = await svc.resetChallenge(u2, id2);
  assert.equal(reset.stats.saved, 0);
  assert.equal(reset.stats.completedBoxes, 0);
  assert.equal(reset.stats.boxTotal, 100000);
  assert.equal(reset.stats.amountsValid, true);
});
