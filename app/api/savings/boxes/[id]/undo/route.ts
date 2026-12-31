import { ok, route, ApiError } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { SavingsBox } from '@/models/SavingsBox';
import { undoBoxDeposit, getChallengeBundle } from '@/lib/services/challengeService';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    if (body?.confirm !== true) throw new ApiError(400, 'Confirmation is required to undo a deposit');

    const box = await SavingsBox.findOne({ _id: id, userId: session.id });
    if (!box) throw new ApiError(404, 'Savings box not found for this account');

    const result = await undoBoxDeposit({
      userId: session.id,
      challengeId: String(box.challengeId),
      boxId: String(box._id),
    });
    return ok({ ...result, bundle: await getChallengeBundle(session.id, String(box.challengeId)) });
  });
}
