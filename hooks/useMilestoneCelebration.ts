'use client';

import * as React from 'react';
import { triggerConfetti } from '@/lib/clientApi';
import { useApp } from '@/components/providers';

interface NotificationItem {
  type: 'milestone' | 'info';
  title: string;
  message: string;
  milestone: number | null;
}

/** Fires confetti + toast once when a new savings milestone notification appears. */
export function useMilestoneCelebration(notifications: NotificationItem[] | undefined, userId?: string) {
  const { celebrate } = useApp();
  const seenRef = React.useRef<Set<string>>(new Set());

  React.useEffect(() => {
    if (!notifications?.length || !userId) return;
    const key = `savings2027-celebrated-${userId}`;
    let seen: string[] = [];
    try {
      seen = JSON.parse(localStorage.getItem(key) || '[]');
    } catch {
      seen = [];
    }
    const seenSet = new Set(seen);
    seenRef.current = seenSet;
    const fresh = notifications.filter((n) => n.type === 'milestone' && n.milestone && !seenSet.has(String(n.milestone)));

    if (fresh.length) {
      triggerConfetti();
      fresh.forEach((n) => celebrate(n.title, n.message));
      fresh.forEach((n) => seenSet.add(String(n.milestone)));
      localStorage.setItem(key, JSON.stringify([...seenSet]));
    }
  }, [notifications, userId, celebrate]);
}
