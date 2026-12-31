'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight, CalendarClock, Lock, Sparkles, Target, Trash2, Trophy, Wallet } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ProgressRing, AnimatedProgress, MilestoneTrack } from '@/components/dashboard/ProgressRing';
import { ActivityTimeline } from '@/components/dashboard/ActivityTimeline';
import { MonthlyBarChart } from '@/components/charts/MonthlyChart';
import { apiFetch } from '@/lib/clientApi';
import { formatINR, daysRemaining } from '@/lib/utils';
import { MONTHS } from '@/lib/challengeGenerator';
import { useMilestoneCelebration } from '@/hooks/useMilestoneCelebration';
import { useApp } from '@/components/providers';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { TransactionDTO, PersonRole } from '@/types';

interface PersonData {
  user: {
    id: string;
    name: string;
    role: PersonRole;
    profileImage: string;
    goalName: string;
    motivationalMessage: string;
    targetAmount: number;
    notifications: { type: 'milestone' | 'info'; title: string; message: string; milestone: number | null; read: boolean; createdAt: string }[];
  };
  isOwnAccount: boolean;
  readOnly: boolean;
  progress: { saved: number; target: number; remaining: number; percentage: number };
  deposits: number;
  monthly: { month: number; saved: number; deposits: number }[];
  challenges: { id: string; name: string; type: string; targetAmount: number; isActive: boolean; status: string }[];
  activeChallengeId: string | null;
  recentTransactions: TransactionDTO[];
  deadline: string;
}

