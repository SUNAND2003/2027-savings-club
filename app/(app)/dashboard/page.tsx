'use client';

import * as React from 'react';
import { motion } from 'framer-motion';
import {
  CalendarClock,
  Goal,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ProgressRing } from '@/components/dashboard/ProgressRing';
import { SavingsGrid } from '@/components/savings/SavingsGrid';
import { formatINR, daysRemaining } from '@/lib/utils';
import { useMilestoneCelebration } from '@/hooks/useMilestoneCelebration';
import { useApp } from '@/components/providers';

export default function DashboardPage() {
  const {
    currentUser,
    householdData: data,
    householdLoading: loading,
    householdError: error,
  } = useApp();

  const me = data?.people.find((p) => p.user.id === currentUser?.id) || data?.people[0];
  useMilestoneCelebration(me?.user.notifications, me?.user.id);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-44 w-full rounded-2xl" />
        <Skeleton className="h-96 w-full rounded-2xl" />
      </div>
    );
  }
  if (error || !data || !me) {
    return (
      <Card className="p-8 text-center">
        <p className="text-lg font-semibold text-foreground">Could not load dashboard</p>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        <Button className="mt-4" onClick={() => window.location.reload()}>Retry</Button>
      </Card>
    );
  }

  const days = daysRemaining(data.deadline);
  const remainingPct = Math.max(0, Math.round(100 - me.progress.percentage));

  return (
    <div className="space-y-6">
      {/* Current person's Remaining-only hero */}
      <motion.div key={me.user.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
        <Card className="relative overflow-hidden border-blue-100 bg-gradient-to-br from-white via-white to-blue-50/70 p-6 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/35 sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-emerald-400/15 blur-3xl dark:bg-blue-500/15" />
          <div className="relative grid items-center gap-6 lg:grid-cols-[1fr_auto]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="gold"><Sparkles className="mr-1 h-3 w-3" /> {me.user.name}&apos;s Remaining</Badge>
                <Badge variant="outline"><CalendarClock className="mr-1 h-3 w-3" /> {days} days remaining</Badge>
              </div>
              <h1 className="mt-4 font-display text-4xl font-bold leading-tight text-slate-900 dark:text-white sm:text-5xl">
                Remaining: <span className="font-num text-blue-600 dark:text-blue-400">{formatINR(me.progress.remaining)}</span>
              </h1>
              <p className="mt-2 max-w-xl text-sm text-muted-foreground">
                {me.user.goalName} — tap any box below to deposit. Deposited amounts are crossed off with a{' '}
                <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-500">
                  <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" aria-hidden="true">
                    <path d="M5 5l14 14M19 5L5 19" />
                  </svg>
                  red X
                </span>.
              </p>

              <div className="mt-6 grid grid-cols-3 gap-3">
                {[
                  { label: 'Remaining', value: formatINR(me.progress.remaining), icon: CalendarClock },
                  { label: 'Target', value: formatINR(me.progress.target), icon: Goal },
                  { label: 'Deposits', value: String(me.deposits), icon: Trophy },
                ].map((s) => {
                  const Icon = s.icon;
                  return (
                    <div key={s.label} className="rounded-xl border border-beige/70 bg-card/70 p-3.5 dark:border-border">
                      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        <Icon className="h-3 w-3" /> {s.label}
                      </div>
                      <p className="font-num mt-1.5 text-lg font-bold text-foreground sm:text-xl">{s.value}</p>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-col items-center gap-3">
              <ProgressRing percentage={remainingPct} size={160} label="Left" />
              <p className="text-xs text-muted-foreground">{formatINR(me.progress.remaining)} to go</p>
            </div>
          </div>
        </Card>
      </motion.div>

      {/* Active member's Savings Grid right on the main screen */}
      <SavingsGrid />
    </div>
  );
}
