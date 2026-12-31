import { ok, route, ApiError } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { User } from '@/models/User';

export async function GET() {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const user = await User.findById(session.id).select('-passwordHash');
    if (!user) throw new ApiError(404, 'Account not found');
    return ok({
      user: {
        id: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        profileImage: user.profileImage,
        goalName: user.goalName,
        motivationalMessage: user.motivationalMessage,
        targetAmount: user.targetAmount,
        notifications: user.notifications || [],
      },
    });
  });
}