export function PersonDashboard({ role }: { role: string }) {
  const router = useRouter();
  const { currentUser, switchPerson, switchingPerson, deleteMember, refreshKey } = useApp();
  const [data, setData] = React.useState<PersonData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<PersonData>(`/api/users/${role}`)
      .then((res) => { if (active) { setData(res); setError(''); } })
      .catch((e) => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [role, refreshKey]);

  useMilestoneCelebration(data?.user.notifications, currentUser?.id);

  if (loading) return <div className="space-y-5"><Skeleton className="h-44" /><div className="grid gap-4 lg:grid-cols-2"><Skeleton className="h-72" /><Skeleton className="h-72" /></div></div>;
  if (error || !data) {
    return (
      <Card className="p-10 text-center">
        <p className="font-display text-2xl font-bold text-olive dark:text-foreground">{error || 'Profile unavailable'}</p>
        <p className="mt-2 text-sm text-muted-foreground">Unable to load this savings profile right now.</p>
        <Button className="mt-4" onClick={() => window.location.reload()}>Retry</Button>
      </Card>
    );
  }

  const { user, progress } = data;
  const chartData = MONTHS.map((m, i) => ({ label: m.slice(0, 3), saved: data.monthly[i]?.saved || 0 }));
  const achieved = user.notifications.filter((n) => n.type === 'milestone' && n.milestone !== null).map((n) => n.milestone as number);

  return (
    <div className="space-y-6">
      <Card className="relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-sage/20 blur-3xl" />
        <div className="relative grid items-center gap-6 lg:grid-cols-[1fr_auto]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={role === 'person-2' || role === 'person2' ? 'gold' : 'default'}>{user.name}</Badge>
              {data.readOnly && <Badge variant="outline"><Lock className="mr-1 h-3 w-3" /> Read-only view</Badge>}
              {data.isOwnAccount && <Badge variant="secondary">Active member</Badge>}
            </div>
            <div className="mt-4 flex items-center gap-4">
              {user.profileImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={user.profileImage} alt={user.name} className="h-16 w-16 rounded-2xl object-cover" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-sage/35 font-display text-3xl font-bold text-olive dark:text-sage">
                  {user.name.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <h1 className="font-display text-4xl font-bold text-olive dark:text-foreground">{user.name}</h1>
                <p className="text-sm text-muted-foreground">{user.goalName} · {daysRemaining(data.deadline)} days left in 2027</p>
              </div>
            </div>

            <div className="mt-6 grid grid-cols-3 gap-3">
              {[
                { label: 'Remaining', value: formatINR(progress.remaining), icon: CalendarClock },
                { label: 'Target', value: formatINR(progress.target), icon: Target },
                { label: 'Deposits', value: String(data.deposits), icon: Trophy },
              ].map((s) => {
                const Icon = s.icon;
                return (
                  <div key={s.label} className="rounded-xl border border-beige/70 bg-card/70 p-3.5 dark:border-border">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"><Icon className="h-3 w-3" />{s.label}</div>
                    <p className="font-num mt-1.5 text-lg font-bold text-olive dark:text-foreground">{s.value}</p>
                  </div>
                );
              })}
            </div>

            <div className="mt-5">
              <AnimatedProgress percentage={progress.percentage} />
              <p className="mt-2 text-xs text-muted-foreground">{formatINR(progress.remaining)} remaining of {formatINR(progress.target)}</p>
            </div>

            {data.isOwnAccount ? (
              <div className="mt-5 flex flex-wrap gap-2">
                <Button asChild><Link href="/challenges">Open savings grid <ArrowRight className="h-4 w-4" /></Link></Button>
                <Button asChild variant="secondary"><Link href="/transactions">Add custom deposit</Link></Button>
                <Button type="button" variant="outline" onClick={() => setDeleteOpen(true)}>
                  <Trash2 className="h-4 w-4" /> Delete profile
                </Button>
              </div>
            ) : (
              <div className="mt-5 flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  disabled={switchingPerson}
                  onClick={() => switchPerson(user.role)}
                >
                  Switch to {user.name} to edit
                </Button>
                <Button type="button" variant="outline" onClick={() => setDeleteOpen(true)}>
                  <Trash2 className="h-4 w-4" /> Delete profile
                </Button>
              </div>
            )}
          </div>
          <div className="flex flex-col items-center gap-3">
            <ProgressRing percentage={progress.percentage} size={156} label={user.name.split(' ')[0]} />
            <Badge variant="gold"><Sparkles className="mr-1 h-3 w-3" /> 25% · 50% · 75% · 100% milestones</Badge>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="font-display text-2xl">Monthly savings</CardTitle>
            <p className="text-xs text-muted-foreground">Deposits recorded each month of 2027</p>
          </CardHeader>
          <CardContent><MonthlyBarChart data={chartData} /></CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="font-display text-2xl">Milestones</CardTitle>
            <p className="text-xs text-muted-foreground">Celebrate every step forward</p>
          </CardHeader>
          <CardContent className="space-y-5">
            <MilestoneTrack percentage={progress.percentage} achieved={achieved} />
            <div className="rounded-xl border border-beige/70 bg-cream/60 p-4 dark:border-border dark:bg-muted/30">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Personal motivation</p>
              <p className="mt-1 font-display text-xl italic text-olive dark:text-foreground">“{user.motivationalMessage}”</p>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Active challenges</p>
              <div className="space-y-2">
                {data.challenges.map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded-xl border border-beige/70 px-3 py-2.5 text-sm dark:border-border">
                    <span className="font-medium text-foreground">{c.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-num text-xs text-muted-foreground">{formatINR(c.targetAmount)}</span>
                      {c.isActive && <Badge>Active</Badge>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <ActivityTimeline transactions={data.recentTransactions} title={`${user.name}'s recent deposits`} />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${user.name}?`}
        description={<>This will permanently delete <strong>{user.name}</strong> and all of their challenges, boxes, and transactions. This action cannot be undone.</>}
        confirmLabel="Delete profile"
        destructive
        busy={deleting}
        onConfirm={async () => {
          setDeleting(true);
          try {
            const ok = await deleteMember(user.role, user.name);
            if (ok) {
              setDeleteOpen(false);
              router.push('/dashboard');
            }
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}
