import { ok, route, ApiError } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { SavingsBox } from '@/models/SavingsBox';
import { boxDepositSchema } from '@/lib/validations';
import { depositToBox, getChallengeBundle } from '@/lib/services/challengeService';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { id } = await params;
    const input = boxDepositSchema.parse(await req.json());
    const box = await SavingsBox.findOne({ _id: id, userId: session.id });
    if (!box) throw new ApiError(404, 'Savings box not found for this account');

    const result = await depositToBox({
      userId: session.id,
      challengeId: String(box.challengeId),
      boxId: String(box._id),
      paymentMethod: input.paymentMethod,
      note: input.note,
      date: input.date || new Date(),
      idempotencyKey: input.idempotencyKey || null,
      customAmount: input.amount,
    });

    return ok(
      {
        ...result,
        bundle: await getChallengeBundle(session.id, String(box.challengeId)),
      },
      result.duplicateRequest ? 200 : 201
    );
  });
}
