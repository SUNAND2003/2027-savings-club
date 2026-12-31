import { ok, route } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { Transaction } from '@/models/Transaction';
import { depositSchema } from '@/lib/validations';
import { buildTransactionFilter } from '@/lib/services/transactionFilter';
import {
  addCustomDeposit,
  getActiveChallenge,
  getChallengeMap,
  serializeTransaction,
} from '@/lib/services/challengeService';

export async function GET(req: Request) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const q = new URL(req.url).searchParams;
    const filter = await buildTransactionFilter(session.id, q);
    const page = Math.max(1, Number(q.get('page')) || 1);
    const limit = Math.min(200, Math.max(1, Number(q.get('limit')) || 50));

    const [docs, total, agg, challengeMap] = await Promise.all([
      Transaction.find(filter).sort({ date: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit),
      Transaction.countDocuments(filter),
      Transaction.aggregate([
        { $match: filter },
        { $group: { _id: null, sum: { $sum: '$amount' }, count: { $sum: 1 } } },
      ]),
      getChallengeMap(session.id),
    ]);

    return ok({
      transactions: docs.map((tx) => serializeTransaction(tx, challengeMap)),
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      summary: { filteredSaved: agg[0]?.sum || 0, filteredCount: agg[0]?.count || 0 },
    });
  });
}

export async function POST(req: Request) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const input = depositSchema.parse(await req.json());
    const challengeId = input.challengeId || String((await getActiveChallenge(session.id))._id);
    const result = await addCustomDeposit({
      userId: session.id,
      challengeId,
      amount: input.amount,
      paymentMethod: input.paymentMethod,
      note: input.note,
      date: input.date || new Date(),
      idempotencyKey: input.idempotencyKey || null,
    });
    const challengeMap = await getChallengeMap(session.id);
    return ok(
      {
        ...result,
        transaction: serializeTransaction(result.transaction, challengeMap),
      },
      result.duplicateRequest ? 200 : 201
    );
  });
}
