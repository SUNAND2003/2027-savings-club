'use client';

import * as React from 'react';
import {
  Check, Shuffle, RotateCcw, Plus, SlidersHorizontal, Sparkles, ShieldCheck,
  Coins, CalendarDays, Target, Wallet, Pencil, Scissors, X, Trophy,
} from 'lucide-react';
import { motion } from 'framer-motion';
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
import { CutBoxesDialog } from '@/components/savings/CutBoxesDialog';
import { AnimatedProgress } from '@/components/dashboard/ProgressRing';
import { apiFetch, triggerConfetti } from '@/lib/clientApi';
import { createIdempotencyKey, formatINR, toInputDate, cn } from '@/lib/utils';
import { CHALLENGE_TYPES, formatINR as inr } from '@/lib/challengeGenerator';
import { useApp } from '@/components/providers';
import type { BoxDTO, ChallengeBundle, ChallengeType, PaymentMethod } from '@/types';

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Bank Transfer', 'Other'];

function tierClass(amount: number) {
  if (amount <= 20) return 'bg-emerald-50/70 text-emerald-950 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-200 dark:border-emerald-900/60';
  if (amount <= 100) return 'bg-sky-50/70 text-slate-900 border-sky-200 dark:bg-sky-950/30 dark:text-sky-100 dark:border-sky-900/60';
  if (amount <= 300) return 'bg-blue-50/70 text-blue-950 border-blue-200 dark:bg-blue-950/35 dark:text-blue-100 dark:border-blue-900/60';
  return 'bg-indigo-50/80 text-indigo-950 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-100 dark:border-indigo-900/60';
}

