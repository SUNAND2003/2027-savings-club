'use client';

import { motion } from 'framer-motion';

export function ProgressRing({
  percentage,
  size = 148,
  stroke = 12,
  label = 'Complete',
}: {
  percentage: number;
  size?: number;
  stroke?: number;
  label?: string;
}) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.min(100, Math.max(0, percentage));

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-slate-200 dark:text-slate-800" />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference * (1 - clamped / 100) }}
          transition={{ duration: 1.1, ease: 'easeOut' }}
          className="text-blue-600 dark:text-blue-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-3xl font-bold text-slate-900 dark:text-white">{Math.round(clamped)}%</span>
        <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}

export function AnimatedProgress({ percentage, className }: { percentage: number; className?: string }) {
  const clamped = Math.min(100, Math.max(0, percentage));
  return (
    <div className={`h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800 ${className || ''}`}>
      <motion.div
        className="h-full rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-500 dark:from-blue-500 dark:via-indigo-400 dark:to-emerald-400"
        initial={{ width: 0 }}
        animate={{ width: `${clamped}%` }}
        transition={{ duration: 0.9, ease: 'easeOut' }}
      />
    </div>
  );
}

export function MilestoneTrack({ percentage, achieved = [] }: { percentage: number; achieved?: number[] }) {
  const milestones = [25, 50, 75, 100];
  return (
    <div className="flex items-center justify-between gap-2">
      {milestones.map((m) => {
        const done = percentage >= m || achieved.includes(m);
        return (
          <div key={m} className="flex flex-1 flex-col items-center gap-1.5">
            <div className={`flex h-8 w-8 items-center justify-center rounded-full border text-[11px] font-bold transition-all ${
              done
                ? 'border-emerald-600 bg-emerald-600 text-white shadow-sm dark:border-emerald-500 dark:bg-emerald-500'
                : 'border-slate-200 bg-slate-50 text-muted-foreground dark:border-slate-700 dark:bg-slate-900'
            }`}>
              {m}%
            </div>
            <span className="text-[10px] text-muted-foreground">{done ? 'Reached' : 'Locked'}</span>
          </div>
        );
      })}
    </div>
  );
}
