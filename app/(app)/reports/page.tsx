'use client';

import * as React from 'react';
import { Download, FileSpreadsheet, BarChart3, Target, TrendingUp, Wallet } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { AnimatedProgress } from '@/components/dashboard/ProgressRing';
import { MonthlyBarChart } from '@/components/charts/MonthlyChart';
import { apiFetch } from '@/lib/clientApi';
import { formatINR } from '@/lib/utils';
import { useApp } from '@/components/providers';

interface MonthlyReport {
  year: number;
  ownerName: string;
  goalName: string;
  annualTarget: number;
  monthlyTarget: number;
  annualSaved: number;
  annualRemaining: number;
  annualPercentage: number;
  totalDeposits: number;
  months: {
    month: number;
    monthName: string;
    monthlyTarget: number;
    actualSavings: number;
    totalDeposits: number;
    remainingTarget: number;
    percentage: number;
  }[];
  paymentMethods: { method: string; amount: number; count: number }[];
}

export default function ReportsPage() {
  const { refreshKey } = useApp();
  const [report, setReport] = React.useState<MonthlyReport | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    setLoading(true);
    apiFetch<MonthlyReport>('/api/reports/monthly?year=2027')
      .then((r) => { setReport(r); setError(''); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [refreshKey]);

  if (loading) return <div className="space-y-5"><Skeleton className="h-36" /><Skeleton className="h-72" /></div>;
  if (error || !report) {
    return <Card className="p-8 text-center"><p className="font-semibold">Could not load reports</p><p className="text-sm text-muted-foreground">{error}</p></Card>;
  }

  const chartData = report.months.map((m) => ({ label: m.monthName.slice(0, 3), saved: m.actualSavings }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge variant="gold"><BarChart3 className="mr-1 h-3 w-3" /> 2027 Reports</Badge>
          <h1 className="mt-2 font-display text-4xl font-bold text-olive dark:text-foreground">Monthly reports</h1>
          <p className="text-sm text-muted-foreground">{report.ownerName} · {report.goalName} · January – December 2027</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Annual target', value: formatINR(report.annualTarget), icon: Target },
          { label: 'Saved so far', value: formatINR(report.annualSaved), icon: TrendingUp },
          { label: 'Remaining', value: formatINR(report.annualRemaining), icon: Wallet },
          { label: 'Monthly target', value: formatINR(report.monthlyTarget), icon: BarChart3 },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label} className="p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"><Icon className="h-3 w-3" />{s.label}</div>
              <p className="font-num mt-2 text-xl font-bold text-olive dark:text-foreground sm:text-2xl">{s.value}</p>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="font-display text-2xl">Monthly savings chart</CardTitle>
          <p className="text-xs text-muted-foreground">Actual deposits per month against your {formatINR(report.monthlyTarget)} monthly pace</p>
        </CardHeader>
        <CardContent><MonthlyBarChart data={chartData} height={280} /></CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <div>
            <CardTitle className="font-display text-2xl">Month-by-month breakdown</CardTitle>
            <p className="text-xs text-muted-foreground">{report.totalDeposits} verified deposits · {report.annualPercentage}% of annual goal</p>
          </div>
          <Badge variant="secondary">{report.annualPercentage}%</Badge>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-beige text-[10px] font-semibold uppercase tracking-wider text-muted-foreground dark:border-border">
                <th className="pb-2.5 pr-3">Month</th>
                <th className="pb-2.5 pr-3">Monthly target</th>
                <th className="pb-2.5 pr-3">Actual savings</th>
                <th className="pb-2.5 pr-3">Deposits</th>
                <th className="pb-2.5 pr-3">Remaining target</th>
                <th className="pb-2.5 pr-3">Progress</th>
                <th className="pb-2.5 text-right">Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-beige/70 dark:divide-border">
              {report.months.map((m) => (
                <tr key={m.month} className="hover:bg-sage/10">
                  <td className="py-3 pr-3 font-semibold text-foreground">{m.monthName}</td>
                  <td className="font-num py-3 pr-3 text-muted-foreground">{formatINR(m.monthlyTarget)}</td>
                  <td className="font-num py-3 pr-3 font-bold text-olive dark:text-sage">{formatINR(m.actualSavings)}</td>
                  <td className="font-num py-3 pr-3 text-muted-foreground">{m.totalDeposits}</td>
                  <td className="font-num py-3 pr-3 text-muted-foreground">{formatINR(m.remainingTarget)}</td>
                  <td className="min-w-[120px] py-3 pr-3">
                    <div className="flex items-center gap-2">
                      <AnimatedProgress percentage={m.percentage} className="h-1.5" />
                      <span className="font-num text-[11px] text-muted-foreground">{Math.round(m.percentage)}%</span>
                    </div>
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex gap-1">
                      <Button asChild variant="ghost" size="sm" title="Download printable HTML report">
                        <a href={`/api/reports/monthly/${m.month}/download?format=html`}><Download className="h-3.5 w-3.5" /> HTML</a>
                      </Button>
                      <Button asChild variant="ghost" size="sm" title="Download CSV">
                        <a href={`/api/reports/monthly/${m.month}/download?format=csv`}><FileSpreadsheet className="h-3.5 w-3.5" /> CSV</a>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {report.paymentMethods.length > 0 && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="font-display text-2xl">By payment method</CardTitle></CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {report.paymentMethods.map((p) => (
              <div key={p.method} className="rounded-xl border border-beige bg-cream/50 p-4 dark:border-border dark:bg-muted/30">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{p.method}</p>
                <p className="font-num mt-1.5 text-xl font-bold text-olive dark:text-foreground">{formatINR(p.amount)}</p>
                <p className="text-xs text-muted-foreground">{p.count} deposits</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
