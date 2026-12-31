import mongoose from 'mongoose';
import { ApiError } from '@/lib/api';
import { Challenge } from '@/models/Challenge';

export async function buildTransactionFilter(userId: string, q: URLSearchParams) {
  const filter: Record<string, unknown> = {
    userId: new mongoose.Types.ObjectId(userId),
    status: ['valid', 'deleted', 'reversed'].includes(q.get('status') || '')
      ? q.get('status')!
      : 'valid',
  };

  const challengeId = q.get('challengeId');
  if (challengeId) {
    if (!mongoose.isValidObjectId(challengeId)) throw new ApiError(400, 'Invalid challenge filter');
    filter.challengeId = new mongoose.Types.ObjectId(challengeId);
  }
  const paymentMethod = q.get('paymentMethod');
  if (paymentMethod && ['Cash', 'UPI', 'Bank Transfer', 'Other'].includes(paymentMethod)) {
    filter.paymentMethod = paymentMethod;
  }

  const year = Number(q.get('year')) || 2027;
  const month = q.get('month') ? Number(q.get('month')) : null;
  if (month !== null) {
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      throw new ApiError(400, 'Month must be between 1 and 12');
    }
    filter.date = {
      $gte: new Date(Date.UTC(year, month - 1, 1)),
      $lt: new Date(Date.UTC(year, month, 1)),
    };
  } else if (q.get('from') || q.get('to')) {
    const dateFilter: Record<string, Date> = {};
    if (q.get('from')) dateFilter.$gte = new Date(q.get('from')!);
    if (q.get('to')) dateFilter.$lt = new Date(new Date(q.get('to')!).getTime() + 86400000);
    filter.date = dateFilter;
  }

  const search = (q.get('search') || '').trim();
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = new RegExp(escaped, 'i');
    const matching = await Challenge.find({ userId, name: rx }).select('_id');
    filter.$or = [{ note: rx }, { paymentMethod: rx }, { challengeId: { $in: matching.map((c) => c._id) } }];
  }
  return filter;
}
