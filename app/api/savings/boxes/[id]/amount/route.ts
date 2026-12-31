import { ok, route, ApiError } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { SavingsBox } from '@/models/SavingsBox';
import { setCustomBoxAmount } from '@/lib/services/challengeService';

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const box = await SavingsBox.findOne({ _id: id, userId: session.id });
    if (!box) throw new ApiError(404, 'Savings box not found for this account');
    return ok(
      await setCustomBoxAmount({
        userId: session.id,
        challengeId: String(box.challengeId),
        boxId: String(box._id),
        amount: Number(body?.amount),
      })
    );
  });
}
