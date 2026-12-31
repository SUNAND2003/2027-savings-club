import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, route } from '@/lib/api';
import { connectDB } from '@/lib/mongodb';
import { User } from '@/models/User';
import { createDefaultChallengesForUser } from '@/lib/services/challengeService';
import { createSessionToken, SESSION_COOKIE, SESSION_COOKIE_OPTIONS } from '@/lib/auth';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
  email: z.string().trim().email('Enter a valid email').max(120),
  password: z.string().min(6, 'Password must be at least 6 characters').max(100),
  targetAmount: z.coerce.number().int().positive().max(100000000).default(100000),
});

export async function POST(req: Request) {
  return route(async () => {
    const input = registerSchema.parse(await req.json());
    await connectDB();

    const email = input.email.toLowerCase();
    const existing = await User.findOne({ email });
    if (existing) {
      throw new ApiError(409, 'An account with this email already exists');
    }

    const baseSlug =
      input.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 24) || 'member';

    let role = baseSlug;
    let suffix = 2;
    while (await User.exists({ role })) {
      role = `${baseSlug}-${suffix++}`;
    }

    const passwordHash = await bcrypt.hash(input.password, 10);
    const user = await User.create({
      name: input.name,
      email,
      passwordHash,
      role,
      targetAmount: input.targetAmount,
      goalName: `${input.name}'s 2027 Savings`,
      motivationalMessage: 'Small steps every day build a year of abundance.',
    });

    await createDefaultChallengesForUser(user, input.targetAmount);

    const sessionUser = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      isAdmin: false,
      image: user.profileImage || undefined,
    };

    const token = createSessionToken(sessionUser);
    const res = NextResponse.json({ user: sessionUser }, { status: 201 });
    res.cookies.set(SESSION_COOKIE, token, SESSION_COOKIE_OPTIONS);
    return res;
  });
}
