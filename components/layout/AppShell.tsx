'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard, Grid3X3, ReceiptText, BarChart3, Settings,
  UserCog, Bell, Moon, Sun, Menu, X, Sparkles, Wallet, LogOut, ShieldCheck,
} from 'lucide-react';
import { cn, formatINR } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/clientApi';
import { useApp } from '@/components/providers';

interface NotificationItem {
  type: 'milestone' | 'info';
  title: string;
  message: string;
  milestone: number | null;
  read: boolean;
  createdAt: string;
}

const NAV = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/challenges', label: 'Savings Grid', icon: Grid3X3 },
  { href: '/transactions', label: 'Transactions', icon: ReceiptText },
  { href: '/reports', label: 'Monthly Reports', icon: BarChart3 },
  { href: '/settings', label: 'Settings', icon: Settings },
  { href: '/profile', label: 'Profile', icon: UserCog },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { currentUser, householdData, logout, theme, toggleTheme, toast, refresh } = useApp();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState<NotificationItem[]>([]);
  const [notifOpen, setNotifOpen] = React.useState(false);

  const me = householdData?.people?.[0]?.user;
  const activeTarget = me?.targetAmount || 100000;

  React.useEffect(() => {
    setNotifications(me?.notifications || []);
  }, [me?.notifications]);

  const unread = notifications.filter((n) => !n.read).length;

  const markRead = async () => {
    try {
      await apiFetch('/api/users/me/notifications', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      refresh();
    } catch {
      toast({ title: 'Could not update notifications', variant: 'error' });
    }
  };

  const user = currentUser;
  const initials = (user?.name || 'S').split(' ').map((s) => s[0]).slice(0, 2).join('').toUpperCase();

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 py-6">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm dark:from-blue-500 dark:to-indigo-500">
          <Wallet className="h-5 w-5" />
        </div>
        <div>
          <p className="font-display text-2xl font-bold leading-none text-slate-900 dark:text-white">2027</p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Savings Club</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 scrollbar-thin">
        {(currentUser?.isAdmin || currentUser?.role === 'admin') && (
          <Link
            href="/admin"
            onClick={() => setMobileOpen(false)}
            className={cn(
              'group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all',
              pathname.startsWith('/admin')
                ? 'bg-emerald-600 text-white shadow-sm dark:bg-emerald-500'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70'
            )}
          >
            <ShieldCheck className="h-[18px] w-[18px]" />
            Admin Panel
          </Link>
        )}
        {NAV.map((item) => {
          const active = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                'group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all',
                active
                  ? 'bg-blue-600 text-white shadow-sm dark:bg-blue-500 dark:text-white'
                  : 'text-slate-600 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white'
              )}
            >
              <Icon className={cn('h-[18px] w-[18px]', active ? 'opacity-100' : 'opacity-70 group-hover:opacity-100')} />
              {item.label}
              {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-300" />}
            </Link>
          );
        })}
      </nav>

      <div className="mx-3 mb-3 mt-3 rounded-2xl border border-blue-100 bg-blue-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/50">
        <div className="flex items-center gap-2 text-xs font-semibold text-blue-900 dark:text-blue-300">
          <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> My 2027 Goal
        </div>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {formatINR(activeTarget)} personal target · private account
        </p>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {user?.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.image} alt={user.name || ''} className="h-9 w-9 rounded-full object-cover" />
          ) : (
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">{user?.name || 'Saver'}</p>
            <p className="text-[11px] text-muted-foreground">Private account</p>
          </div>
        </div>
        <Button variant="ghost" size="icon" title="Sign out" aria-label="Sign out" onClick={logout}>
          <LogOut className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-border bg-card lg:block">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-card shadow-lift">{sidebarContent}</aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border/80 bg-background/85 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </Button>
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Savings Year 2027</p>
              <p className="font-display text-xl font-bold leading-tight text-slate-900 dark:text-white">{user?.name || 'My'}&apos;s Space</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="relative">
              <Button variant="ghost" size="icon" onClick={() => setNotifOpen((v) => !v)} aria-label="Notifications">
                <Bell className="h-[18px] w-[18px]" />
                {unread > 0 && <span className="absolute right-1 top-1 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />}
              </Button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setNotifOpen(false)} />
                  <div className="absolute right-0 top-12 z-50 w-80 rounded-2xl border border-border bg-card p-3 shadow-lift">
                    <div className="flex items-center justify-between px-2 pb-2">
                      <p className="text-sm font-semibold text-foreground">Milestones &amp; alerts</p>
                      {unread > 0 && <button onClick={markRead} className="text-xs font-medium text-blue-600 underline dark:text-blue-400">Mark all read</button>}
                    </div>
                    {notifications.length === 0 ? (
                      <p className="px-2 py-6 text-center text-xs text-muted-foreground">No milestones yet — your first celebration is on the way!</p>
                    ) : (
                      <div className="max-h-72 space-y-1 overflow-y-auto scrollbar-thin">
                        {notifications.map((n, i) => (
                          <div key={i} className={cn('rounded-xl p-2.5', !n.read && 'bg-blue-50 dark:bg-slate-800')}>
                            <p className="text-xs font-semibold text-foreground">{n.title}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">{n.message}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
            <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
              {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
            </Button>
            <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close menu">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
