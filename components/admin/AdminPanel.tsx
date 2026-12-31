'use client';

import * as React from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  ReceiptText,
  Search,
  ShieldCheck,
  Target,
  Trash2,
  Trophy,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { apiFetch } from '@/lib/clientApi';
import { formatDateTime, formatINR } from '@/lib/utils';
import { useApp } from '@/components/providers';

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  isAdmin: boolean;
  goalName: string;
  targetAmount: number;
  progress: { saved: number; target: number; remaining: number; percentage: number };
  deposits: number;
  completedBoxes: number;
  totalBoxes: number;
  activeChallenge: string;
  challengeCount: number;
  createdAt: string | null;
}

interface AdminTxRow {
  id: string;
  ownerId: string;
  ownerName: string;
  challengeName: string;
  amount: number;
  paymentMethod: string;
  note: string;
  date: string;
}

interface AdminData {
  users: AdminUserRow[];
  summary: {
    totalUsers: number;
    totalTarget: number;
    totalSaved: number;
    totalRemaining: number;
    totalDeposits: number;
  };
  recentTransactions: AdminTxRow[];
}

interface UserDetail {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    goalName: string;
    targetAmount: number;
    progress: { saved: number; target: number; remaining: number; percentage: number };
    deposits: number;
  };
  challenges: { id: string; name: string; type: string; targetAmount: number; isActive: boolean; status: string }[];
  transactions: { id: string; amount: number; date: string; paymentMethod: string; note: string; type: string; challengeName: string }[];
}

