'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { User } from '@/models/User';
import { profileUpdateSchema } from '@/lib/validations';
import { ApiError } from '@/lib/api';
import { syncMilestoneNotifications } from '@/lib/totals';
import { updateChallenge } from '@/lib/services/challengeService';
import { Challenge } from '@/models/Challenge';

/** Server Action used by Profile & Settings to persist personalization safely. */
export async function updateProfileAction(input: unknown) {
  const session = await requireUser();
  await connectDB();
  const updates = profileUpdateSchema.parse(input);
  const user = await User.findById(session.id);
  if (!user) throw new ApiError(404, 'Account not found');

  if (updates.name !== undefined) user.name = updates.name;
  if (updates.goalName !== undefined) user.goalName = updates.goalName;
  if (updates.motivationalMessage !== undefined) user.motivationalMessage = updates.motivationalMessage;
  if (updates.profileImage !== undefined) user.profileImage = updates.profileImage;
  if (updates.targetAmount !== undefined && updates.targetAmount !== user.targetAmount) {
    const active = await Challenge.findOne({ userId: session.id, isActive: true });
    if (active) {
      await updateChallenge({
        userId: session.id,
        challengeId: String(active._id),
        updates: { targetAmount: updates.targetAmount },
      });
    } else {
      user.targetAmount = updates.targetAmount;
    }
  }
  await user.save();
  await syncMilestoneNotifications(session.id);

  revalidatePath('/dashboard');
  revalidatePath('/profile');
  revalidatePath('/settings');

  return {
    ok: true,
    user: {
      name: user.name,
      goalName: user.goalName,
      motivationalMessage: user.motivationalMessage,
      profileImage: user.profileImage,
      targetAmount: user.targetAmount,
    },
  };
}
