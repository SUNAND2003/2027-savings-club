'use client';

import * as React from 'react';
import {
  Plus, Search, Download, Pencil, Trash2, Filter, ChevronLeft, ChevronRight, ReceiptText,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { apiFetch, triggerConfetti } from '@/lib/clientApi';
import { createIdempotencyKey, formatINR, formatDateTime, toInputDate } from '@/lib/utils';
import { useApp } from '@/components/providers';
import { MONTHS } from '@/lib/challengeGenerator';
import type { ChallengeBundle, PaymentMethod, TransactionDTO } from '@/types';

const METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Bank Transfer', 'Other'];

interface ListResponse {
  transactions: TransactionDTO[];
  pagination: { page: number; limit: number; total: number; pages: number };
  summary: { filteredSaved: number; filteredCount: number };
}

export default function TransactionsPage() {
  const { toast, celebrate, refresh, refreshKey } = useApp();
  const [list, setList] = React.useState<ListResponse | null>(null);
  const [challenges, setChallenges] = React.useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);

  // Filters
  const [search, setSearch] = React.useState('');
  const [month, setMonth] = React.useState('all');
  const [method, setMethod] = React.useState('all');
  const [challengeFilter, setChallengeFilter] = React.useState('all');
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [page, setPage] = React.useState(1);

  // Deposit form
  const [amount, setAmount] = React.useState('');
  const [date, setDate] = React.useState(toInputDate(new Date()));
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>('UPI');
  const [targetChallenge, setTargetChallenge] = React.useState('');
  const [note, setNote] = React.useState('');

  // Edit / delete
  const [editing, setEditing] = React.useState<TransactionDTO | null>(null);
  const [editAmount, setEditAmount] = React.useState('');
  const [editDate, setEditDate] = React.useState('');
  const [editMethod, setEditMethod] = React.useState<PaymentMethod>('UPI');
  const [editNote, setEditNote] = React.useState('');
  const [deleting, setDeleting] = React.useState<TransactionDTO | null>(null);

  React.useEffect(() => {
    apiFetch<{ challenges: ChallengeBundle[] }>('/api/challenges')
      .then((res) => {
        setChallenges(res.challenges.map((c) => ({ id: c.challenge.id, name: c.challenge.name })));
        setTargetChallenge((prev) => prev || (res.challenges.find((c) => c.challenge.isActive)?.challenge.id || ''));
      })
      .catch(() => {});
  }, [refreshKey]);

  const queryString = React.useMemo(() => {
    const p = new URLSearchParams();
    p.set('page', String(page));
    p.set('limit', '25');
    if (search.trim()) p.set('search', search.trim());
    if (month !== 'all') p.set('month', month);
    if (method !== 'all') p.set('paymentMethod', method);
    if (challengeFilter !== 'all') p.set('challengeId', challengeFilter);
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    return p.toString();
  }, [search, month, method, challengeFilter, from, to, page]);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<ListResponse>(`/api/transactions?${queryString}`);
      setList(res);
    } catch (e) {
      toast({ title: 'Could not load transactions', message: (e as Error).message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [queryString, toast]);

  React.useEffect(() => { load(); }, [load, refreshKey]);

  const submitDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await apiFetch<{ milestones: number[] }>('/api/transactions', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(amount),
          date: new Date(`${date}T12:00:00.000Z`).toISOString(),
          paymentMethod,
          note,
          challengeId: targetChallenge || undefined,
          idempotencyKey: createIdempotencyKey(),
        }),
      });
      if (res.milestones?.length) {
        triggerConfetti();
        res.milestones.forEach((m) => celebrate(`${m}% Milestone Reached!`, 'Your savings are growing!'));
      }
      toast({ title: `Deposited ${formatINR(Number(amount))}`, message: 'Balance and dashboard updated.', variant: 'success' });
      setAmount('');
      setNote('');
      refresh();
      load();
    } catch (err) {
      toast({ title: 'Deposit failed', message: (err as Error).message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (tx: TransactionDTO) => {
    setEditing(tx);
    setEditAmount(String(tx.amount));
    setEditDate(toInputDate(tx.date));
    setEditMethod(tx.paymentMethod);
    setEditNote(tx.note);
  };

  const saveEdit = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await apiFetch(`/api/transactions/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          amount: Number(editAmount),
          date: new Date(`${editDate}T12:00:00.000Z`).toISOString(),
          paymentMethod: editMethod,
          note: editNote,
        }),
      });
      toast({ title: 'Transaction updated', message: 'Balances recalculated from valid transactions.', variant: 'success' });
      setEditing(null);
      refresh();
      load();
    } catch (e) {
      toast({ title: 'Could not update', message: (e as Error).message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiFetch(`/api/transactions/${deleting.id}`, {
        method: 'DELETE',
        body: JSON.stringify({ confirm: true }),
      });
      toast({ title: 'Transaction deleted', message: 'Balances recalculated automatically.', variant: 'info' });
      setDeleting(null);
      refresh();
      load();
    } catch (e) {
      toast({ title: 'Could not delete', message: (e as Error).message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    window.location.href = `/api/transactions/export?${queryString}`;
  };

  const resetFilters = () => {
    setSearch(''); setMonth('all'); setMethod('all'); setChallengeFilter('all'); setFrom(''); setTo(''); setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Badge variant="gold"><ReceiptText className="mr-1 h-3 w-3" /> Your ledger</Badge>
          <h1 className="mt-2 font-display text-4xl font-bold text-olive dark:text-foreground">Transactions</h1>
          <p className="text-sm text-muted-foreground">Every deposit is verified and used to calculate your balance.</p>
        </div>
        <Button variant="secondary" onClick={exportCsv}><Download className="h-4 w-4" /> Export CSV</Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        {/* Deposit form */}
        <Card className="h-fit">
          <CardHeader className="pb-3">
            <CardTitle className="font-display text-2xl">Add custom deposit</CardTitle>
            <p className="text-xs text-muted-foreground">For amounts outside the savings boxes</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitDeposit} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label>Amount (₹)</Label>
                <Input type="number" min={1} step="1" required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 2500" />
              </div>
              <div className="space-y-1.5">
                <Label>Date</Label>
                <Input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Payment method</Label>
                <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{METHODS.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Challenge</Label>
                <Select value={targetChallenge} onValueChange={setTargetChallenge}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{challenges.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Note (optional)</Label>
                <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Bonus savings" />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                <Plus className="h-4 w-4" /> {busy ? 'Saving…' : 'Confirm deposit'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* History */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="font-display text-2xl">Deposit history</CardTitle>
              <Badge variant="secondary" className="font-num">
                {list ? `${formatINR(list.summary.filteredSaved)} · ${list.summary.filteredCount} deposits` : 'Loading'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input className="pl-9" placeholder="Search note or challenge…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
              </div>
              <Select value={month} onValueChange={(v) => { setMonth(v); setPage(1); }}>
                <SelectTrigger><SelectValue placeholder="Month" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All months</SelectItem>
                  {MONTHS.map((m, i) => <SelectItem key={m} value={String(i + 1)}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={method} onValueChange={(v) => { setMethod(v); setPage(1); }}>
                <SelectTrigger><SelectValue placeholder="Payment method" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All methods</SelectItem>
                  {METHODS.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={challengeFilter} onValueChange={(v) => { setChallengeFilter(v); setPage(1); }}>
                <SelectTrigger><SelectValue placeholder="Challenge" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All challenges</SelectItem>
                  {challenges.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} title="From date" />
              <div className="flex gap-2">
                <Input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} title="To date" />
                <Button variant="ghost" size="icon" title="Clear filters" onClick={resetFilters}><Filter className="h-4 w-4" /></Button>
              </div>
            </div>

            {loading ? <div className="space-y-2"><Skeleton className="h-14" /><Skeleton className="h-14" /><Skeleton className="h-14" /></div>
              : !list?.transactions.length ? (
                <div className="rounded-xl border border-dashed border-beige py-12 text-center dark:border-border">
                  <p className="font-medium text-foreground">No deposits match your filters</p>
                  <p className="mt-1 text-xs text-muted-foreground">Try clearing filters or add your first custom deposit.</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-beige text-[10px] font-semibold uppercase tracking-wider text-muted-foreground dark:border-border">
                        <th className="pb-2.5 pr-3">Amount</th>
                        <th className="pb-2.5 pr-3">Date &amp; time</th>
                        <th className="pb-2.5 pr-3">Method</th>
                        <th className="pb-2.5 pr-3">Challenge / Note</th>
                        <th className="pb-2.5 pr-3">Status</th>
                        <th className="pb-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-beige/70 dark:divide-border">
                      {list.transactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-sage/10">
                          <td className="font-num py-3 pr-3 font-bold text-olive dark:text-sage">+{formatINR(tx.amount)}</td>
                          <td className="py-3 pr-3 text-xs text-muted-foreground">{formatDateTime(tx.date)}</td>
                          <td className="py-3 pr-3"><Badge variant="outline">{tx.paymentMethod}</Badge></td>
                          <td className="max-w-[260px] py-3 pr-3">
                            <p className="truncate font-medium text-foreground">{tx.challengeName}</p>
                            {tx.note && <p className="truncate text-xs text-muted-foreground">{tx.note}</p>}
                          </td>
                          <td className="py-3 pr-3"><Badge variant={tx.status === 'valid' ? 'secondary' : 'destructive'}>{tx.status}</Badge></td>
                          <td className="py-3 text-right">
                            <div className="inline-flex gap-1">
                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(tx)} title="Edit"><Pencil className="h-3.5 w-3.5" /></Button>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:bg-destructive/10" onClick={() => setDeleting(tx)} title="Delete"><Trash2 className="h-3.5 w-3.5" /></Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

            {list && list.pagination.pages > 1 && (
              <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
                <span>Page {list.pagination.page} of {list.pagination.pages}</span>
                <div className="flex gap-1">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-3.5 w-3.5" /></Button>
                  <Button variant="outline" size="sm" disabled={page >= list.pagination.pages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-3.5 w-3.5" /></Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit transaction</DialogTitle>
            <DialogDescription>Corrections immediately recalculate your verified savings balance.</DialogDescription>
          </DialogHeader>
          {editing?.type === 'box' && (
            <p className="rounded-xl bg-sage/20 p-3 text-xs text-olive dark:text-sage">
              This deposit belongs to a savings box, so its amount is fixed at {formatINR(editing.amount)}. You can edit its date, method and note.
            </p>
          )}
          <div className="grid gap-3">
            <div className="space-y-1.5">
              <Label>Amount (₹)</Label>
              <Input type="number" min={1} disabled={editing?.type === 'box'} value={editAmount} onChange={(e) => setEditAmount(e.target.value)} />
            </div>
            <div className="space-y-1.5"><Label>Date</Label><Input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} /></div>
            <div className="space-y-1.5">
              <Label>Payment method</Label>
              <Select value={editMethod} onValueChange={(v) => setEditMethod(v as PaymentMethod)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{METHODS.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label>Note</Label><Textarea rows={2} value={editNote} onChange={(e) => setEditNote(e.target.value)} /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button disabled={busy} onClick={saveEdit}>Save changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(v) => !v && setDeleting(null)}
        title="Delete this transaction?"
        description={<>The <strong>{formatINR(deleting?.amount || 0)}</strong> deposit will be voided and your balance and any linked savings box will update automatically.</>}
        confirmLabel="Delete transaction"
        destructive
        busy={busy}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
