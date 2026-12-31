import { ok, route } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { challengeUpdateSchema } from '@/lib/validations';
import { getChallengeBundle, updateChallenge } from '@/lib/services/challengeService';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { id } = await params;
    return ok(await getChallengeBundle(session.id, id));
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { id } = await params;
    const updates = challengeUpdateSchema.parse(await req.json());
    return ok(await updateChallenge({ userId: session.id, challengeId: id, updates }));
  });
}
