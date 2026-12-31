import type { Metadata } from 'next';
import { Cormorant_Garamond, Plus_Jakarta_Sans } from 'next/font/google';
import { getActiveUser } from '@/lib/auth';
import { Providers, type ActiveUser } from '@/components/providers';
import './globals.css';

export const dynamic = 'force-dynamic';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const cormorantGaramond = Cormorant_Garamond({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

export const metadata: Metadata = {
  title: '2027 Savings Club — Sunand, Sida & Members',
  description: 'A unified savings tracker for 2027: Sunand, Sida, and custom members with 250-box challenges, deposits, reports and milestones.',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  let initialUser: ActiveUser | null = null;
  try {
    initialUser = await getActiveUser();
  } catch {
    initialUser = null;
  }
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${cormorantGaramond.variable}`}
      suppressHydrationWarning
    >
      <body>
        <Providers initialUser={initialUser}>{children}</Providers>
      </body>
    </html>
  );
}
