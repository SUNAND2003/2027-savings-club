'use client';

import Link from 'next/link';
import { ArrowUpRight, Check, Trash2, Trophy } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AnimatedProgress } from '@/components/dashboard/ProgressRing';
import { formatINR, cn } from '@/lib/utils';
import type { TransactionDTO } from '@/types';

export interface PersonSummary {
  user: {
    id: string;
    name: string;
    role: string;
    profileImage: string;
    goalName: string;
    motivationalMessage: string;
    targetAmount: number;
    notifications: { type: 'milestone' | 'info'; title: string; message: string; milestone: number | null; read: boolean; createdAt: string }[];
  };
  progress: { saved: number; target: number; remaining: number; percentage: number };
  deposits: number;
  monthly: { month: number; saved: number; deposits: number }[];
  challenges: { id: string; name: string; type: string; isActive: boolean }[];
  activeChallengeId: string | null;
  recentTransactions?: TransactionDTO[];
}

export function PersonCard({
  person,
  isCurrentUser,
  onSelect,
  onDelete,
  canDelete = true,
  switching = false,
  accent = 'sage',
  index = 0,
}: {
  person: PersonSummary;
  isCurrentUser: boolean;
  onSelect?: () => void;
  onDelete?: () => void;
  canDelete?: boolean;
  switching?: boolean;
  accent?: 'sage' | 'gold';
  index?: number;
}) {
  return (
    <Card className={cn('relative overflow-hidden p-5 transition-shadow hover:shadow-lift', isCurrentUser && 'ring-1 ring-blue-500/40 dark:ring-blue-400/50')}>
      <div className={cn('pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full blur-2xl', accent === 'gold' ? 'bg-emerald-400/15' : 'bg-blue-400/15')} />
      <div className="relative flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {person.user.profileImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={person.user.profileImage} alt={person.user.name} className="h-12 w-12 rounded-2xl object-cover" />
          ) : (
            <div className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl font-display text-xl font-bold',
              accent === 'gold'
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                : 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300')}>
              {person.user.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Member {index + 1}</p>
              {isCurrentUser && <Badge variant="gold"><Check className="mr-0.5 h-3 w-3" /> Active</Badge>}
            </div>
            <p className="truncate font-display text-2xl font-bold text-olive dark:text-foreground">{person.user.name}</p>
          </div>
        </div>
        {person.progress.percentage >= 100 && <Trophy className="h-5 w-5 shrink-0 text-gold" />}
      </div>

      <div className="relative mt-5">
        <p className="font-num text-3xl font-bold text-foreground">{formatINR(person.progress.remaining)}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">remaining of {formatINR(person.progress.target)} goal</p>
        <div className="mt-3"><AnimatedProgress percentage={person.progress.percentage} /></div>
        <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
          <span>{person.progress.percentage}% done</span>
          <span>{person.deposits} deposits</span>
        </div>
      </div>

      <div className="relative mt-4 flex items-center justify-between gap-2">
        <Link
          href={`/dashboard/${encodeURIComponent(person.user.role)}`}
          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline dark:text-blue-400"
        >
          View details <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
        <div className="flex items-center gap-1.5">
          {!isCurrentUser && onSelect && (
            <Button type="button" variant="secondary" size="sm" disabled={switching} onClick={onSelect} className="h-7 px-2.5 text-[11px]">
              Select
            </Button>
          )}
          {onDelete && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={!canDelete}
              onClick={onDelete}
              title={canDelete ? `Delete ${person.user.name}` : 'At least one member is required'}
              aria-label={`Delete ${person.user.name}`}
              className="h-7 w-7 text-muted-foreground hover:text-foreground"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
