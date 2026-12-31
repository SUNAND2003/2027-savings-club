import { ok, route } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { Challenge } from '@/models/Challenge';
import { challengeCreateSchema } from '@/lib/validations';
import type { ChallengeType } from '@/types';
import {
  createAdditionalChallenge,
  getChallengeBundle,
} from '@/lib/services/challengeService';

export async function GET() {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const challenges = await Challenge.find({ userId: session.id }).sort({ isActive: -1, createdAt: 1 });
    const bundles = await Promise.all(
      challenges.map((c) => getChallengeBundle(session.id, String(c._id)))
    );
    return ok({ challenges: bundles });
  });
}

export async function POST(req: Request) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const input = challengeCreateSchema.parse(await req.json());
    return ok(
      await createAdditionalChallenge(session.id, {
        ...input,
        type: input.type as ChallengeType,
      }),
      201
    );
  });
}
