import { ok, route, ApiError } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { addCustomBox } from '@/lib/services/challengeService';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const amount = Number(body?.amount);
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new ApiError(400, 'Custom amount must be a positive whole number');
    }
    return ok(await addCustomBox({ userId: session.id, challengeId: id, amount }), 201);
  });
}
