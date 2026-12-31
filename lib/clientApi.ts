export class ClientApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function apiFetch<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ClientApiError(res.status, data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function triggerConfetti() {
  if (typeof window === 'undefined') return;
  import('canvas-confetti').then(({ default: confetti }) => {
    confetti({
      particleCount: 110,
      spread: 75,
      origin: { y: 0.6 },
      colors: ['#2563EB', '#059669', '#6366F1', '#38BDF8', '#10B981'],
    });
  }).catch(() => {});
}
