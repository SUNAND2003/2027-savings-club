'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Check, Mail, Shield, Sparkles, Trash2, UserRound } from 'lucide-react';
import { updateProfileAction } from '@/app/actions';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { apiFetch } from '@/lib/clientApi';
import { useApp } from '@/components/providers';
import { QUOTES } from '@/lib/utils';

interface Me {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    profileImage: string;
    goalName: string;
    motivationalMessage: string;
    targetAmount: number;
  };
}

export default function ProfilePage() {
  const { toast, refresh, deleteMember } = useApp();
  const router = useRouter();
  const [me, setMe] = React.useState<Me['user'] | null>(null);
  const [name, setName] = React.useState('');
  const [goalName, setGoalName] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [image, setImage] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [deleteOpen, setDeleteOpen] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);

  React.useEffect(() => {
    apiFetch<Me>('/api/users/me')
      .then((res) => {
        setMe(res.user);
        setName(res.user.name);
        setGoalName(res.user.goalName);
        setMessage(res.user.motivationalMessage);
        setImage(res.user.profileImage);
      })
      .catch(() => {});
  }, []);

  const onImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      toast({ title: 'Image too large', message: 'Please choose an image under 1.2 MB.', variant: 'error' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImage(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfileAction({ name, goalName, motivationalMessage: message, profileImage: image });
      toast({ title: 'Profile updated', variant: 'success' });
      refresh();
      router.refresh();
    } catch (err) {
      toast({ title: 'Could not save profile', message: (err as Error).message, variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (!me) return <div className="space-y-4"><Skeleton className="h-40" /><Skeleton className="h-80" /></div>;

  return (
    <div className="space-y-6">
      <div>
        <Badge variant="gold"><UserRound className="mr-1 h-3 w-3" /> Your identity</Badge>
        <h1 className="mt-2 font-display text-4xl font-bold text-olive dark:text-foreground">Profile</h1>
        <p className="text-sm text-muted-foreground">Make this savings journey unmistakably yours.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card>
          <CardContent className="flex flex-col items-center p-6 text-center">
            <div className="relative">
              {image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt={name} className="h-32 w-32 rounded-3xl object-cover shadow-soft" />
              ) : (
                <div className="flex h-32 w-32 items-center justify-center rounded-3xl bg-sage/35 font-display text-5xl font-bold text-olive dark:text-sage">
                  {name.charAt(0).toUpperCase()}
                </div>
              )}
              <label className="absolute -bottom-2 -right-2 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-2 border-card bg-blue-600 text-white shadow-sm hover:bg-blue-700 dark:bg-blue-500">
                <Camera className="h-4 w-4" />
                <input type="file" accept="image/*" className="hidden" onChange={onImage} />
              </label>
            </div>
            <h2 className="mt-5 font-display text-3xl font-bold text-olive dark:text-foreground">{me.name}</h2>
            <Badge variant="gold" className="mt-1">{me.role === 'person1' ? 'Member 1' : me.role === 'person2' ? 'Member 2' : 'Member'}</Badge>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground"><Mail className="h-3.5 w-3.5" />{me.email}</p>
            <div className="mt-5 w-full space-y-2 rounded-xl border border-beige bg-cream/60 p-3.5 text-left text-xs dark:border-border dark:bg-muted/30">
              <p className="flex items-center gap-1.5 font-semibold text-olive dark:text-sage"><Shield className="h-3.5 w-3.5" /> Private account</p>
              <p className="text-muted-foreground">Only you can modify your deposits, boxes and profile. The other person&apos;s data stays completely separate.</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="font-display text-2xl">Personal details</CardTitle>
            <p className="text-xs text-muted-foreground">Saved securely with a Server Action</p>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Display name</Label>
                  <Input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
                </div>
                <div className="space-y-1.5">
                  <Label>Personal savings goal name</Label>
                  <Input value={goalName} onChange={(e) => setGoalName(e.target.value)} required />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Motivational message</Label>
                <Textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={200} />
                <button
                  type="button"
                  onClick={() => setMessage(QUOTES[Math.floor(Math.random() * QUOTES.length)])}
                  className="inline-flex items-center gap-1 text-xs font-medium text-olive underline dark:text-sage"
                >
                  <Sparkles className="h-3 w-3" /> Pick a motivational quote
                </button>
              </div>
              <Button type="submit" disabled={saving}><Check className="h-4 w-4" /> {saving ? 'Saving…' : 'Save profile'}</Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card className="border-red-200 dark:border-red-900/60">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <p className="font-display text-2xl font-bold text-foreground">Delete profile</p>
            <p className="text-xs text-muted-foreground">
              Permanently remove <strong>{me.name}</strong> and all of their challenges, boxes, and transactions.
            </p>
          </div>
          <Button type="button" variant="destructive" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-4 w-4" /> Delete {me.name}
          </Button>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete ${me.name}?`}
        description={<>This will permanently delete <strong>{me.name}</strong> and all of their challenges, boxes, and transactions. This action cannot be undone.</>}
        confirmLabel="Delete profile"
        destructive
        busy={deleting}
        onConfirm={async () => {
          setDeleting(true);
          try {
            const ok = await deleteMember(me.role, me.name);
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
