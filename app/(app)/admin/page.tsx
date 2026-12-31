import { redirect } from 'next/navigation';
import { getSessionUser } from '@/lib/auth';
import { AdminPanel } from '@/components/admin/AdminPanel';

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) redirect('/login');
  if (!user.isAdmin && user.role !== 'admin') redirect('/dashboard');
  return <AdminPanel />;
}
