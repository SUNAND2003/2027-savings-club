import { ok, route } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { Transaction } from '@/models/Transaction';
import { getChallengeMap } from '@/lib/services/challengeService';
import { buildTransactionFilter } from '@/lib/services/transactionFilter';

function escapeCsv(value: unknown) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

export async function GET(req: Request) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const q = new URL(req.url).searchParams;
    const filter = await buildTransactionFilter(session.id, q);
    const [docs, challengeMap] = await Promise.all([
      Transaction.find(filter).sort({ date: -1 }),
      getChallengeMap(session.id),
    ]);
    const header = ['Date', 'Amount (INR)', 'Payment Method', 'Note', 'Challenge', 'Type', 'Status'];
    const rows = docs.map((tx) => [
      new Date(tx.date).toISOString(),
      tx.amount,
      tx.paymentMethod,
      tx.note || '',
      challengeMap.get(String(tx.challengeId)) || '',
      tx.type,
      tx.status,
    ]);
    const csv = [header, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\r\n');
    return new Response(`\uFEFF${csv}`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="savings-transactions-2027.csv"',
      },
    });
  });
}
