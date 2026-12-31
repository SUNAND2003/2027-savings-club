import { ok, route, ApiError } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { resetChallenge } from '@/lib/services/challengeService';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    if (body?.confirm !== true) throw new ApiError(400, 'Confirmation is required to reset a challenge');
    return ok(await resetChallenge(session.id, id));
  });
}
