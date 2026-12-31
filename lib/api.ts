import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import mongoose from 'mongoose';

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof ApiError) {
    return NextResponse.json({ error: err.message, details: err.details }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: 'Validation failed', details: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`) },
      { status: 400 }
    );
  }
  if (err instanceof mongoose.Error.ValidationError) {
    return NextResponse.json({ error: err.message }, { status: 400 });
  }
  if (err instanceof mongoose.Error.CastError) {
    return NextResponse.json({ error: 'Invalid identifier' }, { status: 400 });
  }
  const code = (err as { code?: number })?.code;
  if (code === 11000) {
    return NextResponse.json({ error: 'Duplicate record or deposit detected' }, { status: 409 });
  }
  console.error('[API ERROR]', err);
  const msg = err instanceof Error ? err.message : '';
  const name = err instanceof Error ? err.name : '';
  if (msg.includes('MONGODB_URI is not set')) {
    return NextResponse.json(
      { error: 'Database URL (MONGODB_URI) is missing in Vercel Environment Variables.' },
      { status: 500 }
    );
  }
  if (/bad auth|authentication failed/i.test(msg)) {
    return NextResponse.json(
      { error: 'MongoDB authentication failed. Check the username and URL-encoded password in MONGODB_URI.' },
      { status: 500 }
    );
  }
  if (/querySrv|ENOTFOUND|EAI_AGAIN/i.test(msg)) {
    return NextResponse.json(
      { error: 'Invalid MongoDB Atlas hostname (DNS lookup failed). Check MONGODB_URI.' },
      { status: 500 }
    );
  }
  if (name === 'MongooseServerSelectionError' || /server selection|ECONNREFUSED|ETIMEDOUT/i.test(msg)) {
    return NextResponse.json(
      { error: 'Cannot reach MongoDB server (timeout). Verify MONGODB_URI is your Atlas URI (not 127.0.0.1) and the cluster is active.' },
      { status: 500 }
    );
  }
  return NextResponse.json({ error: 'Something went wrong on the server' }, { status: 500 });
}

export async function route(fn: () => Promise<NextResponse | Response>): Promise<NextResponse | Response> {
  try {
    return await fn();
  } catch (err) {
    return handleApiError(err);
  }
}
