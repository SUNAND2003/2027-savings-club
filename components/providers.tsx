'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, AlertCircle, Info, X, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { apiFetch } from '@/lib/clientApi';
import type { PersonRole, TransactionDTO } from '@/types';
import type { PersonSummary } from '@/components/dashboard/PersonCard';

type Toast = { id: string; title: string; message?: string; variant: 'success' | 'error' | 'info' | 'celebrate' };

export interface ActiveUser {
  id: string;
  name: string;
  email: string;
  role: PersonRole;
  isAdmin?: boolean;
  image?: string;
}

export interface HouseholdData {
  people: (PersonSummary & { user: PersonSummary['user'] & { email: string } })[];
  combined: {
    saved: number;
    target: number;
    remaining: number;
    percentage: number;
    deposits: number;
    monthly: { month: number; saved: number; deposits: number }[];
    recentTransactions: TransactionDTO[];
  };
  startDate: string;
  deadline: string;
}

interface AppContextValue {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  toast: (t: Omit<Toast, 'id'>) => void;
  celebrate: (title: string, message?: string) => void;
  refreshKey: number;
  refresh: () => void;
  currentUser: ActiveUser | null;
  setCurrentUser: React.Dispatch<React.SetStateAction<ActiveUser | null>>;
  householdData: HouseholdData | null;
  householdLoading: boolean;
  householdError: string;
  switchPerson: (role: PersonRole) => Promise<void>;
  switchingPerson: boolean;
  deleteMember: (role: PersonRole, name?: string) => Promise<boolean>;
  logout: () => Promise<void>;
}

const AppContext = React.createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = React.useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside Providers');
  return ctx;
}

export function Providers({
  children,
  initialUser = null,
}: {
  children: React.ReactNode;
  initialUser?: ActiveUser | null;
}) {
  const router = useRouter();
  const [theme, setTheme] = React.useState<'light' | 'dark'>('light');
  const [toasts, setToasts] = React.useState<Toast[]>([]);
  const [refreshKey, setRefreshKey] = React.useState(0);
  const [currentUser, setCurrentUser] = React.useState<ActiveUser | null>(initialUser);
  const [householdData, setHouseholdData] = React.useState<HouseholdData | null>(null);
  const [householdLoading, setHouseholdLoading] = React.useState(Boolean(initialUser));
  const [householdError, setHouseholdError] = React.useState('');
  const [switchingPerson, setSwitchingPerson] = React.useState(false);

  React.useEffect(() => {
    const saved = localStorage.getItem('savings2027-theme');
    const initial = saved === 'dark' || saved === 'light'
      ? saved
      : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    setTheme(initial);
    document.documentElement.classList.toggle('dark', initial === 'dark');
  }, []);

  // Only fetch /api/users when signed in so /login loads instantaneously with zero wasted requests.
  React.useEffect(() => {
    if (!currentUser?.id) {
      setHouseholdData(null);
      setHouseholdLoading(false);
      return;
    }
    let active = true;
    if (!householdData) setHouseholdLoading(true);
    apiFetch<HouseholdData>('/api/users')
      .then((res) => {
        if (!active) return;
        setHouseholdData(res);
        setHouseholdError('');
      })
      .catch((e) => {
        if (active) setHouseholdError((e as Error).message || 'Could not load members');
      })
      .finally(() => {
        if (active) setHouseholdLoading(false);
      });
    return () => { active = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, refreshKey]);

  const toggleTheme = React.useCallback(() => {
    setTheme((prev) => {
      const next = prev === 'light' ? 'dark' : 'light';
      localStorage.setItem('savings2027-theme', next);
      document.documentElement.classList.toggle('dark', next === 'dark');
      return next;
    });
  }, []);

  const toast = React.useCallback((t: Omit<Toast, 'id'>) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { ...t, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 4500);
  }, []);

  const celebrate = React.useCallback((title: string, message?: string) => {
    toast({ title, message, variant: 'celebrate' });
  }, [toast]);

  const refresh = React.useCallback(() => setRefreshKey((k) => k + 1), []);

  const switchPerson = React.useCallback(async (role: PersonRole) => {
    const prevUser = currentUser;
    const cachedTarget = householdData?.people.find((p) => p.user.role === role.toLowerCase())?.user;
    if (cachedTarget) {
      setCurrentUser({
        id: cachedTarget.id,
        name: cachedTarget.name,
        email: cachedTarget.email,
        role: cachedTarget.role,
        image: cachedTarget.profileImage || undefined,
      });
    }

    setSwitchingPerson(true);
    try {
      const res = await apiFetch<{ user: ActiveUser }>('/api/users/switch', {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      setCurrentUser(res.user);
      refresh();
      router.refresh();
      toast({ title: `Switched to ${res.user.name}`, variant: 'info' });
    } catch (e) {
      if (prevUser) setCurrentUser(prevUser);
      toast({ title: 'Could not switch person', message: (e as Error).message, variant: 'error' });
    } finally {
      setSwitchingPerson(false);
    }
  }, [currentUser, householdData, refresh, router, toast]);

  const deleteMember = React.useCallback(async (role: PersonRole, name?: string) => {
    try {
      const res = await apiFetch<{
        ok: boolean;
        deletedId: string;
        deletedName: string;
        signedOut?: boolean;
        nextActiveUser: ActiveUser | null;
      }>(`/api/users/${encodeURIComponent(role)}`, {
        method: 'DELETE',
      });
      setHouseholdData(null);
      setCurrentUser(null);
      toast({ title: `${res.deletedName || name || 'Account'} deleted`, variant: 'success' });
      router.push('/login');
      router.refresh();
      return true;
    } catch (e) {
      toast({ title: 'Could not delete account', message: (e as Error).message, variant: 'error' });
      return false;
    }
  }, [router, toast]);

  const logout = React.useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed to clear client state anyway.
    }
    setCurrentUser(null);
    setHouseholdData(null);
    window.location.assign('/login');
  }, []);

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        toast,
        celebrate,
        refreshKey,
        refresh,
        currentUser,
        setCurrentUser,
        householdData,
        householdLoading,
        householdError,
        switchPerson,
        switchingPerson,
        deleteMember,
        logout,
      }}
    >
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'pointer-events-auto flex items-start gap-3 rounded-2xl border p-4 shadow-lift animate-in fade-in slide-in-from-bottom-3',
              t.variant === 'error' && 'border-destructive/40 bg-card',
              t.variant === 'success' && 'border-emerald-300 bg-card dark:border-emerald-700',
              t.variant === 'celebrate' && 'border-gold bg-card',
              t.variant === 'info' && 'border-beige bg-card'
            )}
          >
            {t.variant === 'error' ? <AlertCircle className="h-5 w-5 shrink-0 text-destructive" />
              : t.variant === 'celebrate' ? <Sparkles className="h-5 w-5 shrink-0 text-gold" />
              : t.variant === 'success' ? <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
              : <Info className="h-5 w-5 shrink-0 text-muted-foreground" />}
            <div className="flex-1">
              <p className="text-sm font-semibold text-foreground">{t.title}</p>
              {t.message && <p className="mt-0.5 text-xs text-muted-foreground">{t.message}</p>}
            </div>
            <button onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))} className="text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}
