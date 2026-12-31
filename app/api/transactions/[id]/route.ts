import { ok, route, ApiError } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { depositSchema } from '@/lib/validations';
import {
  deleteTransaction,
  getChallengeMap,
  serializeTransaction,
  updateTransaction,
} from '@/lib/services/challengeService';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { id } = await params;
    const updates = depositSchema.partial().parse(await req.json());
    const result = await updateTransaction({
      userId: session.id,
      transactionId: id,
      amount: updates.amount,
      date: updates.date,
      paymentMethod: updates.paymentMethod,
      note: updates.note,
    });
    const map = await getChallengeMap(session.id);
    return ok({ ...result, transaction: serializeTransaction(result.transaction, map) });
  });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    if (body?.confirm !== true && new URL(req.url).searchParams.get('confirm') !== 'true') {
      throw new ApiError(400, 'Confirmation is required to delete a transaction');
    }
    return ok(await deleteTransaction({ userId: session.id, transactionId: id }));
  });
}
