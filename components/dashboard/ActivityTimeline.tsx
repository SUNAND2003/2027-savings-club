'use client';

import { ArrowDownLeft, Banknote, Building2, Smartphone, CircleDot, Sparkles } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { formatINR, formatDateTime, cn } from '@/lib/utils';
import type { TransactionDTO } from '@/types';

const METHOD_ICON: Record<string, React.ElementType> = {
  UPI: Smartphone,
  Cash: Banknote,
  'Bank Transfer': Building2,
  Other: CircleDot,
};

export function ActivityTimeline({
  transactions,
  title = 'Recent activity',
  showOwner = false,
  compact = false,
}: {
  transactions: TransactionDTO[];
  title?: string;
  showOwner?: boolean;
  compact?: boolean;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div>
          <CardTitle className="font-display text-2xl">{title}</CardTitle>
          <p className="text-xs text-muted-foreground">Latest verified deposits</p>
        </div>
        <Badge variant="secondary" className="font-num">{transactions.length}</Badge>
      </CardHeader>
      <CardContent className="pb-4">
        {transactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-beige py-10 text-center dark:border-border">
            <Sparkles className="h-6 w-6 text-gold" />
            <p className="mt-2 text-sm font-medium text-foreground">Your story starts with one deposit</p>
            <p className="text-xs text-muted-foreground">Complete a box or add a custom deposit to see it here.</p>
          </div>
        ) : (
          <div className="space-y-1">
            {transactions.slice(0, compact ? 5 : 10).map((tx) => {
              const Icon = METHOD_ICON[tx.paymentMethod] || CircleDot;
              return (
                <div key={tx.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-sage/10">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sage/25 text-olive dark:text-sage">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">
                      {tx.note || tx.challengeName}
                      {showOwner && tx.ownerName && (
                        <span className="ml-1.5 text-xs font-medium text-muted-foreground">· {tx.ownerName}</span>
                      )}
                    </p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {tx.challengeName} · {tx.paymentMethod} · {formatDateTime(tx.date)}
                    </p>
                  </div>
                  <span className={cn('font-num text-sm font-bold', 'text-olive dark:text-sage')}>
                    +{formatINR(tx.amount)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
