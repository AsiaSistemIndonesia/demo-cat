import { notFound, redirect } from 'next/navigation';
import { requireUser } from '@/lib/session';
import { adminData } from '@/lib/repository';
import { AdminWorkspace } from '@/components/admin/workspace';
export default async function Page({ params }: { params: Promise<{ module: string }> }) {
  await requireUser('admin');
  const { module } = await params;
  if (module === 'hasil-ujian') redirect('/admin/analisis-hasil');
  if (!['dashboard', 'bank-soal', 'paket-ujian', 'manajemen-ujian', 'analisis-hasil', 'pengawasan'].includes(module)) notFound();
  return <AdminWorkspace key={module} module={module} initial={adminData()} />;
}
