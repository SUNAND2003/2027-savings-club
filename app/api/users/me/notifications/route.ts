import { ok, route } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { User } from '@/models/User';

export async function POST() {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const user = await User.findById(session.id);
    if (!user) return ok({ notifications: [] });
    (user.notifications || []).forEach((n) => {
      n.read = true;
    });
    await user.save();
    return ok({ notifications: user.notifications });
  });
}
