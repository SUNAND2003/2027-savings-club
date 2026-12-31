import { ok, route, ApiError } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { Challenge } from '@/models/Challenge';
import { SavingsBox } from '@/models/SavingsBox';
import { BOX_DENOMINATIONS, validateChallengeAmounts } from '@/lib/challengeGenerator';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { id } = await params;
    const challenge = await Challenge.findOne({ _id: id, userId: session.id });
    if (!challenge) throw new ApiError(404, 'Challenge not found for this account');
    const boxes = await SavingsBox.find({ userId: session.id, challengeId: challenge._id });
    const denoms = challenge.type === '250 Box Challenge' ? [...BOX_DENOMINATIONS] : null;
    const validation = validateChallengeAmounts(
      boxes.map((b) => b.amount),
      challenge.targetAmount,
      { count: boxes.length, denominations: denoms }
    );
    return ok({
      ...validation,
      name: challenge.name,
      type: challenge.type,
      boxCount: boxes.length,
      targetAmount: challenge.targetAmount,
    });
  });
}
