import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { formatINR } from '@/lib/challengeGenerator';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export { formatINR };

export function formatDate(value: string | Date, opts?: Intl.DateTimeFormatOptions): string {
  return new Date(value).toLocaleDateString('en-IN', opts || { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function formatDateTime(value: string | Date): string {
  return new Date(value).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function daysRemaining(deadline: string | Date): number {
  const now = new Date();
  const end = new Date(deadline);
  return Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 86400000));
}

export function toInputDate(value: string | Date): string {
  return new Date(value).toISOString().slice(0, 10);
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export const QUOTES = [
  'Small steps every day build a year of abundance.',
  'Discipline is choosing what you want most over what you want now.',
  'A rupee saved today is a dream funded tomorrow.',
  'Consistency turns modest amounts into meaningful milestones.',
  'Pay yourself first, and let compounding do the quiet work.',
  'The best time to start saving was yesterday; the second best is today.',
];
