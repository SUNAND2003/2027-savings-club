'use client';

import * as React from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Moon,
  Sun,
  UserPlus,
  UserRound,
  Wallet,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import CrystalizedBall from '@/components/ui/CrystalizedBall';
import { apiFetch } from '@/lib/clientApi';
import { cn } from '@/lib/utils';
import { useApp, type ActiveUser } from '@/components/providers';

export default function LoginPage() {
  const { setCurrentUser, refresh, toast, theme, toggleTheme } = useApp();
  const [mode, setMode] = React.useState<'login' | 'register'>('login');

  // Login state
  const [identifier, setIdentifier] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [showPassword, setShowPassword] = React.useState(false);

  // Register state
  const [regName, setRegName] = React.useState('');
  const [regEmail, setRegEmail] = React.useState('');
  const [regPassword, setRegPassword] = React.useState('');
  const [showRegPassword, setShowRegPassword] = React.useState(false);
  const [regTarget, setRegTarget] = React.useState('100000');

  const [loading, setLoading] = React.useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiFetch<{ user: ActiveUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      setCurrentUser(res.user);
      refresh();
      toast({ title: `Welcome back, ${res.user.name}!`, variant: 'success' });
      const target = res.user.isAdmin || res.user.role === 'admin' ? '/admin' : '/dashboard';
      window.location.assign(target);
    } catch (err) {
      toast({ title: 'Sign in failed', message: (err as Error).message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await apiFetch<{ user: ActiveUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: regName.trim(),
          email: regEmail.trim(),
          password: regPassword,
          targetAmount: Number(regTarget) || 100000,
        }),
      });
      setCurrentUser(res.user);
      refresh();
      toast({
        title: `Welcome, ${res.user.name}!`,
        message: 'Your 2027 savings tracker is ready.',
        variant: 'success',
      });
      window.location.assign('/dashboard');
    } catch (err) {
      toast({ title: 'Could not create account', message: (err as Error).message, variant: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background px-4 py-10">
      {/* Interactive WebGL CrystalizedBall Background */}
      <div className="fixed inset-0 z-0" aria-hidden="true">
        <CrystalizedBall
          preset="plasma"
          color="#F25BD0"
          theme={theme}
          size={0.85}
          crackle={0.85}
          fill={0.5}
          particleCount={10000}
          interactive
          hoverStrength={0.7}
          style={{ width: '100%', height: '100%' }}
        />
      </div>

      {/* Theme toggle pinned in top-right corner */}
      <Button
        variant="ghost"
        size="icon"
        onClick={toggleTheme}
        aria-label="Toggle theme"
        className="fixed right-4 top-4 z-20 bg-white/60 backdrop-blur-md dark:bg-slate-900/60"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </Button>

      {/* Frosted glass login foreground */}
      <div className="relative z-10 w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <div className="inline-flex items-center gap-3 rounded-2xl border border-white/40 bg-white/65 px-4 py-2.5 shadow-sm backdrop-blur-md dark:border-slate-700/60 dark:bg-slate-950/65">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
              <Wallet className="h-5 w-5" />
            </div>
            <div className="text-left">
              <p className="font-display text-2xl font-bold leading-none text-slate-900 dark:text-white sm:text-3xl">
                2027 Savings Club
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                Personal money tracker
              </p>
            </div>
          </div>
        </div>

        <Card className="border-white/50 bg-white/80 p-6 shadow-lift backdrop-blur-xl dark:border-slate-700/60 dark:bg-slate-950/75 sm:p-8">
          {/* Mode switcher */}
          <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-slate-100/90 p-1 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setMode('login')}
              className={cn(
                'rounded-lg py-2 text-sm font-semibold transition-all',
                mode === 'login'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-900 dark:text-blue-400'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => setMode('register')}
              className={cn(
                'rounded-lg py-2 text-sm font-semibold transition-all',
                mode === 'register'
                  ? 'bg-white text-blue-700 shadow-sm dark:bg-slate-900 dark:text-blue-400'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Create account
            </button>
          </div>

          {mode === 'login' ? (
            <>
              <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
                Welcome back
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Sign in with your name or email to open your separate 2027 savings grid.
              </p>

              <form onSubmit={handleLogin} className="mt-5 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-identifier">Name or Email</Label>
                  <div className="relative">
                    <UserRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="login-identifier"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Your name or email"
                      className="pl-9"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="login-password">Password</Label>
                  <div className="relative">
                    <LockKeyhole className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="pl-9 pr-10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      title={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2.5 rounded-md p-0.5 text-muted-foreground transition hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <Button type="submit" className="w-full" size="lg" disabled={loading}>
                  {loading ? 'Signing in…' : 'Sign in'} <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </>
          ) : (
            <>
              <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
                Create account
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                Start a separate 2027 savings tracker with your own 250-box challenge.
              </p>

              <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="reg-name">Name</Label>
                  <div className="relative">
                    <UserRound className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="reg-name"
                      required
                      minLength={2}
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Your name"
                      className="pl-9"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="reg-email">Email</Label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                    <Input
                      id="reg-email"
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="pl-9"
                    />
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="reg-password">Password</Label>
                    <div className="relative">
                      <Input
                        id="reg-password"
                        type={showRegPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Min 6 chars"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPassword((v) => !v)}
                        aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                        title={showRegPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-2.5 rounded-md p-0.5 text-muted-foreground transition hover:text-foreground"
                      >
                        {showRegPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="reg-target">Target (₹)</Label>
                    <Input
                      id="reg-target"
                      type="number"
                      min={1}
                      required
                      value={regTarget}
                      onChange={(e) => setRegTarget(e.target.value)}
                    />
                  </div>
                </div>
                <Button type="submit" className="w-full" size="lg" disabled={loading}>
                  <UserPlus className="h-4 w-4" />
                  {loading ? 'Creating…' : 'Create account'}
                </Button>
              </form>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