export function AdminPanel() {
  const { toast, currentUser } = useApp();
  const [data, setData] = React.useState<AdminData | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [search, setSearch] = React.useState('');

  // Create user modal
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [newEmail, setNewEmail] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [showNewPassword, setShowNewPassword] = React.useState(false);
  const [newTarget, setNewTarget] = React.useState('100000');
  const [creating, setCreating] = React.useState(false);

  // Edit user modal
  const [editUser, setEditUser] = React.useState<AdminUserRow | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editEmail, setEditEmail] = React.useState('');
  const [editTarget, setEditTarget] = React.useState('');
  const [editPassword, setEditPassword] = React.useState('');
  const [showEditPassword, setShowEditPassword] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  // View user details modal
  const [detail, setDetail] = React.useState<UserDetail | null>(null);
  const [detailOpen, setDetailOpen] = React.useState(false);
  const [detailLoading, setDetailLoading] = React.useState(false);

  // Delete user confirmation
  const [deleteTarget, setDeleteTarget] = React.useState<AdminUserRow | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const load = React.useCallback(async () => {
    try {
      const res = await apiFetch<AdminData>('/api/admin/users');
      setData(res);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim(),
          password: newPassword,
          targetAmount: Number(newTarget) || 100000,
        }),
      });
      toast({ title: `${newName.trim()} created!`, variant: 'success' });
      setCreateOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      setNewTarget('100000');
      load();
    } catch (err) {
      toast({ title: 'Could not create user', message: (err as Error).message, variant: 'error' });
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (u: AdminUserRow) => {
    setEditUser(u);
    setEditName(u.name);
    setEditEmail(u.email);
    setEditTarget(String(u.targetAmount));
    setEditPassword('');
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;
    setSaving(true);
    try {
      await apiFetch(`/api/admin/users/${editUser.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          email: editEmail.trim(),
          targetAmount: Number(editTarget) || editUser.targetAmount,
          ...(editPassword.trim() ? { newPassword: editPassword.trim() } : {}),
        }),
      });
      toast({ title: `${editName.trim()} updated!`, variant: 'success' });
      setEditUser(null);
      load();
    } catch (err) {
      toast({ title: 'Update failed', message: (err as Error).message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (u: AdminUserRow) => {
    setDetailOpen(true);
    setDetail(null);
    setDetailLoading(true);
    try {
      const res = await apiFetch<UserDetail>(`/api/admin/users/${u.id}`);
      setDetail(res);
    } catch (err) {
      toast({ title: 'Could not load user details', message: (err as Error).message, variant: 'error' });
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/admin/users/${deleteTarget.id}`, { method: 'DELETE' });
      toast({ title: `${deleteTarget.name} deleted`, variant: 'success' });
      setDeleteTarget(null);
      load();
    } catch (err) {
      toast({ title: 'Delete failed', message: (err as Error).message, variant: 'error' });
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-28 w-full rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-4">
          <Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" />
        </div>
        <Skeleton className="h-80 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card className="p-8 text-center">
        <p className="text-lg font-semibold text-foreground">Could not load admin panel</p>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        <Button className="mt-4" onClick={load}>Retry</Button>
      </Card>
    );
  }

  const filtered = data.users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.role.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <Card className="flex flex-wrap items-center justify-between gap-4 border-blue-100 bg-gradient-to-br from-white via-white to-blue-50/70 p-6 dark:border-slate-800 dark:from-slate-900 dark:via-slate-900 dark:to-blue-950/35">
        <div>
          <Badge variant="default" className="mb-2">
            <ShieldCheck className="mr-1 h-3.5 w-3.5" /> Full-Access Admin Panel
          </Badge>
          <h1 className="font-display text-4xl font-bold text-slate-900 dark:text-white">
            All Accounts &amp; Savings
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Create, view, edit, reset passwords, or delete any user account.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <UserPlus className="h-4 w-4" /> Create user
        </Button>
      </Card>

      {/* System Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total Users', value: String(data.summary.totalUsers), icon: Users },
          { label: 'Total Saved', value: formatINR(data.summary.totalSaved), icon: Wallet },
          { label: 'Total Remaining', value: formatINR(data.summary.totalRemaining), icon: Target },
          { label: 'Total Deposits', value: String(data.summary.totalDeposits), icon: Trophy },
        ].map((s) => {
          const Icon = s.icon;
          return (
            <Card key={s.label} className="p-4">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Icon className="h-3.5 w-3.5" /> {s.label}
              </div>
              <p className="font-num mt-1.5 text-2xl font-bold text-slate-900 dark:text-white">{s.value}</p>
            </Card>
          );
        })}
      </div>

      {/* Users Table */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0 pb-3">
          <div>
            <CardTitle className="font-display text-2xl">Users ({filtered.length})</CardTitle>
            <p className="text-xs text-muted-foreground">Manage every account registered in 2027 Savings Club</p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or email…"
              className="h-9 pl-9 text-xs"
            />
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="pb-2.5 pr-3">User</th>
                <th className="pb-2.5 px-3">Role</th>
                <th className="pb-2.5 px-3 text-right">Target</th>
                <th className="pb-2.5 px-3 text-right">Saved</th>
                <th className="pb-2.5 px-3 text-right">Remaining</th>
                <th className="pb-2.5 px-3 text-right">Boxes</th>
                <th className="pb-2.5 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {filtered.map((u) => (
                <tr key={u.id} className="transition hover:bg-blue-50/40 dark:hover:bg-slate-800/40">
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-foreground">{u.name}</p>
                    <p className="text-xs text-muted-foreground">{u.email}</p>
                  </td>
                  <td className="px-3 py-3">
                    {u.isAdmin ? (
                      <Badge variant="default">Admin</Badge>
                    ) : (
                      <Badge variant="secondary">{u.role}</Badge>
                    )}
                  </td>
                  <td className="font-num px-3 py-3 text-right">{u.isAdmin ? '—' : formatINR(u.targetAmount)}</td>
                  <td className="font-num px-3 py-3 text-right font-semibold text-emerald-700 dark:text-emerald-400">
                    {u.isAdmin ? '—' : formatINR(u.progress.saved)}
                  </td>
                  <td className="font-num px-3 py-3 text-right text-blue-700 dark:text-blue-400">
                    {u.isAdmin ? '—' : formatINR(u.progress.remaining)}
                  </td>
                  <td className="font-num px-3 py-3 text-right text-xs text-muted-foreground">
                    {u.isAdmin ? '—' : `${u.completedBoxes} / ${u.totalBoxes}`}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      {!u.isAdmin && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" title="View savings" onClick={() => openDetail(u)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                      )}
                      <Button variant="ghost" size="icon" className="h-8 w-8" title="Edit / reset password" onClick={() => openEdit(u)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        disabled={u.id === currentUser?.id}
                        title={u.id === currentUser?.id ? 'Cannot delete yourself' : `Delete ${u.name}`}
                        onClick={() => setDeleteTarget(u)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Recent Transactions across all users */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 font-display text-2xl">
            <ReceiptText className="h-5 w-5 text-blue-600 dark:text-blue-400" /> Recent Transactions (All Users)
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.recentTransactions.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No deposits recorded yet.</p>
          ) : (
            <div className="space-y-1.5">
              {data.recentTransactions.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-foreground">
                      {tx.ownerName} <span className="font-normal text-muted-foreground">· {tx.challengeName}</span>
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {tx.paymentMethod} · {formatDateTime(tx.date)}{tx.note ? ` · ${tx.note}` : ''}
                    </p>
                  </div>
                  <span className="font-num shrink-0 font-bold text-emerald-700 dark:text-emerald-400">
                    +{formatINR(tx.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create User Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create new user</DialogTitle>
            <DialogDescription>Adds a user account with their own separate 2027 savings challenges.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <Label>Name</Label>
              <Input value={newName} onChange={(e) => setNewName(e.target.value)} required minLength={2} placeholder="e.g. Rahul" />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required placeholder="rahul@example.com" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Password</Label>
                <div className="relative">
                  <Input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    minLength={6}
                    placeholder="Min 6 chars"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                  >
                    {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Target (₹)</Label>
                <Input type="number" min={1} value={newTarget} onChange={(e) => setNewTarget(e.target.value)} required />
              </div>
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={creating}>{creating ? 'Creating…' : 'Create user'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit User / Reset Password Dialog */}
      <Dialog open={Boolean(editUser)} onOpenChange={(o) => { if (!o) setEditUser(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit {editUser?.name}</DialogTitle>
            <DialogDescription>Update account details or leave password blank to keep it unchanged.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleEdit} className="space-y-3">
            <div className="space-y-1">
              <Label>Name</Label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} required minLength={2} />
            </div>
            <div className="space-y-1">
              <Label>Email</Label>
              <Input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label>Target (₹)</Label>
              <Input type="number" min={1} value={editTarget} onChange={(e) => setEditTarget(e.target.value)} required />
            </div>
            <div className="space-y-1">
              <Label className="flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5" /> New password (optional)</Label>
              <div className="relative">
                <Input
                  type={showEditPassword ? 'text' : 'password'}
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  minLength={6}
                  placeholder="Leave blank to keep current"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowEditPassword((v) => !v)}
                  aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                >
                  {showEditPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <DialogFooter className="pt-2">
              <Button type="button" variant="outline" onClick={() => setEditUser(null)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* View User Savings Details Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto scrollbar-thin">
          <DialogHeader>
            <DialogTitle>{detail?.user.name || 'User details'}</DialogTitle>
            <DialogDescription>{detail?.user.email}</DialogDescription>
          </DialogHeader>
          {detailLoading || !detail ? (
            <div className="space-y-3 py-4"><Skeleton className="h-20" /><Skeleton className="h-32" /></div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl border border-border p-3 text-center">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Target</p>
                  <p className="font-num mt-1 font-bold">{formatINR(detail.user.targetAmount)}</p>
                </div>
                <div className="rounded-xl border border-border p-3 text-center">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Saved</p>
                  <p className="font-num mt-1 font-bold text-emerald-700 dark:text-emerald-400">{formatINR(detail.user.progress.saved)}</p>
                </div>
                <div className="rounded-xl border border-border p-3 text-center">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Remaining</p>
                  <p className="font-num mt-1 font-bold text-blue-700 dark:text-blue-400">{formatINR(detail.user.progress.remaining)}</p>
                </div>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Challenges</p>
                <div className="space-y-1.5">
                  {detail.challenges.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-xl border border-border px-3 py-2 text-xs">
                      <span className="font-medium">{c.name}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-num text-muted-foreground">{formatINR(c.targetAmount)}</span>
                        {c.isActive && <Badge variant="gold">Active</Badge>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Transactions ({detail.transactions.length})</p>
                {detail.transactions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No deposits yet.</p>
                ) : (
                  <div className="max-h-52 space-y-1 overflow-y-auto scrollbar-thin">
                    {detail.transactions.map((t) => (
                      <div key={t.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs dark:bg-slate-800/60">
                        <div>
                          <p className="font-medium">{t.challengeName} · {t.paymentMethod}</p>
                          <p className="text-muted-foreground">{formatDateTime(t.date)}{t.note ? ` · ${t.note}` : ''}</p>
                        </div>
                        <span className="font-num font-bold text-emerald-700 dark:text-emerald-400">+{formatINR(t.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete User Confirm */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => { if (!o) setDeleteTarget(null); }}
        title={`Delete ${deleteTarget?.name}?`}
        description={<>Permanently deletes <strong>{deleteTarget?.name}</strong> and all of their challenges, boxes, and transactions. This cannot be undone.</>}
        confirmLabel="Delete user"
        destructive
        busy={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
