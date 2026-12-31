'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Download, Upload, ShieldCheck, Moon, Sun, Target, Quote, ArrowRight, Database,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { apiFetch } from '@/lib/clientApi';
import { useApp } from '@/components/providers';
import { QUOTES, formatINR } from '@/lib/utils';

export default function SettingsPage() {
  const { toast, refresh, theme, toggleTheme } = useApp();
  const router = useRouter();
  const [goalName, setGoalName] = React.useState('');
  const [targetAmount, setTargetAmount] = React.useState('');
  const [motivationalMessage, setMotivationalMessage] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [backupData, setBackupData] = React.useState<unknown>(null);
  const [restoreOpen, setRestoreOpen] = React.useState(false);
  const [restoring, setRestoring] = React.useState(false);

  React.useEffect(() => {
    apiFetch<{ user: { goalName: string; targetAmount: number; motivationalMessage: string } }>('/api/users/me')
      .then((res) => {
        setGoalName(res.user.goalName);
        setTargetAmount(String(res.user.targetAmount));
        setMotivationalMessage(res.user.motivationalMessage);
      })
      .catch(() => {});
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/users', {
        method: 'PATCH',
        body: JSON.stringify({
          goalName,
          targetAmount: Number(targetAmount),
          motivationalMessage,
        }),
      });
      toast({ title: 'Settings saved', message: 'Your active challenge boxes were rebalanced to the exact target.', variant: 'success' });
      refresh();
      router.refresh();
    } catch (err) {
      toast({ title: 'Could not save settings', message: (err as Error).message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const downloadBackup = async () => {
    try {
      const data = await apiFetch('/api/backup');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `savings-2027-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast({ title: 'Backup downloaded', variant: 'success' });
    } catch (e) {
      toast({ title: 'Backup failed', message: (e as Error).message, variant: 'error' });
    }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      setBackupData(parsed);
      setRestoreOpen(true);
    } catch {
      toast({ title: 'Invalid backup file', message: 'Choose a JSON backup exported from this app.', variant: 'error' });
    }
    e.target.value = '';
  };

  const confirmRestore = async () => {
    if (!backupData) return;
    setRestoring(true);
    try {
      await apiFetch('/api/backup', {
        method: 'POST',
        body: JSON.stringify({ ...backupData, confirm: true }),
      });
      toast({ title: 'Backup restored', message: 'Your challenges, boxes and transactions were restored.', variant: 'success' });
      setRestoreOpen(false);
      setBackupData(null);
      refresh();
      router.refresh();
    } catch (e) {
      toast({ title: 'Restore failed', message: (e as Error).message, variant: 'error' });
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="gold"><ShieldCheck className="mr-1 h-3 w-3" /> Preferences</Badge>
        <h1 className="mt-2 font-display text-4xl font-bold text-olive dark:text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground">Personalize your 2027 savings goal and manage your data.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="font-display text-2xl">Savings goal</CardTitle>
            <p className="text-xs text-muted-foreground">Unpaid boxes are rebalanced so the challenge total always matches your target.</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={save} className="space-y-3.5">
              <div className="space-y-1.5">
                <Label>Personal goal name</Label>
                <Input value={goalName} onChange={(e) => setGoalName(e.target.value)} placeholder="e.g. Dream Home Fund" />
              </div>
              <div className="space-y-1.5">
                <Label>Savings target (₹)</Label>
                <Input type="number" min={1} required value={targetAmount} onChange={(e) => setTargetAmount(e.target.value)} />
                <p className="text-[11px] text-muted-foreground">Default ₹1,00,000 per member</p>
              </div>
              <div className="space-y-1.5">
                <Label>Motivational message</Label>
                <Textarea rows={2} value={motivationalMessage} onChange={(e) => setMotivationalMessage(e.target.value)} />
                <button
                  type="button"
                  onClick={() => setMotivationalMessage(QUOTES[Math.floor(Math.random() * QUOTES.length)])}
                  className="text-xs font-medium text-olive underline dark:text-sage"
                >
                  Surprise me with a quote
                </button>
              </div>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save settings'}</Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3"><CardTitle className="font-display text-2xl">Appearance</CardTitle></CardHeader>
            <CardContent className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-foreground">{theme === 'dark' ? 'Dark mode' : 'Light mode'}</p>
                <p className="text-xs text-muted-foreground">Crisp slate by day, midnight navy by night</p>
              </div>
              <Button variant="secondary" onClick={toggleTheme}>
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                Switch
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="font-display text-2xl">Backup &amp; restore</CardTitle>
              <p className="text-xs text-muted-foreground">Your data lives in MongoDB. Export a portable snapshot any time.</p>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button variant="secondary" className="w-full" onClick={downloadBackup}><Download className="h-4 w-4" /> Download backup (JSON)</Button>
              <label className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-input bg-card px-4 py-2.5 text-sm font-medium text-foreground shadow-sm transition hover:bg-cream dark:hover:bg-muted">
                <Upload className="h-4 w-4" /> Restore from backup file
                <input type="file" accept="application/json,.json" className="hidden" onChange={onFile} />
              </label>
              <Button asChild variant="outline" className="w-full"><Link href="/transactions">Export transactions CSV <ArrowRight className="h-4 w-4" /></Link></Button>
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={restoreOpen}
        onOpenChange={setRestoreOpen}
        title="Restore this backup?"
        description={<>This replaces <strong>your</strong> challenges, boxes and transactions with the contents of the selected file. The other person&apos;s savings are never touched. Make sure the totals are correct before continuing.</>}
        confirmLabel="Restore data"
        destructive
        busy={restoring}
        onConfirm={confirmRestore}
      />
    </div>
  );
}
