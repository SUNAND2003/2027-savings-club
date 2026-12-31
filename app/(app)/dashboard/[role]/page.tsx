import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { PersonDashboard } from '@/components/dashboard/PersonDashboard';

export default async function MemberDashboardPage({ params }: { params: Promise<{ role: string }> }) {
  const session = await getSessionUser();
  if (!session) redirect('/login');
  const { role } = await params;
  const raw = decodeURIComponent(role).trim().toLowerCase();
  const normalized = raw === 'person-1' ? 'person1' : raw === 'person-2' ? 'person2' : raw;
  if (normalized !== session.role.toLowerCase()) {
    redirect('/dashboard');
  }
  return <PersonDashboard role={session.role} />;
}
