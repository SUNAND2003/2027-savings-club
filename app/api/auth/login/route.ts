import bcrypt from 'bcryptjs';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { ApiError, route } from '@/lib/api';
import { connectDB } from '@/lib/mongodb';
import { User } from '@/models/User';
import {
  createSessionToken,
  ensureDefaultUsers,
  SESSION_COOKIE,
  SESSION_COOKIE_OPTIONS,
} from '@/lib/auth';

const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Enter your email or name'),
  password: z.string().min(1, 'Enter your password'),
});

export async function POST(req: Request) {
  return route(async () => {
    const { identifier, password } = loginSchema.parse(await req.json());
    await connectDB();
    await ensureDefaultUsers();

    const lower = identifier.toLowerCase();
    const user = await User.findOne({
      $or: [
        { email: lower },
        { role: lower },
        { name: { $regex: `^${identifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' } },
      ],
    }).select('+passwordHash');

    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new ApiError(401, 'Invalid email/name or password');
    }

    const sessionUser = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      isAdmin: Boolean(user.isAdmin || user.role === 'admin'),
      image: user.profileImage || undefined,
    };

    const token = createSessionToken(sessionUser);
    const res = NextResponse.json({ user: sessionUser });
    res.cookies.set(SESSION_COOKIE, token, SESSION_COOKIE_OPTIONS);
    return res;
  });
}
