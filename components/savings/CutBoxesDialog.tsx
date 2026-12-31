'use client';

import * as React from 'react';
import { Check, Scissors, Search, Sparkles, X } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { apiFetch } from '@/lib/clientApi';
import { cn, formatINR, toInputDate } from '@/lib/utils';
import { useApp } from '@/components/providers';
import type { BoxDTO, ChallengeBundle, PaymentMethod } from '@/types';

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Bank Transfer', 'Other'];

interface BoxSuggestion {
  key: string;
  label: string;
  boxIds: string[];
  boxCount: number;
}

/** Finds exact-match box combinations (e.g. 4 × ₹500, 2 × ₹1,000, ₹1,000 + 2 × ₹500) from unpaid boxes. */
function buildSuggestions(unpaid: BoxDTO[], target: number): BoxSuggestion[] {
  if (!Number.isInteger(target) || target <= 0 || unpaid.length === 0) return [];

  const byAmount = new Map<number, BoxDTO[]>();
  for (const b of unpaid) {
    if (b.amount > target) continue;
    const list = byAmount.get(b.amount) || [];
    list.push(b);
    byAmount.set(b.amount, list);
  }

  const denoms = Array.from(byAmount.keys()).sort((a, b) => b - a);
  const results: BoxSuggestion[] = [];
  const seen = new Set<string>();

  const addResult = (counts: Map<number, number>) => {
    const entries = Array.from(counts.entries())
      .filter(([, c]) => c > 0)
      .sort((a, b) => b[0] - a[0]);
    if (entries.length === 0) return;
    const key = entries.map(([d, c]) => `${d}x${c}`).join('+');
    if (seen.has(key)) return;
    seen.add(key);

    const boxIds: string[] = [];
    for (const [d, c] of entries) {
      const avail = byAmount.get(d) || [];
      if (avail.length < c) return;
      for (let i = 0; i < c; i++) boxIds.push(avail[i].id);
    }
    const label = entries
      .map(([d, c]) => (c === 1 ? formatINR(d) : `${c} × ${formatINR(d)}`))
      .join(' + ');
    results.push({ key, label, boxIds, boxCount: boxIds.length });
  };

  // 1. Clean single-denomination exact matches first (e.g. 4 × ₹500, 2 × ₹1,000, ₹2,000).
  for (const d of denoms) {
    if (target % d === 0) {
      const need = target / d;
      const avail = byAmount.get(d)?.length || 0;
      if (need >= 1 && need <= avail && need <= 25) {
        addResult(new Map([[d, need]]));
      }
    }
    if (results.length >= 6) break;
  }

  // 2. Clean 2-denomination exact matches (e.g. ₹1,000 + 2 × ₹500).
  if (results.length < 6) {
    for (let i = 0; i < denoms.length && results.length < 6; i++) {
      const d1 = denoms[i];
      const max1 = Math.min(byAmount.get(d1)!.length, Math.floor((target - 1) / d1), 10);
      for (let c1 = 1; c1 <= max1 && results.length < 6; c1++) {
        const rem = target - d1 * c1;
        for (let j = i + 1; j < denoms.length && results.length < 6; j++) {
          const d2 = denoms[j];
          if (rem % d2 === 0) {
            const c2 = rem / d2;
            if (c2 >= 1 && c2 <= byAmount.get(d2)!.length && c1 + c2 <= 15) {
              addResult(new Map([[d1, c1], [d2, c2]]));
            }
          }
        }
      }
    }
  }

  // 3. Fallback greedy exact match using larger boxes first.
  if (results.length < 6) {
    let rem = target;
    const greedy = new Map<number, number>();
    for (const d of denoms) {
      const take = Math.min(byAmount.get(d)!.length, Math.floor(rem / d));
      if (take > 0) {
        greedy.set(d, take);
        rem -= d * take;
      }
      if (rem === 0) break;
    }
    if (rem === 0) addResult(greedy);
  }

  // Sort to surface popular, compact exact options first (e.g. 2–8 boxes like 4 × ₹500).
  return results.sort((a, b) => a.boxCount - b.boxCount).slice(0, 6);
}

