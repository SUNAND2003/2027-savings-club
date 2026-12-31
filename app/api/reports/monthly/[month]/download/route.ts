import mongoose from 'mongoose';
import { ok, route, ApiError } from '@/lib/api';
import { requireUser } from '@/lib/auth';
import { connectDB } from '@/lib/mongodb';
import { Transaction } from '@/models/Transaction';
import { User } from '@/models/User';
import { getChallengeMap } from '@/lib/services/challengeService';
import { MONTHS } from '@/lib/challengeGenerator';

function escapeHtml(str: unknown) {
  const map: Record<string, string> = {
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  };
  return String(str ?? '').replace(/[&<>"']/g, (c) => map[c] || c);
}

export async function GET(req: Request, { params }: { params: Promise<{ month: string }> }) {
  return route(async () => {
    const session = await requireUser();
    await connectDB();
    const { month: monthParam } = await params;
    const month = Number(monthParam);
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      throw new ApiError(400, 'Month must be between 1 and 12');
    }
    const q = new URL(req.url).searchParams;
    const year = Number(q.get('year')) || 2027;
    const format = q.get('format') === 'csv' ? 'csv' : 'html';
    const monthName = MONTHS[month - 1];

    const [user, transactions, challengeMap] = await Promise.all([
      User.findById(session.id),
      Transaction.find({
        userId: new mongoose.Types.ObjectId(session.id),
        status: 'valid',
        date: {
          $gte: new Date(Date.UTC(year, month - 1, 1)),
          $lt: new Date(Date.UTC(year, month, 1)),
        },
      }).sort({ date: -1 }),
      getChallengeMap(session.id),
    ]);

    const actualSavings = transactions.reduce((s, t) => s + t.amount, 0);
    const monthlyTarget = Math.round(((user?.targetAmount || 100000) / 12) * 100) / 100;
    const filename = `savings-report-${year}-${String(month).padStart(2, '0')}`;

    if (format === 'csv') {
      const rows = [
        ['Date', 'Amount (INR)', 'Payment Method', 'Note', 'Challenge'],
        ...transactions.map((t) => [
          new Date(t.date).toISOString(),
          t.amount,
          t.paymentMethod,
          t.note || '',
          challengeMap.get(String(t.challengeId)) || '',
        ]),
      ];
      const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
      return new Response(`\uFEFF${csv}`, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="${filename}.csv"`,
        },
      });
    }

    const rowsHtml = transactions.length
      ? transactions.map((t) => `
          <tr>
            <td>${escapeHtml(new Date(t.date).toLocaleDateString('en-IN', { timeZone: 'UTC' }))}</td>
            <td>${escapeHtml(challengeMap.get(String(t.challengeId)) || '')}</td>
            <td>${escapeHtml(t.paymentMethod)}</td>
            <td>${escapeHtml(t.note || '—')}</td>
            <td class="amount">₹${t.amount.toLocaleString('en-IN')}</td>
          </tr>`).join('')
      : '<tr><td colspan="5" style="text-align:center;color:#64748B">No deposits in this month</td></tr>';

    const pct = monthlyTarget ? Math.min(100, (actualSavings / monthlyTarget) * 100) : 0;
    const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><title>${escapeHtml(monthName)} ${year} Savings Report</title>
<style>
  body { font-family: 'Segoe UI', Arial, sans-serif; background: #F4F6FA; color: #0F172A; margin: 0; padding: 40px; }
  .sheet { max-width: 900px; margin: auto; background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 20px; padding: 40px; }
  h1 { color: #1E3A8A; margin: 0 0 6px; font-size: 28px; }
  .sub { color: #64748B; margin-bottom: 28px; }
  .stats { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 30px; }
  .stat { flex: 1; min-width: 170px; background: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 14px; padding: 16px; }
  .stat .label { font-size: 12px; text-transform: uppercase; letter-spacing: .08em; color: #64748B; }
  .stat .value { font-size: 22px; font-weight: 700; color: #1E3A8A; margin-top: 6px; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th { text-align: left; background: #2563EB; color: #FFFFFF; padding: 12px; }
  td { border-bottom: 1px solid #E2E8F0; padding: 11px 12px; }
  .amount { text-align: right; font-weight: 600; color: #059669; }
  .bar { height: 10px; background: #E2E8F0; border-radius: 99px; overflow: hidden; margin-top: 18px; }
  .bar > div { height: 100%; background: linear-gradient(90deg, #2563EB, #059669); }
  @media print { body { background: #fff; padding: 0; } .sheet { border: none; } }
</style></head><body>
<div class="sheet">
  <h1>${escapeHtml(monthName)} ${year} Savings Report</h1>
  <div class="sub">${escapeHtml(user?.name || session.name)} · ${escapeHtml(user?.goalName || '')} · Generated ${new Date().toLocaleDateString('en-IN')}</div>
  <div class="stats">
    <div class="stat"><div class="label">Monthly Target</div><div class="value">₹${monthlyTarget.toLocaleString('en-IN')}</div></div>
    <div class="stat"><div class="label">Actual Savings</div><div class="value">₹${actualSavings.toLocaleString('en-IN')}</div></div>
    <div class="stat"><div class="label">Remaining Target</div><div class="value">₹${Math.max(0, monthlyTarget - actualSavings).toLocaleString('en-IN')}</div></div>
    <div class="stat"><div class="label">Total Deposits</div><div class="value">${transactions.length}</div></div>
  </div>
  <div class="bar"><div style="width:${pct}%"></div></div>
  <h2 style="color:#1E3A8A;font-size:18px;margin-top:30px">Transactions</h2>
  <table><thead><tr><th>Date</th><th>Challenge</th><th>Method</th><th>Note</th><th style="text-align:right">Amount</th></tr></thead>
  <tbody>${rowsHtml}</tbody></table>
</div></body></html>`;

    return new Response(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}.html"`,
      },
    });
  });
}
