import { ok, route } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { cutBoxesSchema } from '@/lib/validations';
import { cutBoxesForAmount, getChallengeBundle } from '@/lib/services/challengeService';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { id } = await params;
    const input = cutBoxesSchema.parse(await req.json());

    const result = await cutBoxesForAmount({
      userId: session.id,
      challengeId: id,
      amount: input.amount,
      boxIds: input.boxIds,
      paymentMethod: input.paymentMethod,
      note: input.note,
      date: input.date || new Date(),
    });

    return ok(
      {
        ...result,
        bundle: await getChallengeBundle(session.id, id),
      },
      201
    );
  });
}
