'use client';

import * as React from 'react';
import { UserPlus } from 'lucide-react';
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
import { apiFetch } from '@/lib/clientApi';
import { useApp } from '@/components/providers';

interface CreatedMember {
  id: string;
  name: string;
  email: string;
  role: string;
}

export function AddMemberDialog({
  open,
  onOpenChange,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdded?: (member: CreatedMember) => void;
}) {
  const { toast, refresh } = useApp();
  const [name, setName] = React.useState('');
  const [targetAmount, setTargetAmount] = React.useState('100000');
  const [goalName, setGoalName] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);

  const reset = () => {
    setName('');
    setTargetAmount('100000');
    setGoalName('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      toast({ title: 'Enter a valid name', message: 'Name must be at least 2 characters.', variant: 'error' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch<{ user: CreatedMember }>('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          name: trimmed,
          targetAmount: Number(targetAmount) || 100000,
          goalName: goalName.trim() || `${trimmed}'s 2027 Savings`,
        }),
      });
      toast({
        title: `${res.user.name} added!`,
        message: 'Created their 2027 savings challenges and 250-box grid.',
        variant: 'success',
      });
      refresh();
      onAdded?.(res.user);
      reset();
      onOpenChange(false);
    } catch (err) {
      toast({ title: 'Could not add member', message: (err as Error).message, variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) reset(); onOpenChange(next); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display text-3xl">
            <UserPlus className="h-6 w-6 text-gold" /> Add new member
          </DialogTitle>
          <DialogDescription>
            Create a personal savings tracker with the 250-box challenge, deposits, and monthly reports.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="member-name">Member name</Label>
            <Input
              id="member-name"
              placeholder="e.g. Rahul, Priya, Arjun"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              maxLength={60}
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="member-target">Savings target (₹)</Label>
            <Input
              id="member-target"
              type="number"
              min={1}
              max={100000000}
              required
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
            />
            <p className="text-[11px] text-muted-foreground">Default ₹1,00,000 for 2027</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="member-goal">Goal name (optional)</Label>
            <Input
              id="member-goal"
              placeholder={name.trim() ? `${name.trim()}'s 2027 Savings` : 'My 2027 Savings Goal'}
              value={goalName}
              onChange={(e) => setGoalName(e.target.value)}
              maxLength={80}
            />
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              <UserPlus className="h-4 w-4" />
              {submitting ? 'Adding…' : 'Add member'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