export function SavingsGrid() {
  const { toast, celebrate, refresh, refreshKey } = useApp();
  const [challenges, setChallenges] = React.useState<ChallengeBundle[]>([]);
  const [bundle, setBundle] = React.useState<ChallengeBundle | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState(false);

  // Box deposit / undo
  const [selectedBox, setSelectedBox] = React.useState<BoxDTO | null>(null);
  const [depositOpen, setDepositOpen] = React.useState(false);
  const [undoOpen, setUndoOpen] = React.useState(false);
  const [paymentMethod, setPaymentMethod] = React.useState<PaymentMethod>('UPI');
  const [depositDate, setDepositDate] = React.useState(toInputDate(new Date()));
  const [depositNote, setDepositNote] = React.useState('');
  const [depositAmount, setDepositAmount] = React.useState('');

  // Other dialogs
  const [customAmountOpen, setCustomAmountOpen] = React.useState(false);
  const [customAmount, setCustomAmount] = React.useState('');
  const [addBoxOpen, setAddBoxOpen] = React.useState(false);
  const [newBoxAmount, setNewBoxAmount] = React.useState('');
  const [editOpen, setEditOpen] = React.useState(false);
  const [editName, setEditName] = React.useState('');
  const [editTarget, setEditTarget] = React.useState('');
  const [editStart, setEditStart] = React.useState('');
  const [editDeadline, setEditDeadline] = React.useState('');
  const [createOpen, setCreateOpen] = React.useState(false);
  const [createType, setCreateType] = React.useState<ChallengeType>('250 Box Challenge');
  const [createTarget, setCreateTarget] = React.useState('100000');
  const [createBoxCount, setCreateBoxCount] = React.useState('');
  const [resetOpen, setResetOpen] = React.useState(false);
  const [randomizeOpen, setRandomizeOpen] = React.useState(false);
  const [cutOpen, setCutOpen] = React.useState(false);
  const [cutInitialBoxId, setCutInitialBoxId] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ challenges: ChallengeBundle[] }>('/api/challenges');
      setChallenges(res.challenges);
      setBundle(res.challenges.find((c) => c.challenge.isActive) || res.challenges[0] || null);
    } catch (e) {
      toast({ title: 'Could not load challenges', message: (e as Error).message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  }, [toast]);

  React.useEffect(() => { load(); }, [load, refreshKey]);

  const applyBundle = (updated: ChallengeBundle) => {
    setBundle(updated);
    setChallenges((prev) => prev.map((c) => (c.challenge.id === updated.challenge.id ? updated : c)));
    refresh();
  };

  const celebrateMilestones = (milestones: number[] | undefined) => {
    if (!milestones?.length) return;
    triggerConfetti();
    milestones.forEach((m) => celebrate(`${m}% Milestone Reached!`, 'Keep the momentum going through 2027!'));
  };

  const handleBoxClick = (box: BoxDTO) => {
    setSelectedBox(box);
    setPaymentMethod('UPI');
    setDepositDate(toInputDate(new Date()));
    setDepositNote('');
    if (box.isCompleted) setUndoOpen(true);
    else setDepositOpen(true);
  };

  const confirmDeposit = async () => {
    if (!selectedBox || !bundle) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ bundle: ChallengeBundle; milestones: number[] }>(
        `/api/savings/boxes/${selectedBox.id}/deposit`,
        {
          method: 'POST',
          body: JSON.stringify({
            paymentMethod,
            note: depositNote,
            date: new Date(`${depositDate}T12:00:00.000Z`).toISOString(),
            idempotencyKey: createIdempotencyKey(),
          }),
        }
      );
      applyBundle(res.bundle);
      celebrateMilestones(res.milestones);
      toast({ title: `${formatINR(selectedBox.amount)} deposited!`, message: `${selectedBox.label} marked with a red X.`, variant: 'success' });
      setDepositOpen(false);
      setSelectedBox(null);
    } catch (e) {
      toast({ title: 'Deposit failed', message: (e as Error).message, variant: 'error' });
      load();
    } finally {
      setBusy(false);
    }
  };

  const confirmUndo = async () => {
    if (!selectedBox || !bundle) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ bundle: ChallengeBundle }>(`/api/savings/boxes/${selectedBox.id}/undo`, {
        method: 'POST',
        body: JSON.stringify({ confirm: true }),
      });
      applyBundle(res.bundle);
      toast({ title: 'Deposit undone', message: `${selectedBox.label} is available again.`, variant: 'info' });
      setUndoOpen(false);
      setSelectedBox(null);
    } catch (e) {
      toast({ title: 'Undo failed', message: (e as Error).message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const switchChallenge = async (id: string) => {
    if (bundle?.challenge.id === id) return;
    setBusy(true);
    try {
      const res = await apiFetch<ChallengeBundle>(`/api/challenges/${id}/select`, { method: 'POST' });
      applyBundle(res);
      toast({ title: `Switched to ${res.challenge.name}`, variant: 'success' });
    } catch (e) {
      toast({ title: 'Could not switch challenge', message: (e as Error).message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleRandomize = async () => {
    if (!bundle) return;
    setBusy(true);
    try {
      const res = await apiFetch<ChallengeBundle>(`/api/challenges/${bundle.challenge.id}/randomize`, { method: 'POST' });
      applyBundle(res);
      setRandomizeOpen(false);
      toast({ title: 'Challenge randomized', message: `All ${res.stats.totalBoxes} boxes still total exactly ${inr(res.stats.target)}.`, variant: 'success' });
    } catch (e) {
      toast({ title: 'Randomize failed', message: (e as Error).message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (!bundle) return;
    setBusy(true);
    try {
      const res = await apiFetch<ChallengeBundle>(`/api/challenges/${bundle.challenge.id}/reset`, {
        method: 'POST',
        body: JSON.stringify({ confirm: true }),
      });
      applyBundle(res);
      setResetOpen(false);
      toast({ title: 'Challenge reset', message: 'All boxes and related deposits were cleared.', variant: 'info' });
    } catch (e) {
      toast({ title: 'Reset failed', message: (e as Error).message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleCustomAmount = async () => {
    if (!bundle || !selectedBox) return;
    setBusy(true);
    try {
      const res = await apiFetch<ChallengeBundle>(`/api/savings/boxes/${selectedBox.id}/amount`, {
        method: 'PATCH',
        body: JSON.stringify({ amount: Number(customAmount) }),
      });
      applyBundle(res);
      setCustomAmountOpen(false);
      setSelectedBox(null);
      toast({ title: 'Box amount updated', message: 'Another unpaid box was adjusted to keep the exact total.', variant: 'success' });
    } catch (e) {
      toast({ title: 'Could not set amount', message: (e as Error).message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleAddBox = async () => {
    if (!bundle) return;
    setBusy(true);
    try {
      await apiFetch(`/api/challenges/${bundle.challenge.id}/boxes`, {
        method: 'POST',
        body: JSON.stringify({ amount: Number(newBoxAmount) }),
      });
      await load();
      setAddBoxOpen(false);
      setNewBoxAmount('');
      toast({ title: 'Custom box added', variant: 'success' });
    } catch (e) {
      toast({ title: 'Could not add box', message: (e as Error).message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const openEdit = () => {
    if (!bundle) return;
    setEditName(bundle.challenge.name);
    setEditTarget(String(bundle.challenge.targetAmount));
    setEditStart(toInputDate(bundle.challenge.startDate));
    setEditDeadline(toInputDate(bundle.challenge.deadline));
    setEditOpen(true);
  };

  const handleEdit = async () => {
    if (!bundle) return;
    setBusy(true);
    try {
      const res = await apiFetch<ChallengeBundle>(`/api/challenges/${bundle.challenge.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          targetAmount: Number(editTarget),
          startDate: new Date(`${editStart}T00:00:00.000Z`).toISOString(),
          deadline: new Date(`${editDeadline}T23:59:59.999Z`).toISOString(),
        }),
      });
      applyBundle(res);
      setEditOpen(false);
      toast({ title: 'Challenge updated', message: `Boxes rebalanced to total exactly ${inr(res.challenge.targetAmount)}.`, variant: 'success' });
    } catch (e) {
      toast({ title: 'Update failed', message: (e as Error).message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    setBusy(true);
    try {
      await apiFetch('/api/challenges', {
        method: 'POST',
        body: JSON.stringify({
          type: createType,
          targetAmount: Number(createTarget),
          ...(createBoxCount ? { boxCount: Number(createBoxCount) } : {}),
        }),
      });
      await load();
      setCreateOpen(false);
      toast({ title: `${createType} created`, variant: 'success' });
    } catch (e) {
      toast({ title: 'Could not create challenge', message: (e as Error).message, variant: 'error' });
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="space-y-5"><Skeleton className="h-36" /><Skeleton className="h-96" /></div>;
  if (!bundle) return <Card className="p-10 text-center"><p className="text-lg font-semibold">No challenge found</p></Card>;

  const { challenge, stats, boxes } = bundle;
  const gridCols = challenge.type === 'Monthly Savings Challenge'
    ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
    : challenge.type === '52 Week Challenge' || challenge.type === 'Custom Challenge'
    ? 'grid-cols-3 sm:grid-cols-4 md:grid-cols-6'
    : 'grid-cols-4 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-10';

  return (
    <div className="space-y-6">
      {/* Header + toolbar */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="gold"><Sparkles className="mr-1 h-3 w-3" /> {challenge.type}</Badge>
              {stats.amountsValid ? (
                <Badge variant="secondary"><ShieldCheck className="mr-1 h-3 w-3" /> Exact total validated · {inr(stats.boxTotal)}</Badge>
              ) : (
                <Badge variant="destructive">Total mismatch</Badge>
              )}
            </div>
            <h1 className="mt-3 font-display text-4xl font-bold text-olive dark:text-foreground">{challenge.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
              <span>Tap any {challenge.unit.toLowerCase()} to deposit · Deposited boxes are crossed off with a</span>
              <span className="inline-flex items-center gap-1 font-semibold text-red-600 dark:text-red-500">
                <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" aria-hidden="true">
                  <path d="M5 5l14 14M19 5L5 19" />
                </svg>
                red X
              </span>
              <span>mark.</span>
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Select value={challenge.id} onValueChange={switchChallenge} disabled={busy}>
              <SelectTrigger className="w-[210px]"><SelectValue /></SelectTrigger>
              <SelectContent>
                {challenges.map((c) => (
                  <SelectItem key={c.challenge.id} value={c.challenge.id}>{c.challenge.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="icon" title="Edit challenge" onClick={openEdit}><SlidersHorizontal className="h-4 w-4" /></Button>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Remaining', value: formatINR(stats.remaining), icon: Target },
            { label: 'Target', value: formatINR(stats.target), icon: Wallet },
            { label: 'Deposited', value: `${stats.completedBoxes} / ${stats.totalBoxes}`, icon: Check },
            { label: 'Unpaid', value: `${stats.remainingBoxes} ${challenge.plural}`, icon: Coins },
          ].map((s) => {
            const Icon = s.icon;
            return (
              <div key={s.label} className="rounded-xl border border-beige bg-cream/55 p-3.5 dark:border-border dark:bg-muted/35">
                <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"><Icon className="h-3 w-3" /> {s.label}</div>
                <p className="font-num mt-1 text-lg font-bold text-olive dark:text-foreground sm:text-xl">{s.value}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-xs text-muted-foreground">
            <span>{formatINR(stats.remaining)} remaining</span>
            <span>Goal {formatINR(stats.target)}</span>
          </div>
          <AnimatedProgress percentage={stats.percentage} />
        </div>

        <div className="mt-5 flex flex-wrap gap-2 border-t border-beige pt-4 dark:border-border">
          <Button size="sm" onClick={() => { setCutInitialBoxId(null); setCutOpen(true); }} disabled={busy || stats.remainingBoxes === 0}>
            <Scissors className="h-3.5 w-3.5" /> Add money &amp; cut boxes
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setRandomizeOpen(true)} disabled={busy || stats.remainingBoxes === 0}>
            <Shuffle className="h-3.5 w-3.5" /> Randomize
          </Button>
          {challenges.length < CHALLENGE_TYPES.length && (
            <Button variant="outline" size="sm" onClick={() => setCreateOpen(true)} disabled={busy}>
              <Plus className="h-3.5 w-3.5" /> New method
            </Button>
          )}
          <Button variant="ghost" size="sm" className="ml-auto text-destructive hover:bg-destructive/10" onClick={() => setResetOpen(true)} disabled={busy}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset challenge
          </Button>
        </div>
      </Card>

      {/* Grid */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <div>
            <CardTitle className="font-display text-2xl">{stats.totalBoxes} {challenge.plural}</CardTitle>
            <p className="text-xs text-muted-foreground">Total of every box = {formatINR(stats.boxTotal)} (target {formatINR(stats.target)})</p>
          </div>
          <Badge variant="outline"><CalendarDays className="mr-1 h-3 w-3" /> 2027</Badge>
        </CardHeader>
        <CardContent>
          <div className={cn('grid gap-1.5 sm:gap-2', gridCols)}>
            {boxes.map((box, i) => (
              <motion.button
                key={box.id}
                type="button"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => handleBoxClick(box)}
                title={box.isCompleted ? `${box.label} · ${formatINR(box.amount)} deposited (click to undo)` : `Deposit ${formatINR(box.amount)} for ${box.label}`}
                className={cn(
                  'group relative flex aspect-square min-h-[54px] flex-col items-center justify-center overflow-hidden rounded-xl border-2 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  box.isCompleted
                    ? 'border-[#8B0000] bg-white text-slate-900 shadow-sm dark:border-red-700 dark:bg-slate-950 dark:text-slate-100'
                    : cn(tierClass(box.amount), 'border hover:border-blue-500/70 hover:shadow-soft dark:hover:border-blue-400/70')
                )}
              >
                <span className={cn('text-[9px] font-semibold uppercase tracking-wide opacity-65', box.isCompleted && 'opacity-50')}>
                  {box.label.replace(/^(Box|Week|Step|Custom)\s*/i, '') || i + 1}
                </span>
                <span className={cn('font-num text-[11px] font-bold sm:text-xs', box.isCompleted && 'opacity-70')}>
                  {formatINR(box.amount)}
                </span>
                {box.isCompleted && (
                  <svg
                    viewBox="0 0 100 100"
                    className="pointer-events-none absolute inset-0 h-full w-full p-2.5 text-[#FF0000] opacity-90"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="11"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <path d="M22 22L78 78" />
                    <path d="M78 22L22 78" />
                  </svg>
                )}
              </motion.button>
            ))}
          </div>
        </CardContent>
      </Card>

      <CutBoxesDialog
        open={cutOpen}
        onOpenChange={(open) => {
          setCutOpen(open);
          if (!open) setCutInitialBoxId(null);
        }}
        challengeId={challenge.id}
        challengeName={challenge.name}
        boxes={boxes}
        initialBoxId={cutInitialBoxId}
        onComplete={(updated, milestones) => {
          applyBundle(updated);
          celebrateMilestones(milestones);
        }}
      />

      {/* Deposit confirmation */}
      <Dialog open={depositOpen} onOpenChange={setDepositOpen}>
        <DialogContent>
          <DialogHeader>
            <Badge variant="gold" className="w-fit">Confirm deposit</Badge>
            <DialogTitle className="mt-1">{selectedBox?.label} · {formatINR(selectedBox?.amount || 0)}</DialogTitle>
            <DialogDescription>
              Cross off <strong className="text-foreground">{selectedBox?.label} ({formatINR(selectedBox?.amount || 0)})</strong> with a red X.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-1">
            <div className="space-y-1.5">
              <Label>Payment method</Label>
              <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{PAYMENT_METHODS.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Deposit date</Label>
              <Input type="date" value={depositDate} onChange={(e) => setDepositDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Note (optional)</Label>
              <Textarea rows={2} value={depositNote} onChange={(e) => setDepositNote(e.target.value)} placeholder="e.g. Leftover cash from the weekend" />
            </div>
          </div>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => {
                setCutInitialBoxId(selectedBox?.id || null);
                setDepositOpen(false);
                setCutOpen(true);
              }}
            >
              <Scissors className="h-4 w-4" /> Custom amount (cut boxes)
            </Button>
            <div className="flex flex-col-reverse gap-2 sm:flex-row">
              <Button variant="outline" onClick={() => setDepositOpen(false)} disabled={busy}>Cancel</Button>
              <Button onClick={confirmDeposit} disabled={busy}>
                <Check className="h-4 w-4" /> {busy ? 'Confirming…' : `Confirm ${formatINR(selectedBox?.amount || 0)}`}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Undo confirmation */}
      <ConfirmDialog
        open={undoOpen}
        onOpenChange={setUndoOpen}
        title="Undo this deposit?"
        description={<>
          <strong>{selectedBox?.label} ({formatINR(selectedBox?.amount || 0)})</strong> will be marked unpaid and its transaction will be reversed. Your savings balance will be recalculated automatically.
        </>}
        confirmLabel="Undo deposit"
        destructive
        busy={busy}
        onConfirm={confirmUndo}
      />

      {/* Set custom box amount */}
      <Dialog open={customAmountOpen} onOpenChange={setCustomAmountOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Set a custom box amount</DialogTitle>
            <DialogDescription>
              Pick an unpaid box (or the first unpaid box) and enter a whole-rupee amount. Another unpaid box is adjusted automatically so the exact target total is preserved.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="space-y-1.5">
              <Label>Unpaid box</Label>
              <Select
                value={selectedBox?.id || boxes.find((b) => !b.isCompleted)?.id || ''}
                onValueChange={(id) => setSelectedBox(boxes.find((b) => b.id === id) || null)}
              >
                <SelectTrigger><SelectValue placeholder="Choose a box" /></SelectTrigger>
                <SelectContent>
                  {boxes.filter((b) => !b.isCompleted).slice(0, 250).map((b) => (
                    <SelectItem key={b.id} value={b.id}>{b.label} · {formatINR(b.amount)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>New amount (₹)</Label>
              <Input type="number" min={1} step={1} value={customAmount} onChange={(e) => setCustomAmount(e.target.value)} placeholder="e.g. 750" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCustomAmountOpen(false)}>Cancel</Button>
            <Button disabled={busy || !customAmount} onClick={handleCustomAmount}>Apply amount</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add custom box */}
      <Dialog open={addBoxOpen} onOpenChange={setAddBoxOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add a custom box</DialogTitle>
            <DialogDescription>Adds a new unpaid box with your chosen amount and increases the challenge target by the same amount.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label>Amount (₹)</Label>
            <Input type="number" min={1} step={1} value={newBoxAmount} onChange={(e) => setNewBoxAmount(e.target.value)} placeholder="e.g. 1200" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddBoxOpen(false)}>Cancel</Button>
            <Button disabled={busy || !newBoxAmount} onClick={handleAddBox}>Add box</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit challenge */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit challenge</DialogTitle>
            <DialogDescription>Unpaid boxes are rebalanced to keep the exact total equal to your new target.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="space-y-1.5"><Label>Challenge name</Label><Input value={editName} onChange={(e) => setEditName(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Target amount (₹)</Label><Input type="number" min={1} value={editTarget} onChange={(e) => setEditTarget(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Start date</Label><Input type="date" value={editStart} onChange={(e) => setEditStart(e.target.value)} /></div>
              <div className="space-y-1.5"><Label>Deadline</Label><Input type="date" value={editDeadline} onChange={(e) => setEditDeadline(e.target.value)} /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button disabled={busy} onClick={handleEdit}>Save changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create new challenge */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create another saving method</DialogTitle>
            <DialogDescription>Each method has its own boxes, transactions and progress.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <div className="space-y-1.5">
              <Label>Challenge type</Label>
              <Select value={createType} onValueChange={(v) => setCreateType(v as ChallengeType)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {CHALLENGE_TYPES.filter((t) => !challenges.some((c) => c.challenge.type === t)).map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label>Target (₹)</Label><Input type="number" min={1} value={createTarget} onChange={(e) => setCreateTarget(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Box count (optional)</Label><Input type="number" min={1} max={1000} value={createBoxCount} onChange={(e) => setCreateBoxCount(e.target.value)} placeholder="Default for selected method" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button disabled={busy} onClick={handleCreate}>Create &amp; activate</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={randomizeOpen}
        onOpenChange={setRandomizeOpen}
        title="Randomize unpaid boxes?"
        description="New amounts will be assigned to unpaid boxes while completed boxes stay untouched. The total will remain exactly the target amount."
        confirmLabel="Randomize"
        busy={busy}
        onConfirm={handleRandomize}
      />

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset this entire challenge?"
        description={<>Every box will be marked unpaid and all <strong>{stats.deposits}</strong> valid deposits for <strong>{challenge.name}</strong> will be voided. Your balance will be recalculated from remaining valid transactions.</>}
        confirmLabel="Reset everything"
        destructive
        busy={busy}
        onConfirm={handleReset}
      />
    </div>
  );
}
