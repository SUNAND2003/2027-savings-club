import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { connectDB } from '@/lib/mongodb';
import { User } from '@/models/User';
import { ApiError } from '@/lib/api';
import { createDefaultChallengesForUser } from '@/lib/services/challengeService';
import { DEFAULT_TARGET } from '@/lib/challengeGenerator';
import type { PersonRole } from '@/types';

export const SESSION_COOKIE = 'savings2027-session';
export const ACTIVE_PERSON_COOKIE = SESSION_COOKIE;
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: PersonRole;
  isAdmin?: boolean;
  image?: string;
}

interface SessionPayload {
  id: string;
  name: string;
  email: string;
  role: PersonRole;
  isAdmin: boolean;
  exp: number;
}

function getSecret(): string {
  return process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || 'dev-savings-2027-secret-change-in-production';
}

function signPayload(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = crypto.createHmac('sha256', getSecret()).update(data).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed?.id || !parsed?.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function createSessionToken(user: SessionUser): string {
  return signPayload({
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isAdmin: Boolean(user.isAdmin || user.role === 'admin'),
    exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
  });
}

export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.AUTH_SECURE_COOKIES === 'true',
  path: '/',
  maxAge: SESSION_MAX_AGE_SECONDS,
};

const DEFAULT_ADMIN = {
  role: 'admin',
  name: process.env.ADMIN_USERNAME || 'admin',
  email: (process.env.ADMIN_EMAIL || 'admin@savings2027.local').toLowerCase(),
  password: process.env.ADMIN_PASSWORD || 'admin123',
};

const DEFAULT_PEOPLE: {
  role: PersonRole;
  name: string;
  email: string;
  password: string;
  goalName: string;
  motivationalMessage: string;
}[] = [
  {
    role: 'person1',
    name: process.env.PERSON1_NAME || 'Sunand',
    email: (process.env.PERSON1_EMAIL || 'sunand@savings2027.local').toLowerCase(),
    password: process.env.PERSON1_PASSWORD || 'Savings2027!',
    goalName: "Sunand's 2027 Savings",
    motivationalMessage: 'Small steps every day build a year of abundance.',
  },
  {
    role: 'person2',
    name: process.env.PERSON2_NAME || 'Sida',
    email: (process.env.PERSON2_EMAIL || 'sida@savings2027.local').toLowerCase(),
    password: process.env.PERSON2_PASSWORD || 'Savings2027!',
    goalName: "Sida's 2027 Savings",
    motivationalMessage: 'Discipline is choosing what you want most over what you want now.',
  },
];

let seedPromise: Promise<void> | null = null;
let defaultsEnsured = false;

/** Idempotently ensures the admin account exists, and seeds Sunand/Sida only when the database is empty. */
export async function ensureDefaultUsers(force = false): Promise<void> {
  if (defaultsEnsured && !force) return;
  if (!seedPromise) {
    seedPromise = (async () => {
      await connectDB();

      // Always ensure the admin account exists once per fresh setup.
      const existingAdmin = await User.findOne({ role: DEFAULT_ADMIN.role });
      if (!existingAdmin) {
        try {
          const adminHash = await bcrypt.hash(DEFAULT_ADMIN.password, 10);
          await User.create({
            name: DEFAULT_ADMIN.name,
            email: DEFAULT_ADMIN.email,
            passwordHash: adminHash,
            role: DEFAULT_ADMIN.role,
            isAdmin: true,
            targetAmount: DEFAULT_TARGET,
            goalName: 'Admin Control Panel',
            motivationalMessage: 'All-access administrator.',
          });
        } catch (err: unknown) {
          const code = (err as { code?: number })?.code;
          if (code !== 11000) throw err;
        }
      } else if (!existingAdmin.isAdmin) {
        existingAdmin.isAdmin = true;
        await existingAdmin.save();
      }

      const regularCount = await User.countDocuments({ role: { $ne: 'admin' } });
      if (regularCount === 0) {
        for (const p of DEFAULT_PEOPLE) {
          try {
            const passwordHash = await bcrypt.hash(p.password, 10);
            const user = await User.create({
              name: p.name,
              email: p.email,
              passwordHash,
              role: p.role,
              isAdmin: false,
              targetAmount: DEFAULT_TARGET,
              goalName: p.goalName,
              motivationalMessage: p.motivationalMessage,
            });
            await createDefaultChallengesForUser(user, DEFAULT_TARGET);
          } catch (err: unknown) {
            const code = (err as { code?: number })?.code;
            if (code !== 11000) throw err;
          }
        }
      }

      defaultsEnsured = true;
    })().finally(() => {
      seedPromise = null;
    });
  }
  return seedPromise;
}

/** Reads and verifies the current session cookie with zero DB queries. */
export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    const payload = verifyToken(token);
    if (!payload) return null;
    return {
      id: payload.id,
      name: payload.name,
      email: payload.email,
      role: payload.role,
      isAdmin: Boolean(payload.isAdmin || payload.role === 'admin'),
    };
  } catch {
    return null;
  }
}

export async function getActiveRole(): Promise<PersonRole> {
  const user = await getSessionUser();
  return user?.role || 'person1';
}

export async function getActiveUser(): Promise<SessionUser | null> {
  return getSessionUser();
}

export async function auth(): Promise<{ user: SessionUser } | null> {
  const user = await getSessionUser();
  return user ? { user } : null;
}

/** Server-side session check used by protected API routes and Server Actions. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new ApiError(401, 'Please sign in to continue');
  }
  return user;
}

/** Server-side admin check used by all /api/admin/** route handlers. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!user.isAdmin && user.role !== 'admin') {
    throw new ApiError(403, 'Admin access required');
  }
  return user;
}