export function CutBoxesDialog({
  open,
  onOpenChange,
  challengeId,
  challengeName,
  boxes,
  initialBoxId,
  onComplete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  challengeId: string;
  challengeName: string;
  boxes: BoxDTO[];
  initialBoxId?: string | null;
  onComplete: (bundle: ChallengeBundle, milestones: number[]) => void;
}) {
  const { toast } = useApp();
  const [amount, setAmount] = React.useState('');
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [filter, setFilter] = React.useState('');
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>('UPI');
  const [depositDate, setDepositDate] = React.useState(toInputDate(new Date()));
  const [note, setNote] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const unpaid = React.useMemo(() => boxes.filter((b) => !b.isCompleted), [boxes]);
  const unpaidById = React.useMemo(() => new Map(unpaid.map((b) => [b.id, b])), [unpaid]);

  React.useEffect(() => {
    if (open) {
      setAmount('');
      setSelectedIds(initialBoxId ? [initialBoxId] : []);
      setFilter('');
      setPaymentMethod('UPI');
      setDepositDate(toInputDate(new Date()));
      setNote('');
    }
  }, [open, initialBoxId]);

  const parsedAmount = Number(amount);
  const validAmount = Number.isInteger(parsedAmount) && parsedAmount > 0;

  // Prioritize the clicked initialBoxId first when building suggestion lists.
  const orderedUnpaid = React.useMemo(() => {
    if (!initialBoxId) return unpaid;
    const first = unpaid.find((b) => b.id === initialBoxId);
    if (!first) return unpaid;
    return [first, ...unpaid.filter((b) => b.id !== initialBoxId)];
  }, [unpaid, initialBoxId]);

  const suggestions = React.useMemo(
    () => (validAmount ? buildSuggestions(orderedUnpaid, parsedAmount) : []),
    [orderedUnpaid, parsedAmount, validAmount]
  );

  const selectedBoxes = React.useMemo(
    () => selectedIds.map((id) => unpaidById.get(id)).filter((b): b is BoxDTO => Boolean(b)),
    [selectedIds, unpaidById]
  );
  const selectedSum = selectedBoxes.reduce((s, b) => s + b.amount, 0);
  const diff = validAmount ? parsedAmount - selectedSum : 0;
  const isExact = validAmount && selectedIds.length > 0 && diff === 0;

  const filteredUnpaid = React.useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return unpaid;
    return unpaid.filter(
      (b) => b.label.toLowerCase().includes(q) || String(b.amount).includes(q)
    );
  }, [unpaid, filter]);

  const toggleBox = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const applySuggestion = (s: BoxSuggestion) => {
    setSelectedIds(s.boxIds);
  };

  const submit = async () => {
    if (!isExact) return;
    setBusy(true);
    try {
      const res = await apiFetch<{
        bundle: ChallengeBundle;
        cutCount: number;
        totalDeposited: number;
        milestones: number[];
      }>(`/api/challenges/${challengeId}/cut`, {
        method: 'POST',
        body: JSON.stringify({
          amount: parsedAmount,
          boxIds: selectedIds,
          paymentMethod,
          note,
          date: new Date(`${depositDate}T12:00:00.000Z`).toISOString(),
        }),
      });
      onComplete(res.bundle, res.milestones || []);
      toast({
        title: `${formatINR(res.totalDeposited)} deposited!`,
        message: `${res.cutCount} ${res.cutCount === 1 ? 'box' : 'boxes'} crossed off with a red X.`,
        variant: 'success',
      });
      onOpenChange(false);
    } catch (e) {
      toast({ title: 'Could not cut boxes', message: (e as Error).message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-2xl flex-col gap-3 overflow-hidden p-5 sm:p-6">
        <DialogHeader className="shrink-0 space-y-1">
          <DialogTitle className="flex items-center gap-2 font-display text-2xl sm:text-3xl">
            <Scissors className="h-5 w-5 text-blue-600 dark:text-blue-400" /> Add money &amp; pick boxes
          </DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">
            Enter how much you invested (e.g. <strong>₹2,000</strong>), then choose which boxes from <strong>{challengeName}</strong> to cross off with a red X.
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1 scrollbar-thin">
          <div className="grid gap-3 sm:grid-cols-[1.2fr_1fr_1fr]">
            <div className="space-y-1">
              <Label htmlFor="cut-amount">Amount invested (₹)</Label>
              <Input
                id="cut-amount"
                type="number"
                min={1}
                step={1}
                placeholder="e.g. 2000"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setSelectedIds([]);
                }}
                autoFocus
              />
            </div>
            <div className="space-y-1">
              <Label>Payment method</Label>
              <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PAYMENT_METHODS.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>Date</Label>
              <Input type="date" value={depositDate} onChange={(e) => setDepositDate(e.target.value)} />
            </div>
          </div>

          {/* Exact-match combo suggestions */}
          {validAmount && (
            <div className="space-y-1.5 rounded-xl border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-900/60 dark:bg-blue-950/30">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-blue-800 dark:text-blue-300">
                <Sparkles className="h-3.5 w-3.5" /> Suggested boxes for {formatINR(parsedAmount)}
              </p>
              {suggestions.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No automatic exact combination found—pick boxes manually below that add up to {formatINR(parsedAmount)}.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {suggestions.map((s) => {
                    const active =
                      s.boxIds.length === selectedIds.length &&
                      s.boxIds.every((id) => selectedIds.includes(id));
                    return (
                      <button
                        key={s.key}
                        type="button"
                        onClick={() => applySuggestion(s)}
                        className={cn(
                          'rounded-full border px-3 py-1 text-xs font-semibold transition-all',
                          active
                            ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                            : 'border-blue-200 bg-white text-blue-900 hover:border-blue-500 hover:bg-blue-100 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-200 dark:hover:bg-blue-900/60'
                        )}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Live selection counter */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span>
                <span className="text-muted-foreground">Target:</span>{' '}
                <strong className="font-num text-foreground">{validAmount ? formatINR(parsedAmount) : '₹0'}</strong>
              </span>
              <span>
                <span className="text-muted-foreground">Selected:</span>{' '}
                <strong className="font-num text-blue-700 dark:text-blue-400">
                  {formatINR(selectedSum)} ({selectedIds.length} {selectedIds.length === 1 ? 'box' : 'boxes'})
                </strong>
              </span>
            </div>
            {validAmount && (
              isExact ? (
                <Badge variant="gold">Exact match!</Badge>
              ) : diff > 0 ? (
                <Badge variant="secondary">Select {formatINR(diff)} more</Badge>
              ) : (
                <Badge variant="destructive">{formatINR(Math.abs(diff))} over — remove a box</Badge>
              )
            )}
          </div>

          {/* Search + Clear toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[180px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter by box # or amount (e.g. 500)"
                className="h-9 pl-9 text-xs"
              />
            </div>
            {selectedIds.length > 0 && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setSelectedIds([])}>
                <X className="h-3.5 w-3.5" /> Clear selection
              </Button>
            )}
          </div>

          {/* Scrollable unpaid box selector grid */}
          <div className="max-h-[210px] overflow-y-auto rounded-xl border border-slate-200 p-2 scrollbar-thin dark:border-slate-700">
            {filteredUnpaid.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                {unpaid.length === 0 ? 'All boxes are already deposited!' : 'No unpaid boxes match your filter.'}
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 md:grid-cols-6">
                {filteredUnpaid.map((box) => {
                  const picked = selectedIds.includes(box.id);
                  return (
                    <button
                      key={box.id}
                      type="button"
                      onClick={() => toggleBox(box.id)}
                      className={cn(
                        'relative flex flex-col items-center justify-center rounded-xl border px-1.5 py-2 text-center transition-all',
                        picked
                          ? 'border-blue-600 bg-blue-600 text-white shadow-sm ring-2 ring-blue-600/30 dark:border-blue-500 dark:bg-blue-500'
                          : 'border-slate-200 bg-white text-slate-900 hover:border-blue-400 hover:bg-blue-50/50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-blue-500'
                      )}
                    >
                      {picked && (
                        <span className="absolute right-1 top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-white text-blue-600">
                          <Check className="h-2.5 w-2.5 stroke-[3]" />
                        </span>
                      )}
                      <span className={cn('text-[9px] font-semibold uppercase tracking-wide', picked ? 'text-blue-100' : 'text-muted-foreground')}>
                        {box.label.replace(/^(Box|Week|Step|Custom)\s*/i, '')}
                      </span>
                      <span className="font-num text-xs font-bold">{formatINR(box.amount)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <Label htmlFor="cut-note" className="text-xs">Note (optional)</Label>
            <Input
              id="cut-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Salary savings"
              className="h-9"
            />
          </div>
        </div>

        <DialogFooter className="shrink-0 border-t border-slate-200 pt-3 dark:border-slate-800">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button type="button" onClick={submit} disabled={busy || !isExact}>
            <Check className="h-4 w-4" />
            {busy
              ? 'Saving…'
              : `Save & cut ${selectedIds.length} ${selectedIds.length === 1 ? 'box' : 'boxes'}${validAmount ? ` · ${formatINR(parsedAmount)}` : ''}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
